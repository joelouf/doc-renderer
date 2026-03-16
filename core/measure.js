/**
 * Text measurement using parsed font metrics.
 * Provides deterministic text width and height computation from raw TrueType glyph metrics.
 * This is the single source of truth for text measurement (both the canvas and PDF backends receive pre-computed positions and never re-measure).
 *
 * @module core/measure
 */

/**
 * Create a FontMetrics interface from a parsed font.
 *
 * @param {import('./types.js').ParsedFont} font - Parsed TrueType font.
 * @returns {import('./types.js').FontMetrics}
 */
export function createMetrics(font) {
    const {
        unitsPerEm,
        ascender,
        descender,
        lineGap,
        glyphWidths,
        cmapLookup
    } = font;

    /**
     * Measure the width of a text string at the given font size.
     *
     * @param {string} text
     * @param {number} fontSize - Size in points.
     * @param {number} [letterSpacing=0] - Additional spacing between characters in points.
     * @returns {number} - Width in points.
     */
    function measureText(text, fontSize, letterSpacing) {
        if (!text || text.length === 0) return 0;

        const scale = fontSize / unitsPerEm;
        let width = 0;

        for (let i = 0; i < text.length; i++) {
            const charCode = text.charCodeAt(i);
            const glyphIndex = cmapLookup(charCode);
            const advanceWidth = glyphWidths[glyphIndex] || 0;
            width += advanceWidth * scale;
        }

        // Add letter spacing between characters (not after the last one).
        if (letterSpacing && text.length > 1) {
            width += letterSpacing * (text.length - 1);
        }

        return width;
    }

    /**
     * Compute the line height for a given font size.
     *
     * @param {number} fontSize - Size in points.
     * @param {number} [multiplier=1.3] - Line height multiplier.
     * @returns {number} - Line height in points.
     */
    function lineHeight(fontSize, multiplier) {
        const m = multiplier ?? 1.3;
        const scale = fontSize / unitsPerEm;
        const typographic = (ascender - descender + lineGap) * scale;
        return typographic * m;
    }

    /**
     * Compute the font ascent for a given font size.
     *
     * @param {number} fontSize
     * @returns {number} - Ascent in points (positive).
     */
    function fontAscent(fontSize) {
        return (ascender / unitsPerEm) * fontSize;
    }

    /**
     * Compute the font descent for a given font size.
     *
     * @param {number} fontSize
     * @returns {number} - Descent in points (positive value).
     */
    function fontDescent(fontSize) {
        return (Math.abs(descender) / unitsPerEm) * fontSize;
    }

    return {
        measureText,
        lineHeight,
        ascent: fontAscent,
        descent: fontDescent
    };
}

/**
 * Word-wrap a text string to fit within a given width.
 * Splits on whitespace.
 * If a single word exceeds the available width, it is placed on its own line (no mid-word break for now).
 *
 * @param {string} text - The text to wrap.
 * @param {number} maxWidth - Available width in points.
 * @param {import('./types.js').FontMetrics} metrics - Font metrics instance.
 * @param {number} fontSize - Font size in points.
 * @param {number} [letterSpacing=0] - Letter spacing in points.
 * @returns {string[]} - Array of lines.
 */
export function wrapText(text, maxWidth, metrics, fontSize, letterSpacing) {
    if (!text) return [''];

    const ls = letterSpacing || 0;
    const words = text.split(/\s+/);
    const spaceWidth = metrics.measureText(' ', fontSize, 0);
    const lines = [];
    let currentLine = '';
    let currentWidth = 0;

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        if (!word) continue;

        const wordWidth = metrics.measureText(word, fontSize, ls);

        if (currentLine === '') {
            // First word on line - always place it.
            currentLine = word;
            currentWidth = wordWidth;
        } else {
            const testWidth = currentWidth + spaceWidth + wordWidth;
            if (testWidth <= maxWidth) {
                currentLine += ' ' + word;
                currentWidth = testWidth;
            } else {
                // Wrap to next line.
                lines.push(currentLine);
                currentLine = word;
                currentWidth = wordWidth;
            }
        }
    }

    if (currentLine !== '') {
        lines.push(currentLine);
    }

    return lines.length > 0 ? lines : [''];
}
