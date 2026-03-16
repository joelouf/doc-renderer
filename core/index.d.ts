/**
 * Core module - TypeScript Declarations.
 *
 * @module core
 * @version 1.0.0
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

export type {
    Padding,
    ResolvedPadding,
    TextStyle,
    BoxStyle,
    CellStyle,
    TextNode,
    StackNode,
    RowChild,
    RowNode,
    GridNode,
    ColumnDef,
    CellContent,
    TableRowData,
    TableNode,
    BoxNode,
    DividerNode,
    SpacerNode,
    FragmentNode,
    DocumentNode,
    PageNode,
    FontSource,
    FontMap,
    DocumentDef,
    ParsedFont,
    FontMetrics,
    TextCommand,
    RectCommand,
    LineCommand,
    DrawCommand,
    PageLayout,
    DocumentLayout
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
