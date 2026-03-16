/**
 * Core type definitions for the Document Renderer.
 * All document model nodes, draw commands, styles, and shared types.
 * Nodes are plain objects with a `type` discriminant (no classes, no prototypes, no hidden state).
 * Fully serializable.
 *
 * @module core/types
 */

/** A4 dimensions in points (1 pt = 1/72 inch). */
export const PAGE_A4 = Object.freeze({ width: 595.28, height: 841.89 });

/** US Letter dimensions in points. */
export const PAGE_LETTER = Object.freeze({ width: 612, height: 792 });

/** Named page size presets. */
export const PAGE_SIZES = Object.freeze({
    A4: PAGE_A4,
    letter: PAGE_LETTER
});

/**
 * Resolve a Padding value into explicit top/right/bottom/left.
 *
 * @param {number | { vertical?: number; horizontal?: number } | { top?: number; right?: number; bottom?: number; left?: number }} [padding] - The padding specification.
 * @returns {{ top: number; right: number; bottom: number; left: number }}
 */
export function resolvePadding(padding) {
    if (padding == null) return { top: 0, right: 0, bottom: 0, left: 0 };

    if (typeof padding === 'number') {
        return { top: padding, right: padding, bottom: padding, left: padding };
    }

    if ('vertical' in padding || 'horizontal' in padding) {
        const v = padding.vertical || 0;
        const h = padding.horizontal || 0;
        return { top: v, right: h, bottom: v, left: h };
    }

    return {
        top: padding.top || 0,
        right: padding.right || 0,
        bottom: padding.bottom || 0,
        left: padding.left || 0
    };
}

/**
 * Resolve a page size specification into width and height in points.
 *
 * @param {'A4' | 'letter' | { width: number; height: number }} [size]
 * @returns {{ width: number; height: number }}
 */
export function resolvePageSize(size) {
    if (!size) return { ...PAGE_A4 };
    if (typeof size === 'string') {
        const preset = PAGE_SIZES[size];
        if (!preset) throw new Error(`Unknown page size: "${size}"`);
        return { ...preset };
    }
    if (typeof size.width === 'number' && typeof size.height === 'number') {
        return { width: size.width, height: size.height };
    }
    throw new Error('Invalid page size specification.');
}

/**
 * Apply textTransform to a string.
 *
 * @param {string} text
 * @param {'uppercase' | 'lowercase' | 'none'} [transform]
 * @returns {string}
 */
export function applyTextTransform(text, transform) {
    if (!transform || transform === 'none') return text;
    if (transform === 'uppercase') return text.toUpperCase();
    if (transform === 'lowercase') return text.toLowerCase();
    return text;
}

/**
 * Parse a hex color string to RGB values (0-1 range for PDF, 0-255 for canvas).
 *
 * @param {string} hex - Color string like '#ff0000' or '#f00'.
 * @returns {{ r: number; g: number; b: number }} - Values in 0-255.
 */
export function parseHexColor(hex) {
    const h = hex.replace('#', '');
    let r, g, b;

    if (h.length === 3) {
        r = parseInt(h[0] + h[0], 16);
        g = parseInt(h[1] + h[1], 16);
        b = parseInt(h[2] + h[2], 16);
    } else if (h.length === 6) {
        r = parseInt(h.substring(0, 2), 16);
        g = parseInt(h.substring(2, 4), 16);
        b = parseInt(h.substring(4, 6), 16);
    } else {
        return { r: 0, g: 0, b: 0 };
    }

    return { r, g, b };
}
