/**
 * Text measurement - TypeScript Declarations.
 *
 * @module core/measure
 * @version 1.0.0
 */

import type { ParsedFont, FontMetrics } from './types.js';

/**
 * Create a FontMetrics interface from a parsed font.
 */
export declare function createMetrics(font: ParsedFont): FontMetrics;

/**
 * Word-wrap a text string to fit within a given width.
 *
 * @returns Array of lines.
 */
export declare function wrapText(
    text: string,
    maxWidth: number,
    metrics: FontMetrics,
    fontSize: number,
    letterSpacing?: number
): string[];
