/**
 * Layout engine — TypeScript Declarations.
 *
 * @module core/layout
 * @version 1.0.0
 */

import type { DocumentDef, DocumentLayout, FontMetrics } from './types.js';

/**
 * Compute the full document layout.
 *
 * @param doc - The document definition.
 * @param metrics - Font metrics keyed by font name (e.g., { regular: ..., bold: ... }).
 * @returns - Positioned draw commands for every page.
 */
export declare function computeLayout(
    doc: DocumentDef,
    metrics: Record<string, FontMetrics>
): DocumentLayout;
