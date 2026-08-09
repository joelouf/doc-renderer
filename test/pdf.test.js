import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, page, text, computeLayout } from '../index.js';
import { renderToPdf } from '../render/pdf.js';

const stubMetric = {
    measureText: (content, size, letterSpacing = 0) =>
        content.length * (size * 0.5 + letterSpacing),
    lineHeight: (size, multiplier = 1.2) => size * multiplier,
    ascent: (size) => size * 0.8,
    descent: (size) => size * 0.2
};
const metrics = { regular: stubMetric };

function layoutOfOneText() {
    const doc = createDocument({
        fonts: {},
        pages: [page({ size: 'letter', margins: 40 }, [text('probe', { size: 10 })])]
    });
    return computeLayout(doc, metrics);
}

function bytesOf(buffer) {
    return buffer.toString('latin1');
}

test('default render omits ViewerPreferences (byte-identical to pre-1.2.0 output)', () => {
    const layout = layoutOfOneText();
    const buffer = renderToPdf(layout, {});
    const bytes = bytesOf(buffer);

    assert.equal(bytes.includes('/ViewerPreferences'), false);
    assert.equal(bytes.includes('/PrintScaling /None'), false);
});

test('printScaling "none" opts in to ViewerPreferences PrintScaling None', () => {
    const layout = layoutOfOneText();
    const buffer = renderToPdf(layout, {}, { printScaling: 'none' });
    const bytes = bytesOf(buffer);

    assert.ok(bytes.includes('/ViewerPreferences'));
    assert.ok(bytes.includes('/PrintScaling /None'));
});

test('explicit printScaling "appDefault" also omits ViewerPreferences', () => {
    const layout = layoutOfOneText();
    const buffer = renderToPdf(layout, {}, { printScaling: 'appDefault' });
    const bytes = bytesOf(buffer);

    assert.equal(bytes.includes('/ViewerPreferences'), false);
    assert.equal(bytes.includes('/PrintScaling /None'), false);
});

test('output is a well-formed PDF file regardless of printScaling', () => {
    const layout = layoutOfOneText();
    const defaultBytes = bytesOf(renderToPdf(layout, {}));
    const noneBytes = bytesOf(renderToPdf(layout, {}, { printScaling: 'none' }));
    const appDefaultBytes = bytesOf(
        renderToPdf(layout, {}, { printScaling: 'appDefault' })
    );

    for (const bytes of [defaultBytes, noneBytes, appDefaultBytes]) {
        assert.equal(bytes.slice(0, 8), '%PDF-1.4');
        assert.ok(bytes.trimEnd().endsWith('%%EOF'));
    }
});
