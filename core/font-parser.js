/**
 * TrueType font binary parser.
 * Parses the subset of TTF tables needed for text measurement and PDF font embedding:
 *   head  - unitsPerEm, bounding box
 *   hhea  - ascender, descender, lineGap, numOfLongHorMetrics
 *   hmtx  - per-glyph advance widths
 *   maxp  - numGlyphs
 *   cmap  - Unicode → glyph index mapping (formats 4 and 12)
 *   OS/2  - weight class, typo metrics, fsSelection flags
 *   name  - font family and PostScript name
 *   post  - italic angle, isFixedPitch
 *
 * @module core/font-parser
 */

/**
 * Lightweight binary reader over a DataView.
 * Tracks a read offset and provides typed read methods.
 */
class BinaryReader {
    /**
     * @param {ArrayBuffer} buffer
     * @param {number} [offset=0]
     */
    constructor(buffer, offset) {
        this._view = new DataView(buffer);
        this._offset = offset || 0;
    }

    get offset() {
        return this._offset;
    }

    set offset(v) {
        this._offset = v;
    }

    uint8() {
        const v = this._view.getUint8(this._offset);
        this._offset += 1;
        return v;
    }

    int16() {
        const v = this._view.getInt16(this._offset, false);
        this._offset += 2;
        return v;
    }

    uint16() {
        const v = this._view.getUint16(this._offset, false);
        this._offset += 2;
        return v;
    }

    int32() {
        const v = this._view.getInt32(this._offset, false);
        this._offset += 4;
        return v;
    }

    uint32() {
        const v = this._view.getUint32(this._offset, false);
        this._offset += 4;
        return v;
    }

    /** Read a 16.16 fixed-point number. */
    fixed() {
        const v = this.int32();
        return v / 65536;
    }

    /** Skip `n` bytes. */
    skip(n) {
        this._offset += n;
    }

    /**
     * Read an ASCII string of `length` bytes.
     *
     * @param {number} length
     * @returns {string}
     */
    ascii(length) {
        let s = '';
        for (let i = 0; i < length; i++) {
            s += String.fromCharCode(this.uint8());
        }
        return s;
    }

    /**
     * Read a UTF-16BE string of `length` bytes.
     *
     * @param {number} length
     * @returns {string}
     */
    utf16be(length) {
        let s = '';
        const count = length / 2;
        for (let i = 0; i < count; i++) {
            s += String.fromCharCode(this.uint16());
        }
        return s;
    }
}

/**
 * Parse the TTF table directory to locate each table's offset and length.
 *
 * @param {BinaryReader} reader
 * @returns {Map<string, { offset: number; length: number }>}
 */
function readTableDirectory(reader) {
    reader.offset = 0;

    const sfVersion = reader.uint32();
    // Accept TrueType and OpenType with TrueType outlines ('true').
    if (sfVersion !== 0x00010000 && sfVersion !== 0x74727565) {
        throw new Error('Not a supported TrueType font.');
    }

    const numTables = reader.uint16();
    // searchRange, entrySelector, rangeShift
    reader.skip(6);

    const tables = new Map();
    for (let i = 0; i < numTables; i++) {
        const tag = reader.ascii(4);
        // checksum
        reader.skip(4);
        const offset = reader.uint32();
        const length = reader.uint32();
        tables.set(tag, { offset, length });
    }

    return tables;
}

/**
 * Parse the `head` table.
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parseHead(reader, offset) {
    reader.offset = offset;

    // majorVersion, minorVersion
    reader.skip(4);
    // fontRevision (fixed)
    reader.skip(4);
    // checksumAdjustment
    reader.skip(4);
    // magicNumber
    reader.skip(4);

    const flags = reader.uint16();
    const unitsPerEm = reader.uint16();

    // created, modified (LONGDATETIME × 2)
    reader.skip(16);

    const xMin = reader.int16();
    const yMin = reader.int16();
    const xMax = reader.int16();
    const yMax = reader.int16();

    return { unitsPerEm, flags, bbox: [xMin, yMin, xMax, yMax] };
}

/**
 * Parse the `hhea` table.
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parseHhea(reader, offset) {
    reader.offset = offset;

    // majorVersion, minorVersion
    reader.skip(4);
    const ascender = reader.int16();
    const descender = reader.int16();
    const lineGap = reader.int16();

    // advanceWidthMax
    reader.skip(2);
    // minLeftSideBearing
    reader.skip(2);
    // minRightSideBearing
    reader.skip(2);
    // xMaxExtent
    reader.skip(2);
    // caretSlopeRise
    reader.skip(2);
    // caretSlopeRun
    reader.skip(2);
    // caretOffset
    reader.skip(2);
    // reserved (4 × int16)
    reader.skip(8);
    // metricDataFormat
    reader.skip(2);

    const numberOfHMetrics = reader.uint16();

    return { ascender, descender, lineGap, numberOfHMetrics };
}

/**
 * Parse the `maxp` table (just numGlyphs).
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parseMaxp(reader, offset) {
    reader.offset = offset;
    // version
    reader.skip(4);
    const numGlyphs = reader.uint16();
    return { numGlyphs };
}

/**
 * Parse the `hmtx` table - per-glyph advance widths.
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 * @param {number} numberOfHMetrics
 * @param {number} numGlyphs
 * @returns {number[]}
 */
function parseHmtx(reader, offset, numberOfHMetrics, numGlyphs) {
    reader.offset = offset;

    const widths = new Array(numGlyphs);
    let lastWidth = 0;

    // Long horizontal metrics: advanceWidth (uint16) + lsb (int16).
    for (let i = 0; i < numberOfHMetrics; i++) {
        lastWidth = reader.uint16();
        // leftSideBearing
        reader.skip(2);
        widths[i] = lastWidth;
    }

    // Remaining glyphs share the last advance width.
    for (let i = numberOfHMetrics; i < numGlyphs; i++) {
        widths[i] = lastWidth;
    }

    return widths;
}

/**
 * Parse the `OS/2` table.
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parseOS2(reader, offset) {
    reader.offset = offset;

    const version = reader.uint16();
    // xAvgCharWidth
    reader.skip(2);
    const weightClass = reader.uint16();
    // widthClass
    reader.skip(2);
    // fsType
    reader.skip(2);
    // ySubscript/Superscript/Strikeout fields (10 × int16)
    reader.skip(20);
    // sFamilyClass
    reader.skip(2);
    // panose
    reader.skip(10);
    // ulUnicode ranges (4 × uint32)
    reader.skip(16);
    // achVendID
    reader.skip(4);
    const fsSelection = reader.uint16();

    // usFirstCharIndex, usLastCharIndex
    reader.skip(4);

    // Typo metrics (preferred for layout).
    const sTypoAscender = reader.int16();
    const sTypoDescender = reader.int16();
    const sTypoLineGap = reader.int16();

    return {
        version,
        weightClass,
        fsSelection,
        sTypoAscender,
        sTypoDescender,
        sTypoLineGap
    };
}

/**
 * Parse the `post` table (just italic angle and fixed pitch).
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parsePost(reader, offset) {
    reader.offset = offset;

    // version
    reader.skip(4);
    const italicAngle = reader.fixed();
    // underlinePosition, underlineThickness
    reader.skip(4);
    const isFixedPitch = reader.uint32() !== 0;

    return { italicAngle, isFixedPitch };
}

/**
 * Parse the `name` table - extract font family and PostScript names.
 *
 * @param {BinaryReader} reader
 * @param {number} offset
 */
function parseName(reader, offset) {
    reader.offset = offset;

    const format = reader.uint16();
    const count = reader.uint16();
    const stringOffset = reader.uint16();
    const storageBase = offset + stringOffset;

    let family = '';
    let postScriptName = '';

    for (let i = 0; i < count; i++) {
        const platformID = reader.uint16();
        const encodingID = reader.uint16();
        // languageID
        reader.skip(2);
        const nameID = reader.uint16();
        const length = reader.uint16();
        const strOffset = reader.uint16();

        // Select for nameID 1 (family) and 6 (PostScript name).
        if (nameID !== 1 && nameID !== 6) continue;

        const savedOffset = reader.offset;
        reader.offset = storageBase + strOffset;

        let str;
        // Windows or Unicode - UTF-16BE.
        if (platformID === 3 || platformID === 0) {
            str = reader.utf16be(length);
            // Macintosh - ASCII.
        } else if (platformID === 1) {
            str = reader.ascii(length);
        } else {
            reader.offset = savedOffset;
            continue;
        }

        reader.offset = savedOffset;

        if (nameID === 1 && !family) family = str;
        if (nameID === 6 && !postScriptName) postScriptName = str;

        if (family && postScriptName) break;
    }

    return {
        family: family || 'Unknown',
        postScriptName: postScriptName || family || 'Unknown'
    };
}

/**
 * Parse the `cmap` table - build a Unicode → glyph index lookup function.
 * Supports format 4 (BMP, most common) and format 12 (full Unicode).
 *
 * @param {BinaryReader} reader
 * @param {number} tableOffset
 * @returns {(charCode: number) => number}
 */
function parseCmap(reader, tableOffset) {
    reader.offset = tableOffset;

    // version
    reader.skip(2);
    const numTables = reader.uint16();

    // Find the best subtable.
    // Prefer format 12 (platformID 3, encodingID 10), fall back to format 4 (platformID 3, encodingID 1 or platformID 0).
    let subtableOffset = -1;
    let bestPriority = -1;

    for (let i = 0; i < numTables; i++) {
        const platformID = reader.uint16();
        const encodingID = reader.uint16();
        const offset = reader.uint32();

        let priority = -1;
        // Full Unicode
        if (platformID === 3 && encodingID === 10) priority = 3;
        // BMP
        else if (platformID === 3 && encodingID === 1) priority = 2;
        // Unicode full
        else if (platformID === 0 && encodingID === 4) priority = 1;
        // Unicode any
        else if (platformID === 0) priority = 0;

        if (priority > bestPriority) {
            bestPriority = priority;
            subtableOffset = tableOffset + offset;
        }
    }

    if (subtableOffset === -1) {
        // No usable cmap subtable.
        // Return a fallback that maps everything to .notdef.
        return () => 0;
    }

    reader.offset = subtableOffset;
    const format = reader.uint16();

    if (format === 4) {
        return parseCmapFormat4(reader, subtableOffset);
    }

    if (format === 12) {
        return parseCmapFormat12(reader, subtableOffset);
    }

    // Unsupported format (fallback).
    return () => 0;
}

/**
 * Parse cmap format 4 (segment mapping to delta values).
 * Covers the Basic Multilingual Plane (U+0000–U+FFFF).
 *
 * @param {BinaryReader} reader
 * @param {number} subtableOffset
 * @returns {(charCode: number) => number}
 */
function parseCmapFormat4(reader, subtableOffset) {
    // Skip format (already read).
    reader.offset = subtableOffset + 2;

    const length = reader.uint16();
    // language
    reader.skip(2);
    const segCountX2 = reader.uint16();
    const segCount = segCountX2 / 2;
    // searchRange, entrySelector, rangeShift
    reader.skip(6);

    const endCodes = new Uint16Array(segCount);
    for (let i = 0; i < segCount; i++) endCodes[i] = reader.uint16();
    // reservedPad
    reader.skip(2);

    const startCodes = new Uint16Array(segCount);
    for (let i = 0; i < segCount; i++) startCodes[i] = reader.uint16();

    const idDeltas = new Int16Array(segCount);
    for (let i = 0; i < segCount; i++) idDeltas[i] = reader.int16();

    const idRangeOffsetsStart = reader.offset;
    const idRangeOffsets = new Uint16Array(segCount);
    for (let i = 0; i < segCount; i++) idRangeOffsets[i] = reader.uint16();

    // Build the glyphIndexArray from remaining data.
    const remainingBytes = length - (reader.offset - subtableOffset);
    const glyphIndexCount = Math.max(0, Math.floor(remainingBytes / 2));
    const glyphIndexArrayOffset = reader.offset;
    const glyphIndexArray = new Uint16Array(glyphIndexCount);
    for (let i = 0; i < glyphIndexCount; i++)
        glyphIndexArray[i] = reader.uint16();

    return function cmapFormat4Lookup(charCode) {
        if (charCode > 0xffff) return 0;

        // Binary search for the segment containing charCode.
        let lo = 0;
        let hi = segCount - 1;
        while (lo <= hi) {
            const mid = (lo + hi) >>> 1;
            if (endCodes[mid] < charCode) {
                lo = mid + 1;
            } else if (startCodes[mid] > charCode) {
                hi = mid - 1;
            } else {
                // Found segment.
                if (idRangeOffsets[mid] === 0) {
                    return (charCode + idDeltas[mid]) & 0xffff;
                }

                // Compute index into glyphIndexArray.
                const rangeOffsetAddress = idRangeOffsetsStart + mid * 2;
                const glyphAddress =
                    rangeOffsetAddress +
                    idRangeOffsets[mid] +
                    (charCode - startCodes[mid]) * 2;
                const arrayIndex = (glyphAddress - glyphIndexArrayOffset) / 2;

                if (arrayIndex < 0 || arrayIndex >= glyphIndexArray.length)
                    return 0;

                const glyphId = glyphIndexArray[arrayIndex];
                if (glyphId === 0) return 0;

                return (glyphId + idDeltas[mid]) & 0xffff;
            }
        }

        // .notdef
        return 0;
    };
}

/**
 * Parse cmap format 12 (segmented coverage, full 32-bit Unicode).
 *
 * @param {BinaryReader} reader
 * @param {number} subtableOffset
 * @returns {(charCode: number) => number}
 */
function parseCmapFormat12(reader, subtableOffset) {
    // Skip format (already read).
    reader.offset = subtableOffset + 2;

    // reserved
    reader.skip(2);
    // length (uint32)
    reader.skip(4);
    // language (uint32)
    reader.skip(4);
    const numGroups = reader.uint32();

    const groups = new Array(numGroups);
    for (let i = 0; i < numGroups; i++) {
        groups[i] = {
            startCharCode: reader.uint32(),
            endCharCode: reader.uint32(),
            startGlyphID: reader.uint32()
        };
    }

    return function cmapFormat12Lookup(charCode) {
        // Binary search.
        let lo = 0;
        let hi = numGroups - 1;
        while (lo <= hi) {
            const mid = (lo + hi) >>> 1;
            const g = groups[mid];
            if (charCode < g.startCharCode) {
                hi = mid - 1;
            } else if (charCode > g.endCharCode) {
                lo = mid + 1;
            } else {
                return g.startGlyphID + (charCode - g.startCharCode);
            }
        }
        return 0;
    };
}

/**
 * Compute PDF font descriptor flags from font metadata.
 *
 * @param {boolean} isFixedPitch
 * @param {boolean} isItalic
 * @returns {number}
 */
function computeFlags(isFixedPitch, isItalic) {
    let flags = 0;
    // FixedPitch
    if (isFixedPitch) flags |= 1 << 0;
    // Nonsymbolic (assume Latin text font)
    flags |= 1 << 5;
    // Italic
    if (isItalic) flags |= 1 << 6;
    return flags;
}

/**
 * Parse a TrueType font binary.
 *
 * @param {ArrayBuffer | Uint8Array} input - Raw TTF file bytes.
 * @returns {import('./types.js').ParsedFont}
 */
export function parseFont(input) {
    const buffer =
        input instanceof ArrayBuffer
            ? input
            : input.buffer.slice(
                  input.byteOffset,
                  input.byteOffset + input.byteLength
              );
    const rawBytes = new Uint8Array(buffer);
    const reader = new BinaryReader(buffer);

    // Read table directory.
    const tables = readTableDirectory(reader);

    // Ensure required tables exist.
    const required = ['head', 'hhea', 'maxp', 'hmtx', 'cmap', 'name', 'post'];
    for (const tag of required) {
        if (!tables.has(tag)) {
            throw new Error(`Missing required table: "${tag}"`);
        }
    }

    // Parse tables.
    const head = parseHead(reader, tables.get('head').offset);
    const hhea = parseHhea(reader, tables.get('hhea').offset);
    const maxp = parseMaxp(reader, tables.get('maxp').offset);
    const hmtx = parseHmtx(
        reader,
        tables.get('hmtx').offset,
        hhea.numberOfHMetrics,
        maxp.numGlyphs
    );
    const nameTable = parseName(reader, tables.get('name').offset);
    const post = parsePost(reader, tables.get('post').offset);
    const cmapLookup = parseCmap(reader, tables.get('cmap').offset);

    // OS/2 table is technically optional but present in virtually all fonts.
    let os2 = null;
    if (tables.has('OS/2')) {
        os2 = parseOS2(reader, tables.get('OS/2').offset);
    }

    // Determine ascender/descender/lineGap.
    // Prefer OS/2 typo metrics when available (more reliable for layout).
    const ascender = os2 ? os2.sTypoAscender : hhea.ascender;
    const descender = os2 ? os2.sTypoDescender : hhea.descender;
    const lineGap = os2 ? os2.sTypoLineGap : hhea.lineGap;

    // Determine bold/italic from OS/2 fsSelection or font name.
    const isItalic = os2
        ? (os2.fsSelection & 0x01) !== 0
        : post.italicAngle !== 0;
    const isBold = os2
        ? (os2.fsSelection & 0x20) !== 0 || os2.weightClass >= 700
        : false;
    const weightClass = os2 ? os2.weightClass : isBold ? 700 : 400;

    return {
        name: nameTable.postScriptName,
        family: nameTable.family,
        unitsPerEm: head.unitsPerEm,
        ascender,
        descender,
        lineGap,
        glyphWidths: hmtx,
        numGlyphs: maxp.numGlyphs,
        cmapLookup,
        rawBytes,
        isItalic,
        isBold,
        italicAngle: post.italicAngle,
        bbox: head.bbox,
        weightClass,
        flags: computeFlags(post.isFixedPitch, isItalic)
    };
}
