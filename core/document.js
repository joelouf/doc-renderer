/**
 * Declarative document model builders.
 * Each function returns a plain object node.
 * Null/undefined children are filtered out automatically, enabling clean conditional rendering:
 *   stack([
 *       text('Always shown'),
 *       showAddress ? text(address) : null,
 *   ])
 *
 * @module core/document
 */

/**
 * Filter out null/undefined values from an array.
 *
 * @param {Array} arr
 * @returns {Array}
 */
function compact(arr) {
    return arr.filter((item) => item != null);
}

/**
 * Create a text node.
 *
 * @param {string} content - The text content.
 * @param {import('./types.js').TextStyle} [style] - Text styling options.
 * @returns {import('./types.js').TextNode}
 */
export function text(content, style) {
    return { type: 'text', content, ...(style ? { style } : {}) };
}

/**
 * Create a vertical stack layout.
 *
 * @param {(import('./types.js').DocumentNode | null | undefined)[]} children
 * @param {{ gap?: number }} [style]
 * @returns {import('./types.js').StackNode}
 */
export function stack(children, style) {
    return {
        type: 'stack',
        children: compact(children),
        ...(style ? { style } : {})
    };
}

/**
 * Create a horizontal row layout.
 *
 * @param {(import('./types.js').RowChild | null | undefined)[]} children
 * @param {{ gap?: number; align?: 'top' | 'center' | 'bottom' }} [style]
 * @returns {import('./types.js').RowNode}
 */
export function row(children, style) {
    return {
        type: 'row',
        children: compact(children),
        ...(style ? { style } : {})
    };
}

/**
 * Create a wrapped grid layout.
 *
 * @param {(import('./types.js').DocumentNode | null | undefined)[]} children
 * @param {{ columns?: number; gap?: number; columnGap?: number; rowGap?: number }} [style]
 * @returns {import('./types.js').GridNode}
 */
export function grid(children, style) {
    return {
        type: 'grid',
        children: compact(children),
        ...(style ? { style } : {})
    };
}

/**
 * Create a table node.
 *
 * @param {object} config
 * @param {import('./types.js').ColumnDef[]} config.columns
 * @param {import('./types.js').TableRowData} [config.header]
 * @param {import('./types.js').TableRowData[]} config.rows
 * @param {import('./types.js').TableRowData[]} [config.totalRows]
 * @param {object} [config.style]
 * @returns {import('./types.js').TableNode}
 */
export function table(config) {
    return {
        type: 'table',
        columns: config.columns,
        rows: config.rows,
        ...(config.header ? { header: config.header } : {}),
        ...(config.totalRows ? { totalRows: config.totalRows } : {}),
        ...(config.style ? { style: config.style } : {})
    };
}

/**
 * Create a container box with optional background, padding, borders.
 *
 * @param {import('./types.js').BoxStyle} style - Box styling options.
 * @param {(import('./types.js').DocumentNode | null | undefined)[]} children
 * @returns {import('./types.js').BoxNode}
 */
export function box(style, children) {
    return { type: 'box', children: compact(children), style };
}

/**
 * Create a horizontal divider line.
 *
 * @param {{ color?: string; thickness?: number; marginTop?: number; marginBottom?: number }} [style]
 * @returns {import('./types.js').DividerNode}
 */
export function divider(style) {
    return { type: 'divider', ...(style ? { style } : {}) };
}

/**
 * Create a vertical spacer.
 *
 * @param {number} height - Height in points.
 * @returns {import('./types.js').SpacerNode}
 */
export function spacer(height) {
    return { type: 'spacer', height };
}

/**
 * Create a transparent grouping container (no layout effect).
 *
 * @param {(import('./types.js').DocumentNode | null | undefined)[]} children
 * @returns {import('./types.js').FragmentNode}
 */
export function fragment(children) {
    return { type: 'fragment', children: compact(children) };
}

/**
 * Create an absolutely positioned node.
 * The child is measured within `position.width`, then placed at page coordinates.
 * Provide exactly one of x/right and one of y/bottom.
 * Consumes no flow height.
 *
 * @param {import('./types.js').AbsolutePosition} position
 * @param {import('./types.js').DocumentNode} child
 * @returns {import('./types.js').AbsoluteNode}
 */
export function absolute(position, child) {
    return { type: 'absolute', position, child };
}

/**
 * Create a page node.
 *
 * @param {object} [style] - Page style (size, margins).
 * @param {(import('./types.js').DocumentNode | null | undefined)[]} children
 * @param {import('./types.js').DocumentNode} [footer] - Absolute-positioned footer.
 * @returns {import('./types.js').PageNode}
 */
export function page(style, children, footer) {
    return {
        type: 'page',
        children: compact(children),
        ...(style ? { style } : {}),
        ...(footer ? { footer } : {})
    };
}

/**
 * Create the root document definition.
 *
 * @param {object} config
 * @param {import('./types.js').FontMap} config.fonts
 * @param {import('./types.js').PageNode[]} config.pages
 * @returns {import('./types.js').DocumentDef}
 */
export function createDocument(config) {
    return { fonts: config.fonts, pages: config.pages };
}

/**
 * Create a row child with explicit sizing.
 *
 * @param {import('./types.js').DocumentNode} node
 * @param {{ width?: number; flex?: number; percent?: number }} sizing
 * @returns {import('./types.js').RowChild}
 */
export function col(node, sizing) {
    return { node, ...sizing };
}

/**
 * Create a flex-sized row child.
 *
 * @param {import('./types.js').DocumentNode} node
 * @param {number} [flex=1] - Flex grow factor.
 * @returns {import('./types.js').RowChild}
 */
export function flexCol(node, flex) {
    return { node, flex: flex ?? 1 };
}

/**
 * Create a fixed-width row child.
 *
 * @param {import('./types.js').DocumentNode} node
 * @param {number} width - Fixed width in points.
 * @returns {import('./types.js').RowChild}
 */
export function fixedCol(node, width) {
    return { node, width };
}

/**
 * Create a percentage-width row child.
 *
 * @param {import('./types.js').DocumentNode} node
 * @param {number} percent - Percentage of parent width (0–100).
 * @returns {import('./types.js').RowChild}
 */
export function pctCol(node, percent) {
    return { node, percent };
}

/**
 * Shorthand to create a table row from an object of cell values.
 *
 * @param {Record<string, string | import('./types.js').CellContent>} cells
 * @returns {import('./types.js').TableRowData}
 */
export function tableRow(cells) {
    return { cells };
}
