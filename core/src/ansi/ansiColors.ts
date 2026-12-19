/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isArray, mathFloor, mathMax, mathMin, mathRound, objFreeze, strReplace, strSubstring } from "@nevware21/ts-utils";
import { IRgb } from "../interfaces/IRgb";
import { AnsiColor } from "./parseAnsiStyles";

/**
 * The default palette (xterm) used for the colors 0-15.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiColorToCss, DEFAULT_ANSI_PALETTE } from "@nevware21/chromacon";
 *
 * DEFAULT_ANSI_PALETTE[1];
 * //=> "#cd0000"
 *
 * // A brighter red, with the other default colors
 * const palette = DEFAULT_ANSI_PALETTE.slice();
 * palette[1] = "#ff5555";
 * ansiColorToCss({ type: "basic", index: 1 }, palette);
 * //=> "#ff5555"
 * ```
 */
export const DEFAULT_ANSI_PALETTE: readonly string[] = /*#__PURE__*/ objFreeze([
    "#000000", "#cd0000", "#00cd00", "#cdcd00", "#0000ee", "#cd00cd", "#00cdcd", "#e5e5e5",
    "#7f7f7f", "#ff0000", "#00ff00", "#ffff00", "#5c5cff", "#ff00ff", "#00ffff", "#ffffff"
]);

/**
 * The colors used for the basic colors 0-15, either the colors (like the {@link DEFAULT_ANSI_PALETTE}) or an object
 * with the `colors` (like the `LOW_LIGHT_PALETTE` and `COLOR_BLIND_PALETTE` of `@nevware21/chromacon-palette`), any
 * missing color uses the default color.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiColorToCss, AnsiPalette } from "@nevware21/chromacon";
 *
 * const palette: AnsiPalette = { colors: ["#101010", "#ff5555"] };
 * ansiColorToCss({ type: "basic", index: 1 }, palette);
 * //=> "#ff5555"
 * ```
 */
export type AnsiPalette = readonly string[] | { readonly colors: readonly string[] };

// A #rgb or #rrggbb color
const HEX_REGEXP = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;

function _level(n: number): number {
    return n ? 55 + n * 40 : 0;
}

function _basicColor(index: number, palette?: AnsiPalette): string {
    let colors = palette && (isArray(palette) ? palette : (palette as { colors: readonly string[] }).colors);

    // Only the colors 0-15 use the palette, even when the palette has more entries
    return (colors && index < 16 && colors[index]) || DEFAULT_ANSI_PALETTE[index];
}

// A whole number from 0 to 255, 0 for a value that is not a number
function _byte(value: number): number {
    return mathMin(255, mathMax(0, mathFloor(value) || 0));
}

function _step(value: number): number {
    // The nearest of the color cube levels 0, 95, 135, 175, 215, 255
    return value < 48 ? 0 : (value < 115 ? 1 : mathMin(5, mathFloor((value - 35) / 40)));
}

function _distance(index: number, r: number, g: number, b: number): number {
    let rgb = ansi256ToRgb(index);
    return (rgb.r - r) * (rgb.r - r) + (rgb.g - g) * (rgb.g - g) + (rgb.b - b) * (rgb.b - b);
}

/**
 * Convert a `#rgb` or `#rrggbb` color to RGB.
 * @param hex - The hex color.
 * @param defaultHex - The `#rgb` or `#rrggbb` color to use when `hex` is not a `#rgb` or `#rrggbb` color, black
 * (`#000`) is used when it's not one either.
 * @returns The red, green and blue values (0-255).
 * @since 0.2.0
 * @example
 * ```ts
 * import { hexToRgb } from "@nevware21/chromacon";
 *
 * hexToRgb("#ff8700", "#000");  // { r: 255, g: 135, b: 0 }
 * hexToRgb("#f80", "#000");     // { r: 255, g: 136, b: 0 }
 * hexToRgb("orange", "#fff");   // { r: 255, g: 255, b: 255 }
 * hexToRgb("orange", "white");  // { r: 0, g: 0, b: 0 }
 * ```
 */
export function hexToRgb(hex: string, defaultHex: string): IRgb {
    let value = strSubstring(HEX_REGEXP.test(hex) ? hex : (HEX_REGEXP.test(defaultHex) ? defaultHex : "#000"), 1);
    if (value.length === 3) {
        value = strReplace(value, /./g, "$&$&");
    }

    let num = parseInt(value, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/**
 * Convert an xterm 256 color index to RGB.
 * @param index - The color index (0-255), other values are clamped to this range.
 * @param palette - Optional hex colors (`#rgb` or `#rrggbb`) overriding the default colors 0-15 (see
 * {@link AnsiPalette}), the default color is used for any other (or missing) palette entry.
 * @returns The red, green and blue values (0-255).
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansi256ToRgb } from "@nevware21/chromacon";
 *
 * ansi256ToRgb(208);
 * //=> { r: 255, g: 135, b: 0 }
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function ansi256ToRgb(index: number, palette?: AnsiPalette): IRgb {
    index = mathMax(0, mathMin(255, mathFloor(index) || 0));
    if (index < 16) {
        return hexToRgb(_basicColor(index, palette), DEFAULT_ANSI_PALETTE[index]);
    }

    if (index < 232) {
        // 6x6x6 color cube, levels are 0, 95, 135, 175, 215, 255
        let n = index - 16;
        return { r: _level(mathFloor(n / 36)), g: _level(mathFloor(n / 6) % 6), b: _level(n % 6) };
    }

    // 24 step greyscale ramp
    let v = 8 + (index - 232) * 10;
    return { r: v, g: v, b: v };
}

/**
 * Convert an RGB color to the nearest xterm 256 color index, using the closest of the 6x6x6
 * color cube (16-231) and the greyscale ramp (232-255), the colors 0-15 are never returned as
 * they depend on the terminal palette. This is the inverse of {@link ansi256ToRgb}.
 * @param r - The red value (0-255), a missing or invalid (NaN) value is treated as 0.
 * @param g - The green value (0-255), a missing or invalid (NaN) value is treated as 0.
 * @param b - The blue value (0-255), a missing or invalid (NaN) value is treated as 0.
 * @returns The color index (16-255).
 * @since 0.2.0
 * @example
 * ```ts
 * import { rgbToAnsi256 } from "@nevware21/chromacon";
 *
 * rgbToAnsi256(255, 135, 0);   // 208
 * rgbToAnsi256(128, 128, 128); // 244
 * rgbToAnsi256(250, 10, 10);   // 196
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function rgbToAnsi256(r: number, g: number, b: number): number {
    r = r || 0;
    g = g || 0;
    b = b || 0;

    let cube = 16 + 36 * _step(r) + 6 * _step(g) + _step(b);
    let grey = 232 + mathMax(0, mathMin(23, mathRound(((r + g + b) / 3 - 8) / 10)));

    return _distance(grey, r, g, b) < _distance(cube, r, g, b) ? grey : cube;
}

/**
 * Convert an {@link AnsiColor} to a CSS color, the `basic` colors are returned from the palette
 * as-is (so any CSS color value may be used), all other colors are returned as `rgb(...)`, with whole numbers from 0
 * to 255 (other numbers are clamped, and a value that is not a number is 0). A `basic` color index outside of 0-15 is
 * converted as one of the 256 colors.
 * @param color - The color to convert.
 * @param palette - Optional CSS colors used for the `basic` colors 0-15 (see {@link AnsiPalette}), defaults to
 * {@link DEFAULT_ANSI_PALETTE}.
 * @returns The CSS color.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiColorToCss } from "@nevware21/chromacon";
 *
 * ansiColorToCss({ type: "basic", index: 1 });
 * //=> "#cd0000"
 * ansiColorToCss({ type: "ansi256", index: 208 });
 * //=> "rgb(255, 135, 0)"
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function ansiColorToCss(color: AnsiColor, palette?: AnsiPalette): string {
    let css = color.type === "basic" && _basicColor(color.index, palette);
    if (css) {
        return css;
    }

    let rgb = color.type === "rgb" ? color : ansi256ToRgb(color.index, palette);

    return "rgb(" + _byte(rgb.r) + ", " + _byte(rgb.g) + ", " + _byte(rgb.b) + ")";
}
