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
 * @param options - Rendering options. `printScaling` controls the PDF's `/ViewerPreferences /PrintScaling` entry: `'appDefault'` (the default) omits the entry, matching pre-1.2.0 output; `'none'` opts in, so compliant viewers' print dialogs open at 100% instead of fit-to-page.
 * @returns - Complete PDF file as a buffer (Node.js Buffer, which extends Uint8Array).
 */
export declare function renderToPdf(
    layout: DocumentLayout,
    fonts: Record<string, ParsedFont>,
    options?: { printScaling?: 'none' | 'appDefault' }
): Uint8Array;
