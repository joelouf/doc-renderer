/**
 * Declarative document model builders - TypeScript Declarations.
 *
 * @module core/document
 * @version 1.0.0
 */
import type {
    TextNode,
    TextStyle,
    StackNode,
    RowNode,
    RowChild,
    GridNode,
    TableNode,
    ColumnDef,
    TableRowData,
    CellContent,
    CellStyle,
    BoxNode,
    BoxStyle,
    DividerNode,
    SpacerNode,
    FragmentNode,
    AbsolutePosition,
    AbsoluteNode,
    PageNode,
    DocumentDef,
    DocumentNode,
    FontMap,
    Padding
} from './types.js';

export declare function text(content: string, style?: TextStyle): TextNode;

export declare function stack(
    children: (DocumentNode | null | undefined)[],
    style?: { gap?: number }
): StackNode;

export declare function row(
    children: (RowChild | null | undefined)[],
    style?: { gap?: number; align?: 'top' | 'center' | 'bottom' }
): RowNode;

export declare function grid(
    children: (DocumentNode | null | undefined)[],
    style?: {
        columns?: number;
        gap?: number;
        columnGap?: number;
        rowGap?: number;
    }
): GridNode;

export declare function table(config: {
    columns: ColumnDef[];
    header?: TableRowData;
    rows: TableRowData[];
    totalRows?: TableRowData[];
    style?: {
        headerStyle?: CellStyle;
        rowStyle?: CellStyle;
        totalStyle?: CellStyle;
    };
}): TableNode;

export declare function box(
    style: BoxStyle,
    children: (DocumentNode | null | undefined)[]
): BoxNode;

export declare function divider(style?: {
    color?: string;
    thickness?: number;
    marginTop?: number;
    marginBottom?: number;
}): DividerNode;

export declare function spacer(height: number): SpacerNode;

export declare function fragment(
    children: (DocumentNode | null | undefined)[]
): FragmentNode;

export declare function absolute(
    position: AbsolutePosition,
    child: DocumentNode
): AbsoluteNode;

export declare function page(
    style:
        | {
              size?: 'A4' | 'letter' | { width: number; height: number };
              margins?: Padding;
          }
        | undefined,
    children: (DocumentNode | null | undefined)[],
    footer?: DocumentNode
): PageNode;

export declare function createDocument(config: {
    fonts: FontMap;
    pages: PageNode[];
}): DocumentDef;

export declare function col(
    node: DocumentNode,
    sizing: { width?: number; flex?: number; percent?: number }
): RowChild;

export declare function flexCol(node: DocumentNode, flex?: number): RowChild;
export declare function fixedCol(node: DocumentNode, width: number): RowChild;
export declare function pctCol(node: DocumentNode, percent: number): RowChild;

export declare function tableRow(
    cells: Record<string, string | CellContent>
): TableRowData;
