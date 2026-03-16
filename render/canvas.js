/**
 * Canvas renderer (browser).
 * Takes a DocumentLayout (pre-computed draw commands) and renders each page to an HTMLCanvasElement using the native Canvas API.
 * Produces PNG Blobs suitable for display in the package.
 * This renderer does NOT measure text.
 * All positions are pre-computed by the layout engine using server-side font metrics.
 * The canvas simply draws at the specified coordinates.
 *
 * @module render/canvas
 */

/**
 * @typedef {Object} FontFaceConfig
 * @property {string} name - Font key matching draw command font names (e.g., 'regular', 'bold').
 * @property {string} url - URL to the .ttf font file.
 * @property {string} [weight='normal'] - CSS font-weight.
 * @property {string} [style='normal'] - CSS font-style.
 */

/**
 * @typedef {Object} CanvasRenderOptions
 * @property {number} [scale=2] - DPI multiplier. 2 = Retina-quality (~192dpi).
 * @property {FontFaceConfig[]} fonts - Font face configurations.
 */

/**
 * Load fonts into the document via the FontFace API.
 *
 * @param {FontFaceConfig[]} fonts
 * @returns {Promise<void>}
 */
async function loadFonts(fonts) {
    const promises = [];

    for (const config of fonts) {
        // Check if already loaded.
        let alreadyLoaded = false;
        for (const face of document.fonts) {
            if (face.family === config.name) {
                alreadyLoaded = true;
                break;
            }
        }
        if (alreadyLoaded) continue;

        const face = new FontFace(config.name, `url(${config.url})`, {
            weight: config.weight || 'normal',
            style: config.style || 'normal'
        });
        promises.push(
            face.load().then((loaded) => {
                document.fonts.add(loaded);
            })
        );
    }

    await Promise.all(promises);
}

/**
 * Build a CSS font string for ctx.font.
 *
 * @param {string} font - Font family name.
 * @param {number} size - Font size in points.
 * @returns {string}
 */
function buildFontString(font, size) {
    // The font name registered via FontFace API is used directly as the family.
    return `${size}px "${font}"`;
}

/**
 * Draw a rounded rectangle path on a canvas context.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r - Corner radius.
 */
function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

/**
 * Draw text with letter spacing by rendering each character individually.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {number} letterSpacing
 */
function drawTextWithSpacing(ctx, text, x, y, letterSpacing) {
    let cursorX = x;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        ctx.fillText(char, cursorX, y);
        const charWidth = ctx.measureText(char).width;
        cursorX += charWidth + letterSpacing;
    }
}

/**
 * Render a single page's draw commands onto a canvas.
 *
 * @param {import('../core/types.js').PageLayout} pageLayout
 * @param {number} scale
 * @returns {HTMLCanvasElement}
 */
function renderPage(pageLayout, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(pageLayout.width * scale);
    canvas.height = Math.ceil(pageLayout.height * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get 2D canvas context.');

    ctx.scale(scale, scale);

    // White page background.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageLayout.width, pageLayout.height);

    for (const cmd of pageLayout.commands) {
        switch (cmd.type) {
            case 'text': {
                ctx.save();
                ctx.font = buildFontString(cmd.style.font, cmd.style.size);
                ctx.fillStyle = cmd.style.color;
                ctx.textBaseline = 'top';

                if (cmd.style.letterSpacing > 0) {
                    drawTextWithSpacing(
                        ctx,
                        cmd.content,
                        cmd.x,
                        cmd.y,
                        cmd.style.letterSpacing
                    );
                } else {
                    ctx.fillText(cmd.content, cmd.x, cmd.y);
                }
                ctx.restore();
                break;
            }

            case 'rect': {
                ctx.save();
                const { fill, stroke, strokeWidth, borderRadius } = cmd.style;

                if (fill) {
                    ctx.fillStyle = fill;
                    if (borderRadius && borderRadius > 0) {
                        roundRectPath(
                            ctx,
                            cmd.x,
                            cmd.y,
                            cmd.w,
                            cmd.h,
                            borderRadius
                        );
                        ctx.fill();
                    } else {
                        ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h);
                    }
                }

                if (stroke) {
                    ctx.strokeStyle = stroke;
                    ctx.lineWidth = strokeWidth || 1;
                    if (borderRadius && borderRadius > 0) {
                        roundRectPath(
                            ctx,
                            cmd.x,
                            cmd.y,
                            cmd.w,
                            cmd.h,
                            borderRadius
                        );
                        ctx.stroke();
                    } else {
                        ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
                    }
                }

                ctx.restore();
                break;
            }

            case 'line': {
                ctx.save();
                ctx.strokeStyle = cmd.style.color;
                ctx.lineWidth = cmd.style.thickness;
                ctx.beginPath();
                ctx.moveTo(cmd.x1, cmd.y1);
                ctx.lineTo(cmd.x2, cmd.y2);
                ctx.stroke();
                ctx.restore();
                break;
            }
        }
    }

    return canvas;
}

/**
 * Convert an HTMLCanvasElement to a PNG Blob.
 *
 * @param {HTMLCanvasElement} canvas
 * @returns {Promise<Blob>}
 */
function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Canvas toBlob returned null.'));
        }, 'image/png');
    });
}

/**
 * Render a complete document layout to PNG Blobs.
 * Loads fonts via the FontFace API, then renders each page onto an offscreen canvas and converts to a Blob. Returns one Blob per page, suitable for passing to the package as page sources.
 *
 * @param {import('../core/types.js').DocumentLayout} layout - Pre-computed document layout.
 * @param {CanvasRenderOptions} options - Rendering options.
 * @returns {Promise<Blob[]>} - Array of PNG Blobs (one per page).
 */
export async function renderToBlobs(layout, options) {
    const scale = options.scale ?? 2;

    // Load fonts.
    await loadFonts(options.fonts);

    // Render each page.
    const blobs = [];
    for (const pageLayout of layout) {
        const canvas = renderPage(pageLayout, scale);
        const blob = await canvasToBlob(canvas);
        blobs.push(blob);
    }

    return blobs;
}

/**
 * Render a single page layout to a PNG Blob.
 * Assumes fonts are already loaded.
 * Useful for incremental rendering.
 *
 * @param {import('../core/types.js').PageLayout} pageLayout
 * @param {number} [scale=2]
 * @returns {Promise<Blob>}
 */
export async function renderPageToBlob(pageLayout, scale) {
    const canvas = renderPage(pageLayout, scale ?? 2);
    return canvasToBlob(canvas);
}

/**
 * Pre-load fonts without rendering.
 * Call this once at app startup to avoid a font-loading delay on the first render.
 *
 * @param {FontFaceConfig[]} fonts
 * @returns {Promise<void>}
 */
export async function preloadFonts(fonts) {
    await loadFonts(fonts);
}
