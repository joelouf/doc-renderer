/**
 * Layout engine.
 * Transforms a declarative document model into positioned draw commands.
 * Single-pass, top-to-bottom, deterministic.
 *
 * Input: DocumentDef & Record<string, FontMetrics>
 * Output: DocumentLayout (PageLayout[])
 *
 * @module core/layout
 */

import {
    resolvePadding,
    resolvePageSize,
    applyTextTransform
} from './types.js';
import { wrapText } from './measure.js';

const DEFAULT_TEXT = {
    font: 'regular',
    size: 10,
    color: '#000000',
    align: 'left',
    letterSpacing: 0,
    textTransform: 'none',
    italic: false,
    lineHeight: 1.3
};

const DEFAULT_DIVIDER = {
    color: '#e0e0e0',
    thickness: 1,
    marginTop: 14,
    marginBottom: 14
};

/**
 * Resolve column/child widths given a parent width, gap, and sizing specs.
 * Each item can have `width` (fixed), `percent`, or `flex`.
 * If none are specified, the item gets flex: 1 by default.
 *
 * @param {{ width?: number; percent?: number; flex?: number }[]} items
 * @param {number} parentWidth - Available width in points.
 * @param {number} gap - Gap between items in points.
 * @returns {number[]} - Resolved widths for each item.
 */
function resolveWidths(items, parentWidth, gap) {
    const totalGap = Math.max(0, items.length - 1) * gap;
    const available = parentWidth - totalGap;

    const widths = new Array(items.length).fill(0);
    let fixedSum = 0;
    let flexSum = 0;

    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.width != null) {
            widths[i] = item.width;
            fixedSum += item.width;
        } else if (item.percent != null) {
            const w = (item.percent / 100) * available;
            widths[i] = w;
            fixedSum += w;
        } else {
            flexSum += item.flex ?? 1;
        }
    }

    // Distribute remaining space to flex items.
    const remaining = Math.max(0, available - fixedSum);
    if (flexSum > 0) {
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.width == null && item.percent == null) {
                widths[i] = (remaining * (item.flex ?? 1)) / flexSum;
            }
        }
    }

    return widths;
}

/**
 * Layout context passed through recursive layout calls.
 *
 * @typedef {Object} LayoutCtx
 * @property {import('./types.js').DrawCommand[]} commands - Accumulator for draw commands.
 * @property {Record<string, import('./types.js').FontMetrics>} metrics - Font metrics map.
 * @property {{ width: number, height: number }} page - Page dimensions.
 */

/**
 * Layout a text node.
 *
 * @param {import('./types.js').TextNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutText(node, x, y, maxWidth, ctx) {
    const s = { ...DEFAULT_TEXT, ...node.style };
    const m = ctx.metrics[s.font] || ctx.metrics.regular;
    if (!m) return 0;

    const content = applyTextTransform(node.content, s.textTransform);
    if (!content) return 0;

    const lh = m.lineHeight(s.size, s.lineHeight);
    const lines = wrapText(content, maxWidth, m, s.size, s.letterSpacing);

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        let lineX = x;

        if (s.align === 'right') {
            const w = m.measureText(line, s.size, s.letterSpacing);
            lineX = x + maxWidth - w;
        } else if (s.align === 'center') {
            const w = m.measureText(line, s.size, s.letterSpacing);
            lineX = x + (maxWidth - w) / 2;
        }

        ctx.commands.push({
            type: 'text',
            x: lineX,
            y: y + i * lh,
            content: line,
            style: {
                font: s.font,
                size: s.size,
                color: s.color,
                letterSpacing: s.letterSpacing
            }
        });
    }

    return lines.length * lh;
}

/**
 * Layout a stack node (vertical layout).
 *
 * @param {import('./types.js').StackNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutStack(node, x, y, maxWidth, ctx) {
    const gap = node.style?.gap ?? 0;
    let cursorY = y;

    for (let i = 0; i < node.children.length; i++) {
        if (i > 0) cursorY += gap;
        const h = layoutNode(node.children[i], x, cursorY, maxWidth, ctx);
        cursorY += h;
    }

    return cursorY - y;
}

/**
 * Layout a row node (horizontal layout).
 *
 * @param {import('./types.js').RowNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutRow(node, x, y, maxWidth, ctx) {
    const gap = node.style?.gap ?? 0;
    const childSpecs = node.children.map((c) => ({
        width: c.width,
        percent: c.percent,
        flex: c.flex
    }));
    const widths = resolveWidths(childSpecs, maxWidth, gap);

    let maxHeight = 0;
    let cursorX = x;

    // First pass: compute heights.
    const heights = [];
    for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i].node;
        // Layout into a temporary command list to measure height.
        const tempCtx = { commands: [], metrics: ctx.metrics, page: ctx.page };
        const h = layoutNode(child, cursorX, y, widths[i], tempCtx);
        heights.push({
            h,
            commands: tempCtx.commands,
            x: cursorX,
            w: widths[i]
        });
        maxHeight = Math.max(maxHeight, h);
        cursorX += widths[i] + gap;
    }

    // Second pass: apply vertical alignment and commit commands.
    const align = node.style?.align ?? 'top';
    for (let i = 0; i < heights.length; i++) {
        const { h, commands, x: childX, w } = heights[i];
        let offsetY = 0;
        if (align === 'center') offsetY = (maxHeight - h) / 2;
        else if (align === 'bottom') offsetY = maxHeight - h;

        if (offsetY === 0) {
            // No adjustment needed — push commands directly.
            for (const cmd of commands) ctx.commands.push(cmd);
        } else {
            // Shift y coordinates.
            for (const cmd of commands) {
                const shifted = shiftCommandY(cmd, offsetY);
                ctx.commands.push(shifted);
            }
        }
    }

    return maxHeight;
}

/**
 * Layout a grid node (wrapped horizontal layout).
 *
 * @param {import('./types.js').GridNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutGrid(node, x, y, maxWidth, ctx) {
    const columns = node.style?.columns ?? 2;
    const colGap = node.style?.columnGap ?? node.style?.gap ?? 8;
    const rowGapVal = node.style?.rowGap ?? node.style?.gap ?? 8;

    const totalColGap = Math.max(0, columns - 1) * colGap;
    const itemWidth = (maxWidth - totalColGap) / columns;

    let cursorY = y;
    let rowMaxHeight = 0;

    for (let i = 0; i < node.children.length; i++) {
        const colIndex = i % columns;
        const itemX = x + colIndex * (itemWidth + colGap);

        if (colIndex === 0 && i > 0) {
            // Start new row.
            cursorY += rowMaxHeight + rowGapVal;
            rowMaxHeight = 0;
        }

        const h = layoutNode(node.children[i], itemX, cursorY, itemWidth, ctx);
        rowMaxHeight = Math.max(rowMaxHeight, h);
    }

    return cursorY - y + rowMaxHeight;
}

/**
 * Layout a table node.
 *
 * @param {import('./types.js').TableNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutTable(node, x, y, maxWidth, ctx) {
    const { columns, header, rows, totalRows, style } = node;

    // Resolve column widths.
    const colWidths = resolveWidths(
        columns.map((c) => ({
            width: c.width,
            percent: c.percent,
            flex: c.flex
        })),
        maxWidth,
        0
    );

    let cursorY = y;

    // Layout helper for a single table row.
    function layoutTableRow(rowData, cellStyle, rowIndex) {
        const cs = cellStyle || {};
        const padding = resolvePadding(
            cs.padding ?? { vertical: 5, horizontal: 8 }
        );
        const font = cs.font || DEFAULT_TEXT.font;
        const size = cs.size || DEFAULT_TEXT.size;
        const color = cs.color || DEFAULT_TEXT.color;
        const ls = cs.letterSpacing ?? 0;
        const transform = cs.textTransform || 'none';
        const m = ctx.metrics[font] || ctx.metrics.regular;
        const lh = m
            ? m.lineHeight(size, DEFAULT_TEXT.lineHeight)
            : size * DEFAULT_TEXT.lineHeight;

        // Measure row height (single line per cell for now).
        let rowHeight = lh + padding.top + padding.bottom;

        // Draw background if specified.
        if (cs.bg) {
            ctx.commands.push({
                type: 'rect',
                x,
                y: cursorY,
                w: maxWidth,
                h: rowHeight,
                style: { fill: cs.bg, borderRadius: cs.borderRadius }
            });
        }

        // Draw cells.
        let cellX = x;
        for (let c = 0; c < columns.length; c++) {
            const col = columns[c];
            const key = col.key;
            const raw = rowData.cells[key];
            let cellText = '';
            let cellTextStyle = {};

            if (raw == null) {
                cellText = '';
            } else if (typeof raw === 'string') {
                cellText = raw;
            } else {
                cellText = raw.text || '';
                cellTextStyle = raw.style || {};
            }

            cellText = applyTextTransform(
                cellText,
                cellTextStyle.textTransform || transform
            );

            const cellFont = cellTextStyle.font || font;
            const cellSize = cellTextStyle.size || size;
            const cellColor = cellTextStyle.color || color;
            const cellLs = cellTextStyle.letterSpacing ?? ls;
            const cellAlign = col.align || 'left';

            const textX = cellX + padding.left;
            const textY = cursorY + padding.top;
            const cellContentWidth =
                colWidths[c] - padding.left - padding.right;

            const cellM = ctx.metrics[cellFont] || ctx.metrics.regular;
            let drawX = textX;

            if (cellAlign === 'right' && cellM) {
                const w = cellM.measureText(cellText, cellSize, cellLs);
                drawX = textX + cellContentWidth - w;
            } else if (cellAlign === 'center' && cellM) {
                const w = cellM.measureText(cellText, cellSize, cellLs);
                drawX = textX + (cellContentWidth - w) / 2;
            }

            if (cellText) {
                ctx.commands.push({
                    type: 'text',
                    x: drawX,
                    y: textY,
                    content: cellText,
                    style: {
                        font: cellFont,
                        size: cellSize,
                        color: cellColor,
                        letterSpacing: cellLs
                    }
                });
            }

            cellX += colWidths[c];
        }

        // Draw bottom border if specified.
        if (cs.borderBottom) {
            ctx.commands.push({
                type: 'line',
                x1: x,
                y1: cursorY + rowHeight,
                x2: x + maxWidth,
                y2: cursorY + rowHeight,
                style: {
                    color: cs.borderBottom.color,
                    thickness: cs.borderBottom.width
                }
            });
        }

        cursorY += rowHeight;
    }

    // Header.
    if (header) {
        layoutTableRow(header, style?.headerStyle, -1);
    }

    // Body rows.
    for (let i = 0; i < rows.length; i++) {
        layoutTableRow(rows[i], style?.rowStyle, i);
    }

    // Total rows.
    if (totalRows) {
        for (let i = 0; i < totalRows.length; i++) {
            // Small gap between total rows.
            if (i > 0) cursorY += 1;
            layoutTableRow(totalRows[i], style?.totalStyle, i);
        }
    }

    return cursorY - y;
}

/**
 * Layout a box node (container with background/padding/borders).
 *
 * @param {import('./types.js').BoxNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutBox(node, x, y, maxWidth, ctx) {
    const s = node.style || {};
    const pad = resolvePadding(s.padding);
    const mt = s.marginTop || 0;
    const mb = s.marginBottom || 0;

    const innerWidth = maxWidth - pad.left - pad.right;
    const innerX = x + pad.left;
    const innerY = y + mt + pad.top;

    // Layout children to determine content height.
    const tempCtx = { commands: [], metrics: ctx.metrics, page: ctx.page };
    let contentHeight = 0;

    for (let i = 0; i < node.children.length; i++) {
        const h = layoutNode(
            node.children[i],
            innerX,
            innerY + contentHeight,
            innerWidth,
            tempCtx
        );
        contentHeight += h;
    }

    const totalHeight = pad.top + contentHeight + pad.bottom;

    // Draw background rect.
    if (s.bg || s.border) {
        ctx.commands.push({
            type: 'rect',
            x,
            y: y + mt,
            w: maxWidth,
            h: totalHeight,
            style: {
                fill: s.bg,
                stroke: s.border?.color,
                strokeWidth: s.border?.width,
                borderRadius: s.borderRadius
            }
        });
    }

    // Draw bottom border.
    if (s.borderBottom) {
        ctx.commands.push({
            type: 'line',
            x1: x,
            y1: y + mt + totalHeight,
            x2: x + maxWidth,
            y2: y + mt + totalHeight,
            style: {
                color: s.borderBottom.color,
                thickness: s.borderBottom.width
            }
        });
    }

    // Commit child commands.
    for (const cmd of tempCtx.commands) ctx.commands.push(cmd);

    return mt + totalHeight + mb;
}

/**
 * Layout a divider node.
 *
 * @param {import('./types.js').DividerNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutDivider(node, x, y, maxWidth, ctx) {
    const s = { ...DEFAULT_DIVIDER, ...node.style };
    const lineY = y + s.marginTop;

    ctx.commands.push({
        type: 'line',
        x1: x,
        y1: lineY,
        x2: x + maxWidth,
        y2: lineY,
        style: { color: s.color, thickness: s.thickness }
    });

    return s.marginTop + s.thickness + s.marginBottom;
}

/**
 * Layout a spacer node.
 *
 * @param {import('./types.js').SpacerNode} node
 * @returns {number} - Height consumed.
 */
function layoutSpacer(node) {
    return node.height;
}

/**
 * Layout a fragment node (transparent grouping).
 *
 * @param {import('./types.js').FragmentNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed.
 */
function layoutFragment(node, x, y, maxWidth, ctx) {
    let totalHeight = 0;
    for (let i = 0; i < node.children.length; i++) {
        const h = layoutNode(
            node.children[i],
            x,
            y + totalHeight,
            maxWidth,
            ctx
        );
        totalHeight += h;
    }
    return totalHeight;
}

/**
 * Throw unless exactly one of a position's two axis fields is set (e.g., "x" and "right").
 * Both present or both absent is ambiguous.
 * Silently preferring one over the other would misplace print-exact content with no signal to the caller.
 *
 * @param {import('./types.js').AbsolutePosition} position
 * @param {'x' | 'y'} primary
 * @param {'right' | 'bottom'} fallback
 * @returns {void}
 */
function assertExactlyOne(position, primary, fallback) {
    const hasPrimary = position[primary] !== undefined;
    const hasFallback = position[fallback] !== undefined;
    if (hasPrimary && hasFallback) {
        throw new Error(
            `absolute() position must set only one of "${primary}" or "${fallback}", not both. Remove one.`
        );
    }
    if (!hasPrimary && !hasFallback) {
        throw new Error(
            `absolute() position must set one of "${primary}" or "${fallback}". Add one.`
        );
    }
}

/**
 * Validate an absolute position before it is used to place a node.
 * Exactly one of x/right, exactly one of y/bottom, and a finite width.
 *
 * @param {import('./types.js').AbsolutePosition} position
 * @returns {void}
 */
function assertAbsolutePosition(position) {
    assertExactlyOne(position, 'x', 'right');
    assertExactlyOne(position, 'y', 'bottom');
    if (!Number.isFinite(position.width)) {
        throw new Error(
            `absolute() position.width must be a finite number, got ${JSON.stringify(position.width)}. Set position.width to the box's width in points.`
        );
    }
}

/**
 * Layout an absolutely positioned node.
 * Measure the child in a throwaway ctx, resolve page coordinates, lay out again into the real ctx.
 * Returns 0 so flow never advances.
 *
 * @param {import('./types.js').AbsoluteNode} node
 * @param {LayoutCtx} ctx
 * @returns {number}
 */
function layoutAbsolute(node, ctx) {
    const { position } = node;
    assertAbsolutePosition(position);
    const measureCtx = { commands: [], metrics: ctx.metrics, page: ctx.page };
    const height = layoutNode(node.child, 0, 0, position.width, measureCtx);
    const x =
        position.x !== undefined
            ? position.x
            : ctx.page.width - position.right - position.width;
    const y =
        position.y !== undefined
            ? position.y
            : ctx.page.height - position.bottom - height;
    layoutNode(node.child, x, y, position.width, ctx);
    return 0;
}

/**
 * Layout a single document node (dispatch by type).
 *
 * @param {import('./types.js').DocumentNode} node
 * @param {number} x
 * @param {number} y
 * @param {number} maxWidth
 * @param {LayoutCtx} ctx
 * @returns {number} - Height consumed by this node.
 */
function layoutNode(node, x, y, maxWidth, ctx) {
    switch (node.type) {
        case 'text':
            return layoutText(node, x, y, maxWidth, ctx);
        case 'stack':
            return layoutStack(node, x, y, maxWidth, ctx);
        case 'row':
            return layoutRow(node, x, y, maxWidth, ctx);
        case 'grid':
            return layoutGrid(node, x, y, maxWidth, ctx);
        case 'table':
            return layoutTable(node, x, y, maxWidth, ctx);
        case 'box':
            return layoutBox(node, x, y, maxWidth, ctx);
        case 'divider':
            return layoutDivider(node, x, y, maxWidth, ctx);
        case 'spacer':
            return layoutSpacer(node);
        case 'fragment':
            return layoutFragment(node, x, y, maxWidth, ctx);
        case 'absolute':
            return layoutAbsolute(node, ctx);
        default:
            return 0;
    }
}

/**
 * Shift a draw command's y-coordinate(s) by a delta.
 *
 * @param {import('./types.js').DrawCommand} cmd
 * @param {number} dy
 * @returns {import('./types.js').DrawCommand}
 */
function shiftCommandY(cmd, dy) {
    switch (cmd.type) {
        case 'text':
            return { ...cmd, y: cmd.y + dy };
        case 'rect':
            return { ...cmd, y: cmd.y + dy };
        case 'line':
            return { ...cmd, y1: cmd.y1 + dy, y2: cmd.y2 + dy };
        default:
            return cmd;
    }
}

/**
 * Compute the full document layout.
 * Takes a document definition and font metrics.
 * Returns positioned draw commands for every page.
 *
 * @param {import('./types.js').DocumentDef} doc - The document definition.
 * @param {Record<string, import('./types.js').FontMetrics>} metrics - Font metrics keyed by font name.
 * @returns {import('./types.js').DocumentLayout}
 */
export function computeLayout(doc, metrics) {
    const layout = [];

    for (const pageNode of doc.pages) {
        const size = resolvePageSize(pageNode.style?.size);
        const margins = resolvePadding(pageNode.style?.margins ?? 40);

        const contentX = margins.left;
        const contentY = margins.top;
        const contentWidth = size.width - margins.left - margins.right;
        const contentHeight = size.height - margins.top - margins.bottom;

        const ctx = {
            commands: [],
            metrics,
            page: { width: size.width, height: size.height }
        };

        // Layout main content.
        let cursorY = contentY;
        for (const child of pageNode.children) {
            const h = layoutNode(child, contentX, cursorY, contentWidth, ctx);
            cursorY += h;
        }

        // Layout footer at absolute bottom.
        if (pageNode.footer) {
            // Measure footer height first.
            const footerMeasureCtx = {
                commands: [],
                metrics,
                page: { width: size.width, height: size.height }
            };
            const footerHeight = layoutNode(
                pageNode.footer,
                contentX,
                0,
                contentWidth,
                footerMeasureCtx
            );

            // Position footer at bottom of content area.
            const footerY = size.height - margins.bottom - footerHeight;
            layoutNode(pageNode.footer, contentX, footerY, contentWidth, ctx);
        }

        layout.push({
            width: size.width,
            height: size.height,
            commands: ctx.commands
        });
    }

    return layout;
}
