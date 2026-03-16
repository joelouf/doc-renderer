/**
 * TrueType font binary parser — TypeScript Declarations.
 *
 * @module core/font-parser
 * @version 1.0.0
 */

import type { ParsedFont } from './types.js';

/**
 * Parse a TrueType font binary.
 *
 * @param input - Raw TTF file bytes.
 * @returns - Parsed font with metrics, cmap lookup, and raw bytes for embedding.
 */
export declare function parseFont(input: ArrayBuffer | Uint8Array): ParsedFont;
