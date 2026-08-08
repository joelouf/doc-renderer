/**
 * @joelouf/doc-renderer
 *
 * A zero-dependency document layout engine with dual rendering backends.
 * Define documents once with a declarative model, compute layout once, and render to both Canvas (browser preview) and PDF (file generation) from the same computed draw commands.
 *
 * @module @joelouf/doc-renderer
 */

// Document model builders.
export {
    text,
    stack,
    row,
    grid,
    table,
    box,
    divider,
    spacer,
    fragment,
    absolute,
    page,
    createDocument,
    col,
    flexCol,
    fixedCol,
    pctCol,
    tableRow
} from './core/document.js';

// Font parsing.
export { parseFont } from './core/font-parser.js';

// Measurement.
export { createMetrics, wrapText } from './core/measure.js';

// Layout engine.
export { computeLayout } from './core/layout.js';

// Types and utilities.
export {
    PAGE_A4,
    PAGE_LETTER,
    PAGE_SIZES,
    resolvePadding,
    resolvePageSize,
    applyTextTransform,
    parseHexColor
} from './core/types.js';
