/**
 * PDF renderer (server-side).
 * Takes a DocumentLayout (pre-computed draw commands) and produces a valid PDF binary buffer.
 * Handles TrueType font embedding with CIDFont Type2, ToUnicode CMap for searchable text, and Flate compression via Node.js built-in zlib.
 * This renderer does NOT measure or re-position anything.
 * All coordinates are used as-is from the layout engine.
 *
 * @module render/pdf
 */

import { deflateSync } from 'zlib';
import { parseHexColor } from '../core/types.js';

/**
 * Accumulates PDF indirect objects, then serializes the complete file with header, objects, xref table, and trailer.
 */
class PdfWriter {
    constructor() {
        /** @type {{ id: number; content: string | Buffer }[]} */
        this._objects = [];
        this._nextId = 1;
    }

    /**
     * Allocate a new object ID (without content yet).
     *
     * @returns {number}
     */
    allocId() {
        return this._nextId++;
    }

    /**
     * Add an indirect object.
     *
     * @param {string | Buffer} content - The object body (dict, stream, etc.).
     * @returns {number} - The object ID.
     */
    addObject(content) {
        const id = this._nextId++;
        this._objects.push({ id, content });
        return id;
    }

    /**
     * Add an indirect object with a pre-allocated ID.
     *
     * @param {number} id
     * @param {string | Buffer} content
     */
    setObject(id, content) {
        this._objects.push({ id, content });
    }

    /**
     * Create a reference string: "N 0 R".
     *
     * @param {number} id
     * @returns {string}
     */
    ref(id) {
        return `${id} 0 R`;
    }

    /**
     * Build a PDF stream object (dictionary + stream data).
     * Compresses with Flate if the data is large enough.
     *
     * @param {string} dict - Additional dictionary entries (no outer << >>).
     * @param {Buffer | string} data - Stream content.
     * @param {boolean} [forceCompress=false]
     * @returns {number} - Object ID.
     */
    addStream(dict, data, forceCompress) {
        const buf =
            typeof data === 'string' ? Buffer.from(data, 'binary') : data;
        const compress = forceCompress || buf.length > 256;

        let streamData;
        let filterEntry = '';
        if (compress) {
            streamData = deflateSync(buf);
            filterEntry = '/Filter /FlateDecode\n';
        } else {
            streamData = buf;
        }

        const header = `<<\n${filterEntry}${dict}/Length ${streamData.length}\n>>`;
        const parts = [
            Buffer.from(`${header}\nstream\n`),
            streamData,
            Buffer.from('\nendstream')
        ];
        return this.addObject(Buffer.concat(parts));
    }

    /**
     * Serialize the complete PDF file to a Buffer.
     * @param {number} catalogId - The root catalog object ID.
     * @returns {Buffer}
     */
    toBuffer(catalogId) {
        const parts = [];
        const offsets = new Map();

        // Header.
        parts.push(Buffer.from('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n'));

        // Sort objects by ID for deterministic output.
        this._objects.sort((a, b) => a.id - b.id);

        // Write objects.
        let currentOffset = parts[0].length;
        for (const obj of this._objects) {
            offsets.set(obj.id, currentOffset);
            const header = `${obj.id} 0 obj\n`;
            const footer = '\nendobj\n';

            if (Buffer.isBuffer(obj.content)) {
                const headerBuf = Buffer.from(header);
                const footerBuf = Buffer.from(footer);
                parts.push(headerBuf, obj.content, footerBuf);
                currentOffset +=
                    headerBuf.length + obj.content.length + footerBuf.length;
            } else {
                const chunk = `${header}${obj.content}${footer}`;
                const buf = Buffer.from(chunk);
                parts.push(buf);
                currentOffset += buf.length;
            }
        }

        // Cross-reference table.
        const xrefOffset = currentOffset;
        const maxId =
            this._objects.length > 0
                ? Math.max(...this._objects.map((o) => o.id))
                : 0;

        const xrefLines = [`xref\n0 ${maxId + 1}\n`];
        // Object 0: free entry.
        xrefLines.push('0000000000 65535 f \n');
        for (let i = 1; i <= maxId; i++) {
            const off = offsets.get(i);
            if (off != null) {
                xrefLines.push(`${String(off).padStart(10, '0')} 00000 n \n`);
            } else {
                xrefLines.push('0000000000 00000 f \n');
            }
        }
        parts.push(Buffer.from(xrefLines.join('')));

        // Trailer.
        const trailer = [
            'trailer',
            `<< /Size ${maxId + 1} /Root ${this.ref(catalogId)} >>`,
            'startxref',
            String(xrefOffset),
            '%%EOF',
            ''
        ].join('\n');
        parts.push(Buffer.from(trailer));

        return Buffer.concat(parts);
    }
}

/**
 * Convert a hex color to PDF RGB operand string (0–1 range).
 *
 * @param {string} hex
 * @returns {string} - E.g., "0.067 0.067 0.067"
 */
function pdfColor(hex) {
    const { r, g, b } = parseHexColor(hex);
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)}`;
}

/**
 * Build a PDF content stream from draw commands.
 *
 * @param {import('../core/types.js').DrawCommand[]} commands
 * @param {number} pageHeight - Page height for coordinate flipping (PDF y-axis is bottom-up).
 * @param {Map<string, string>} fontNameMap - Maps font keys to PDF font resource names (e.g., 'regular' → '/F1').
 * @param {Map<string, import('../core/types.js').ParsedFont>} parsedFonts
 * @returns {string} - PDF content stream operators.
 */
function buildContentStream(commands, pageHeight, fontNameMap, parsedFonts) {
    const ops = [];

    for (const cmd of commands) {
        switch (cmd.type) {
            case 'text': {
                const fontRef = fontNameMap.get(cmd.style.font) || '/F1';
                const pFont = parsedFonts.get(cmd.style.font);
                const y = pageHeight - cmd.y - cmd.style.size;

                ops.push('BT');
                ops.push(`${fontRef} ${cmd.style.size} Tf`);
                ops.push(`${pdfColor(cmd.style.color)} rg`);

                if (
                    cmd.style.letterSpacing > 0 &&
                    pFont &&
                    cmd.content.length > 1
                ) {
                    // Use TJ operator with inter-character spacing.
                    ops.push(`1 0 0 1 ${cmd.x.toFixed(2)} ${y.toFixed(2)} Tm`);
                    const tjArray = buildTjArray(
                        cmd.content,
                        cmd.style.letterSpacing,
                        cmd.style.size,
                        pFont
                    );
                    ops.push(`[${tjArray}] TJ`);
                } else if (pFont) {
                    // Standard text placement with glyph IDs.
                    ops.push(`1 0 0 1 ${cmd.x.toFixed(2)} ${y.toFixed(2)} Tm`);
                    const hexStr = encodeTextAsGlyphIds(cmd.content, pFont);
                    ops.push(`<${hexStr}> Tj`);
                }

                ops.push('ET');
                break;
            }

            case 'rect': {
                ops.push('q');
                const { fill, stroke, strokeWidth, borderRadius } = cmd.style;
                const ry = pageHeight - cmd.y - cmd.h;

                if (borderRadius && borderRadius > 0) {
                    const pathOps = roundRectPathOps(
                        cmd.x,
                        ry,
                        cmd.w,
                        cmd.h,
                        borderRadius
                    );
                    if (fill) {
                        ops.push(`${pdfColor(fill)} rg`);
                        ops.push(pathOps);
                        ops.push('f');
                    }
                    if (stroke) {
                        ops.push(`${pdfColor(stroke)} RG`);
                        ops.push(`${(strokeWidth || 1).toFixed(2)} w`);
                        ops.push(pathOps);
                        ops.push('S');
                    }
                } else {
                    if (fill) {
                        ops.push(`${pdfColor(fill)} rg`);
                        ops.push(
                            `${cmd.x.toFixed(2)} ${ry.toFixed(2)} ${cmd.w.toFixed(2)} ${cmd.h.toFixed(2)} re`
                        );
                        ops.push('f');
                    }
                    if (stroke) {
                        ops.push(`${pdfColor(stroke)} RG`);
                        ops.push(`${(strokeWidth || 1).toFixed(2)} w`);
                        ops.push(
                            `${cmd.x.toFixed(2)} ${ry.toFixed(2)} ${cmd.w.toFixed(2)} ${cmd.h.toFixed(2)} re`
                        );
                        ops.push('S');
                    }
                }
                ops.push('Q');
                break;
            }

            case 'line': {
                ops.push('q');
                const ly1 = pageHeight - cmd.y1;
                const ly2 = pageHeight - cmd.y2;
                ops.push(`${pdfColor(cmd.style.color)} RG`);
                ops.push(`${cmd.style.thickness.toFixed(2)} w`);
                ops.push(`${cmd.x1.toFixed(2)} ${ly1.toFixed(2)} m`);
                ops.push(`${cmd.x2.toFixed(2)} ${ly2.toFixed(2)} l`);
                ops.push('S');
                ops.push('Q');
                break;
            }
        }
    }

    return ops.join('\n');
}

/**
 * Encode a text string as hex-encoded glyph IDs (2 bytes each, big-endian).
 *
 * @param {string} text
 * @param {import('../core/types.js').ParsedFont} font
 * @returns {string} - Hex string (e.g., "004800650068006C006F").
 */
function encodeTextAsGlyphIds(text, font) {
    let hex = '';
    for (let i = 0; i < text.length; i++) {
        const charCode = text.charCodeAt(i);
        const glyphId = font.cmapLookup(charCode);
        hex += glyphId.toString(16).padStart(4, '0');
    }
    return hex.toUpperCase();
}

/**
 * Build a TJ array string with inter-character spacing.
 *
 * @param {string} text
 * @param {number} letterSpacing - In points.
 * @param {number} fontSize
 * @param {import('../core/types.js').ParsedFont} font
 * @returns {string} - E.g., "<0048> -80 <0065> -80 <006C>"
 */
function buildTjArray(text, letterSpacing, fontSize, font) {
    // PDF TJ spacing is in thousandths of a unit of text space, negative = move right.
    const spacingValue = -(letterSpacing * 1000) / fontSize;
    const parts = [];
    for (let i = 0; i < text.length; i++) {
        const charCode = text.charCodeAt(i);
        const glyphId = font.cmapLookup(charCode);
        parts.push(`<${glyphId.toString(16).padStart(4, '0').toUpperCase()}>`);
        if (i < text.length - 1) {
            parts.push(spacingValue.toFixed(0));
        }
    }
    return parts.join(' ');
}

/**
 * Generate PDF path operators for a rounded rectangle.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @returns {string}
 */
function roundRectPathOps(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    // Bézier control point distance for 90 degree arc approximation.
    const k = radius * 0.5523;
    const ops = [];

    ops.push(`${(x + radius).toFixed(2)} ${y.toFixed(2)} m`);
    // Bottom edge.
    ops.push(`${(x + w - radius).toFixed(2)} ${y.toFixed(2)} l`);
    // Bottom-right corner.
    ops.push(
        `${(x + w - radius + k).toFixed(2)} ${y.toFixed(2)} ${(x + w).toFixed(2)} ${(y + radius - k).toFixed(2)} ${(x + w).toFixed(2)} ${(y + radius).toFixed(2)} c`
    );
    // Right edge.
    ops.push(`${(x + w).toFixed(2)} ${(y + h - radius).toFixed(2)} l`);
    // Top-right corner.
    ops.push(
        `${(x + w).toFixed(2)} ${(y + h - radius + k).toFixed(2)} ${(x + w - radius + k).toFixed(2)} ${(y + h).toFixed(2)} ${(x + w - radius).toFixed(2)} ${(y + h).toFixed(2)} c`
    );
    // Top edge.
    ops.push(`${(x + radius).toFixed(2)} ${(y + h).toFixed(2)} l`);
    // Top-left corner.
    ops.push(
        `${(x + radius - k).toFixed(2)} ${(y + h).toFixed(2)} ${x.toFixed(2)} ${(y + h - radius + k).toFixed(2)} ${x.toFixed(2)} ${(y + h - radius).toFixed(2)} c`
    );
    // Left edge.
    ops.push(`${x.toFixed(2)} ${(y + radius).toFixed(2)} l`);
    // Bottom-left corner.
    ops.push(
        `${x.toFixed(2)} ${(y + radius - k).toFixed(2)} ${(x + radius - k).toFixed(2)} ${y.toFixed(2)} ${(x + radius).toFixed(2)} ${y.toFixed(2)} c`
    );

    return ops.join('\n');
}

/**
 * Build a ToUnicode CMap for a set of used glyphs.
 * Maps glyph IDs to Unicode code points so PDF readers can extract searchable/selectable text.
 *
 * @param {Map<number, number>} glyphToUnicode - glyphId → charCode
 * @returns {string}
 */
function buildToUnicodeCmap(glyphToUnicode) {
    const entries = [...glyphToUnicode.entries()].sort((a, b) => a[0] - b[0]);

    const lines = [];
    lines.push('/CIDInit /ProcSet findresource begin');
    lines.push('12 dict begin');
    lines.push('begincmap');
    lines.push('/CIDSystemInfo');
    lines.push('<< /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def');
    lines.push('/CMapName /Adobe-Identity-UCS def');
    lines.push('/CMapType 2 def');
    lines.push('1 begincodespacerange');
    lines.push('<0000> <FFFF>');
    lines.push('endcodespacerange');

    // Write in chunks of 100 (PDF limit per bf range block).
    for (let i = 0; i < entries.length; i += 100) {
        const chunk = entries.slice(i, i + 100);
        lines.push(`${chunk.length} beginbfchar`);
        for (const [glyphId, charCode] of chunk) {
            const gidHex = glyphId.toString(16).padStart(4, '0').toUpperCase();
            const uniHex = charCode.toString(16).padStart(4, '0').toUpperCase();
            lines.push(`<${gidHex}> <${uniHex}>`);
        }
        lines.push('endbfchar');
    }

    lines.push('endcmap');
    lines.push('CMapName currentdict /CMap defineresource pop');
    lines.push('end');
    lines.push('end');

    return lines.join('\n');
}

/**
 * Collect all glyph IDs used in a page's text commands.
 *
 * @param {import('../core/types.js').DrawCommand[]} commands
 * @param {string} fontKey
 * @param {import('../core/types.js').ParsedFont} font
 * @returns {Map<number, number>} - glyphId → charCode
 */
function collectUsedGlyphs(commands, fontKey, font) {
    const map = new Map();
    // Always include .notdef.
    map.set(0, 0);

    for (const cmd of commands) {
        if (cmd.type !== 'text' || cmd.style.font !== fontKey) continue;
        for (let i = 0; i < cmd.content.length; i++) {
            const charCode = cmd.content.charCodeAt(i);
            const glyphId = font.cmapLookup(charCode);
            if (!map.has(glyphId)) {
                map.set(glyphId, charCode);
            }
        }
    }

    return map;
}

/**
 * Embed a TrueType font into the PDF as a CIDFont Type2.
 *
 * @param {PdfWriter} writer
 * @param {string} fontKey
 * @param {import('../core/types.js').ParsedFont} font
 * @param {Map<number, number>} usedGlyphs - glyphId → charCode
 * @returns {number} - Font dictionary object ID.
 */
function embedFont(writer, fontKey, font, usedGlyphs) {
    // Build widths array for the CIDFont.
    // Format: [glyphId [width]] for each used glyph.
    const widthEntries = [];
    const scale = 1000 / font.unitsPerEm;
    const sortedGlyphs = [...usedGlyphs.keys()].sort((a, b) => a - b);

    for (const gid of sortedGlyphs) {
        const w = Math.round((font.glyphWidths[gid] || 0) * scale);
        widthEntries.push(`${gid} [${w}]`);
    }

    // ToUnicode CMap.
    const cmapStr = buildToUnicodeCmap(usedGlyphs);
    const cmapObjId = writer.addStream('', cmapStr);

    // Embedded font stream (full TTF, compressed).
    const fontStreamId = writer.addStream(
        `/Length1 ${font.rawBytes.length}\n`,
        Buffer.from(font.rawBytes),
        true
    );

    // Font descriptor.
    const bbox = font.bbox.map((v) => Math.round(v * scale));
    const descriptorId = writer.addObject(
        `<< /Type /FontDescriptor\n` +
            `/FontName /${font.name}\n` +
            `/Flags ${font.flags}\n` +
            `/FontBBox [${bbox.join(' ')}]\n` +
            `/ItalicAngle ${font.italicAngle}\n` +
            `/Ascent ${Math.round(font.ascender * scale)}\n` +
            `/Descent ${Math.round(font.descender * scale)}\n` +
            `/CapHeight ${Math.round(font.ascender * scale * 0.7)}\n` +
            `/StemV ${font.isBold ? 120 : 80}\n` +
            `/FontFile2 ${writer.ref(fontStreamId)}\n` +
            `>>`
    );

    // CIDFont dictionary.
    const cidFontId = writer.addObject(
        `<< /Type /Font\n` +
            `/Subtype /CIDFontType2\n` +
            `/BaseFont /${font.name}\n` +
            `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>\n` +
            `/FontDescriptor ${writer.ref(descriptorId)}\n` +
            `/DW ${Math.round((font.glyphWidths[0] || 600) * scale)}\n` +
            `/W [${widthEntries.join(' ')}]\n` +
            `/CIDToGIDMap /Identity\n` +
            `>>`
    );

    // Type0 font dictionary (the one referenced by the page).
    const type0Id = writer.addObject(
        `<< /Type /Font\n` +
            `/Subtype /Type0\n` +
            `/BaseFont /${font.name}\n` +
            `/Encoding /Identity-H\n` +
            `/DescendantFonts [${writer.ref(cidFontId)}]\n` +
            `/ToUnicode ${writer.ref(cmapObjId)}\n` +
            `>>`
    );

    return type0Id;
}

/**
 * Render a document layout to a PDF buffer.
 *
 * @param {import('../core/types.js').DocumentLayout} layout - Pre-computed document layout.
 * @param {Record<string, import('../core/types.js').ParsedFont>} fonts - Parsed fonts keyed by name.
 * @param {{ printScaling?: 'none' | 'appDefault' }} [options] - Rendering options.
 * `printScaling` controls the PDF's `/ViewerPreferences /PrintScaling` entry. `'appDefault'` (the default) omits the entry, matching pre-1.2.0 output.
 * This is a general-purpose renderer and should not impose a print-exact opinion unasked.
 * Pass `'none'` to opt in: compliant viewers (Acrobat, macOS Preview) will then open the print dialog at 100% instead of fit-to-page, which protects print-exact documents (e.g. compliant checks) from silent shrink.
 * @returns {Buffer} - Complete PDF file as a Node.js Buffer.
 */
export function renderToPdf(layout, fonts, options) {
    const printScaling =
        options?.printScaling === 'none' ? 'none' : 'appDefault';
    const writer = new PdfWriter();

    // Allocate IDs for catalog and pages.
    const catalogId = writer.allocId();
    const pagesId = writer.allocId();

    const pageObjIds = [];

    // Collect all used font keys across all pages.
    const allFontKeys = new Set();
    for (const pageLayout of layout) {
        for (const cmd of pageLayout.commands) {
            if (cmd.type === 'text') allFontKeys.add(cmd.style.font);
        }
    }

    // Collect glyphs used per font (across all pages).
    const allUsedGlyphs = new Map();
    for (const fontKey of allFontKeys) {
        const font = fonts[fontKey];
        if (!font) continue;
        const combined = new Map();
        combined.set(0, 0);
        for (const pageLayout of layout) {
            const pageGlyphs = collectUsedGlyphs(
                pageLayout.commands,
                fontKey,
                font
            );
            for (const [gid, cc] of pageGlyphs) combined.set(gid, cc);
        }
        allUsedGlyphs.set(fontKey, combined);
    }

    // Embed fonts (shared across pages).
    const fontObjIds = new Map();
    const fontNameMap = new Map();
    let fontIndex = 1;
    for (const fontKey of allFontKeys) {
        const font = fonts[fontKey];
        if (!font) continue;
        const usedGlyphs = allUsedGlyphs.get(fontKey) || new Map();
        const fontObjId = embedFont(writer, fontKey, font, usedGlyphs);
        const pdfName = `F${fontIndex}`;
        fontObjIds.set(fontKey, { id: fontObjId, name: pdfName });
        fontNameMap.set(fontKey, `/${pdfName}`);
        fontIndex++;
    }

    // Build font resources dictionary fragment.
    const fontResEntries = [];
    for (const [, { id, name }] of fontObjIds) {
        fontResEntries.push(`/${name} ${writer.ref(id)}`);
    }
    const fontResDict =
        fontResEntries.length > 0
            ? `/Font << ${fontResEntries.join(' ')} >>`
            : '';

    // Build parsedFonts map for content stream generation.
    const parsedFontsMap = new Map();
    for (const fontKey of allFontKeys) {
        if (fonts[fontKey]) parsedFontsMap.set(fontKey, fonts[fontKey]);
    }

    // Create pages.
    for (const pageLayout of layout) {
        const contentStream = buildContentStream(
            pageLayout.commands,
            pageLayout.height,
            fontNameMap,
            parsedFontsMap
        );

        const contentObjId = writer.addStream('', contentStream);

        const pageObjId = writer.addObject(
            `<< /Type /Page\n` +
                `/Parent ${writer.ref(pagesId)}\n` +
                `/MediaBox [0 0 ${pageLayout.width.toFixed(2)} ${pageLayout.height.toFixed(2)}]\n` +
                `/Contents ${writer.ref(contentObjId)}\n` +
                `/Resources << ${fontResDict} >>\n` +
                `>>`
        );

        pageObjIds.push(pageObjId);
    }

    // Pages dictionary.
    const kidsArray = pageObjIds.map((id) => writer.ref(id)).join(' ');
    writer.setObject(
        pagesId,
        `<< /Type /Pages\n` +
            `/Kids [${kidsArray}]\n` +
            `/Count ${pageObjIds.length}\n` +
            `>>`
    );

    // Catalog.
    const viewerPreferencesEntry =
        printScaling === 'none'
            ? `/ViewerPreferences << /PrintScaling /None >>\n`
            : '';
    writer.setObject(
        catalogId,
        `<< /Type /Catalog\n` +
            `/Pages ${writer.ref(pagesId)}\n` +
            viewerPreferencesEntry +
            `>>`
    );

    return writer.toBuffer(catalogId);
}
