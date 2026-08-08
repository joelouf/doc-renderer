/**
 * Core type definitions - TypeScript Declarations.
 *
 * @module core/types
 * @version 1.0.0
 */
export declare const PAGE_A4: Readonly<{ width: 595.28; height: 841.89 }>;
export declare const PAGE_LETTER: Readonly<{ width: 612; height: 792 }>;
export declare const PAGE_SIZES: Readonly<{
    A4: typeof PAGE_A4;
    letter: typeof PAGE_LETTER;
}>;

export type Padding =
    | number
    | { vertical?: number; horizontal?: number }
    | { top?: number; right?: number; bottom?: number; left?: number };

export interface ResolvedPadding {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

export interface TextStyle {
    font?: string;
    size?: number;
    color?: string;
    align?: 'left' | 'right' | 'center';
    letterSpacing?: number;
    textTransform?: 'uppercase' | 'lowercase' | 'none';
    italic?: boolean;
    lineHeight?: number;
}

export interface BoxStyle {
    bg?: string;
    padding?: Padding;
    borderRadius?: number;
    border?: { width: number; color: string };
    borderBottom?: { width: number; color: string };
    marginTop?: number;
    marginBottom?: number;
}

export interface CellStyle {
    font?: string;
    size?: number;
    color?: string;
    bg?: string;
    borderBottom?: { width: number; color: string };
    borderRadius?: number;
    padding?: Padding;
    letterSpacing?: number;
    textTransform?: 'uppercase' | 'lowercase' | 'none';
}

export interface TextNode {
    type: 'text';
    content: string;
    style?: TextStyle;
}

export interface StackNode {
    type: 'stack';
    children: DocumentNode[];
    style?: { gap?: number };
}

export interface RowChild {
    node: DocumentNode;
    width?: number;
    flex?: number;
    percent?: number;
}

export interface RowNode {
    type: 'row';
    children: RowChild[];
    style?: {
        gap?: number;
        align?: 'top' | 'center' | 'bottom';
    };
}

export interface GridNode {
    type: 'grid';
    children: DocumentNode[];
    style?: {
        columns?: number;
        gap?: number;
        columnGap?: number;
        rowGap?: number;
    };
}

export interface ColumnDef {
    key: string;
    width?: number;
    percent?: number;
    flex?: number;
    align?: 'left' | 'right' | 'center';
}

export type CellContent = string | { text: string; style?: TextStyle };

export interface TableRowData {
    cells: Record<string, CellContent>;
}

export interface TableNode {
    type: 'table';
    columns: ColumnDef[];
    header?: TableRowData;
    rows: TableRowData[];
    totalRows?: TableRowData[];
    style?: {
        headerStyle?: CellStyle;
        rowStyle?: CellStyle;
        totalStyle?: CellStyle;
    };
}

export interface BoxNode {
    type: 'box';
    children: DocumentNode[];
    style?: BoxStyle;
}

export interface DividerNode {
    type: 'divider';
    style?: {
        color?: string;
        thickness?: number;
        marginTop?: number;
        marginBottom?: number;
    };
}

export interface SpacerNode {
    type: 'spacer';
    height: number;
}

export interface FragmentNode {
    type: 'fragment';
    children: DocumentNode[];
}

export interface AbsolutePosition {
    x?: number;
    right?: number;
    y?: number;
    bottom?: number;
    width: number;
}

export interface AbsoluteNode {
    type: 'absolute';
    position: AbsolutePosition;
    child: DocumentNode;
}

export type DocumentNode =
    | TextNode
    | StackNode
    | RowNode
    | GridNode
    | TableNode
    | BoxNode
    | DividerNode
    | SpacerNode
    | FragmentNode
    | AbsoluteNode;

export interface PageNode {
    type: 'page';
    children: DocumentNode[];
    footer?: DocumentNode;
    style?: {
        size?: 'A4' | 'letter' | { width: number; height: number };
        margins?: Padding;
    };
}

export type FontSource = ArrayBuffer | Uint8Array | string;
export type FontMap = Record<string, FontSource>;

export interface DocumentDef {
    fonts: FontMap;
    pages: PageNode[];
}

export interface ParsedFont {
    name: string;
    family: string;
    unitsPerEm: number;
    ascender: number;
    descender: number;
    lineGap: number;
    glyphWidths: number[];
    numGlyphs: number;
    cmapLookup: (charCode: number) => number;
    rawBytes: Uint8Array;
    isItalic: boolean;
    isBold: boolean;
    italicAngle: number;
    bbox: [number, number, number, number];
    weightClass: number;
    flags: number;
}

export interface FontMetrics {
    measureText(text: string, fontSize: number, letterSpacing?: number): number;
    lineHeight(fontSize: number, multiplier?: number): number;
    ascent(fontSize: number): number;
    descent(fontSize: number): number;
}

export interface TextCommand {
    type: 'text';
    x: number;
    y: number;
    content: string;
    style: {
        font: string;
        size: number;
        color: string;
        letterSpacing: number;
    };
}

export interface RectCommand {
    type: 'rect';
    x: number;
    y: number;
    w: number;
    h: number;
    style: {
        fill?: string;
        stroke?: string;
        strokeWidth?: number;
        borderRadius?: number;
    };
}

export interface LineCommand {
    type: 'line';
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    style: {
        color: string;
        thickness: number;
    };
}

export type DrawCommand = TextCommand | RectCommand | LineCommand;

export interface PageLayout {
    width: number;
    height: number;
    commands: DrawCommand[];
}

export type DocumentLayout = PageLayout[];

export declare function resolvePadding(padding?: Padding): ResolvedPadding;
export declare function resolvePageSize(
    size?: 'A4' | 'letter' | { width: number; height: number }
): { width: number; height: number };
export declare function applyTextTransform(
    text: string,
    transform?: 'uppercase' | 'lowercase' | 'none'
): string;
export declare function parseHexColor(hex: string): {
    r: number;
    g: number;
    b: number;
};
