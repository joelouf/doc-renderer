/**
 * PDF renderer (server-side) - TypeScript Declarations.
 *
 * @module render/pdf
 * @version 1.0.0
 */

import type { DocumentLayout, ParsedFont } from '../core/types.js';

/**
 * Render a document layout to a PDF buffer.
 *
 * @param layout - Pre-computed document layout from `computeLayout()`.
 * @param fonts - Parsed fonts keyed by name (e.g., { regular: ..., bold: ... }).
 * @returns - Complete PDF file as a buffer (Node.js Buffer, which extends Uint8Array).
 */
export declare function renderToPdf(
    layout: DocumentLayout,
    fonts: Record<string, ParsedFont>
): Uint8Array;
