/**
 * @joelouf/doc-renderer - TypeScript Declarations.
 *
 * @version 1.0.0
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

// Re-export all types.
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
    AbsolutePosition,
    AbsoluteNode,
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
} from './core/types.js';
