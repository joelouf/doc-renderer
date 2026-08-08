import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createDocument,
    page,
    text,
    stack,
    absolute,
    computeLayout
} from '../index.js';

const stubMetric = {
    measureText: (content, size, letterSpacing = 0) =>
        content.length * (size * 0.5 + letterSpacing),
    lineHeight: (size, multiplier = 1.2) => size * multiplier,
    ascent: (size) => size * 0.8,
    descent: (size) => size * 0.2
};
const metrics = { regular: stubMetric };

function layoutOf(children) {
    const doc = createDocument({
        fonts: {},
        pages: [page({ size: 'letter', margins: 0 }, children)]
    });
    return computeLayout(doc, metrics);
}

test('absolute places its child at exact x/y page coordinates', () => {
    const flow = layoutOf([text('probe', { size: 10 })]);
    const flowCmd = flow[0].commands[0];

    const abs = layoutOf([
        absolute({ x: 100, y: 200, width: 300 }, text('probe', { size: 10 }))
    ]);
    const absCmd = abs[0].commands[0];

    assert.equal(absCmd.x, flowCmd.x + 100);
    assert.equal(absCmd.y, flowCmd.y + 200);
});

test('absolute consumes no flow height', () => {
    const withoutAbs = layoutOf([
        text('first', { size: 10 }),
        text('second', { size: 10 })
    ]);
    const withAbs = layoutOf([
        text('first', { size: 10 }),
        absolute({ x: 50, y: 700, width: 100 }, text('floating', { size: 10 })),
        text('second', { size: 10 })
    ]);
    const secondWithout = withoutAbs[0].commands[1];
    const secondWith = withAbs[0].commands.find(
        (cmd) => cmd.type === 'text' && cmd.content === 'second'
    );
    assert.equal(secondWith.y, secondWithout.y);
});

test('right anchors the box against the page right edge', () => {
    const layout = layoutOf([
        absolute({ right: 30, y: 100, width: 200 }, text('r', { size: 10 }))
    ]);
    const flow = layoutOf([text('r', { size: 10 })]);
    const expectedBoxX = 612 - 30 - 200;
    assert.equal(layout[0].commands[0].x, flow[0].commands[0].x + expectedBoxX);
});

test('bottom anchors using the measured child height', () => {
    const flowA = layoutOf([text('b', { size: 10 })]);
    const twoStacked = layoutOf([
        text('b', { size: 10 }),
        text('b', { size: 10 })
    ]);
    const flowHeight =
        twoStacked[0].commands[1].y - twoStacked[0].commands[0].y;
    const layout = layoutOf([
        absolute({ x: 0, bottom: 40, width: 200 }, text('b', { size: 10 }))
    ]);
    const expectedY = 792 - 40 - flowHeight;
    assert.equal(layout[0].commands[0].y, flowA[0].commands[0].y + expectedY);
});

test('absolute children can nest flow layout', () => {
    const layout = layoutOf([
        absolute(
            { x: 10, y: 20, width: 200 },
            stack([text('one', { size: 10 }), text('two', { size: 10 })])
        )
    ]);
    const [one, two] = layout[0].commands;
    assert.equal(one.content, 'one');
    assert.equal(two.content, 'two');
    assert.ok(two.y > one.y);
});

test('absolute throws when neither x nor right is set', () => {
    assert.throws(
        () =>
            layoutOf([
                absolute({ y: 10, width: 100 }, text('t', { size: 10 }))
            ]),
        /must set one of "x" or "right"/
    );
});

test('absolute throws when both x and right are set', () => {
    assert.throws(
        () =>
            layoutOf([
                absolute(
                    { x: 10, right: 10, y: 10, width: 100 },
                    text('t', { size: 10 })
                )
            ]),
        /must set only one of "x" or "right"/
    );
});

test('absolute throws when neither y nor bottom is set', () => {
    assert.throws(
        () =>
            layoutOf([
                absolute({ x: 10, width: 100 }, text('t', { size: 10 }))
            ]),
        /must set one of "y" or "bottom"/
    );
});

test('absolute throws when both y and bottom are set', () => {
    assert.throws(
        () =>
            layoutOf([
                absolute(
                    { x: 10, y: 10, bottom: 10, width: 100 },
                    text('t', { size: 10 })
                )
            ]),
        /must set only one of "y" or "bottom"/
    );
});

test('absolute throws when width is missing or not a finite number', () => {
    assert.throws(
        () => layoutOf([absolute({ x: 10, y: 10 }, text('t', { size: 10 }))]),
        /position\.width must be a finite number/
    );
    assert.throws(
        () =>
            layoutOf([
                absolute({ x: 10, y: 10, width: NaN }, text('t', { size: 10 }))
            ]),
        /position\.width must be a finite number/
    );
    assert.throws(
        () =>
            layoutOf([
                absolute(
                    { x: 10, y: 10, width: '100' },
                    text('t', { size: 10 })
                )
            ]),
        /position\.width must be a finite number/
    );
});

test('right and bottom together still resolve without throwing', () => {
    const flow = layoutOf([text('rb', { size: 10 })]);
    const twoStacked = layoutOf([
        text('rb', { size: 10 }),
        text('rb', { size: 10 })
    ]);
    const flowHeight =
        twoStacked[0].commands[1].y - twoStacked[0].commands[0].y;

    const layout = layoutOf([
        absolute(
            { right: 20, bottom: 30, width: 150 },
            text('rb', { size: 10 })
        )
    ]);

    const expectedX = 612 - 20 - 150;
    const expectedY = 792 - 30 - flowHeight;
    assert.equal(layout[0].commands[0].x, flow[0].commands[0].x + expectedX);
    assert.equal(layout[0].commands[0].y, flow[0].commands[0].y + expectedY);
});
