/**
 * Core module - document model, font parsing, measurement, and layout.
 *
 * @module core
 */
// Types and utilities.
export {
    PAGE_A4,
    PAGE_LETTER,
    PAGE_SIZES,
    resolvePadding,
    resolvePageSize,
    applyTextTransform,
    parseHexColor
} from './types.js';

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
} from './document.js';

// Font parsing.
export { parseFont } from './font-parser.js';

// Measurement.
export { createMetrics, wrapText } from './measure.js';

// Layout engine.
export { computeLayout } from './layout.js';
