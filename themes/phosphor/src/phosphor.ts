/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrForEach, arrMap, arrSlice, isArray, mathMax, mathMin, mathPow, mathRound, mathSqrt, objFreeze } from "@nevware21/ts-utils";
import { ansi256ToRgb, AnsiColor, AnsiColorMap, AnsiPalette, hexToRgb, IRgb } from "@nevware21/chromacon";

/**
 * The phosphor of a monochrome screen, used by {@link createPhosphorTheme} and
 * {@link createPhosphorColorMap} to show every color as a shade of the phosphor color.
 * @since 0.2.0
 */
export interface IPhosphor {
    /**
     * The color of the phosphor at full brightness, as `#rrggbb` or `#rgb`, any other value uses white.
     */
    color: string;

    /**
     * The basic color (1-7) used when only the basic colors are supported, for example
     * 2 (green) or 3 (yellow), the bright variant is used for the brighter shades. A value of 30
     * or more uses its last digit, so the SGR color codes (e.g. 32 or 92) and the bright
     * `CsiBaseColors` (e.g. 62, `CsiBaseColors.BrightGreen`) use their basic color. Any value
     * that is then not 1-7 (such as 0, black) uses 7 (white), so that the text is always visible.
     */
    basic: number;
}

/**
 * The green (P1) phosphor of a green screen monochrome monitor.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme } from "@nevware21/chromacon";
 * import { createPhosphorTheme, GREEN_PHOSPHOR } from "@nevware21/chromacon-phosphor";
 *
 * // A green screen theme for output that uses a brighter red (#ff5555), which sets its brightness
 * setTheme(createPhosphorTheme(GREEN_PHOSPHOR, ["", "#ff5555"]));
 * ```
 */
export const GREEN_PHOSPHOR: Readonly<IPhosphor> = /*#__PURE__*/ objFreeze({ color: "#33ff33", basic: 2 });

/**
 * The amber (P3) phosphor of an amber monochrome monitor.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 * import { createPhosphorColorMap, AMBER_PHOSPHOR } from "@nevware21/chromacon-phosphor";
 *
 * ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(AMBER_PHOSPHOR) });
 * //=> '<span style="color:rgb(178, 123, 0)">Error</span>'
 * ```
 */
export const AMBER_PHOSPHOR: Readonly<IPhosphor> = /*#__PURE__*/ objFreeze({ color: "#ffb000", basic: 3 });

/**
 * The white phosphor of a black and white monochrome monitor, showing every color as a shade of grey.
 * @since 0.2.0
 * @example
 * ```ts
 * import { createPhosphorColorMap, WHITE_PHOSPHOR } from "@nevware21/chromacon-phosphor";
 *
 * const grey = createPhosphorColorMap(WHITE_PHOSPHOR);
 * grey({ type: "basic", index: 1 }, false);
 * //=> { type: "rgb", r: 178, g: 178, b: 178 }
 * ```
 */
export const WHITE_PHOSPHOR: Readonly<IPhosphor> = /*#__PURE__*/ objFreeze({ color: "#ffffff", basic: 7 });

// The minimum brightness of the colors (other than black), so that dark colors remain visible, the darkest text is
// at least 3:1 on black with each of the built-in phosphors (amber is the darkest)
const MIN_FG_SHADE = 0.5;
const MIN_BG_SHADE = 0.25;

// The matrices of the OKLab color space (by Bjorn Ottosson), from linear RGB to LMS and from the cube roots of the LMS
// to OKLab (rounded to 4 decimals)
const OKLAB_LMS = [0.4122, 0.5363, 0.0514, 0.2119, 0.6807, 0.1074, 0.0883, 0.2817, 0.63];
const OKLAB_LAB = [0.2105, 0.7936, -0.0041, 1.978, -2.4286, 0.4506, 0.0259, 0.7828, -0.8087];

// The 256 colors of the shades of a phosphor are the greys (below this chroma, in OKLab) and the colors with the
// phosphor's hue (with this minimum cosine of the hue difference, about 14 degrees), and the nearest has more weight
// for the chroma than for the lightness
const GREY_CHROMA = 0.02;
const HUE_COS = 0.97;
const CHROMA_WEIGHT = 1.5;

// The OKLab of the 256 colors 16-255, created when it's first used
let labs256: number[][];

/**
 * Returns the linear RGB of the color, the values are limited to 0-255.
 */
function _linear(rgb: IRgb): number[] {
    return arrMap([rgb.r, rgb.g, rgb.b], (value) => {
        value = mathMax(0, mathMin(255, value)) / 255;
        return value <= 0.04045 ? value / 12.92 : mathPow((value + 0.055) / 1.055, 2.4);
    });
}

/**
 * Returns the product of the 3x3 matrix and the vector, with each value passed to the function.
 */
function _mul(matrix: number[], vector: number[], fn?: (value: number) => number): number[] {
    let result: number[] = [];
    for (let idx = 0; idx < 9; idx += 3) {
        let value = matrix[idx] * vector[0] + matrix[idx + 1] * vector[1] + matrix[idx + 2] * vector[2];
        result.push(fn ? fn(value) : value);
    }

    return result;
}

/**
 * Returns the OKLab (lightness, a and b) of the color.
 */
function _oklab(rgb: IRgb): number[] {
    return _mul(OKLAB_LAB, _mul(OKLAB_LMS, _linear(rgb), (value) => mathPow(value, 1 / 3)));
}

function _chroma(lab: number[]): number {
    return mathSqrt(lab[1] * lab[1] + lab[2] * lab[2]);
}

/**
 * @internal
 * Returns a function that returns the nearest of the 256 colors (16-255, which don't depend on the terminal's palette)
 * to a shade of the phosphor, in the OKLab color space, of the greys and the colors with the phosphor's hue, so that
 * the shades keep the phosphor's hue (e.g. a dark amber is not the olive 58, `#5f5f00`).
 * @param phosphorRgb - The phosphor color at full brightness.
 */
export function _createNearest256(phosphorRgb: IRgb): (rgb: IRgb) => number {
    let candidates: number[];

    return (rgb: IRgb) => {
        let nearest = 16;
        let nearestDist = Infinity;
        let lab = _oklab(rgb);
        if (!candidates) {
            let phosphor = _oklab(phosphorRgb);
            let chroma = _chroma(phosphor);
            candidates = [];
            labs256 = labs256 || [];
            for (let idx = 16; idx < 256; idx++) {
                let other = labs256[idx] || (labs256[idx] = _oklab(ansi256ToRgb(idx)));
                let otherChroma = _chroma(other);
                if (otherChroma < GREY_CHROMA || chroma < GREY_CHROMA || other[1] * phosphor[1] + other[2] * phosphor[2] >= HUE_COS * otherChroma * chroma) {
                    candidates.push(idx);
                }
            }
        }

        arrForEach(candidates, (idx) => {
            let other = labs256[idx];
            let dl = lab[0] - other[0];
            let da = lab[1] - other[1];
            let db = lab[2] - other[2];
            let dist = dl * dl + CHROMA_WEIGHT * (da * da + db * db);
            if (dist < nearestDist) {
                nearest = idx;
                nearestDist = dist;
            }
        });

        return nearest;
    };
}

/**
 * @internal
 * Returns a copy of the colors of the palette (an array, or an object with the colors), undefined when there are
 * no colors, so that later changes to the palette don't change the shades.
 * @param palette - The palette.
 */
export function _copyPalette(palette: AnsiPalette | undefined): string[] | undefined {
    let colors = palette && (isArray(palette) ? palette : (palette as { colors: readonly string[] }).colors);
    return colors ? arrSlice(colors) : undefined;
}

/**
 * @internal
 * Returns the brightness level (0-1) of the color, its relative luminance (ITU-R BT.709, from the linear RGB, with
 * the values limited to 0-255) encoded as sRGB, so that the levels are spaced like the lightness and a grey keeps its
 * own level (e.g. the gray 127, 127, 127 is 0.498). Black is 0, and a color with the same relative luminance has the
 * same level (e.g. the gray and the bright red).
 * @param color - The color.
 * @param palette - Optional hex colors for the basic colors 0-15.
 */
export function _phosphorLevel(color: AnsiColor, palette?: AnsiPalette): number {
    let lin = _linear(color.type === "rgb" ? color : ansi256ToRgb(color.index, palette));
    let lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];

    // 0 for an invalid (NaN) value
    return (lum <= 0.0031308 ? 12.92 * lum : 1.055 * mathPow(lum, 1 / 2.4) - 0.055) || 0;
}

/**
 * @internal
 * Returns the brightness (0-1) of the phosphor used to show the color, based on the brightness level (the relative
 * luminance, see {@link _phosphorLevel}) of the color. Black stays black (e.g. black text on a lit background is
 * shown dark on the phosphor, which looks like reverse video) and all other colors are at least
 * `MIN_FG_SHADE` / `MIN_BG_SHADE`.
 * @param color - The color to show.
 * @param isBg - True when the color is a background color.
 * @param palette - Optional hex colors for the basic colors 0-15.
 */
export function _phosphorShade(color: AnsiColor, isBg: boolean, palette?: AnsiPalette): number {
    let level = _phosphorLevel(color, palette);
    let min = isBg ? MIN_BG_SHADE : MIN_FG_SHADE;

    return level ? min + (1 - min) * level : 0;
}

/**
 * @internal
 * Returns the color of the phosphor at full brightness, white when the phosphor's color is not
 * a `#rgb` or `#rrggbb` color (or there is no phosphor), so that the text is always visible.
 * @param phosphor - The phosphor.
 */
export function _phosphorColor(phosphor: IPhosphor): IRgb {
    return hexToRgb(phosphor && phosphor.color, "#fff");
}

/**
 * @internal
 * Returns the phosphor color at the brightness.
 * @param phosphorRgb - The phosphor color at full brightness.
 * @param shade - The brightness (0-1).
 */
export function _phosphorRgb(phosphorRgb: IRgb, shade: number): { type: "rgb" } & IRgb {
    return { type: "rgb", r: mathRound(phosphorRgb.r * shade), g: mathRound(phosphorRgb.g * shade), b: mathRound(phosphorRgb.b * shade) };
}

/**
 * Create a color map that shows every color as a shade of the phosphor color, based on the
 * brightness (relative luminance) of the color, so the colors with the same relative luminance
 * (e.g. the gray and the bright red) have the same shade. Black stays black, so black text on a lit
 * background is shown dark on the phosphor (which looks like reverse video), while all other
 * colors are at least 50% (foreground) or 25% (background) bright so that dark colors remain visible.
 * Use it with the `mapColor` option of `ansiToHtml` and `createHtmlTheme`.
 * @param phosphor - The phosphor, e.g. {@link GREEN_PHOSPHOR}, {@link AMBER_PHOSPHOR} or {@link WHITE_PHOSPHOR},
 * which is read when the color map is created.
 * @param palette - Optional hex colors (`#rgb` or `#rrggbb`) of the basic colors 0-15 being converted, an array or
 * an object with the `colors` (e.g. `LOW_LIGHT_PALETTE`), defaults to `DEFAULT_ANSI_PALETTE`. It's copied when the
 * color map is created.
 * @returns The color map, which always returns an `rgb` color.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 * import { createPhosphorColorMap, GREEN_PHOSPHOR } from "@nevware21/chromacon-phosphor";
 *
 * ansiToHtml("\u001b[31mError\u001b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(GREEN_PHOSPHOR) });
 * //=> '<span style="color:rgb(36, 178, 36)">Error</span>'
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createPhosphorColorMap(phosphor: IPhosphor, palette?: AnsiPalette): AnsiColorMap {
    let phosphorRgb = _phosphorColor(phosphor);

    // A copy, so that later changes to the palette don't change the map
    let colors = _copyPalette(palette);

    return (color: AnsiColor, isBg: boolean) => _phosphorRgb(phosphorRgb, _phosphorShade(color, isBg, colors));
}
