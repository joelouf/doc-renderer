/**
 * Canvas renderer (browser) — TypeScript Declarations.
 *
 * @module render/canvas
 * @version 1.0.0
 */

import type { DocumentLayout, PageLayout } from '../core/types.js';

export interface FontFaceConfig {
    /** Font key matching draw command font names (e.g., 'regular', 'bold'). */
    name: string;
    /** URL to the .ttf font file. */
    url: string;
    /** CSS font-weight. Default: 'normal'. */
    weight?: string;
    /** CSS font-style. Default: 'normal'. */
    style?: string;
}

export interface CanvasRenderOptions {
    /** DPI multiplier. 2 = Retina-quality (~192dpi). */
    /** Default: 2. */
    scale?: number;
    /** Font face configurations. */
    fonts: FontFaceConfig[];
}

/**
 * Render a complete document layout to PNG Blobs.
 *
 * @param layout - Pre-computed document layout from `computeLayout()`.
 * @param options - Rendering options including font configurations.
 * @returns - Array of PNG Blobs (one per page).
 */
export declare function renderToBlobs(
    layout: DocumentLayout,
    options: CanvasRenderOptions
): Promise<Blob[]>;

/**
 * Render a single page layout to a PNG Blob.
 * Assumes fonts are already loaded.
 *
 * @param pageLayout - Single page layout.
 * @param scale - DPI multiplier. Default: 2.
 * @returns - PNG Blob.
 */
export declare function renderPageToBlob(
    pageLayout: PageLayout,
    scale?: number
): Promise<Blob>;

/**
 * Pre-load fonts without rendering.
 * Call once at app startup to avoid font-loading delay on first render.
 *
 * @param fonts - Font face configurations.
 */
export declare function preloadFonts(fonts: FontFaceConfig[]): Promise<void>;
