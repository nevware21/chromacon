/*
 * @nevware21/chromacon-palette
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrForEach, arrMap, arrSlice, asString, isNumber, isStrictNullOrUndefined, mathCeil, mathFloor, mathMax, mathMin, mathPow,
    mathRound, mathSqrt, objFreeze, strIndexOf, strReplace, strSplit, strSubstring
} from "@nevware21/ts-utils";
import {
    ansi256ToRgb, AnsiColor, AnsiColorMap, applySgr, ColorLevel, createAnsiFormatter, createSgrColorMapper, CSIColors,
    getAnsiCsi, IAnsiStyle, IColorDef, IRgb, ISgrColorMapper, ITheme, IThemeFormatter, rgbToAnsi256, setToString
} from "@nevware21/chromacon";

// The codes of the basic text and background colors (30-37, 40-47, 90-97 and 100-107), which are the colors of the
// theme's own formatters (core's formatters)
const OWN_CODE_REGEXP = /^(?:[349]|10)[0-7]$/;

// The SGR escape sequences (7-bit or 8-bit CSI)
// eslint-disable-next-line no-control-regex
const SGR_REGEXP = /(\x1b\[|\x9b)([\d;:]*)m/g;

// The extended colors (with their arguments), the basic colors that are marked as mapped (written after the code of the
// default color, e.g. `39;31`) and the other SGR parameters, and the parameter of a marked basic color when it's tagged
// (see getFormatter)
const SGR_PARAMS_REGEXP = /0*[345]8;(?:0*5;[^;]*|0*2;[^;]*;[^;]*;[^;]*|[^;]*)|(39;[39][0-7]|49;(?:4|10)[0-7])(?=;|$)|[^;]+/g;
const TAGGED_REGEXP = /^\d+:$/;

/**
 * A palette of the 16 basic colors, used by {@link createPaletteTheme} and {@link createPaletteColorMap} to show
 * every color (including the 256 colors and true colors) with the palette's colors.
 * @since 0.2.0
 */
export interface IPalette {
    /**
     * The `#rgb` or `#rrggbb` colors of the basic colors 0-15, any missing (or invalid) color uses the default color
     * (`DEFAULT_ANSI_PALETTE`).
     */
    colors: readonly string[];

    /**
     * Optional basic color (0-15) to use for each of the basic colors 0-15 when only the basic colors are supported,
     * any missing (or invalid) entry uses the same color.
     */
    basic?: readonly number[];

    /**
     * Optional minimum contrast on black of the text colors, the darker colors (other than black, a near black color
     * is never black) are lightened, so that the text is readable. The colors that are darker than the palette's
     * darkest color (or the darkest of its white, gray and bright white, for a grey or a color with little saturation)
     * are mixed with white, keeping the order of their luminance: their luminance is compressed between the minimum and
     * that color's, so they're still apart and they're less saturated.
     */
    minContrast?: number;

    /**
     * Optional maximum contrast on black of the text and background colors, the brighter colors are darkened.
     */
    maxContrast?: number;
}

/**
 * The palette of the {@link LOW_LIGHT_THEME}, for reading in a dark room: the colors are darker and less saturated
 * than the default colors, and the white and gray are a warm grey. Every color is between 4.5:1 and 11.2:1 on
 * black (the default colors are up to 21:1), so the text is readable without being bright. With the common types of
 * color blindness the colors are less distinct than with normal vision (the darker, less saturated colors are closer
 * together), though no two colors are the same, use the {@link COLOR_BLIND_PALETTE} for color blind readers. The
 * other colors (the 256 colors and true colors) are also kept between 4.5:1 and 11.25:1 (the text, the darker
 * colors are lightened in order, see {@link IPalette.minContrast}) or below 11.25:1 (the backgrounds), and the bright
 * colors use the normal colors when only the basic colors are supported (so a bright color on the normal color of the
 * same hue is the same color, e.g. `bgBlue(brightBlue("x"))` is `34` on `44`). Use it with
 * {@link createPaletteColorMap} (or its `colors` with the `palette` option of `ansiToHtml()` and `createHtmlTheme()`)
 * for HTML.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 * import { createPaletteColorMap, LOW_LIGHT_PALETTE } from "@nevware21/chromacon-palette";
 *
 * ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, palette: LOW_LIGHT_PALETTE.colors });
 * //=> '<span style="color:#d05e60">Error</span>'
 *
 * // Including the 256 colors and true colors
 * ansiToHtml("\x1b[38;2;255;0;0mError\x1b[39m", { inlineStyles: true, mapColor: createPaletteColorMap(LOW_LIGHT_PALETTE) });
 * //=> '<span style="color:rgb(211, 123, 88)">Error</span>'
 * ```
 */
export const LOW_LIGHT_PALETTE: Readonly<IPalette> = /*#__PURE__*/ objFreeze({
    colors: /*#__PURE__*/ objFreeze([
        "#000000", "#d05e60", "#699170", "#9f8028", "#0d92d8", "#a475a5", "#028380", "#a4a097",
        "#898580", "#d37b58", "#84a779", "#caa952", "#3fbefe", "#bb97cf", "#14afaa", "#c2bdb3"
    ]),
    // With only the basic colors the terminal's palette is used, so the bright colors (9-15), which are the
    // brightest, use the normal colors, the gray (8) is unchanged
    basic: /*#__PURE__*/ objFreeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7]),
    minContrast: 4.5,
    maxContrast: 11.25
});

/**
 * The palette of the {@link COLOR_BLIND_THEME}, based on the Okabe-Ito palette, which keeps the colors distinct with
 * protanopia and deuteranopia (red-green color blindness) and tritanopia (blue-yellow color blindness). Red is a
 * vermillion (orange-red), green is a bluish green, cyan is a sky blue and magenta is a reddish purple, so that
 * the errors (red), warnings (yellow) and successes (green) are not confused. The gray and black are the default
 * colors, and the white is a little darker than the default white, so that it's distinct from the bright white. Every
 * color is at least 5:1 on black, and still at least 4.3:1 with protanopia (which darkens the reds, the default red
 * is 2.4:1). Use it with {@link createPaletteColorMap} (or its `colors` with the `palette`
 * option of `ansiToHtml()` and `createHtmlTheme()`) for HTML.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 * import { createPaletteColorMap, COLOR_BLIND_PALETTE } from "@nevware21/chromacon-palette";
 *
 * ansiToHtml("\x1b[32mpassed\x1b[39m", { inlineStyles: true, palette: COLOR_BLIND_PALETTE.colors });
 * //=> '<span style="color:#00af71">passed</span>'
 *
 * // Including the 256 colors and true colors
 * ansiToHtml("\x1b[38;2;0;255;0mpassed\x1b[39m", { inlineStyles: true, mapColor: createPaletteColorMap(COLOR_BLIND_PALETTE) });
 * //=> '<span style="color:rgb(63, 255, 188)">passed</span>'
 * ```
 */
export const COLOR_BLIND_PALETTE: Readonly<IPalette> = /*#__PURE__*/ objFreeze({
    colors: /*#__PURE__*/ objFreeze([
        "#000000", "#f84e04", "#00af71", "#f1d55b", "#0085ed", "#b661a5", "#72d0ff", "#d8d8d8",
        "#7f7f7f", "#f8842c", "#3fffbc", "#fff41f", "#3ba3f6", "#dca4be", "#bddefc", "#ffffff"
    ])
});

function _byte(value: number): number {
    return mathMax(0, mathMin(255, value));
}

// The relative luminance of a contrast ratio on black, the contrast is limited to 1-21 (black to white), and an
// invalid contrast (or 1 or less) is no limit
function _contrastLuminance(contrast: number): number {
    return contrast > 1 ? (mathMin(contrast, 21) - 1) / 20 : 0;
}

/**
 * @internal
 * The color map of a palette, and its luminance limits.
 */
interface _IRgbMap {
    /**
     * Returns the palette's color for the color.
     */
    m: (color: AnsiColor, isBg: boolean) => IRgb;

    /**
     * The minimum relative luminance of the text colors (other than black), 0 for no minimum.
     */
    n: number;

    /**
     * The maximum relative luminance of the colors, 0 for no maximum.
     */
    x: number;

    /**
     * The OKLab of the default basic colors 0-15, and their relative luminance (the 4th value).
     */
    l: number[][];
}

// The linear RGB of the color
function _linear(rgb: IRgb): number[] {
    return arrMap([rgb.r, rgb.g, rgb.b], (value) => {
        value /= 255;
        return value <= 0.04045 ? value / 12.92 : mathPow((value + 0.055) / 1.055, 2.4);
    });
}

function _srgb(value: number): number {
    return 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * mathPow(value, 1 / 2.4) - 0.055);
}

function _luminance(lin: number[]): number {
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

// The matrices of the OKLab color space (by Bjorn Ottosson), from linear RGB to LMS and from the cube roots of the LMS
// to OKLab (rounded to 4 decimals), and back (the inverses of the rounded matrices, rounded to 5 decimals, which convert
// every color to OKLab and back exactly), as it's perceptually uniform (a color keeps its hue when its lightness or
// chroma changes)
const OKLAB_LMS = [0.4122, 0.5363, 0.0514, 0.2119, 0.6807, 0.1074, 0.0883, 0.2817, 0.63];
const OKLAB_LAB = [0.2105, 0.7936, -0.0041, 1.978, -2.4286, 0.4506, 0.0259, 0.7828, -0.8087];
const OKLAB_TO_LMS = [1, 0.39632, 0.21575, 1, -0.10558, -0.0639, 1, -0.08951, -1.2915];
const OKLAB_TO_RGB = [4.07688, -3.30774, 0.23127, -1.26845, 2.60973, -0.34141, -0.00423, -0.70332, 1.70755];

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

/**
 * Returns the color of the OKLab, a color that can't be shown (outside of sRGB) is clipped.
 */
function _fromOklab(lab: number[]): IRgb {
    let rgb = _mul(OKLAB_TO_RGB, _mul(OKLAB_TO_LMS, lab, (value) => value * value * value), (value) => _byte(mathRound(_srgb(value))));
    return { r: rgb[0], g: rgb[1], b: rgb[2] };
}

// The saturation (HSV) below which a color is a grey for the minimum contrast (the same for the darker and brighter
// colors of the same hue and saturation), see _createRgbMap
const GREY_SATURATION = 0.25;

/**
 * Returns the squared distance between the OKLab colors, a perceptual distance.
 */
function _labDistance(lab: number[], other: number[]): number {
    let dl = lab[0] - other[0];
    let da = lab[1] - other[1];
    let db = lab[2] - other[2];
    return dl * dl + da * da + db * db;
}

/**
 * Returns the color with its relative luminance limited to the range, a 0 limit is no limit (and the minimum is 0 for
 * black). A color below the knee (at or above the minimum) is mixed with white, which doesn't increase its chroma, to
 * its luminance compressed from 0 - knee into minimum - knee, by the cube roots (which are like the lightness), so that
 * the darker colors keep their order and are still apart, and a color that was mapped to black (e.g. a near black
 * color) is the grey at the minimum.
 */
function _limitLuminance(rgb: IRgb, minLum: number, maxLum: number, kneeLum: number): IRgb {
    let lin = _linear(rgb);
    let lum = _luminance(lin);
    let round = mathFloor;

    if (maxLum && lum > maxLum) {
        lin = arrMap(lin, (value) => value * maxLum / lum);
    } else if (minLum && lum < kneeLum) {
        let low = mathPow(minLum, 1 / 3);
        let knee = mathPow(kneeLum, 1 / 3);
        let target = mathPow(low + (knee - low) * mathPow(lum, 1 / 3) / knee, 3);
        let mix = (target - lum) / (1 - lum);
        lin = arrMap(lin, (value) => value + (1 - value) * mix);
        round = mathCeil;
    } else {
        return rgb;
    }

    // Rounded away from the limit, so that the color is always within the range
    return { r: _byte(round(_srgb(lin[0]))), g: _byte(round(_srgb(lin[1]))), b: _byte(round(_srgb(lin[2]))) };
}

/**
 * Returns the hue (0-6, the red, yellow, green, cyan, blue and magenta are 0-5), saturation (0-1) and brightness
 * (0-255) of the color, as HSV.
 */
function _hsv(rgb: IRgb): number[] {
    let max = mathMax(rgb.r, rgb.g, rgb.b);
    let range = max - mathMin(rgb.r, rgb.g, rgb.b);
    let hue = !range ? 0 : (max === rgb.r ? (rgb.g - rgb.b) / range : (max === rgb.g ? 2 + (rgb.b - rgb.r) / range : 4 + (rgb.r - rgb.g) / range));

    return [hue < 0 ? hue + 6 : hue, max ? range / max : 0, max];
}

/**
 * Returns the fraction (0-1) of the value between the from and to values, 0 when they're the same.
 */
function _frac(value: number, from: number, to: number): number {
    return from !== to ? mathMax(0, mathMin(1, (value - from) / (to - from))) : 0;
}

/**
 * Returns the value at the position, linearly interpolated between the points (`[position, value]`, sorted by the
 * position), the value of the first or last point outside of them.
 */
function _lerp(points: number[][], pos: number): number {
    let idx = 0;
    while (idx < points.length - 2 && points[idx + 1][0] < pos) {
        idx++;
    }

    let from = points[idx];
    let to = points[idx + 1];
    return from[1] + (to[1] - from[1]) * _frac(pos, from[0], to[0]);
}

// The channels (red 4, green 2 and blue 1) at the full brightness of each hue of HSV, the red, yellow, green, cyan,
// blue and magenta
const HUE_CHANNELS = [4, 6, 2, 3, 1, 5];

// The default colors of each hue of HSV in the order of their saturation (the normal and bright colors of a hue have
// the same saturation, other than the bright blue) and of their lightness, and the greys in the order of their
// lightness, from black
const HUE_COLORS = [[[0, 1, 9]], [[0, 3, 11]], [[0, 2, 10]], [[0, 6, 14]], [[0, 12], [0, 4]], [[0, 5, 13]]];
const GREY_COLORS = [0, 8, 7, 15];

/**
 * Returns the lightness (OKLab) of the color of the hue (0-5) with the saturation (0-1) and brightness (0-255).
 */
function _hueLightness(hue: number, saturation: number, brightness: number): number {
    let channels = HUE_CHANNELS[hue % 6];
    let low = brightness * (1 - saturation);
    return _oklab({ r: channels & 4 ? brightness : low, g: channels & 2 ? brightness : low, b: channels & 1 ? brightness : low })[0];
}

/**
 * Returns a function that maps each color to the palette, the basic colors use the palette's colors and the other
 * colors move with the default colors nearest to them (inverse distance weighting in OKLab), so the default colors
 * (e.g. `38;2;255;0;0`, the bright red) become exactly the palette's colors. Each default color's change is a rotation
 * and scale of the hue and chroma, so that the colors between the default colors keep their hue order (e.g. an orange
 * stays between the red and the yellow), a grey's change is a change of its chroma (e.g. a warm grey). The change of
 * the lightness is interpolated between the default colors by the hue, saturation and brightness (HSV, as the default
 * colors are at the 6 hues, and the greys) in proportion to the lightness, so the lightness changes in one direction
 * between them: the darker colors of each hue and saturation stay darker, and a color between two neighboring hues (or
 * a grey and a color) is between their lightness (to within about 1 L*, CIELAB, or 2 L* from a grey to a yellow or an
 * orange with the COLOR_BLIND_PALETTE, e.g. 1.7 L* up and 1.9 L* down from the grey 200 to 200, 167, 5, as the change
 * of each of the 2 hues is interpolated by the saturation, and their weights change with the saturation). The colors are then limited to the
 * palette's contrast range, the darker text colors are lightened in order (see {@link IPalette.minContrast}).
 */
function _createRgbMap(palette: IPalette): _IRgbMap {
    let colors = palette && palette.colors;
    let maxLum = _contrastLuminance(palette && palette.maxContrast);
    let minLum = _contrastLuminance(palette && palette.minContrast);
    if (maxLum && minLum > maxLum) {
        // The minimum can't be more than the maximum
        minLum = maxLum;
    }

    let targets: IRgb[] = [];
    let labs: number[][] = [];
    let changes: number[][] = [];

    // The knees of the minimum (see _limitLuminance), the luminance of the darkest color (other than black) and of the
    // darkest grey (the colors without a hue, other than black), within the contrast range
    let knees = [1, 1];

    for (let idx = 0; idx < 16; idx++) {
        let source = ansi256ToRgb(idx);
        let target = ansi256ToRgb(idx, colors);
        let lab = _oklab(source);
        let targetLab = _oklab(target);
        let chroma = lab[1] * lab[1] + lab[2] * lab[2];
        let hasHue = chroma > 1e-4;
        let re = hasHue ? (targetLab[1] * lab[1] + targetLab[2] * lab[2]) / chroma : 1;
        let im = hasHue ? (targetLab[2] * lab[1] - targetLab[1] * lab[2]) / chroma : 0;
        targets.push(target);
        labs.push(lab);
        lab.push(_luminance(_linear(source)));
        if (idx) {
            let targetLum = mathMax(minLum, mathMin(_luminance(_linear(target)), maxLum || 1));
            knees[0] = mathMin(knees[0], targetLum);
            if (!hasHue) {
                knees[1] = mathMin(knees[1], targetLum);
            }
        }

        // The brightness, the rotation and scale of the hue and chroma (the complex number that the source's a and b are
        // multiplied by, none for a grey which has no hue), the rest of the change of the a and b (e.g. a grey's change
        // to a warm grey) and the change of the lightness
        changes.push([_hsv(source)[2], re, im, targetLab[1] - lab[1] * re + lab[2] * im, targetLab[2] - lab[1] * im - lab[2] * re, targetLab[0] - lab[0]]);
    }

    // The change of the lightness of the default colors (`[lightness, change]`): of the greys, and of each saturation of
    // each hue (`[saturation, points]`), from black
    let point = (idx: number) => [labs[idx][0], changes[idx][5]];
    let greys = arrMap(GREY_COLORS, point);
    let hues = arrMap(HUE_COLORS, (spokes) => arrMap(spokes, (indexes): [number, number[][]] => [_hsv(ansi256ToRgb(indexes[1]))[1], arrMap(indexes, point)]));

    // The change of the lightness of the color, interpolated in proportion to the lightness: by the brightness (of the
    // grey and of each spoke with the color's brightness), by the saturation (of the hue, from the grey, between the
    // spokes) and by the hue (between the 2 neighboring hues), so that the change is 0 when the default colors don't
    // change, and the lightness changes in one direction between the default colors
    function _lightnessChange(hsv: number[], lightness: number): number {
        let saturation = hsv[1];
        let brightness = hsv[2];
        let greyLightness = _hueLightness(0, 0, brightness);
        let grey = _lerp(greys, greyLightness);
        let hue = mathFloor(hsv[0]);

        // The lightness and the change of the color of the hue with the color's saturation and brightness
        let hueChange = (offset: number) => {
            let hueLightness = _hueLightness(hue + offset, saturation, brightness);
            let from = [0, greyLightness, grey];
            let result = grey;
            arrForEach(hues[(hue + offset) % 6], (spoke) => {
                if (saturation > from[0]) {
                    let spokeLightness = _hueLightness(hue + offset, spoke[0], brightness);
                    let change = _lerp(spoke[1], spokeLightness);
                    result = from[2] + (change - from[2]) * _frac(hueLightness, from[1], spokeLightness);
                    from = [spoke[0], spokeLightness, change];
                }
            });

            return [hueLightness, result];
        };

        let start = hueChange(0);
        let end = hueChange(1);
        return start[1] + (end[1] - start[1]) * _frac(lightness, start[0], end[0]);
    }

    function _interpolate(rgb: IRgb, lab: number[]): IRgb {
        let total = 0;
        let change = [0, 0, 0, 0, 0];
        let hsv = _hsv(rgb);
        let brightness = hsv[2];
        for (let idx = 0; idx < 16; idx++) {
            let dist = _labDistance(lab, labs[idx]);
            let source = changes[idx];
            if (!dist) {
                return targets[idx];
            }

            // The inverse of the distance to the power of 4, so the nearest default colors have the most weight, and
            // the change of a grey is scaled by the brightness, so a darker grey changes less
            let weight = 1 / (dist * dist);
            let scale = weight * (source[0] ? brightness / source[0] : 1);
            total += weight;
            for (let pos = 1; pos < 5; pos++) {
                change[pos] += (pos < 3 ? weight : scale) * source[pos];
            }
        }

        let re = change[1] / total;
        let im = change[2] / total;
        return _fromOklab([
            lab[0] + _lightnessChange(hsv, lab[0]),
            lab[1] * re - lab[2] * im + change[3] / total,
            lab[1] * im + lab[2] * re + change[4] / total
        ]);
    }

    return {
        m: (color: AnsiColor, isBg: boolean) => {
            // Only an index 0-15 is a basic color, the other (e.g. invalid) indexes are clamped and floored
            let source = color.type === "rgb" ? color : ansi256ToRgb(color.index);
            let lab = _oklab(source);
            let rgb = color.type !== "rgb" && targets[color.index] || _interpolate(source, lab);

            // The knee of a grey (a color with little saturation) is the darkest grey, so that the dark greys are apart
            let knee = knees[0] + mathMax(0, knees[1] - knees[0]) * mathMax(0, 1 - _hsv(source)[1] / GREY_SATURATION);

            // Only black (that is still black) has no minimum, a near black color is never black
            return _limitLuminance(rgb, isBg || !(source.r || source.g || source.b || rgb.r || rgb.g || rgb.b) ? 0 : minLum, maxLum, knee);
        },
        n: minLum,
        x: maxLum,
        l: labs
    };
}

/**
 * Create a color map that shows every color with the palette: the basic colors 0-15 use the palette's colors, and
 * the other colors (the 256 colors and true colors) move with the default colors nearest to them, so a color that
 * is one of the default colors (e.g. `38;2;255;0;0`, the bright red) becomes exactly the palette's color, and the
 * colors between them move by the weighted (inverse distance) change of the default colors in the OKLab color
 * space: the rotation of the hue and the scale of the chroma, so the colors keep their hue order (e.g. an orange
 * stays between the palette's red and yellow). The change of the lightness is interpolated between the default colors
 * by the hue, saturation and brightness (HSV) of the color, in proportion to the lightness, so the colors keep their
 * lightness order between the default colors: a darker color of the same hue and saturation stays darker, and the
 * colors between two neighboring hues (e.g. from the bright red to the bright yellow) or a grey and a color change
 * their lightness in one direction (to within about 1 L*, CIELAB, or 2 L* from a grey to a yellow or an orange with
 * the `COLOR_BLIND_PALETTE`). A palette with the default colors doesn't change any color. A color that is an invalid
 * basic color index is mapped as the 256 color. The colors are then limited to the palette's `minContrast` (the text,
 * the darker colors are lightened in the order of their luminance, and a near black color is never black) and
 * `maxContrast`. Use it with the `mapColor` option of `ansiToHtml()` and `createHtmlTheme()`.
 * @param palette - The palette, e.g. {@link LOW_LIGHT_PALETTE} or {@link COLOR_BLIND_PALETTE}, which is read when the
 * color map is created.
 * @returns The color map, which always returns an `rgb` color.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 * import { createPaletteColorMap, COLOR_BLIND_PALETTE } from "@nevware21/chromacon-palette";
 *
 * const mapColor = createPaletteColorMap(COLOR_BLIND_PALETTE);
 * ansiToHtml("\x1b[31mError\x1b[39m \x1b[38;5;46mpassed\x1b[39m", { inlineStyles: true, mapColor });
 * //=> '<span style="color:rgb(248, 78, 4)">Error</span> <span style="color:rgb(63, 255, 188)">passed</span>'
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createPaletteColorMap(palette: IPalette): AnsiColorMap {
    let rgbMap = _createRgbMap(palette);

    return (color: AnsiColor, isBg: boolean) => {
        let rgb = rgbMap.m(color, isBg);
        return { type: "rgb", r: rgb.r, g: rgb.g, b: rgb.b };
    };
}

function _distance(rgb: IRgb, other: IRgb): number {
    return (rgb.r - other.r) * (rgb.r - other.r) + (rgb.g - other.g) * (rgb.g - other.g) + (rgb.b - other.b) * (rgb.b - other.b);
}

// The gray, which is used for a near black text color with only the basic colors
const GRAY = 8;

// With only the basic colors, a color with a clear hue uses the basic color of a hue, not the black, gray, white or
// bright white (unless the hue is not readable with the other color, see _pickBasic): a color that is not near black,
// an OKLab lightness of at least HUE_LIGHTNESS and a chroma of at least HUE_CHROMA (so a very dark color of each of the
// 6 hues, e.g. 0, 60, 60, still uses the black), and a chroma of at least HUE_SATURATION of its lightness (so not a pale
// color, e.g. the pale pink 218 is 0.125)
const HUE_LIGHTNESS = 0.25;
const HUE_CHROMA = 0.065;
const HUE_SATURATION = 0.15;

// With only the basic colors, the minimum contrast of a text color and its background (or the contrast of the colors,
// when it's lower), and the OKLab lightness below which a background (e.g. the dark green 22 or the green 28, which are
// dark enough for a white text) can use the black, when the text isn't readable on the basic color of its hue (e.g. a
// white text), see _pickBasic
const MIN_CONTRAST = 3;
const DARK_LIGHTNESS = 0.6;

// With only the basic colors, the contrast of a text color and its background from which they are readable (4.5:1), so
// that the black text and the white background can be used when none of their basic colors reach MIN_CONTRAST, see
// _pickBasic
const READABLE_CONTRAST = 4.5;

// The bits of the greys (the black, gray, white and bright white) of the basic colors 0-15
const GREY_MASK = 0x8181;

/**
 * @internal
 * With only the basic colors, the basic colors that a text color or background can use.
 */
interface _IBasic {
    /**
     * The basic colors (after the basic map), the first is the nearest by the hue (see _nearestBasic).
     */
    c: number[];

    /**
     * The relative luminance of the color (with the default colors), for the contrast of the colors.
     */
    l: number;

    /**
     * The basic color that the color uses (written in an escape sequence), the first of the basic colors when it's not
     * mapped yet.
     */
    o: number;

    /**
     * Whether the color can use the black (a text color) or the white (a background) as a last resort: the colors other
     * than the basic colors, see _pickBasic.
     */
    f?: boolean;
}

/**
 * Returns the WCAG contrast ratio of the relative luminances.
 */
function _contrast(lum: number, other: number): number {
    return (mathMax(lum, other) + 0.05) / (mathMin(lum, other) + 0.05);
}

/**
 * Returns the SGR code of the basic color (0-15) as the text color or background, e.g. `"31"` or `"104"`.
 */
function _basicCode(index: number, isBg: boolean): string {
    return "" + ((index & 7) + (index > 7 ? 90 : 30) + 10 * +isBg);
}

/**
 * Create an ANSI theme that shows every color with the palette, so the colors don't depend on the terminal's
 * palette. The basic colors 0-15 use the palette's colors, and the other colors (the 256 colors and true colors)
 * are mapped in the same way as {@link createPaletteColorMap}, including the colors of the escape codes in the
 * formatted text (e.g. the output of another program). The styles (bold, underline, ...) are unchanged, and the
 * colors adapt to the color level:
 * - `Rgb` uses the palette's color (`38;2;r;g;b`)
 * - `Ansi256` uses the nearest of the 256 colors (`38;5;n`, 16-255), which don't depend on the terminal's palette
 * - `Basic` uses the basic color (the nearest for the other colors, by its hue for a color with a clear hue, also
 * when it's dark or between two hues, e.g. the blue-cyan 24 is the cyan, and the gray for a near black text color),
 * so the terminal's palette is used, or the color from the palette's `basic` map (e.g. the normal colors for the
 * bright colors, then a bright color on the normal color of the same hue is the same color, as `bgBlue(brightBlue("x"))`
 * is `34` on `44`), the underline colors in the text are removed. A text color and its background (other than the
 * basic colors) use the basic colors that best keep the text readable with the default colors: the first pair of
 * their basic colors with a contrast of 3:1 (or the contrast of the colors, when it's lower), or the pair with the
 * highest contrast when there is none, so the text isn't always 3:1. E.g. a dark background is the black under a
 * light text (`\x1b[37;48;5;24m` is the white on the black) and the basic color of its hue under a dark text
 * (`\x1b[30;48;5;24m` is the black on the cyan), also when they're set in separate escape sequences, one changes
 * after the other or is reset to the default color (e.g. `39`), and in the value of a color formatter, whose color
 * can also be changed (e.g. `bgCyan("\x1b[38;5;24mx")` is the gray on the cyan). When the colors are at least 4.5:1
 * but none of the pairs of their basic colors reach 3:1, the black text and then the white background are used as a
 * last resort (not for the basic colors, e.g. `\x1b[38;5;22;48;5;48m` is the black on the green). Each call decides
 * against the colors it can see in its value, so the output doesn't depend on the earlier calls, and a color formatter
 * wrapped around another (e.g. `black(bgX(x))`, mostly with a custom 256 color or true color definition) is decided
 * against the color that the inner call already wrote, which may not be as readable. A color that the inner call
 * mapped (e.g. a 256 color in the value of a style, which doesn't know the background it's nested in) is also kept as
 * the basic color that it was mapped to, so it can be the same as the formatter's color, which hides the text (e.g.
 * `bgCyan(bold("\x1b[38;5;24mx"))` is the cyan on the cyan, while `bold(bgCyan("\x1b[38;5;24mx"))`, with the
 * background directly around the colored text, is the gray on the cyan).
 *
 * The theme's own colors (of the color functions, e.g. `red()`) are never mapped again when the formatted text is
 * nested in another color or style: with the 256 colors and true color the theme writes them after the code of the
 * default color (e.g. `\x1b[39;38;2;248;78;4m`, which a terminal shows the same as `\x1b[38;2;248;78;4m`), in the
 * same way as the mapped colors in the text, which marks them, and with only the basic colors only when the `basic`
 * map would map them again (e.g. a map that swaps two colors). The mapped colors (and the colors of the other color
 * definitions) are also marked, and with the 256 colors and true color the theme remembers the last 4096 of them by
 * their value, so they're not mapped again when they're nested, until a color is forgotten after 4096 other colors
 * were mapped since it was last used (in at least two later calls that mapped new colors). As they're remembered by
 * their value, a marked color in the text (e.g. the output of another program with a chromacon theme) is kept when
 * it's the same as a color that the theme remembers and mapped otherwise, so the output can depend on what was
 * formatted before. With only the basic colors nothing is remembered: a marked color in the text is checked in the
 * same way as the other colors, and it's only mapped again when it's not one of the colors that the `basic` map
 * writes. A color in the text that isn't marked is always mapped (a 256 color in the same way as the same true
 * color), even when it's the same as one of the theme's colors. Only the text formatted by chromacon is changed, so
 * wrap the whole output with `white()` to also show the unformatted text (and any colors in it) with the palette.
 * @param palette - The palette, e.g. {@link LOW_LIGHT_PALETTE} or {@link COLOR_BLIND_PALETTE}, which is read when the
 * theme is created.
 * @returns A new theme which can be passed to `setTheme`.
 * @since 0.2.0
 * @example
 * ```ts
 * import { DEFAULT_ANSI_PALETTE, registerTheme, setTheme, red } from "@nevware21/chromacon";
 * import { createPaletteTheme } from "@nevware21/chromacon-palette";
 *
 * // A brighter red, with the other default colors, and the normal colors for the bright colors with 16 colors
 * const colors = DEFAULT_ANSI_PALETTE.slice();
 * colors[1] = "#ff5555";
 * registerTheme("my-palette", createPaletteTheme({ colors, basic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7] }));
 * setTheme("my-palette");
 * red("Error");
 * //=> "\x1b[39;38;2;255;85;85mError\x1b[39m" with true color
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createPaletteTheme(palette: IPalette): ITheme {
    let rgbMap = _createRgbMap(palette);
    let mappers: { [colorLevel: number]: ISgrColorMapper } = {};

    // With only the basic colors, the last text color and background that were mapped for each basic color in the
    // current call (reset for each call, so that the output doesn't depend on the earlier calls), and the basic colors
    // they can use, the colors of the formatter whose value is mapped, which the value is shown with when it doesn't set
    // them (as the formatter writes its color again after a nested reset), and the last color that was mapped, see
    // _pickBasic
    let last: _IBasic[][] = [[], []];
    let base: _IBasic[] = [];
    let picked: _IBasic;

    // The basic color of each basic color with the basic map (an invalid entry is the same color), and the basic colors
    // that the map writes, read once so that later changes to the palette don't change some of the (cached) formatters
    let basic = palette && palette.basic;
    let basicMap: number[] = [];
    let written: { [index: number]: boolean } = {};
    for (let lp = 0; lp < 16; lp++) {
        let mapped = basic && basic[lp];
        basicMap[lp] = isNumber(mapped) && mapped >= 0 && mapped < 16 ? mapped | 0 : lp;
        written[basicMap[lp]] = true;
    }

    // The default basic colors nearest to the color, by the OKLab distance with less weight for the lightness and more
    // for the hue: the color's chroma is scaled to the lightness of each basic color with a hue (so a darker color,
    // e.g. a dark green, is nearest to the basic color of its hue). The black and the greys have no hue, so the color's
    // own chroma is used, with more weight for the greys, so that only a color with little chroma (e.g. a warm grey) is
    // nearest to them, and a color with a clear hue (see HUE_LIGHTNESS, e.g. the blue-cyan 24 or a brown, between two
    // hues and far from both) is never a grey. Returns the nearest, with the basic color of a hue chosen with more
    // weight for the hue (so a pale color uses the hue nearest to its own, e.g. the mauve pink 175 is the magenta, like
    // the pink 132), and then for the text or background that it's not readable with (see _pickBasic) the nearest with
    // less weight for the hue and without the rule of the clear hue (which can be a grey), and the black for a dark
    // background (a text color that is nearest to black uses the gray, see _basicInfo)
    function _nearestBasic(rgb: IRgb, isText: boolean): number[] {
        // The nearest basic color of a hue, and the nearest basic color
        let hue = 0;
        let hueNearest = Infinity;
        let nearest = 0;
        let nearestDist = Infinity;
        let lab = _oklab(rgb);
        let chroma = lab[1] * lab[1] + lab[2] * lab[2];
        arrForEach(rgbMap.l, (source, idx) => {
            let sourceChroma = mathSqrt(source[1] * source[1] + source[2] * source[2]);
            let dist = (lab[0] - source[0]) * (lab[0] - source[0]) / 16;
            let hueDist = Infinity;
            if (sourceChroma > 0.01) {
                // The difference of the scaled chroma, and the difference of the hue (the product of the chromas less
                // their dot product, which is 0 for the same hue, so the distance of the scaled a and b and again the
                // difference of the hue)
                let scale = lab[0] ? source[0] / lab[0] : 0;
                let a = lab[1] * scale;
                let b = lab[2] * scale;
                let scaled = mathSqrt(a * a + b * b);
                hueDist = scaled * sourceChroma - a * source[1] - b * source[2];
                dist += (scaled - sourceChroma) * (scaled - sourceChroma) + 4 * hueDist;
            } else {
                dist += (idx ? 3 : 1) * chroma;
            }

            if ((hueDist = dist + 4 * hueDist) < hueNearest) {
                hue = idx;
                hueNearest = hueDist;
            }

            if (dist < nearestDist) {
                nearest = idx;
                nearestDist = dist;
            }
        });

        // A grey is used when it's nearest to a color without a clear hue
        let hasHue = lab[0] >= HUE_LIGHTNESS && mathSqrt(chroma) >= mathMax(HUE_CHROMA, HUE_SATURATION * lab[0]);
        let result = [!hasHue && (GREY_MASK >> nearest) & 1 ? nearest : hue, nearest];
        if (!isText && lab[0] < DARK_LIGHTNESS) {
            result.push(0);
        }

        return result;
    }

    // The basic colors that the color can use (no color is the default color, the white text or the black
    // background), with the basic map (not for a color that is already mapped, so that a map that isn't idempotent, e.g.
    // one that swaps two colors, isn't used twice)
    function _basicInfo(color: AnsiColor | undefined, isText: boolean, noMap?: boolean): _IBasic {
        // The index of a basic color or a 256 color (undefined for a true color)
        let source: any = color || { index: isText ? 7 : 0 };
        let rgb = source.type === "rgb" ? source : ansi256ToRgb(source.index);
        let lum = _luminance(_linear(rgb));
        let indexes = arrMap(source.index < 16 ? [source.index] : _nearestBasic(rgb, isText), (index) => {
            // A text color (other than black) that is nearest to black uses the gray, as the text would not be visible
            index = !index && isText && lum ? GRAY : index;
            return noMap ? index : basicMap[index];
        });

        return { c: indexes, l: lum, o: indexes[0], f: !(source.index < 16) };
    }

    // The basic colors of the color and the last resort color (the black text or the white background), when it's a color
    // other than the basic colors
    function _lastResort(info: _IBasic, index: number): number[] {
        let colors = arrSlice(info.c);
        if (info.f) {
            colors.push(basicMap[index]);
        }

        return colors;
    }

    // With only the basic colors, the basic color of the text color (or background) with the other color before it
    // (the background or text color, or the formatter's color or the default color), and also the basic color of the
    // other color when it's not readable with this color, which the other color is changed to (written after this
    // color): the first of the pairs of their basic colors (in the order of the text colors, then of the backgrounds)
    // with a contrast of at least MIN_CONTRAST (or the contrast of the colors, when it's lower), so that the text is
    // as readable as the colors, or the pair with the highest contrast, and when the colors are readable (at least
    // READABLE_CONTRAST) but none of their basic colors are, the black as a last text color and then the white as a last
    // background (only for the colors other than the basic colors). The other color can only use its other basic
    // colors when it's the last of its kind that was mapped (e.g. the background of `\x1b[48;5;24m\x1b[30m`, which is
    // the black with the default text color, is changed to the cyan with the black text) or the formatter's color. No
    // color is the formatter's color (which can also be changed) or the default color, after a reset (e.g. `39`). A color
    // that is marked as mapped is not mapped again when it's a color that the basic map writes. Returns the SGR
    // parameters of the basic colors (e.g. `"30;46"`)
    function _pickBasic(color: AnsiColor | null, isBg: boolean, style: IAnsiStyle, isMarked?: boolean): string {
        let pos = +isBg;
        let before = isBg ? style.fg : style.bg;
        let other = _basicInfo(before, isBg, true);

        // This color and the other color
        let infos = [
            color ? _basicInfo(color, !isBg, isMarked && written[(color as any).index]) : base[pos] || _basicInfo(null, !isBg),
            (before ? last[1 - pos][other.c[0]] : base[1 - pos]) || other
        ];
        let fg = infos[pos];
        let bg = infos[1 - pos];
        let own = _contrast(fg.l, bg.l);
        let min = mathMin(MIN_CONTRAST, own);
        let pair: number[];
        let best = 0;
        let search = (fgs: number[], bgs: number[]) => {
            arrForEach(fgs, (fgIndex) => {
                arrForEach(bgs, (bgIndex) => {
                    let contrast = _contrast(rgbMap.l[fgIndex][3], rgbMap.l[bgIndex][3]);
                    if (best < min && contrast > best) {
                        pair = [fgIndex, bgIndex];
                        best = contrast;
                    }
                });
            });
        };

        search(fg.c, bg.c);
        if (best < min && own >= READABLE_CONTRAST) {
            // The colors are readable, but not with any of their own basic colors: the black text can be used, and then
            // a white background (keeping the hue of the background when the text can be made readable on it)
            let fgs = _lastResort(fg, 0);
            search(fgs, bg.c);
            search(fgs, _lastResort(bg, 7));
        }

        // The color, and the other color (or the formatter's color) when it's changed
        let result: string[] = [];
        arrForEach(infos, (info, idx) => {
            let kind = idx ? 1 - pos : pos;
            if (pair[kind] !== info.o || (!idx && color)) {
                result.push(_basicCode(pair[kind], !!kind));
                last[kind][pair[kind]] = picked = { c: info.c, l: info.l, o: pair[kind], f: info.f };
            }
        });

        return result.join(";");
    }

    // The nearest of the 256 colors (16-255), within the palette's contrast range, a text color is only the black (16)
    // when it's black, a near black text color is never black (which would not be visible)
    function _nearest256(rgb: IRgb, isBg: boolean): number {
        let minLum = isBg ? 0 : rgbMap.n;
        let maxLum = rgbMap.x;
        let inRange = (color: IRgb) => {
            let lum = _luminance(_linear(color));
            return !lum ? isBg || !(rgb.r || rgb.g || rgb.b) : (!minLum || lum >= minLum) && (!maxLum || lum <= maxLum);
        };

        let nearest = rgbToAnsi256(rgb.r, rgb.g, rgb.b);
        if (!inRange(ansi256ToRgb(nearest))) {
            // The nearest color in the range
            let nearestDist = Infinity;
            for (let idx = 16; idx < 256; idx++) {
                let color = ansi256ToRgb(idx);
                let dist = _distance(rgb, color);
                if (dist < nearestDist && inRange(color)) {
                    nearest = idx;
                    nearestDist = dist;
                }
            }
        }

        return nearest;
    }

    // The definition of the theme's color at the color level (with only the basic colors, with the default text color
    // or background, the SGR code as the base color), or null when it can't be shown
    function _colorDef(color: AnsiColor, kind: CSIColors, colorLevel: ColorLevel): IColorDef | null {
        let isBg = kind === CSIColors.SetBgColor;
        if (colorLevel >= ColorLevel.Ansi256) {
            let rgb = rgbMap.m(color, isBg);
            return { c: colorLevel === ColorLevel.Rgb ? [rgb.r, rgb.g, rgb.b] : _nearest256(rgb, isBg), s: kind };
        }

        // There are no basic underline colors
        return kind === CSIColors.UlColor ? null : { c: { b: +_pickBasic(color, isBg, {}), o: 0 } };
    }

    // The mapper of the colors in the formatted text, for each color level, the basic colors are always the palette's
    // colors
    function _mapper(colorLevel: ColorLevel): ISgrColorMapper {
        let mapper = mappers[colorLevel];
        if (!mapper) {
            mapper = mappers[colorLevel] = _newMapper(colorLevel);

            // All of the theme's own colors are the mapper's own before any text is formatted, so that they're never
            // mapped again, whichever colors were used before (with only the basic colors it doesn't use the colors that
            // the mapper remembers, see getFormatter)
            for (let code = 30; colorLevel >= ColorLevel.Ansi256 && code < 108; code++) {
                if (OWN_CODE_REGEXP.test("" + code)) {
                    mapper.own("" + code);
                }
            }
        }

        return mapper;
    }

    function _newMapper(colorLevel: ColorLevel): ISgrColorMapper {
        return (createSgrColorMapper((color: AnsiColor, kind: CSIColors, params: string, style: IAnsiStyle) => {
            if (colorLevel < ColorLevel.Ansi256) {
                // The basic color, with the other color (the text color or background) when it's changed to be
                // readable. There are no basic underline colors, so they're removed, and an underline color (which is
                // added after each escape sequence of a formatted value, see getFormatter) checks the text color or
                // background that is reset (e.g. `39`), as the other color can be changed to be readable with it
                return kind !== CSIColors.UlColor ? _pickBasic(color, kind === CSIColors.SetBgColor, style, TAGGED_REGEXP.test(params)) :
                    (style.fg && style.bg ? "" : _pickBasic(null, !!style.fg, style));
            }

            let colorDef = _colorDef(color, kind, colorLevel);

            // There are no basic underline colors, so they're removed
            return colorDef ? getAnsiCsi(colorDef, colorLevel) : "";
        }));
    }

    // The SGR sequence with the marked basic colors tagged, and the underline color after it (see getFormatter)
    function _tagMarked(_seq: string, csi: string, params: string): string {
        return csi + strReplace(params, SGR_PARAMS_REGEXP, (param: string, marked: string) => marked ? param + ":" : param) + "m\x1b[58;5;0m";
    }

    return {
        getFormatter: (colorLevel: ColorLevel, colorDef: IColorDef, reset: IColorDef): IThemeFormatter => {
            let style: IAnsiStyle = {};
            let params = getAnsiCsi(colorDef, ColorLevel.Rgb);
            let themeDef = colorDef;

            // Resolve the color at full fidelity, styles and the default (reset) colors have no color
            applySgr(style, params);

            let color = style.fg || style.bg || style.ul;
            let own: _IBasic[] = [];
            if (color && colorLevel) {
                themeDef = _colorDef(color, style.fg ? CSIColors.SetFgColor : (style.bg ? CSIColors.SetBgColor : CSIColors.UlColor), colorLevel) || colorDef;
                if (!style.ul && colorLevel < ColorLevel.Ansi256) {
                    // With only the basic colors, the formatter's color (see _pickBasic)
                    own[+!style.fg] = picked;
                }
            }

            let formatter = createAnsiFormatter(colorLevel, themeDef, reset);
            if (!colorLevel) {
                return formatter;
            }

            // Also show the colors in the formatted text (e.g. the output of another program) with the palette. The
            // formatter's color is written after the code of the default color (e.g. `\x1b[39;38;2;248;78;4m`), as the
            // mapper writes the colors that it maps, so that it's not mapped again when the formatted value is nested:
            // - the theme's own colors (the basic colors of core's formatters) are the mapper's own, which it never
            // forgets. With only the basic colors every basic color is its own, and it's only marked when the basic map
            // would map it again (e.g. a map that swaps two colors)
            // - the colors of the other color definitions are marked by mapping the color when it's used, so the
            // mapper remembers them as the other mapped colors (the last 4096), and they don't accumulate
            // With only the basic colors the mapper's memory isn't used: a marked color is mapped again unless it's one
            // of the basic colors that the basic map writes, so the output doesn't depend on the earlier calls
            let mapper = _mapper(colorLevel);
            let enable = formatter.toString();
            let seq = "\x1b[" + params + "m";
            let isOwn = colorLevel < ColorLevel.Ansi256 ? color && (color as any).index < 16 : OWN_CODE_REGEXP.test(params);
            let ownParams = color && isOwn && (colorLevel >= ColorLevel.Ansi256 || mapper.map(enable) !== enable) ? mapper.own(params) : "";
            let mark = () => color && !isOwn ? mapper.map(seq) : (ownParams ? "\x1b[" + ownParams + "m" : enable);

            return setToString({
                format: (value: string) => {
                    // Null and undefined are an empty string (as with the colors and styles)
                    value = isStrictNullOrUndefined(value) ? "" : asString(value);

                    // With only the basic colors, the colors of the value are mapped with the formatter's color and
                    // nothing that an earlier call mapped, so the marked basic colors are tagged (with an empty
                    // subparameter, e.g. `39;31:`, which _pickBasic replaces), as the mapper doesn't replace the marked
                    // colors that it remembers, and after each escape sequence an underline color checks the reset
                    // colors (see _newMapper)
                    base = own;
                    last = [[], []];
                    let isBasic = colorLevel < ColorLevel.Ansi256;

                    // With the 256 colors and true color, the formatter's color is mapped (marked) in the same call of
                    // the mapper as the value, so that a call of the formatter is one call of the mapper (a color is
                    // only forgotten after two later calls that remembered new colors, see createSgrColorMapper), and
                    // before the value, so that its marked color in the value is kept (when the mapper had forgotten
                    // it). The palette maps every color at these levels, so it's written as one escape sequence, which
                    // ends at the first "m". It's found again after the value, so that it's more recent than the colors
                    // of the value. Its marked color in the value is unmarked, so that the formatter finds its enable
                    // code at the start of the value and doesn't write it again (e.g. `red(red("x"))`), it's marked
                    // again after the value is formatted
                    let marked = "";
                    let mapped: string;
                    if (isBasic) {
                        mapped = mapper.map(value ? strReplace(value, SGR_REGEXP, _tagMarked) : value);
                    } else if (color && !isOwn) {
                        mapped = mapper.map(seq + value);
                        let end = strIndexOf(mapped, "m") + 1;
                        marked = strSubstring(mapped, 0, end);
                        mapped = strSubstring(mapped, end);
                    } else {
                        marked = mark();
                        mapped = mapper.map(value);
                    }

                    if (mapped && marked && marked !== enable) {
                        mapped = strSplit(mapped, marked).join(enable);
                    }

                    let result = formatter.format(mapped);
                    base = [];
                    if (isBasic) {
                        marked = mark();
                    } else if (color && !isOwn && marked !== enable) {
                        // The mapper still remembers the marked color (it's only forgotten after two later calls that
                        // remembered new colors), so it's found again without calling the replacer. A color that the
                        // palette maps to itself is not marked, so there's nothing to find again
                        mapper.map(marked);
                    }

                    return marked !== enable ? strSplit(result, enable).join(marked) : result;
                }
            }, mark);
        }
    };
}

/**
 * An ANSI theme for reading in a dark room, which shows the colors with the {@link LOW_LIGHT_PALETTE}: darker, less
 * saturated colors and a warm grey for the white and gray, so the output is readable without being bright. With
 * only the 16 basic colors the terminal's palette is used, so the bright colors use the normal colors, and a bright
 * color on the normal color of the same hue is the same color (e.g. `bgBlue(brightBlue("x"))` is `34` on `44`, which
 * hides the text, use another text color on a background, e.g. `bgBlue(black("x"))`). See {@link createPaletteTheme}
 * for the details.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, white } from "@nevware21/chromacon";
 * import { LOW_LIGHT_THEME } from "@nevware21/chromacon-palette";
 *
 * setTheme(LOW_LIGHT_THEME); // or setTheme("low-light")
 * console.log(white("Tests: " + red("1 failed")));
 * ```
 */
export const LOW_LIGHT_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPaletteTheme(LOW_LIGHT_PALETTE));

/**
 * An ANSI theme for color blind readers, which shows the colors with the {@link COLOR_BLIND_PALETTE}, so the colors
 * are distinct with protanopia, deuteranopia and tritanopia. With only the 16 basic colors the terminal's palette is
 * used (so the basic colors are unchanged), use a color blind palette in the terminal's settings or true color. See
 * {@link createPaletteTheme} for the details.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, green } from "@nevware21/chromacon";
 * import { COLOR_BLIND_THEME } from "@nevware21/chromacon-palette";
 *
 * setTheme(COLOR_BLIND_THEME); // or setTheme("color-blind")
 * console.log(red("1 failed") + ", " + green("27 passed"));
 * ```
 */
export const COLOR_BLIND_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPaletteTheme(COLOR_BLIND_PALETTE));
