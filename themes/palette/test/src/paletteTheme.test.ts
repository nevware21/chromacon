/*
 * @nevware21/chromacon-palette
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, arrMap, mathMax, mathMin, objKeys, strEndsWith, strStartsWith } from "@nevware21/ts-utils";
import {
    black, red, green, yellow, blue, magenta, cyan, white, gray, brightRed, brightGreen, brightYellow, brightBlue,
    brightMagenta, brightCyan, brightWhite, bgBlack, bgRed, bgGreen, bgYellow, bgBlue, bgMagenta, bgCyan, bgWhite,
    bgGray, bgBrightRed, bgBrightGreen, bgBrightYellow, bgBrightBlue, bgBrightMagenta, bgBrightCyan, bgBrightWhite,
    bold, underline, reset, ulColor, setTheme, getTheme, registerTheme, requestTheme, setColorLevel, ColorLevel, parseAnsiStyles,
    hexToRgb, ansi256ToRgb, CSIColors, IColorDef, IRgb, DEFAULT_ANSI_PALETTE, AnsiColor, AnsiColorMap
} from "@nevware21/chromacon";
import {
    LOW_LIGHT_THEME, COLOR_BLIND_THEME, LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE, createPaletteTheme, createPaletteColorMap, IPalette
} from "../../src/index";

const FG = [
    black, red, green, yellow, blue, magenta, cyan, white,
    gray, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan, brightWhite
];

const BG = [
    bgBlack, bgRed, bgGreen, bgYellow, bgBlue, bgMagenta, bgCyan, bgWhite,
    bgGray, bgBrightRed, bgBrightGreen, bgBrightYellow, bgBrightBlue, bgBrightMagenta, bgBrightCyan, bgBrightWhite
];

function _format(theme: any, colorLevel: ColorLevel, color: IColorDef, resetDef: IColorDef): string {
    return theme.getFormatter(colorLevel, color, resetDef).format("x");
}

function _linear(value: number): number {
    value /= 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

function _luminance(rgb: number[]): number {
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

// Machado, Oliveira and Fernandes (2009) simulation of the color blindness (severity 1.0), applied to linear RGB
const CVD: { [type: string]: number[][] } = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
};

// The linear RGB of the color, as seen with the color blindness (none for normal vision)
function _linearRgb(hex: string, type?: string): number[] {
    let rgb = hexToRgb(hex, "#000");
    let lin = [_linear(rgb.r), _linear(rgb.g), _linear(rgb.b)];
    let matrix = type && CVD[type];
    if (matrix) {
        lin = arrMap([0, 1, 2], (row) => mathMax(0, mathMin(1, matrix[row][0] * lin[0] + matrix[row][1] * lin[1] + matrix[row][2] * lin[2])));
    }

    return lin;
}

// The WCAG contrast ratio of the color on black, as seen with the color blindness (none for normal vision)
function _contrast(hex: string, type?: string): number {
    return (_luminance(_linearRgb(hex, type)) + 0.05) / 0.05;
}

// The WCAG contrast ratio of the two colors
function _pairContrast(hex: string, other: string): number {
    let lum = _luminance(_linearRgb(hex));
    let otherLum = _luminance(_linearRgb(other));
    return (mathMax(lum, otherLum) + 0.05) / (mathMin(lum, otherLum) + 0.05);
}

// The WCAG contrast ratio of two of the default basic colors (the terminal's palette with only the basic colors)
function _basicContrast(index: number, other: number): number {
    return _pairContrast(DEFAULT_ANSI_PALETTE[index], DEFAULT_ANSI_PALETTE[other]);
}

function _lab(hex: string, type?: string): number[] {
    let lin = _linearRgb(hex, type);

    // Linear sRGB -> XYZ (D65) -> CIELAB
    let f = (t: number) => t > 216 / 24389 ? Math.pow(t, 1 / 3) : (24389 / 27 * t + 16) / 116;
    let x = f((0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047);
    let y = f(_luminance(lin));
    let z = f((0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883);

    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// The CIEDE2000 color difference (Sharma, Wu and Dalal 2005), about 2 is just noticeable and 10 is clearly different
function _deltaE(lab1: number[], lab2: number[]): number {
    let rad = Math.PI / 180;
    let pow7 = (v: number) => Math.pow(v, 7);
    let cBar = (Math.sqrt(lab1[1] * lab1[1] + lab1[2] * lab1[2]) + Math.sqrt(lab2[1] * lab2[1] + lab2[2] * lab2[2])) / 2;
    let g = 0.5 * (1 - Math.sqrt(pow7(cBar) / (pow7(cBar) + pow7(25))));
    let a1 = (1 + g) * lab1[1];
    let a2 = (1 + g) * lab2[1];
    let c1 = Math.sqrt(a1 * a1 + lab1[2] * lab1[2]);
    let c2 = Math.sqrt(a2 * a2 + lab2[2] * lab2[2]);
    let hue = (b: number, a: number) => (!a && !b) ? 0 : (Math.atan2(b, a) / rad + 360) % 360;
    let h1 = hue(lab1[2], a1);
    let h2 = hue(lab2[2], a2);
    let dh = c1 * c2 ? h2 - h1 : 0;
    dh += dh > 180 ? -360 : (dh < -180 ? 360 : 0);

    let dL = lab2[0] - lab1[0];
    let dC = c2 - c1;
    let dH = 2 * Math.sqrt(c1 * c2) * Math.sin(dh * rad / 2);
    let lBar = (lab1[0] + lab2[0]) / 2;
    let cBarP = (c1 + c2) / 2;
    let hBar = h1 + h2;
    if (c1 * c2) {
        hBar = (Math.abs(h1 - h2) > 180 ? hBar + (hBar < 360 ? 360 : -360) : hBar) / 2;
    }

    let t = 1 - 0.17 * Math.cos((hBar - 30) * rad) + 0.24 * Math.cos(2 * hBar * rad) + 0.32 * Math.cos((3 * hBar + 6) * rad) -
        0.20 * Math.cos((4 * hBar - 63) * rad);
    let sL = 1 + 0.015 * (lBar - 50) * (lBar - 50) / Math.sqrt(20 + (lBar - 50) * (lBar - 50));
    let sC = 1 + 0.045 * cBarP;
    let sH = 1 + 0.015 * cBarP * t;
    let rT = -Math.sin(2 * 30 * Math.exp(-Math.pow((hBar - 275) / 25, 2)) * rad) * 2 * Math.sqrt(pow7(cBarP) / (pow7(cBarP) + pow7(25)));

    return Math.sqrt(Math.pow(dL / sL, 2) + Math.pow(dC / sC, 2) + Math.pow(dH / sH, 2) + rT * (dC / sC) * (dH / sH));
}

// The smallest difference between any two of the colors with the vision (none for normal vision)
function _minDeltaE(palette: readonly string[], indexes: number[], type?: string): number {
    let min = Infinity;
    arrForEach(indexes, (a, idx) => {
        for (let lp = idx + 1; lp < indexes.length; lp++) {
            min = mathMin(min, _deltaE(_lab(palette[a], type), _lab(palette[indexes[lp]], type)));
        }
    });

    return min;
}

// The smallest difference of the pairs of a normal color (1-7) and a bright color (8-15, including the gray) of
// different colors (e.g. the green and the bright red, or the white and the gray) and of the gray with the bright
// colors, with the vision (none for normal vision)
function _minCrossDeltaE(palette: readonly string[], type?: string): number {
    let min = Infinity;
    for (let a = 1; a < 8; a++) {
        for (let b = 8; b < 16; b++) {
            if ((a & 7) !== (b & 7)) {
                min = mathMin(min, _deltaE(_lab(palette[a], type), _lab(palette[b], type)));
            }
        }
    }

    for (let b = 9; b < 16; b++) {
        min = mathMin(min, _deltaE(_lab(palette[8], type), _lab(palette[b], type)));
    }

    return min;
}

// The difference (rounded to 1 decimal) of two of the colors with the vision (none for normal vision)
function _pairDeltaE(palette: readonly string[], a: number, b: number, type?: string): number {
    return Math.round(_deltaE(_lab(palette[a], type), _lab(palette[b], type)) * 10) / 10;
}

// The smallest difference of the normal and the bright variant of the same color (e.g. the green and the bright
// green), with the vision (none for normal vision)
function _minSameDeltaE(palette: readonly string[], type?: string): number {
    let min = Infinity;
    for (let a = 1; a < 8; a++) {
        min = mathMin(min, _deltaE(_lab(palette[a], type), _lab(palette[a + 8], type)));
    }

    return min;
}

// The CIELAB chroma of the color
function _chroma(hex: string): number {
    let lab = _lab(hex);
    return Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]);
}

// The CIELAB hue (degrees) of the color
function _hue(hex: string): number {
    let lab = _lab(hex);
    return Math.atan2(lab[2], lab[1]) * 180 / Math.PI;
}

function _hex(rgb: IRgb): string {
    return "#" + arrMap([rgb.r, rgb.g, rgb.b], (value) => (value < 16 ? "0" : "") + value.toString(16)).join("");
}

// The theme's 256 colors of the 16 colors, as used with ColorLevel.Ansi256
function _theme256(theme: any): string[] {
    return arrMap(FG, (fn, idx) => {
        let fg = parseAnsiStyles(_format(theme, ColorLevel.Ansi256, { c: idx, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }))[0].style.fg as any;
        return _hex(ansi256ToRgb(fg.index));
    });
}

// The theme's own color, which is written after the default color (39 or 49), which marks it as the theme's own
function _rgbCode(isBg: boolean, rgb: IRgb): string {
    return "\x1b[" + (isBg ? "49;48" : "39;38") + ";2;" + rgb.r + ";" + rgb.g + ";" + rgb.b + "mx\x1b[" + (isBg ? 49 : 39) + "m";
}

// The lightness (CIELAB L*) of the mapped 256 color
function _lightness(mapColor: AnsiColorMap, index: number): number {
    return _lab(_hex(mapColor({ type: "ansi256", index }, false) as any))[0];
}

// Returns true when the values only increase or only decrease (allowing for the tolerance)
function _isMonotone(values: number[], tolerance: number): boolean {
    let up = true;
    let down = true;
    for (let lp = 1; lp < values.length; lp++) {
        up = up && values[lp] >= values[lp - 1] - tolerance;
        down = down && values[lp] <= values[lp - 1] + tolerance;
    }

    return up || down;
}

describe("Palette themes", () => {
    afterEach(() => {
        registerTheme("low-light", LOW_LIGHT_THEME);
        registerTheme("color-blind", COLOR_BLIND_THEME);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    describe("selecting", () => {
        it("should export frozen themes, as a registered theme is shared", () => {
            assert.isTrue(Object.isFrozen(LOW_LIGHT_THEME));
            assert.isTrue(Object.isFrozen(COLOR_BLIND_THEME));
        });

        it("should register the themes when the package is loaded", () => {
            assert.isTrue(setTheme("low-light"));
            assert.equal(getTheme(), LOW_LIGHT_THEME);

            assert.isTrue(setTheme("Color-Blind"));
            assert.equal(getTheme(), COLOR_BLIND_THEME);
        });

        it("should complete a request for the themes", () => {
            let results: any[] = [];
            arrForEach(["low-light", "color-blind"], (name) => {
                requestTheme(name, null, (isAvailable) => {
                    results.push(name + " " + isAvailable);
                });
            });

            assert.deepEqual(results, ["low-light true", "color-blind true"]);
            assert.equal(getTheme(), COLOR_BLIND_THEME);
        });

        it("should use the color level set after selecting the theme", () => {
            setColorLevel(ColorLevel.Rgb);
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.equal(brightRed("x"), "\x1b[31mx\x1b[39m");
        });
    });

    describe("low-light", () => {
        beforeEach(() => {
            setTheme(LOW_LIGHT_THEME);
        });

        it("should use the palette with true color", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;208;94;96mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;2;208;94;96mx\x1b[49m");
            assert.equal(white("x"), "\x1b[39;38;2;164;160;151mx\x1b[39m");

            arrForEach(FG, (fn, idx) => {
                assert.equal(fn("x"), _rgbCode(false, hexToRgb(LOW_LIGHT_PALETTE.colors[idx], "#000")), "color " + idx);
                assert.equal(BG[idx]("x"), _rgbCode(true, hexToRgb(LOW_LIGHT_PALETTE.colors[idx], "#000")), "background " + idx);
            });
        });

        it("should use the nearest 256 colors, which are all different", () => {
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;167mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;5;167mx\x1b[49m");

            let codes: { [code: string]: number } = {};
            arrForEach(FG, (fn, idx) => {
                let code = fn("x");
                assert.isTrue(strStartsWith(code, "\x1b[39;38;5;") && strEndsWith(code, "mx\x1b[39m"), code);
                assert.isUndefined(codes[code], "color " + idx + " should not be the same as color " + codes[code]);
                codes[code] = idx;
            });
        });

        it("should use the normal colors for the bright colors with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
            assert.equal(brightRed("x"), "\x1b[31mx\x1b[39m");
            assert.equal(brightWhite("x"), "\x1b[37mx\x1b[39m");
            assert.equal(gray("x"), "\x1b[90mx\x1b[39m");
            assert.equal(bgBrightGreen("x"), "\x1b[42mx\x1b[49m");
            assert.equal(bgGray("x"), "\x1b[100mx\x1b[49m");
            assert.equal(bgBlack("x"), "\x1b[40mx\x1b[49m");
        });

        it("should restore the nested colors", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("a " + red("b") + " c"), "\x1b[39;38;2;164;160;151ma \x1b[39;38;2;208;94;96mb\x1b[39;38;2;164;160;151m c\x1b[39m");
            assert.equal(bgBlue(black("a " + bgRed("b") + " c")),
                "\x1b[49;48;2;13;146;216m\x1b[39;38;2;0;0;0ma \x1b[49;48;2;208;94;96mb\x1b[49;48;2;13;146;216m c\x1b[39m\x1b[49m");

            setColorLevel(ColorLevel.Basic);
            assert.equal(white("a " + brightRed("b") + " c"), "\x1b[37ma \x1b[31mb\x1b[37m c\x1b[39m");
        });

        it("should have a lower contrast on black than the default colors, which is still readable", () => {
            arrForEach(LOW_LIGHT_PALETTE.colors, (color, idx) => {
                if (idx) {
                    let contrast = _contrast(color);
                    assert.isTrue(contrast >= 4.5 && contrast <= 11.25, "color " + idx + " " + color + " is " + contrast + ":1");
                }
            });

            // The default bright white
            assert.equal(_contrast(DEFAULT_ANSI_PALETTE[15]), 21);
        });

        it("should keep the colors distinct", () => {
            arrForEach([LOW_LIGHT_PALETTE.colors, _theme256(LOW_LIGHT_THEME)], (palette) => {
                assert.isTrue(_minDeltaE(palette, [1, 2, 3, 4, 5, 6, 7]) >= 16);
                assert.isTrue(_minDeltaE(palette, [9, 10, 11, 12, 13, 14, 15]) >= 16);
            });

            arrForEach(["protanopia", "deuteranopia", "tritanopia"], (type) => {
                assert.isTrue(_minDeltaE(LOW_LIGHT_PALETTE.colors, [1, 2, 3, 4, 5, 6, 7], type) >= 7.5, type);
                assert.isTrue(_minDeltaE(LOW_LIGHT_PALETTE.colors, [9, 10, 11, 12, 13, 14, 15], type) >= 7.5, type);
            });

            // With the 256 colors, some are less distinct with color blindness, e.g. the magenta (139) and the bright cyan
            // (37) with deuteranopia (6.3 with true color)
            let palette256 = _theme256(LOW_LIGHT_THEME);
            assert.equal(_pairDeltaE(palette256, 5, 14, "deuteranopia"), 0.6);
            assert.equal(_pairDeltaE(LOW_LIGHT_PALETTE.colors, 5, 14, "deuteranopia"), 6.3);
        });

        it("should keep the normal and bright colors of different colors distinct", () => {
            // Including the white and the gray (9.1 apart), and the white and the bright white are greys
            assert.isTrue(_minCrossDeltaE(LOW_LIGHT_PALETTE.colors) >= 9, "normal " + _minCrossDeltaE(LOW_LIGHT_PALETTE.colors));
            assert.equal(_pairDeltaE(LOW_LIGHT_PALETTE.colors, 7, 8), 9.1);
            arrForEach(["protanopia", "deuteranopia", "tritanopia"], (type) => {
                let min = _minCrossDeltaE(LOW_LIGHT_PALETTE.colors, type);
                assert.isTrue(min >= 6, type + " " + min);
            });
        });

        it("should keep the normal and bright variants of the same color distinct", () => {
            assert.isTrue(_minSameDeltaE(LOW_LIGHT_PALETTE.colors) >= 8, "normal " + _minSameDeltaE(LOW_LIGHT_PALETTE.colors));
            arrForEach(["protanopia", "deuteranopia", "tritanopia"], (type) => {
                let min = _minSameDeltaE(LOW_LIGHT_PALETTE.colors, type);
                assert.isTrue(min >= 6, type + " " + min);
            });

            // e.g. the default white and bright white
            assert.isTrue(_minSameDeltaE(DEFAULT_ANSI_PALETTE) < 6);
        });
    });

    describe("color-blind", () => {
        beforeEach(() => {
            setTheme(COLOR_BLIND_THEME);
        });

        it("should use the palette with true color", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;248;78;4mx\x1b[39m");
            assert.equal(green("x"), "\x1b[39;38;2;0;175;113mx\x1b[39m");
            assert.equal(bgGreen("x"), "\x1b[49;48;2;0;175;113mx\x1b[49m");

            arrForEach(FG, (fn, idx) => {
                assert.equal(fn("x"), _rgbCode(false, hexToRgb(COLOR_BLIND_PALETTE.colors[idx], "#000")), "color " + idx);
                assert.equal(BG[idx]("x"), _rgbCode(true, hexToRgb(COLOR_BLIND_PALETTE.colors[idx], "#000")), "background " + idx);
            });
        });

        it("should use the nearest 256 colors, which are all different", () => {
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;202mx\x1b[39m");
            assert.equal(green("x"), "\x1b[39;38;5;35mx\x1b[39m");

            let codes: { [code: string]: number } = {};
            arrForEach(BG, (fn, idx) => {
                let code = fn("x");
                assert.isTrue(strStartsWith(code, "\x1b[49;48;5;") && strEndsWith(code, "mx\x1b[49m"), code);
                assert.isUndefined(codes[code], "background " + idx + " should not be the same as background " + codes[code]);
                codes[code] = idx;
            });
        });

        it("should use the terminal's palette with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
            assert.equal(brightRed("x"), "\x1b[91mx\x1b[39m");
            assert.equal(bgBrightWhite("x"), "\x1b[107mx\x1b[49m");
        });

        it("should be readable on black, including with color blindness", () => {
            arrForEach(COLOR_BLIND_PALETTE.colors, (color, idx) => {
                if (idx) {
                    assert.isTrue(_contrast(color) >= 5, "color " + idx + " " + color + " is " + _contrast(color) + ":1");
                    arrForEach(["protanopia", "deuteranopia", "tritanopia"], (type) => {
                        assert.isTrue(_contrast(color, type) >= 4.3, type + " color " + idx + " is " + _contrast(color, type) + ":1");
                    });
                }
            });

            // Protanopia darkens the default red
            assert.isTrue(_contrast(DEFAULT_ANSI_PALETTE[1], "protanopia") < 2.5);
        });

        it("should keep the colors distinct with color blindness, unlike the default colors", () => {
            let palette256 = _theme256(COLOR_BLIND_THEME);
            arrForEach([undefined, "protanopia", "deuteranopia", "tritanopia"], (type) => {
                assert.isTrue(_minDeltaE(COLOR_BLIND_PALETTE.colors, [1, 2, 3, 4, 5, 6, 7], type) >= 12, type);
                assert.isTrue(_minDeltaE(COLOR_BLIND_PALETTE.colors, [9, 10, 11, 12, 13, 14, 15], type) >= 12, type);

                // The errors (red), warnings (yellow) and successes (green)
                assert.isTrue(_minDeltaE(COLOR_BLIND_PALETTE.colors, [1, 2, 3], type) >= 16.5, type);
                assert.isTrue(_minDeltaE(COLOR_BLIND_PALETTE.colors, [9, 10, 11], type) >= 16.5, type);

                // With the 256 colors, any two of the colors 1-7 (or of the bright colors 9-15)
                assert.isTrue(_minDeltaE(palette256, [1, 2, 3, 4, 5, 6, 7], type) >= 10, type);
                assert.isTrue(_minDeltaE(palette256, [9, 10, 11, 12, 13, 14, 15], type) >= 10, type);
            });

            // Some of the other pairs are closer with the 256 colors, e.g. the cyan (81) and the bright cyan (153) with
            // protanopia
            assert.equal(_pairDeltaE(palette256, 6, 14, "protanopia"), 1.8);
            assert.equal(_pairDeltaE(COLOR_BLIND_PALETTE.colors, 6, 14, "protanopia"), 6.3);

            // The default green and yellow are almost the same with protanopia
            assert.isTrue(_minDeltaE(DEFAULT_ANSI_PALETTE, [2, 3], "protanopia") < 4);
            assert.isTrue(_minDeltaE(DEFAULT_ANSI_PALETTE, [2, 3], "deuteranopia") < 9);
        });

        it("should keep the normal and bright colors of different colors distinct with color blindness", () => {
            arrForEach([undefined, "protanopia", "deuteranopia", "tritanopia"], (type) => {
                let min = _minCrossDeltaE(COLOR_BLIND_PALETTE.colors, type);
                assert.isTrue(min >= 8.5, type + " " + min);
            });

            // Including the white and the bright magenta with deuteranopia
            assert.equal(_pairDeltaE(COLOR_BLIND_PALETTE.colors, 7, 13, "deuteranopia"), 8.6);

            // e.g. the default yellow and bright green with deuteranopia
            assert.isTrue(_minCrossDeltaE(DEFAULT_ANSI_PALETTE, "deuteranopia") < 4);
        });

        it("should match the documented differences of the colors", () => {
            // The smallest difference between a normal and a bright color of different colors, or the gray and a bright
            // color, by vision (normal, protanopia, deuteranopia and tritanopia), see docs/Themes.md
            let expected: [readonly string[], number[]][] = [
                [DEFAULT_ANSI_PALETTE, [20.8, 6.7, 3.2, 10.0]],
                [LOW_LIGHT_PALETTE.colors, [9.1, 6.2, 6.2, 7.3]],
                [COLOR_BLIND_PALETTE.colors, [13.5, 11.3, 8.6, 9.7]]
            ];
            arrForEach(expected, (entry) => {
                arrForEach([undefined, "protanopia", "deuteranopia", "tritanopia"], (type, idx) => {
                    assert.equal(Math.round(_minCrossDeltaE(entry[0], type) * 10) / 10, entry[1][idx], entry[0][1] + " " + type);
                });
            });
        });

        it("should keep the normal and bright variants of the same color distinct with color blindness", () => {
            assert.isTrue(_minSameDeltaE(COLOR_BLIND_PALETTE.colors) >= 8, "normal " + _minSameDeltaE(COLOR_BLIND_PALETTE.colors));
            arrForEach(["protanopia", "deuteranopia", "tritanopia"], (type) => {
                let min = _minSameDeltaE(COLOR_BLIND_PALETTE.colors, type);
                assert.isTrue(min >= 6, type + " " + min);
            });
        });
    });

    describe("createPaletteTheme", () => {
        it("should use the default colors for the missing or invalid colors", () => {
            setTheme(createPaletteTheme({ colors: ["", "#ff5555", "red", "#ff8"] }));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(black("x"), "\x1b[39;38;2;0;0;0mx\x1b[39m");
            assert.equal(red("x"), "\x1b[39;38;2;255;85;85mx\x1b[39m");
            assert.equal(green("x"), "\x1b[39;38;2;0;205;0mx\x1b[39m");
            assert.equal(yellow("x"), "\x1b[39;38;2;255;255;136mx\x1b[39m");
            assert.equal(blue("x"), "\x1b[39;38;2;0;0;238mx\x1b[39m");

            setTheme(createPaletteTheme(null as any));
            assert.equal(red("x"), "\x1b[39;38;2;205;0;0mx\x1b[39m");
        });

        it("should use the basic map with only the basic colors", () => {
            setTheme(createPaletteTheme({ colors: COLOR_BLIND_PALETTE.colors, basic: [9, -1, 16, 2.5, NaN] }));
            setColorLevel(ColorLevel.Basic);
            assert.equal(black("x"), "\x1b[91mx\x1b[39m");
            assert.equal(bgBlack("x"), "\x1b[101mx\x1b[49m");

            // The invalid and missing entries use the same color
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
            assert.equal(green("x"), "\x1b[32mx\x1b[39m");
            assert.equal(yellow("x"), "\x1b[32mx\x1b[39m");
            assert.equal(blue("x"), "\x1b[34mx\x1b[39m");
            assert.equal(magenta("x"), "\x1b[35mx\x1b[39m");
            assert.equal(bgCyan("x"), "\x1b[46mx\x1b[49m");

            // The basic map is not used with the 256 colors
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(black("x"), "\x1b[39;38;5;16mx\x1b[39m");
        });

        it("should use the same color for a null basic map or entries", () => {
            arrForEach([createPaletteTheme(null as any), createPaletteTheme({ colors: [], basic: null as any }),
                createPaletteTheme({ colors: [], basic: [null, null, "", false, [] as any, undefined] as any })], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);
                assert.equal(red("x"), "\x1b[31mx\x1b[39m");
                assert.equal(black("x"), "\x1b[30mx\x1b[39m");
                assert.equal(yellow("x"), "\x1b[33mx\x1b[39m");
                assert.equal(brightRed("x"), "\x1b[91mx\x1b[39m");
            });
        });

        it("should limit the contrast settings to 1-21", () => {
            let hex = (color: any) => "#" + arrMap([color.r, color.g, color.b], (value: number) => (value < 16 ? "0" : "") + value.toString(16)).join("");
            let toWhite = createPaletteColorMap({ colors: [], minContrast: 30 });
            assert.equal(_contrast(hex(toWhite({ type: "basic", index: 8 }, false))), 21);

            // An invalid or too low maximum is no maximum, and the minimum is never above the maximum
            arrForEach([0, 0.5, NaN, -1], (maxContrast) => {
                let mapColor = createPaletteColorMap({ colors: [], maxContrast });
                assert.deepEqual(mapColor({ type: "basic", index: 15 }, false), { type: "rgb", r: 255, g: 255, b: 255 }, "" + maxContrast);
            });

            let both = createPaletteColorMap({ colors: [], minContrast: 10, maxContrast: 5 });
            let contrast = _contrast(hex(both({ type: "basic", index: 4 }, false)));
            assert.isTrue(contrast >= 4.9 && contrast <= 5.1, "" + contrast);

            setTheme(createPaletteTheme({ colors: [], minContrast: 21 }));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(gray("x"), "\x1b[39;38;2;255;255;255mx\x1b[39m");
        });

        it("should read the palette when the theme is created", () => {
            let colors = ["", "#ff5555"];
            let basic = [0, 9];
            let palette: IPalette = { colors: colors, basic: basic, maxContrast: 0 };
            setTheme(createPaletteTheme(palette));
            colors[1] = "#000001";
            basic[1] = 4;
            palette.maxContrast = 2;

            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;255;85;85mx\x1b[39m");
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[91mx\x1b[39m");
        });

        it("should map the 256 color and true color definitions", () => {
            const fg = { s: CSIColors.FgDefault };
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Rgb, { c: 1, s: CSIColors.SetFgColor }, fg), "\x1b[39;38;2;248;78;4mx\x1b[39m");
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Ansi256, { c: 9, s: CSIColors.SetFgColor }, fg), "\x1b[39;38;5;208mx\x1b[39m");

            // The default bright red (196 and 255, 0, 0) is the palette's bright red
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Rgb, { c: 196, s: CSIColors.SetFgColor }, fg), "\x1b[39;38;2;248;132;44mx\x1b[39m");
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Rgb, { c: [255, 0, 0], s: CSIColors.SetBgColor }, { s: CSIColors.BgDefault }),
                "\x1b[49;48;2;248;132;44mx\x1b[49m");

            // With only the basic colors, the nearest basic color (and the basic map), which is marked (other than a
            // basic color)
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Basic, { c: 1, s: CSIColors.SetFgColor }, fg), "\x1b[31mx\x1b[39m");
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Basic, { c: [250, 10, 10], s: CSIColors.SetFgColor }, fg), "\x1b[39;91mx\x1b[39m");
            assert.equal(_format(LOW_LIGHT_THEME, ColorLevel.Basic, { c: [250, 10, 10], s: CSIColors.SetFgColor }, fg), "\x1b[39;31mx\x1b[39m");
        });

        it("should map the underline colors", () => {
            const ul = { s: CSIColors.UlDefaultColor };
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Rgb, { c: 1, s: CSIColors.UlColor }, ul), "\x1b[59;58;2;248;78;4mx\x1b[59m");
            assert.equal(_format(LOW_LIGHT_THEME, ColorLevel.Ansi256, { c: 1, s: CSIColors.UlColor }, ul), "\x1b[59;58;5;167mx\x1b[59m");
            assert.equal(_format(LOW_LIGHT_THEME, ColorLevel.Basic, { c: 9, s: CSIColors.UlColor }, ul), "x");

            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(ulColor("x"), "x");
        });

        it("should not change the styles or resets", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(bold("x"), "\x1b[1mx\x1b[22m");
            assert.equal(reset("x"), "\x1b[0mx\x1b[0m");
            assert.deepEqual(parseAnsiStyles(bold(red("x"))), [{ text: "x", style: { bold: true, fg: { type: "rgb", r: 208, g: 94, b: 96 } } }]);
        });

        it("should return the codes when used as a string", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(`${red}Error${reset}`, "\x1b[39;38;2;248;78;4mError\x1b[0m");
            assert.equal(String(bold), "\x1b[1m");
        });

        it("should not format when the color level is none", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.None);
            assert.equal(red("x"), "x");
            assert.equal(_format(LOW_LIGHT_THEME, ColorLevel.None, { c: 1, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }), "x");
        });
    });

    describe("createPaletteColorMap", () => {
        const RGB = (color: AnsiColor) => color as { type: "rgb" } & IRgb;

        it("should map the default colors to exactly the palette's colors", () => {
            arrForEach([LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE], (palette) => {
                let mapColor = createPaletteColorMap(palette);
                arrForEach(palette.colors, (color, idx) => {
                    let expected = hexToRgb(color, "#000");
                    let rgb = ansi256ToRgb(idx);
                    arrForEach([{ type: "basic", index: idx }, { type: "rgb", r: rgb.r, g: rgb.g, b: rgb.b }] as AnsiColor[], (input) => {
                        let mapped = RGB(mapColor(input, false));
                        assert.deepEqual([mapped.type, mapped.r, mapped.g, mapped.b], ["rgb", expected.r, expected.g, expected.b], color + " " + JSON.stringify(input));
                    });
                });

                // The 256 colors that are the same as the default bright colors (red, green, yellow and white)
                arrForEach([[196, 9], [46, 10], [226, 11], [231, 15]], (entry) => {
                    let expected = hexToRgb(palette.colors[entry[1]], "#000");
                    let mapped = RGB(mapColor({ type: "ansi256", index: entry[0] }, false));
                    assert.deepEqual([mapped.r, mapped.g, mapped.b], [expected.r, expected.g, expected.b], "256 color " + entry[0]);
                });
            });
        });

        it("should map the colors between the default colors smoothly", () => {
            let mapColor = createPaletteColorMap(COLOR_BLIND_PALETTE);
            let previous: IRgb | undefined;
            for (let value = 0; value <= 255; value++) {
                // A gradient from black to the bright green, each step moves the mapped color a little (the most
                // between the green and the bright green, which are further apart in the palette)
                let mapped = RGB(mapColor({ type: "rgb", r: 0, g: value, b: 0 }, false));
                if (previous) {
                    let step = Math.abs(mapped.r - previous.r) + Math.abs(mapped.g - previous.g) + Math.abs(mapped.b - previous.b);
                    assert.isTrue(step <= 20, "step at " + value + " is " + step);
                }

                previous = mapped;
            }

            // A green between the default green and bright green moves toward blue, like the palette's greens
            let between = RGB(mapColor({ type: "rgb", r: 0, g: 230, b: 0 }, false));
            assert.isTrue(between.b > 100, JSON.stringify(between));
        });

        it("should keep the hue order of the colors between the red and the yellow", () => {
            arrForEach([LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE], (palette) => {
                let mapColor = createPaletteColorMap(palette);
                arrForEach([255, 205], (redValue) => {
                    // A gradient from the (bright) red to the (bright) yellow, the hue of the mapped colors only
                    // increases (allowing for the rounding)
                    let highest = -Infinity;
                    for (let value = 0; value <= redValue; value += 5) {
                        let hue = _hue(_hex(RGB(mapColor({ type: "rgb", r: redValue, g: value, b: 0 }, false))));
                        assert.isTrue(hue >= highest - 1, "hue at " + redValue + "," + value + " is " + hue + " after " + highest);
                        highest = mathMax(highest, hue);
                    }
                });

                // The orange (214) stays nearer to the palette's yellow than to its red (as it is with the default
                // colors), and the dark orange (208) is not shown as the red
                let redLab = _lab(palette.colors[1]);
                let orange = _lab(_hex(RGB(mapColor({ type: "ansi256", index: 214 }, false))));
                let darkOrange = _lab(_hex(RGB(mapColor({ type: "ansi256", index: 208 }, false))));
                assert.isTrue(_deltaE(orange, _lab(palette.colors[3])) < _deltaE(orange, redLab), "214");
                assert.isTrue(_deltaE(darkOrange, redLab) >= 15, "208 is " + _deltaE(darkOrange, redLab) + " from the red");
            });
        });

        it("should keep the lightness order of the colors between the default colors", () => {
            arrForEach([LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE], (palette) => {
                let mapColor = createPaletteColorMap(palette);
                let noMinimum = createPaletteColorMap({ colors: palette.colors, maxContrast: palette.maxContrast });

                // The 256 colors between the neighboring hues at full brightness (e.g. from 196, the bright red, to 226, the
                // bright yellow, and from 51, the bright cyan, to 21) change their lightness in one direction (allowing for
                // the rounding)
                arrForEach([[196, 202, 208, 214, 220, 226], [226, 190, 154, 118, 82, 46], [46, 47, 48, 49, 50, 51],
                    [51, 45, 39, 33, 27, 21], [21, 57, 93, 129, 165, 201], [201, 200, 199, 198, 197, 196]], (colors) => {
                    let values = arrMap(colors, (index) => _lightness(mapColor, index));
                    assert.isTrue(_isMonotone(values, 1), colors.join(", ") + " are " + values.join(", "));
                });

                // The orange 214 is between the palette's bright red and bright yellow
                let orange = _lightness(mapColor, 214);
                assert.isTrue(orange > _lab(palette.colors[9])[0] && orange < _lab(palette.colors[11])[0], "214 is " + orange);

                // The brightness ramps (the darker colors of the same hue and saturation) in true color only get lighter
                // (allowing for the rounding)
                arrForEach([[255, 0, 0], [255, 175, 0], [64, 160, 255], [0, 255, 200], [200, 100, 255], [255, 200, 200], [120, 140, 100]], (rgb) => {
                    let prev = 0;
                    for (let step = 1; step <= 32; step++) {
                        let mapped = RGB(noMinimum({ type: "rgb", r: Math.round(rgb[0] * step / 32), g: Math.round(rgb[1] * step / 32), b: Math.round(rgb[2] * step / 32) }, false));
                        let value = _lab(_hex(mapped))[0];
                        assert.isTrue(value >= prev - 0.5, rgb.join(", ") + " at " + step + " is " + value + " after " + prev);
                        prev = value;
                    }
                });
            });

            // The low-light orange 214 (#ffaf00) is lighter than the palette's red and yellow (it was #a76831, 4.67:1)
            let orange = _lightness(createPaletteColorMap(LOW_LIGHT_PALETTE), 214);
            assert.isTrue(orange > _lab(LOW_LIGHT_PALETTE.colors[1])[0] && orange > _lab(LOW_LIGHT_PALETTE.colors[3])[0], "214 is " + orange);
        });

        it("should not change the colors with the default palette", () => {
            // The lightness and the hue change in proportion to the change of the default colors, which is none
            arrForEach([createPaletteColorMap({ colors: DEFAULT_ANSI_PALETTE }), createPaletteColorMap({ colors: [] })], (mapColor) => {
                for (let idx = 16; idx < 256; idx++) {
                    let rgb = ansi256ToRgb(idx);
                    assert.deepEqual(mapColor({ type: "ansi256", index: idx }, false), { type: "rgb", r: rgb.r, g: rgb.g, b: rgb.b }, "256 color " + idx);
                }
            });
        });

        it("should not change any true color with the default palette", () => {
            // The conversion to OKLab and back is exact for every color (it moved e.g. 3, 0, 228 to 2, 0, 228)
            let mapColor = createPaletteColorMap({ colors: DEFAULT_ANSI_PALETTE });
            let changed: string[] = [];
            let check = (r: number, g: number, b: number) => {
                let mapped = RGB(mapColor({ type: "rgb", r, g, b }, false));
                if (mapped.r !== r || mapped.g !== g || mapped.b !== b) {
                    changed.push(r + "," + g + "," + b + " is " + mapped.r + "," + mapped.g + "," + mapped.b);
                }
            };

            for (let r = 0; r < 256; r += 6) {
                for (let g = 0; g < 256; g += 6) {
                    for (let b = 0; b < 256; b += 6) {
                        check(r, g, b);
                    }
                }
            }

            arrForEach([[3, 0, 228], [3, 0, 231], [3, 0, 240], [1, 2, 3], [254, 253, 1], [9, 200, 255]], (rgb) => {
                check(rgb[0], rgb[1], rgb[2]);
            });

            assert.deepEqual(changed, []);
        });

        it("should not map a near black text color to black", () => {
            // The near black colors that the low-light palette maps to black (e.g. 0, 1, 1) are still lightened to the
            // minimum contrast, only black stays black
            arrForEach([LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE, { colors: [], minContrast: 3 }], (palette) => {
                let mapColor = createPaletteColorMap(palette);
                let minimum = palette.minContrast || 1;
                for (let r = 0; r < 16; r++) {
                    for (let g = 0; g < 16; g++) {
                        for (let b = 0; b < 16; b++) {
                            let mapped = RGB(mapColor({ type: "rgb", r, g, b }, false));
                            if (r || g || b) {
                                assert.isTrue(!!(mapped.r || mapped.g || mapped.b) && _contrast(_hex(mapped)) >= minimum, r + "," + g + "," + b + " is " + JSON.stringify(mapped));
                            } else {
                                assert.deepEqual([mapped.r, mapped.g, mapped.b], [0, 0, 0]);
                            }
                        }
                    }
                }
            });

            // Also with the low-light theme, as the text and with the 256 colors, while a near black background stays black
            setTheme(LOW_LIGHT_THEME);
            arrForEach([ColorLevel.Rgb, ColorLevel.Ansi256], (colorLevel) => {
                setColorLevel(colorLevel);
                arrForEach(["0;1;1", "1;1;0"], (rgb) => {
                    let fg = parseAnsiStyles(white("a\x1b[38;2;" + rgb + "mb"))[1].style.fg as any;
                    let color = fg.type === "rgb" ? fg : ansi256ToRgb(fg.index);
                    assert.isTrue(_contrast(_hex(color)) >= 4.5, rgb + " is " + JSON.stringify(fg) + " at " + colorLevel);
                });

                assert.deepEqual(parseAnsiStyles(white("a\x1b[38;2;0;0;0mb"))[1].style.fg, colorLevel === ColorLevel.Rgb ? { type: "rgb", r: 0, g: 0, b: 0 } : { type: "ansi256", index: 16 });
            });

            // With the 256 colors a near black text color is never the black (16) with the color blind palette either
            // (which has no minimum contrast), it's the darkest grey (232), like the gray with only the basic colors,
            // while the black text and a near black background can be the black
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(bold("\x1b[38;2;3;3;3mx"), "\x1b[1m\x1b[39;38;5;232mx\x1b[22m");
            assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Ansi256, { c: [1, 0, 0], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }), "\x1b[39;38;5;232mx\x1b[39m");
            let check = (r: number, g: number, b: number) => {
                let fg = parseAnsiStyles(bold("\x1b[38;2;" + r + ";" + g + ";" + b + "mx"))[0].style.fg as any;
                assert.equal(fg.index === 16, !(r || g || b), r + "," + g + "," + b + " is " + fg.index);
            };
            for (let r = 0; r < 24; r += 3) {
                for (let g = 0; g < 24; g += 3) {
                    for (let b = 0; b < 24; b += 3) {
                        check(r, g, b);
                    }
                }
            }

            arrForEach([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1], [2, 0, 1], [23, 23, 23], [0, 23, 0]], (rgb) => check(rgb[0], rgb[1], rgb[2]));

            assert.deepEqual(parseAnsiStyles(bold("\x1b[48;2;3;3;3mx"))[0].style.bg, { type: "ansi256", index: 16 });
        });

        it("should map an invalid index of a basic color as the 256 color", () => {
            arrForEach([LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE], (palette) => {
                let mapColor = createPaletteColorMap(palette);
                assert.deepEqual(mapColor({ type: "basic", index: 1.5 }, false), mapColor({ type: "basic", index: 1 }, false));
                assert.deepEqual(mapColor({ type: "basic", index: -1 }, true), { type: "rgb", r: 0, g: 0, b: 0 });
                assert.deepEqual(mapColor({ type: "ansi256", index: 300 }, false), mapColor({ type: "ansi256", index: 255 }, false));
            });
        });

        it("should keep the low-light colors within the contrast range", () => {
            let mapColor = createPaletteColorMap(LOW_LIGHT_PALETTE);
            let hex = (color: AnsiColor) => "#" + arrMap([RGB(color).r, RGB(color).g, RGB(color).b], (value) => (value < 16 ? "0" : "") + value.toString(16)).join("");
            for (let idx = 16; idx < 256; idx++) {
                let fg = _contrast(hex(mapColor({ type: "ansi256", index: idx }, false)));
                let bg = _contrast(hex(mapColor({ type: "ansi256", index: idx }, true)));
                if (idx !== 16) {
                    assert.isTrue(fg >= 4.5 && fg <= 11.25, "text color " + idx + " is " + fg + ":1");
                }

                assert.isTrue(bg <= 11.25, "background " + idx + " is " + bg + ":1");
            }

            // The darker colors keep their hue, e.g. a dark green stays green (and is lighter)
            let darkGreen = RGB(mapColor({ type: "rgb", r: 0, g: 128, b: 0 }, false));
            assert.isTrue(darkGreen.g > darkGreen.r && darkGreen.g > darkGreen.b, JSON.stringify(darkGreen));
            let darkRed = RGB(mapColor({ type: "rgb", r: 128, g: 0, b: 0 }, false));
            assert.isTrue(darkRed.r > darkRed.g && darkRed.r > darkRed.b, JSON.stringify(darkRed));

            // Black stays black, and a dark background stays dark, as the minimum is only for the text
            assert.equal(_contrast(hex(mapColor({ type: "rgb", r: 0, g: 0, b: 0 }, false))), 1);
            assert.isTrue(_contrast(hex(mapColor({ type: "rgb", r: 20, g: 20, b: 20 }, true))) < 1.5);
            assert.isTrue(_contrast(hex(mapColor({ type: "rgb", r: 20, g: 20, b: 20 }, false))) >= 4.5);
        });

        it("should lighten the darker low-light colors in order, and keep them apart", () => {
            let mapColor = createPaletteColorMap(LOW_LIGHT_PALETTE);
            let noMinimum = createPaletteColorMap({ colors: LOW_LIGHT_PALETTE.colors, maxContrast: LOW_LIGHT_PALETTE.maxContrast });
            let hex = (index: number, map?: any) => _hex(RGB((map || mapColor)({ type: "ansi256", index }, false)));

            // The darker colors of each hue (and the greys) are in the order of their luminance (allowing for the
            // rounding), with the palette's minimum contrast and without it
            arrForEach([mapColor, noMinimum], (map) => {
                arrForEach([[52, 88, 124, 160, 196], [22, 28, 34, 40, 46], [17, 18, 19, 20, 21], [53, 90, 127, 164, 201],
                    [23, 30, 37, 44, 51], [58, 100, 142, 184, 226], [16, 59, 102, 145, 188, 231],
                    [232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255]], (colors) => {
                    for (let lp = 1; lp < colors.length; lp++) {
                        let prev = _contrast(hex(colors[lp - 1], map));
                        let next = _contrast(hex(colors[lp], map));
                        assert.isTrue(next >= prev - 0.05, colors[lp] + " is " + next + ":1, " + colors[lp - 1] + " is " + prev + ":1");
                    }
                });
            });

            // e.g. the dark cyan 37 is lighter than the darker 30, and the dark yellow 142 than the darker 100
            assert.isTrue(_contrast(hex(37, noMinimum)) > _contrast(hex(30, noMinimum)), "37 / 30");
            assert.isTrue(_contrast(hex(142, noMinimum)) > _contrast(hex(100, noMinimum)), "142 / 100");

            // And are still apart (they were 8.6, 8.0, 13.5 and 24.3 apart with the default colors, and 1.7, 1.2, 1.4 and
            // 2.1 when they were all lightened to the minimum)
            let apart = (a: number, b: number) => _deltaE(_lab(hex(a)), _lab(hex(b)));
            assert.isTrue(apart(52, 88) >= 6, "52 / 88 " + apart(52, 88));
            assert.isTrue(apart(88, 124) >= 6, "88 / 124 " + apart(88, 124));
            assert.isTrue(apart(22, 28) >= 6, "22 / 28 " + apart(22, 28));
            assert.isTrue(apart(232, 240) >= 3.5, "232 / 240 " + apart(232, 240));

            // They're lightened without increasing their chroma, so they're less saturated, e.g. a dark green is less
            // saturated than the palette's green
            for (let idx = 17; idx < 256; idx++) {
                assert.isTrue(_chroma(hex(idx)) <= _chroma(hex(idx, noMinimum)) + 1, "the chroma of " + idx + " is " + _chroma(hex(idx)));
            }

            assert.isTrue(_chroma(hex(22)) < _chroma(LOW_LIGHT_PALETTE.colors[2]), "22 is " + hex(22));

            // The palette's colors are unchanged
            arrForEach(LOW_LIGHT_PALETTE.colors, (color, idx) => {
                assert.deepEqual(RGB(mapColor({ type: "basic", index: idx }, false)), { type: "rgb", r: hexToRgb(color, "#000").r, g: hexToRgb(color, "#000").g, b: hexToRgb(color, "#000").b });
            });
        });

        it("should lighten the darker colors between the minimum and the darkest color of a custom palette", () => {
            // The darkest color (other than black) of the palette is the red (#d04040), and the darkest grey is the gray
            let colors = DEFAULT_ANSI_PALETTE.slice();
            colors[1] = "#d04040";
            colors[4] = "#4080ff";
            colors[5] = "#d040d0";
            colors[12] = "#8080ff";
            let mapColor = createPaletteColorMap({ colors, minContrast: 3 });
            let contrast = (color: AnsiColor) => _contrast(_hex(RGB(mapColor(color, false))));
            let darkest = _contrast("#d04040");
            arrForEach([17, 18, 52, 88, 22, 53], (index) => {
                let value = contrast({ type: "ansi256", index });
                assert.isTrue(value >= 3 && value <= darkest, index + " is " + value + ":1, the darkest is " + darkest + ":1");
            });

            assert.isTrue(contrast({ type: "ansi256", index: 17 }) < contrast({ type: "ansi256", index: 18 }));
            assert.isTrue(contrast({ type: "ansi256", index: 52 }) < contrast({ type: "ansi256", index: 88 }));

            // The greys are between the minimum and the gray
            let previous = 3;
            arrForEach([232, 236, 240, 243], (index) => {
                let value = contrast({ type: "ansi256", index });
                assert.isTrue(value > previous && value <= _contrast("#7f7f7f"), index + " is " + value + ":1");
                previous = value;
            });

            // With the default colors, the darkest color (the blue, 2.2:1) is below the minimum, so the darker colors are
            // lightened to the minimum
            let toMinimum = createPaletteColorMap({ colors: [], minContrast: 6 });
            let red = _contrast(_hex(RGB(toMinimum({ type: "basic", index: 1 }, false))));
            assert.isTrue(red >= 6 && red < 6.2, "" + red);
        });

        it("should make more of the 256 colors distinct with color blindness", function () {
            this.timeout(20000);
            let mapColor = createPaletteColorMap(COLOR_BLIND_PALETTE);
            let colors: string[] = [];
            let mapped: string[] = [];
            let hex = (rgb: IRgb) => "#" + arrMap([rgb.r, rgb.g, rgb.b], (value) => (value < 16 ? "0" : "") + value.toString(16)).join("");
            for (let idx = 16; idx < 256; idx++) {
                colors.push(hex(ansi256ToRgb(idx)));
                mapped.push(hex(RGB(mapColor({ type: "ansi256", index: idx }, false))));
            }

            let normal = arrMap(colors, (color) => _lab(color));
            arrForEach([["protanopia", 0.5], ["deuteranopia", 0.5], ["tritanopia", 0.1]] as [string, number][], (entry) => {
                let before = arrMap(colors, (color) => _lab(color, entry[0]));
                let after = arrMap(mapped, (color) => _lab(color, entry[0]));
                let confused = 0;
                let fixed = 0;
                for (let i = 0; i < colors.length; i++) {
                    for (let j = i + 1; j < colors.length; j++) {
                        // The pairs that look different with normal vision, but alike with the color blindness
                        if (_deltaE(before[i], before[j]) < 6 && _deltaE(normal[i], normal[j]) > 25) {
                            confused++;
                            fixed += _deltaE(after[i], after[j]) >= 10 ? 1 : 0;
                        }
                    }
                }

                assert.isTrue(confused > 0 && fixed / confused >= entry[1], entry[0] + " " + fixed + " of " + confused);
            });
        });
    });

    describe("colors in the formatted text", () => {
        it("should map the colors of the escape codes in the text", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Rgb);

            // The true color bright green, a basic red and the 256 color bright red background, the mapped colors are
            // written after the default color (39 or 49), which marks them as mapped
            assert.equal(white("a \x1b[38;2;0;255;0mb\x1b[39m \x1b[31mc\x1b[39m \x1b[48;5;196md\x1b[49m"),
                "\x1b[39;38;2;216;216;216ma \x1b[39;38;2;63;255;188mb\x1b[39;38;2;216;216;216m \x1b[39;38;2;248;78;4mc\x1b[39;38;2;216;216;216m " +
                "\x1b[49;48;2;248;132;44md\x1b[49m\x1b[39m");

            // The colon forms, and the other parameters are unchanged
            assert.equal(bold("\x1b[38:2::0:255:0ma\x1b[1;4;31mb"), "\x1b[1m\x1b[39;38;2;63;255;188ma\x1b[1;4;39;38;2;248;78;4mb\x1b[22m");
        });

        it("should map the same colors in the same way, whatever was formatted before", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Ansi256);
            let first = white("\x1b[38;5;208mskipped\x1b[38;5;173mx");
            red("Error");
            white("\x1b[38;5;196m!\x1b[38;5;214m?");
            assert.equal(white("\x1b[38;5;208mskipped\x1b[38;5;173mx"), first);
        });

        it("should map the theme's own colors that are nested at another color level as the other colors", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Rgb);
            let rgbRed = red("x");
            setColorLevel(ColorLevel.Basic);
            assert.equal(white(rgbRed), "\x1b[37m\x1b[39;31mx\x1b[39m");

            // The true color red (248, 78, 4) is mapped as the same true color in the text
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Rgb);
            rgbRed = red("x");
            setColorLevel(ColorLevel.Ansi256);
            assert.deepEqual(parseAnsiStyles(white(rgbRed))[0].style.fg, parseAnsiStyles(white("\x1b[38;2;248;78;4mx"))[0].style.fg);
        });

        it("should map the colors in the text that are the same as the theme's own colors", () => {
            // Only the theme's own (marked) colors are not mapped, so a color in the text is always mapped as the color map
            // (with true color) or as the theme's formatter of the color, e.g. the color blind theme's own 256 color 216
            // (#ffaf87) is mapped between 215 and 217, it was not mapped
            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                let mapColor = createPaletteColorMap(theme === LOW_LIGHT_THEME ? LOW_LIGHT_PALETTE : COLOR_BLIND_PALETTE);
                setTheme(theme);
                arrForEach([ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                    setColorLevel(colorLevel);
                    arrForEach([CSIColors.SetFgColor, CSIColors.SetBgColor], (kind) => {
                        let isBg = kind === CSIColors.SetBgColor;
                        let reset = { s: isBg ? CSIColors.BgDefault : CSIColors.FgDefault };
                        let style = (value: string) => {
                            let runStyle = parseAnsiStyles(value)[0].style;
                            return isBg ? runStyle.bg : runStyle.fg;
                        };

                        for (let idx = 16; idx < 256; idx++) {
                            let expected = style(_format(theme, colorLevel, { c: idx, s: kind }, reset));
                            assert.deepEqual(style(white("\x1b[" + kind + ";5;" + idx + "mx")), expected, kind + ";5;" + idx + " at " + colorLevel);
                            if (colorLevel === ColorLevel.Rgb) {
                                assert.deepEqual(expected, mapColor({ type: "ansi256", index: idx }, isBg), kind + ";5;" + idx);
                            }
                        }

                        // The true colors of the theme's own colors
                        for (let idx = 0; idx < 16; idx++) {
                            let rgb = style(_format(theme, ColorLevel.Rgb, { c: idx, s: kind }, reset)) as any;
                            let code = "\x1b[" + kind + ";2;" + rgb.r + ";" + rgb.g + ";" + rgb.b + "mx";
                            assert.deepEqual(style(white(code)), style(_format(theme, colorLevel, { c: [rgb.r, rgb.g, rgb.b], s: kind }, reset)), code);
                        }
                    });
                });
            });

            // e.g. the color blind red with the 256 colors
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;202mx\x1b[39m");
            assert.deepEqual(parseAnsiStyles(white("\x1b[38;5;202mx"))[0].style.fg, parseAnsiStyles(white("\x1b[38;2;255;95;0mx"))[0].style.fg);
        });

        it("should map a 256 color in the text in the same way as the same true color", () => {
            arrForEach([[COLOR_BLIND_THEME, 202, "255;95;0"], [LOW_LIGHT_THEME, 167, "215;95;95"]] as [any, number, string][], (entry) => {
                setTheme(entry[0]);
                arrForEach([ColorLevel.Rgb, ColorLevel.Basic], (colorLevel) => {
                    // The 256 color is also the theme's own red with the 256 colors, which isn't the same color level
                    setColorLevel(colorLevel);
                    assert.deepEqual(parseAnsiStyles(white("\x1b[38;5;" + entry[1] + "mx"))[0].style.fg,
                        parseAnsiStyles(white("\x1b[38;2;" + entry[2] + "mx"))[0].style.fg, entry[1] + " at " + colorLevel);
                });

                arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                    setColorLevel(colorLevel);
                    for (let idx = 16; idx < 256; idx++) {
                        let rgb = ansi256ToRgb(idx);
                        arrForEach([38, 48], (kind) => {
                            assert.deepEqual(parseAnsiStyles(white("\x1b[" + kind + ";5;" + idx + "mx")),
                                parseAnsiStyles(white("\x1b[" + kind + ";2;" + rgb.r + ";" + rgb.g + ";" + rgb.b + "mx")), kind + ";5;" + idx + " at " + colorLevel);
                        });
                    }
                });
            });
        });

        it("should not show the oranges in the text as the red with the 256 colors", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;167mx\x1b[39m");
            arrForEach(["38;5;208", "38;5;214", "38;2;255;165;0"], (code) => {
                let fg = parseAnsiStyles(white("\x1b[" + code + "mx"))[0].style.fg as any;
                assert.notEqual(fg.index, 167, code);
            });
        });

        it("should keep the empty parameters, which are a reset", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Rgb);

            // The text after the reset is restored to the white
            assert.deepEqual(parseAnsiStyles(white("\x1b[31mred\x1b[;m plain")).pop(), { text: " plain", style: { fg: { type: "rgb", r: 164, g: 160, b: 151 } } });
        });

        it("should not map the theme's own colors again", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("a " + green("b") + " c"), "\x1b[39;38;2;248;78;4ma \x1b[39;38;2;0;175;113mb\x1b[39;38;2;248;78;4m c\x1b[39m");

            // The theme's own colors are marked, so they're kept when they're nested, also in a style or more than once,
            // while the same color in the text is mapped
            let own = green("b");
            assert.deepEqual(parseAnsiStyles(white(bold(underline("a " + own))))[1].style.fg, { type: "rgb", r: 0, g: 175, b: 113 });
            assert.notDeepEqual(parseAnsiStyles(white("\x1b[38;2;0;175;113mb"))[0].style.fg, { type: "rgb", r: 0, g: 175, b: 113 });
            setColorLevel(ColorLevel.Ansi256);
            assert.deepEqual(parseAnsiStyles(white(bold(green("b"))))[0].style.fg, { type: "ansi256", index: 35 });
            setColorLevel(ColorLevel.Rgb);

            // A color in the text is only mapped once, even when it's nested in more than one color or style
            let once = bold("\x1b[38;2;0;255;0mb");
            assert.equal(once, "\x1b[1m\x1b[39;38;2;63;255;188mb\x1b[22m");
            assert.deepEqual(parseAnsiStyles(white(underline(once)))[0].style.fg, { type: "rgb", r: 63, g: 255, b: 188 });

            setColorLevel(ColorLevel.Ansi256);
            assert.deepEqual(parseAnsiStyles(white(green("a " + bgRed("b"))))[1].style, {
                fg: { type: "ansi256", index: 35 }, bg: { type: "ansi256", index: 202 }
            });
        });

        it("should map the colors with the 256 colors and the basic colors", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(bold("\x1b[38;2;255;0;0ma"), "\x1b[1m\x1b[39;38;5;173ma\x1b[22m");

            // With only the basic colors, the nearest basic color (with the low-light basic map) and no underline colors
            setColorLevel(ColorLevel.Basic);
            assert.equal(bold("\x1b[38;2;250;10;10ma\x1b[38;5;46mb\x1b[58;2;1;2;3mc\x1b[4;58;5;1md"), "\x1b[1m\x1b[39;31ma\x1b[39;32mbc\x1b[4md\x1b[22m");

            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.equal(bold("\x1b[38;2;250;10;10ma\x1b[97mb"), "\x1b[1m\x1b[39;91ma\x1b[97mb\x1b[22m");
        });

        it("should show a saturated color with the basic color of its hue with only the basic colors", () => {
            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);

                // A dark purple is the magenta, as the background and the text
                let runs = parseAnsiStyles(white("\x1b[48;5;92m bg \x1b[49m\x1b[38;5;92mtxt"));
                assert.deepEqual((runs[0].style.bg as any).index, 5);
                assert.deepEqual((runs[1].style.fg as any).index, 5);

                // e.g. a pink, an orange, a purple and the low-light's own 256 colors of the bright red and bright magenta
                let expected: { [code: string]: number[] } = {
                    "38;5;210": [1, 9], "38;5;212": [5, 13], "38;5;173": [1, 9], "48;5;54": [5, 13], "48;5;55": [4, 12],
                    "48;5;56": [4, 12], "38;5;140": [4, 5, 12, 13]
                };
                arrForEach(objKeys(expected), (code) => {
                    let style = parseAnsiStyles(bold("\x1b[" + code + "mx"))[0].style;
                    let index = ((code.charAt(0) === "4" ? style.bg : style.fg) as any).index;
                    let basic = theme === LOW_LIGHT_THEME ? arrMap(expected[code], (value) => value & 7) : expected[code];
                    assert.notEqual(basic.indexOf(index), -1, code + " is " + index);
                });

                // Every 256 color with a high chroma uses the basic color of a hue (not the black, gray or white), as the
                // text and as the background of a black text (a dark background of a light text can be the black, see
                // the readable text below), unless the black text is readable on it (about 4.5:1) but not on the basic
                // color of its hue, then the background is the white as a last resort
                for (let idx = 16; idx < 256; idx++) {
                    let rgb = ansi256ToRgb(idx);
                    if (_chroma(_hex(rgb)) >= 40) {
                        arrForEach(["38", "30;48"], (kind) => {
                            let style = parseAnsiStyles(bold("\x1b[" + kind + ";5;" + idx + "mx"))[0].style;
                            let index = ((kind === "38" ? style.fg : style.bg) as any).index & 7;
                            let isLastResort = kind !== "38" && index === 7 && _contrast(_hex(rgb)) >= 4.2;
                            assert.isTrue(isLastResort || (index !== 0 && index !== 7), kind + ";5;" + idx + " is " + index);
                        });
                    }
                }
            });
        });

        it("should not show a dark text color as black with only the basic colors", () => {
            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);
                arrForEach([17, 22, 23, 52, 53, 58, 232, 233, 234, 235, 236, 237], (idx) => {
                    let fg = parseAnsiStyles(white("a\x1b[38;5;" + idx + "mtext"))[1].style.fg as any;
                    assert.notEqual(fg.index, 0, "256 color " + idx);
                });

                // Black stays black, and a dark background can be black
                assert.equal((parseAnsiStyles(white("a\x1b[38;2;0;0;0mtext"))[1].style.fg as any).index, 0);
                assert.equal((parseAnsiStyles(white("a\x1b[48;5;232mtext"))[1].style.bg as any).index, 0);
            });
        });

        it("should show a near black text color as the gray, and a dark color with its hue, with only the basic colors", () => {
            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);
                let expected: { [code: string]: number } = {
                    "38;5;232": 8, "38;5;233": 8, "38;5;236": 8, "38;2;0;0;20": 8, "38;2;8;8;8": 8, "38;5;244": 8,
                    "38;5;17": 4, "38;5;22": 2, "38;5;23": 6, "38;5;52": 1, "38;5;53": 5, "38;5;58": 3,
                    "48;5;233": 0, "48;2;0;0;20": 0
                };
                arrForEach(objKeys(expected), (code) => {
                    let style = parseAnsiStyles(white("a\x1b[" + code + "mtext"))[1].style;
                    assert.equal(((code.charAt(0) === "4" ? style.bg : style.fg) as any).index, expected[code], code);
                });
            });
        });

        it("should show a color with a clear hue with the basic color of a hue with only the basic colors", function () {
            this.timeout(20000);

            // The OKLab lightness and chroma (with the exact matrices)
            const oklab = (rgb: IRgb) => {
                let lin = [_linear(rgb.r), _linear(rgb.g), _linear(rgb.b)];
                let l = Math.pow(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2], 1 / 3);
                let m = Math.pow(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2], 1 / 3);
                let s = Math.pow(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2], 1 / 3);
                let a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
                let b = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
                return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, Math.sqrt(a * a + b * b)];
            };

            // The basic color of the background (when the code has a 48) or of the text
            const index = (code: string) => {
                let style = parseAnsiStyles(white("\x1b[" + code + "mx"))[0].style;
                return ((/(^|;)48;/.test(code) ? style.bg : style.fg) as any).index;
            };

            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);

                // The blue-cyan 24 (between the cyan and the blue) with black text, which was black on black, a brown
                // and a dark slate blue
                assert.equal(index("30;48;5;24"), 6);
                assert.equal(index("38;5;24"), 6);
                assert.equal(index("38;2;160;104;40") & 7, 1);
                assert.equal(index("48;2;160;104;40") & 7, 1);
                assert.equal(index("48;2;46;64;105") & 7, 4);

                // A pale color uses the hue nearest to its own: the mauve pink 175 is the magenta (it was the red), like
                // the pinks 132, 162 and 205 and the CSS hotpink, and the pale greens 155, 156 and 157 are the green
                // (they were the yellow)
                arrForEach(["5;175", "5;132", "5;162", "5;205", "2;255;105;180"], (code) => {
                    assert.equal(index("38;" + code) & 7, 5, "38;" + code);
                    assert.equal(index("48;" + code) & 7, 5, "48;" + code);
                });
                arrForEach(["5;155", "5;156", "5;157"], (code) => {
                    assert.equal(index("38;" + code) & 7, 2, "38;" + code);
                    assert.equal(index("48;" + code) & 7, 2, "48;" + code);
                });

                // The colors with little chroma, the near black colors and the dark colors of the hues are unchanged
                assert.equal(index("48;5;218"), 7);
                assert.equal(index("48;5;217"), 7);
                assert.equal(index("48;2;255;182;193"), 7);
                assert.equal(index("38;2;100;70;50"), 8);
                assert.equal(index("48;2;0;0;20"), 0);
                assert.equal(index("30;48;2;0;60;60"), 0);
                assert.equal(index("30;48;2;0;70;70"), 6);

                // Every 256 color and true color with a clear hue (a margin inside the limits, for the rounding), as the
                // text and as the background of a black text, which is then visible. It's only the gray when the basic
                // color of its hue is less readable with the black than the color, which is the blue (2.2:1, e.g. the
                // low-light blue of a dark blue)
                let check = (rgb: IRgb, code: string) => {
                    let lab = oklab(rgb);
                    if (lab[0] >= 0.26 && lab[1] >= 0.07 && lab[1] >= 0.16 * lab[0]) {
                        arrForEach(["38", "30;48"], (kind) => {
                            let basic = index(kind + code);
                            let isGray = basic === 8 && _contrast(_hex(rgb)) > _contrast(DEFAULT_ANSI_PALETTE[4]);
                            let isLastResort = kind !== "38" && basic === 7 && _contrast(_hex(rgb)) >= 4.2;
                            assert.isTrue(isGray || isLastResort || (basic & 7) !== 0 && (basic & 7) !== 7, kind + code + " is " + basic);
                        });

                        // As the background of the default (white) text, it's only a grey (e.g. the black) when the white
                        // text isn't readable on the basic color of its hue
                        let basic = index("48" + code);
                        let hue = index("30;48" + code);
                        assert.isTrue((basic & 7) !== 0 && (basic & 7) !== 7 || _basicContrast(7, hue) < 3, "48" + code + " is " + basic);
                    }
                };
                for (let idx = 16; idx < 256; idx++) {
                    check(ansi256ToRgb(idx), ";5;" + idx);
                }
                for (let r = 0; r < 256; r += 17) {
                    for (let g = 0; g < 256; g += 17) {
                        for (let b = 0; b < 256; b += 17) {
                            check({ r, g, b }, ";2;" + r + ";" + g + ";" + b);
                        }
                    }
                }
            });
        });

        it("should keep the text readable on its background with only the basic colors", () => {
            // The basic colors of the text and the background of each run (the default colors are the white and the black)
            const colors = (value: string) => arrMap(parseAnsiStyles(value), (run) => [
                run.style.fg ? (run.style.fg as any).index : 7, run.style.bg ? (run.style.bg as any).index : 0
            ]);

            arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
                setTheme(theme);
                setColorLevel(ColorLevel.Basic);

                // The low-light theme uses the normal colors for the bright colors
                const basic = (index: number) => theme === LOW_LIGHT_THEME && index > 8 ? index - 8 : index;

                // A light text on a dark background with a hue is on the black (it was on the hue, e.g. the white on the
                // cyan is 1.6:1, and 5.6:1 with the 256 colors), a dark text on the hue (it was on the black), and a dark
                // text color with a hue on a light background is the gray (it was the cyan on the cyan with the low-light
                // theme), in each order of the codes, in separate escape sequences, and nested
                let expected: [string, string, number[]][] = [
                    ["37", "48;5;24", [7, 0]], ["97", "48;5;24", [basic(15), 0]], ["96", "48;5;24", [basic(14), 0]],
                    ["30", "48;5;24", [0, 6]], ["37", "48;2;58;58;0", [7, 0]], ["37", "48;2;92;58;0", [7, 0]],
                    ["30", "48;2;92;58;0", [0, 3]], ["37", "48;5;22", [7, 0]], ["30", "48;5;22", [0, 2]],
                    ["37", "48;2;0;70;70", [7, 0]], ["38;2;0;175;0", "48;2;0;45;0", [2, 0]], ["38;5;24", "48;5;15", [8, basic(15)]],
                    ["38;5;24", "48;5;159", [theme === LOW_LIGHT_THEME ? 0 : 8, basic(14)]], ["38;5;24", "47", [8, 7]], ["38;5;24", "49", [6, 0]]
                ];
                arrForEach(expected, (item) => {
                    let text = item[0];
                    let bg = item[1];
                    arrForEach([text + ";" + bg, bg + ";" + text, text + "m\x1b[" + bg, bg + "m\x1b[" + text], (codes) => {
                        let value = white("\x1b[" + codes + "mx");
                        assert.deepEqual(colors(value), [item[2]], codes);
                        assert.deepEqual(colors(bold(white(underline(value)))), [item[2]], "nested " + codes);
                    });
                });

                // When the text changes after the background, or the background after the text, or one is reset to the
                // default color (e.g. the default text, here the white of white(), is on the black after the 39)
                assert.deepEqual(colors(white("\x1b[30;48;5;24ma\x1b[37mb\x1b[30mc")), [[0, 6], [7, 0], [0, 6]]);
                assert.deepEqual(colors(white("\x1b[48;5;24ma\x1b[30mb\x1b[97mc")), [[7, 0], [0, 6], [basic(15), 0]]);
                assert.deepEqual(colors(white("\x1b[38;5;24ma\x1b[47mb\x1b[49mc")), [[6, 0], [8, 7], [6, 0]]);
                assert.deepEqual(colors(white("\x1b[30;48;5;24ma\x1b[39mb")), [[0, 6], [7, 0]]);
                assert.deepEqual(colors(bold("\x1b[48;5;24m\x1b[30ma\x1b[39mb\x1b[30mc")), [[0, 6], [7, 0], [0, 6]]);

                // Unless another background is set, e.g. the black text on the black is not changed
                assert.deepEqual(colors(white("\x1b[48;5;24ma\x1b[40mb\x1b[30mc")), [[7, 0], [0, 0]]);

                // The theme's own colors (e.g. a 256 color definition) nested in each other, in either order
                let bg24 = theme.getFormatter(ColorLevel.Basic, { c: 24, s: CSIColors.SetBgColor }, { s: CSIColors.BgDefault });
                let fg24 = theme.getFormatter(ColorLevel.Basic, { c: 24, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault });
                assert.deepEqual(colors(bg24.format("x")), [[7, 0]]);
                assert.deepEqual(colors(bg24.format(white("x"))), [[7, 0]]);
                assert.deepEqual(colors(bg24.format(black("x"))), [[0, 6]]);
                // A color formatter around another is decided against the color that the inner call already wrote
                // (the black background of the default text), with only the basic colors (see the docs)
                assert.deepEqual(colors(black(bg24.format("x"))), [[0, 0]]);
                assert.deepEqual(colors(bg24.format(black("a") + "b")), [[0, 6], [7, 0]]);
                assert.deepEqual(colors(bgWhite(fg24.format("x"))), [[6, 7]]);
                assert.deepEqual(colors(fg24.format(bgWhite("x"))), [[8, 7]]);
                assert.deepEqual(colors(bgCyan("\x1b[38;5;24mx")), [[8, 6]]);
                assert.deepEqual(colors(white(bgCyan("\x1b[38;5;24mx"))), [[8, 6]]);
                assert.deepEqual(colors(white("\x1b[48;5;24m" + black("x"))), [[0, 6]]);

                // A color that the inner call mapped (without the background it's nested in) is kept as its basic
                // color, which can be the formatter's color (see the docs), unless the background is directly around it
                assert.deepEqual(colors(bgCyan(bold("\x1b[38;5;24mx"))), [[6, 6]]);
                assert.deepEqual(colors(bold(bgCyan("\x1b[38;5;24mx"))), [[8, 6]]);

                // The basic colors are not changed
                assert.deepEqual(colors(bgBlack(black("x"))), [[0, 0]]);
                assert.deepEqual(colors(white("\x1b[40;30mx")), [[0, 0]]);

                // The white and bright white text on each of the 256 colors is at least 3:1 when it was at least 4.5:1
                for (let idx = 16; idx < 256; idx++) {
                    arrForEach([7, 15], (index) => {
                        if (_pairContrast(DEFAULT_ANSI_PALETTE[index], _hex(ansi256ToRgb(idx))) >= 4.5) {
                            let pair = colors(white("\x1b[38;5;" + index + ";48;5;" + idx + "mx"))[0];
                            assert.isTrue(_basicContrast(pair[0], pair[1]) >= 3, index + " on " + idx + " is " + pair);
                        }
                    });
                }
            });
        });

        it("should keep the low-light 256 colors within the contrast range", () => {
            let hex = (rgb: IRgb) => "#" + arrMap([rgb.r, rgb.g, rgb.b], (value) => (value < 16 ? "0" : "") + value.toString(16)).join("");
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Ansi256);
            for (let idx = 17; idx < 256; idx++) {
                let runs = parseAnsiStyles(white("\x1b[38;5;" + idx + ";48;5;" + idx + "mx"));
                let fg = _contrast(hex(ansi256ToRgb((runs[0].style.fg as any).index)));
                let bg = _contrast(hex(ansi256ToRgb((runs[0].style.bg as any).index)));
                assert.isTrue(fg >= 4.5 && fg <= 11.25, "text color " + idx + " is " + fg + ":1");
                assert.isTrue(bg <= 11.25, "background " + idx + " is " + bg + ":1");
            }
        });

        it("should keep the low-light colors in the text within the contrast range", () => {
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Rgb);
            let runs = parseAnsiStyles(bold("\x1b[38;2;0;0;80ma\x1b[97mb\x1b[48;2;20;20;20mc"));
            let hex = (color: any) => "#" + arrMap([color.r, color.g, color.b], (value: number) => (value < 16 ? "0" : "") + value.toString(16)).join("");
            assert.isTrue(_contrast(hex(runs[0].style.fg)) >= 4.5);
            assert.deepEqual(runs[1].style.fg, { type: "rgb", r: 194, g: 189, b: 179 });
            assert.isTrue(_contrast(hex(runs[2].style.bg)) < 1.5);
        });

        it("should not change the text without escape codes, or the other escape codes", () => {
            setTheme(COLOR_BLIND_THEME);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(bold("a\x1b[2Kb\x1b]8;;https://example.com\x07c\x1b]8;;\x07"), "\x1b[1ma\x1b[2Kb\x1b]8;;https://example.com\x07c\x1b]8;;\x07\x1b[22m");
            assert.equal(bold("plain text"), "\x1b[1mplain text\x1b[22m");
        });
    });
});

describe("palette own colors", () => {
    afterEach(() => {
        setColorLevel();
        setTheme();
    });

    it("should never forget the theme's own colors, however many other colors it maps", () => {
        arrForEach([COLOR_BLIND_THEME, LOW_LIGHT_THEME], (theme) => {
            setTheme(theme);
            setColorLevel(ColorLevel.Rgb);
            let before = white("a " + red("b"));

            // More different true colors (e.g. an image) than the mapper remembers
            for (let lp = 0; lp < 5000; lp++) {
                white("\x1b[48;2;" + (lp % 256) + ";" + (Math.floor(lp / 256) * 7 % 256) + ";" + (lp * 13 % 256) + "m ");
            }

            assert.equal(white("a " + red("b")), before);
        });
    });
});

describe("palette own colors before they're used", () => {
    afterEach(() => {
        setColorLevel();
        setTheme();
    });

    it("should not depend on which colors were used before", () => {
        // A new theme, which hasn't formatted any text yet
        let theme = createPaletteTheme(COLOR_BLIND_PALETTE);
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);
        let marked = String(red);
        let first = white("x " + marked + "b");

        // After the red formatter was used, the same value is formatted in the same way
        red("");
        assert.equal(white("x " + marked + "b"), first);
    });
});

describe("palette own colors with only the basic colors", () => {
    afterEach(() => {
        setColorLevel();
        setTheme();
    });

    it("should not map the theme's own colors again when the basic map would map them again", () => {
        // A basic map that swaps the red and the bright red, so the theme's red is the bright red (91), which the map
        // would show as the red (31) when it's nested, so it's marked
        let theme = createPaletteTheme({ colors: [], basic: [0, 9, 2, 3, 4, 5, 6, 7, 8, 1] });
        setTheme(theme);
        setColorLevel(ColorLevel.Basic);
        assert.equal(red("x"), "\x1b[39;91mx\x1b[39m");
        assert.equal(brightRed("x"), "\x1b[39;31mx\x1b[39m");
        assert.equal(bgRed("x"), "\x1b[49;101mx\x1b[49m");
        assert.equal(white(red("x")), "\x1b[37m\x1b[39;91mx\x1b[39m");
        assert.equal(white(brightRed("x")), "\x1b[37m\x1b[39;31mx\x1b[39m");
        assert.equal(white(bgRed("x")), "\x1b[37m\x1b[49;101mx\x1b[49m\x1b[39m");
        assert.equal(bold(white(bold(red("x")))), "\x1b[1m\x1b[37m\x1b[1m\x1b[39;91mx\x1b[37m\x1b[1m\x1b[39m\x1b[22m");
        assert.equal(String(red), "\x1b[39;91m");

        // The colors in the text are mapped once
        assert.equal(white("\x1b[31mx"), "\x1b[37m\x1b[39;91mx\x1b[39m");
        assert.equal(white(white("\x1b[31mx")), "\x1b[37m\x1b[39;91mx\x1b[39m");

        // And the other color definitions
        let custom = theme.getFormatter(ColorLevel.Basic, { c: [250, 10, 10], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }).format("x");
        assert.equal(custom, "\x1b[39;31mx\x1b[39m");
        assert.equal(white(custom), "\x1b[37m\x1b[39;31mx\x1b[39m");

        // The colors that the map doesn't change are not marked
        assert.equal(green("x"), "\x1b[32mx\x1b[39m");
        assert.equal(white(green("x")), "\x1b[37m\x1b[32mx\x1b[39m");
    });

    it("should not mark the theme's own colors when the basic map doesn't map them again", () => {
        // The low-light map uses the normal colors for the bright colors, which it doesn't change
        setTheme(LOW_LIGHT_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.equal(brightRed("x"), "\x1b[31mx\x1b[39m");
        assert.equal(bgBrightRed("x"), "\x1b[41mx\x1b[49m");
        assert.equal(white(brightRed("x")), "\x1b[37m\x1b[31mx\x1b[39m");

        // The color blind theme doesn't change the basic colors
        setTheme(COLOR_BLIND_THEME);
        assert.equal(red("x"), "\x1b[31mx\x1b[39m");

        // The other color definitions are marked, so that they're not mapped again when they're nested in another color
        assert.equal(_format(COLOR_BLIND_THEME, ColorLevel.Basic, { c: [250, 10, 10], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }), "\x1b[39;91mx\x1b[39m");
    });
});

describe("palette other color definitions", () => {
    afterEach(() => {
        setColorLevel();
        setTheme();
    });

    it("should only keep the theme's own colors forever, not the colors of the other color definitions", function () {
        this.timeout(60000);

        // The colors of the other color definitions (e.g. passed to getFormatter() by another theme) are marked as the
        // mapped colors, which the mapper remembers (the last 4096), so that they don't accumulate, while the theme's
        // own colors (core's formatters) are never forgotten
        let theme = createPaletteTheme(COLOR_BLIND_PALETTE);
        let fg = { s: CSIColors.FgDefault };
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);
        let custom = theme.getFormatter(ColorLevel.Rgb, { c: [200, 100, 50], s: CSIColors.SetFgColor }, fg);
        let once = custom.format("x");
        let own = white("a " + red("b"));
        assert.equal(once, "\x1b[39;38;2;218;139;83mx\x1b[39m");
        assert.equal(bold(once), "\x1b[1m" + once + "\x1b[22m");

        // 100k different color definitions, each used once
        for (let lp = 0; lp < 100000; lp++) {
            theme.getFormatter(ColorLevel.Rgb, { c: [lp & 255, (lp >> 8) & 255, (lp >> 16) + 1], s: CSIColors.SetFgColor }, fg).format("x");
        }

        // The first definition's color is forgotten (it's mapped again when it's nested), so the definitions were not
        // kept as the mapper's own, and the theme's own colors are not
        assert.notEqual(bold(once), "\x1b[1m" + once + "\x1b[22m");
        assert.equal(white("a " + red("b")), own);

        // Its color is marked again when it's used
        assert.equal(bold(custom.format("x")), "\x1b[1m" + once + "\x1b[22m");
        assert.equal(String(custom), "\x1b[39;38;2;218;139;83m");
    });

    it("should keep the colors of a value with more colors than it remembers, and its formatter's color, when they're nested again", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(COLOR_BLIND_PALETTE);
        let fg = { s: CSIColors.FgDefault };
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        // The mapped (marked) backgrounds of a value, which change when they're mapped again, and the number of them
        // that changed
        // eslint-disable-next-line no-control-regex
        const bgs = (text: string) => text.match(/\x1b\[49;48;2;[\d;]+m/g) || [];
        const changed = (text: string) => {
            let values = bgs(text);
            return values.length !== mapped.length ? -1 : values.filter((seq, idx) => seq !== mapped[idx]).length;
        };

        let image = "";
        for (let lp = 0; lp < 20000; lp++) {
            image += "\x1b[48;2;" + (lp & 255) + ";" + (lp >> 8) + ";77mx";
        }

        // A value with more colors than the mapper remembers (once they're mapped), nested in a formatter with a new
        // (custom) color
        let inner = underline(image);
        let mapped = bgs(inner);
        let distinct: { [seq: string]: number } = {};
        arrForEach(mapped, (seq) => {
            distinct[seq] = 1;
        });

        assert.isTrue(objKeys(distinct).length > 4096, "The mapped colors: " + objKeys(distinct).length);
        let custom = theme.getFormatter(ColorLevel.Rgb, { c: [0, 0, 15], s: CSIColors.SetFgColor }, fg);
        let value = custom.format(inner);
        assert.equal(changed(value), 0);
        assert.isTrue(strStartsWith(value, String(custom)), "The formatter's color");

        // In a formatter that is created after it (with one of the theme's own colors, which it maps with own()), and
        // nested again
        let created = theme.getFormatter(ColorLevel.Rgb, { s: CSIColors.FgYellow }, fg);
        assert.equal(changed(bold(value)), 0);
        assert.isTrue(bold(value) === "\x1b[1m" + value + "\x1b[22m", "The value is kept in bold()");
        let nested = created.format(value);
        assert.equal(changed(nested), 0);
        assert.notEqual(nested.indexOf(String(custom)), -1);

        // In another formatter with a new color, and nested again
        let other = theme.getFormatter(ColorLevel.Rgb, { c: [15, 0, 0], s: CSIColors.SetFgColor }, fg);
        let outer = other.format(value);
        assert.equal(changed(outer), 0);
        assert.isTrue(bold(outer) === "\x1b[1m" + outer + "\x1b[22m", "The value is kept in bold()");
        assert.notEqual(outer.indexOf(String(custom)), -1);
    });

    it("should keep the formatter's color of a value with more colors than it remembers, that it mapped itself, when it's nested again", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(COLOR_BLIND_PALETTE);
        let fg = { s: CSIColors.FgDefault };
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        // eslint-disable-next-line no-control-regex
        const bgs = (text: string) => text.match(/\x1b\[49;48;2;[\d;]+m/g) || [];
        const changed = (text: string) => {
            let values = bgs(text);
            return values.length !== mapped.length ? -1 : values.filter((seq, idx) => seq !== mapped[idx]).length;
        };

        let image = "";
        for (let lp = 0; lp < 20000; lp++) {
            image += "\x1b[48;2;" + (lp & 255) + ";" + (lp >> 8) + ";77mx";
        }

        // The value's colors are mapped by the formatter (they're not nested in another color or style first), so the
        // formatter's color is mapped after them, and then nested in another formatter with a new color
        let custom = theme.getFormatter(ColorLevel.Rgb, { c: [0, 0, 15], s: CSIColors.SetFgColor }, fg);
        let value = custom.format(image);
        let mapped = bgs(value);
        let other = theme.getFormatter(ColorLevel.Rgb, { c: [15, 0, 0], s: CSIColors.SetFgColor }, fg);
        let outer = other.format(value);
        assert.equal(changed(outer), 0);
        assert.notEqual(outer.indexOf(String(custom)), -1);
        assert.isTrue(bold(outer) === "\x1b[1m" + outer + "\x1b[22m", "The value is kept in bold()");
    });

    it("should keep the formatter's color in its value, when it's nested in itself after the color was forgotten", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(LOW_LIGHT_PALETTE);
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        let custom = theme.getFormatter(ColorLevel.Rgb, { c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault });
        let inner = custom.format("x");
        let expected = custom.format(inner + "y");
        assert.equal(expected, "\x1b[39;38;2;180;114;83mx\x1b[39;38;2;180;114;83my\x1b[39m");

        // More colors than the mapper remembers, and then another new color, so that it forgets the formatter's color
        let image = "";
        for (let lp = 0; lp < 65536; lp++) {
            image += "\x1b[38;2;" + (lp & 255) + ";" + (lp >> 8) + ";" + ((lp * 37) & 255) + "mx";
        }

        white(image);
        white("\x1b[48;2;200;30;150mx");
        assert.equal(custom.format(inner + "y"), expected);
    });

    it("should keep a mapped color after one call of a formatter with a new color, with more colors than it remembers", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(LOW_LIGHT_PALETTE);
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        let image = "";
        for (let lp = 0; lp < 20000; lp++) {
            image += "\x1b[48;2;" + (lp & 255) + ";" + (lp >> 8) + ";77mx";
        }

        // The formatter maps its new color and the value in one call (a color is only forgotten after two later calls
        // that mapped new colors)
        let once = white("\x1b[38;2;200;100;50mx");
        theme.getFormatter(ColorLevel.Rgb, { c: [0, 0, 15], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }).format(image);
        assert.equal(bold(once), "\x1b[1m" + once + "\x1b[22m");
    });

    it("should keep the colors of a value with more colors than it remembers, when it's nested in a formatter with a new color after another call", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(LOW_LIGHT_PALETTE);
        let fg = { s: CSIColors.FgDefault };
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        let image = "";
        for (let lp = 0; lp < 20000; lp++) {
            image += "\x1b[48;2;" + (lp & 255) + ";" + (lp >> 8) + ";77mx";
        }

        // Another call that maps a new color is the first later call, and the formatter that the value is nested in
        // finds its colors in the same call that maps its own new color
        let value = white(image);
        theme.getFormatter(ColorLevel.Rgb, { c: [0, 0, 15], s: CSIColors.SetFgColor }, fg).format("a");
        let outer = theme.getFormatter(ColorLevel.Rgb, { c: [15, 0, 0], s: CSIColors.SetFgColor }, fg).format(value);
        assert.notEqual(outer.indexOf(value), -1);
        assert.isTrue(bold(outer) === "\x1b[1m" + outer + "\x1b[22m", "The value is kept in bold()");
    });

    it("should keep the formatter's color longer than the colors of its value, when they're forgotten", function () {
        this.timeout(60000);

        let theme = createPaletteTheme(LOW_LIGHT_PALETTE);
        setTheme(theme);
        setColorLevel(ColorLevel.Rgb);

        // eslint-disable-next-line no-control-regex
        const bgs = (text: string) => text.match(/\x1b\[49;48;2;[\d;]+m/g) || [];
        let image = "";
        for (let lp = 0; lp < 20000; lp++) {
            image += "\x1b[48;2;" + (lp & 255) + ";" + (lp >> 8) + ";77mx";
        }

        let custom = theme.getFormatter(ColorLevel.Rgb, { c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault });
        let value = custom.format(image);
        let marked = "\x1b[39;38;2;180;114;83m";
        assert.isTrue(strStartsWith(value, marked), "The formatter's color");

        // After two later calls that map new colors, the least recently used colors are forgotten (to keep 4096), and
        // the formatter's color was found again after its value, so it's more recent than the colors of its value
        white("\x1b[38;2;250;20;200mx");
        white("\x1b[48;2;20;250;250mx");
        let nested = bold(value);
        let mapped = bgs(value);
        let again = bgs(nested).filter((seq, idx) => seq !== mapped[idx]).length;
        assert.isTrue(again > 4096, "The backgrounds that are mapped again: " + again);
        assert.isTrue(strStartsWith(nested, "\x1b[1m" + marked), "The formatter's color is kept");
    });
});

describe("palette basic colors of nested and readable text", () => {
    // The basic colors of the text and the background of each run (the default colors are the white and the black)
    const colors = (value: string) => arrMap(parseAnsiStyles(value), (run) => [
        run.style.fg ? (run.style.fg as any).index : 7, run.style.bg ? (run.style.bg as any).index : 0
    ]);

    afterEach(() => {
        setColorLevel();
        setTheme();
    });

    it("should keep the colors of a value that is nested again, a color uses its own basic colors", function () {
        this.timeout(30000);
        setTheme(COLOR_BLIND_THEME);
        setColorLevel(ColorLevel.Basic);

        // The black background 16 and the dark background 26 are both shown as the black, the 16 isn't changed to the
        // blue of the 26 (bright blue) when the value is nested again
        let once = bold("\x1b[48;5;16mp\x1b[33m\x1b[48;5;26mq");
        assert.deepEqual(colors(once), [[7, 0], [3, 0]]);
        assert.deepEqual(colors(bold(once)), colors(once));
        assert.deepEqual(colors(bold(bold(once))), colors(once));

        // Any 2 backgrounds with a text between them keep their colors when the value is nested again
        let codes = [16, 17, 22, 24, 26, 31, 52, 53, 58, 88, 94, 158];
        let texts = ["33", "35", "30", "37", "38;5;212", "38;5;22"];
        arrForEach(codes, (first) => {
            arrForEach(texts, (text) => {
                arrForEach(codes, (second) => {
                    arrForEach(["\x1b[48;5;" + first + "mp\x1b[" + text + "m\x1b[48;5;" + second + "mq",
                        "\x1b[48;5;" + first + "mp\x1b[48;5;" + second + "mq",
                        white("\x1b[48;5;" + first + "mp") + white("\x1b[" + text + ";48;5;" + second + "mq")], (raw) => {
                        let value = bold(raw);
                        assert.deepEqual(colors(bold(value)), colors(value), raw);
                        assert.deepEqual(colors(bold(bold(value))), colors(value), raw);
                    });
                });
            });
        });
    });

    it("should not depend on what was formatted before when a value with a mapped background is nested", () => {
        setTheme(createPaletteTheme(COLOR_BLIND_PALETTE));
        setColorLevel(ColorLevel.Basic);

        // The dark background 31 under the white of white() is the black, and the black text after it in the outer value
        // is decided against that black, which is the color that the inner call wrote (see the docs)
        let inner = white("\x1b[48;5;31ma");
        let first = bold(inner + "\x1b[30mb");
        assert.deepEqual(colors(first), [[7, 0], [0, 0]]);

        // Whatever is formatted between them, even with the same colors, gives the same result
        white("\x1b[40mz");
        white("\x1b[48;5;94;38;5;22mz");
        black("\x1b[48;5;16mz");
        assert.equal(bold(inner + "\x1b[30mb"), first);

        // A formatter's 256 color background keeps its own hue when it's nested in the text color, in any order of use
        let bg24 = getTheme().getFormatter(ColorLevel.Basic, { c: 24, s: CSIColors.SetBgColor }, { s: CSIColors.BgDefault });
        let black24 = black(bg24.format("x"));
        bgBlack("\x1b[48;5;16mq");
        assert.equal(black(bg24.format("x")), black24);
    });

    it("should show the same colors from a fresh theme and one that formatted other colors", () => {
        const theme = () => {
            setTheme(createPaletteTheme(COLOR_BLIND_PALETTE));
            setColorLevel(ColorLevel.Basic);
        };

        // A marked background from an earlier value, nested in a formatter: fresh (only the marked value) and after other values
        arrForEach([[31, "30"], [24, "30"], [22, "37"], [26, "33"], [94, "38;5;230"]], (item) => {
            theme();
            let inner = white("\x1b[48;5;" + item[0] + "ma");
            let fresh = bold(inner + "\x1b[" + item[1] + "mb");

            // Using the same theme for other values doesn't change it
            white("\x1b[48;5;16mz");
            white("\x1b[38;5;160;48;5;" + item[0] + "mz");
            white("\x1b[40mz");
            assert.equal(bold(inner + "\x1b[" + item[1] + "mb"), fresh, "" + item);
        });
    });

    it("should show the marked colors in the text in the same way, whatever was formatted before", function () {
        this.timeout(60000);

        // A map that swaps some colors, and one whose colors are mapped again by it
        let palettes: IPalette[] = [
            COLOR_BLIND_PALETTE, LOW_LIGHT_PALETTE,
            { colors: DEFAULT_ANSI_PALETTE.slice(), basic: [0, 4, 5, 3, 1, 2, 6, 7, 8, 12, 13, 11, 9, 10, 14, 15] },
            { colors: DEFAULT_ANSI_PALETTE.slice(), basic: [0, 2, 3, 4, 5, 6, 7, 1, 8, 9, 10, 11, 12, 13, 14, 14] }
        ];
        let values: string[] = [];
        arrForEach([16, 24, 22, 52, 94, 160, 196, 208, 226, 231], (color) => {
            arrForEach(["30", "31", "33", "34", "36", "37", "90", "91", "94", "97"], (code) => {
                let bgCode = "" + (+code + 10);
                values.push("\x1b[48;5;" + color + "m\x1b[39;" + code + "mx", "\x1b[38;5;" + color + "m\x1b[49;" + bgCode + "mx",
                    "\x1b[39;" + code + ";48;5;" + color + "mx", "\x1b[1;49;" + bgCode + ";39;" + code + "mx\x1b[39my\x1b[0mz",
                    "\x1b[38;5;39;" + code + ";48;2;39;49;" + color + ";39;" + code + "mx");
            });
        });

        arrForEach(palettes, (palette) => {
            let used = createPaletteTheme(palette);
            setTheme(used);
            setColorLevel(ColorLevel.Basic);
            arrForEach(FG.concat(BG), (color) => {
                color("z");
            });
            for (let color = 0; color < 256; color++) {
                white("\x1b[38;5;" + color + "mz\x1b[0;48;5;" + color + "mz");
                white("\x1b[38;5;" + color + ";48;5;" + (255 - color) + "mz");
            }

            arrForEach(values, (value, idx) => {
                // A fresh theme is slow, so it's only used for some of the values
                if (idx % 7 === 0) {
                    setTheme(createPaletteTheme(palette));
                    setColorLevel(ColorLevel.Basic);
                    let fresh = [white(value), bold(value), bgBlue(value)];
                    let nested = bold(white(value));
                    setTheme(used);
                    setColorLevel(ColorLevel.Basic);
                    assert.deepEqual([white(value), bold(value), bgBlue(value)], fresh, JSON.stringify(value));
                    assert.equal(bold(white(value)), nested, JSON.stringify(value));
                }

                // The colors are kept when the value is nested again, and each parameter is a valid code
                let once = bold(value);
                assert.isFalse(/:/.test(once), JSON.stringify(once));
                assert.deepEqual(colors(bold(bold(once))), colors(once), JSON.stringify(value));
            });
        });
    });

    it("should check that a marked color in the text is readable", () => {
        arrForEach([COLOR_BLIND_THEME, LOW_LIGHT_THEME], (theme) => {
            setTheme(theme);
            setColorLevel(ColorLevel.Basic);

            // The theme remembers the black (and the white) that it mapped
            white("\x1b[38;5;16mz\x1b[48;5;16mz\x1b[38;5;231mz\x1b[48;5;231mz");

            // It was the black on the black
            assert.deepEqual(colors(white("\x1b[48;5;24m\x1b[39;30mx")), [[0, 6]]);
            assert.deepEqual(colors(white("\x1b[39;30m\x1b[48;5;24mx")), [[0, 6]]);
            assert.deepEqual(colors(white("\x1b[1;39;30;48;5;24mx")), [[0, 6]]);
            assert.deepEqual(colors(white("\x1b[48;5;24m\x1b[39;37mx")), [[7, 0]]);

            // The same as the colors that aren't marked
            arrForEach([22, 24, 52, 94, 160], (color) => {
                for (let code = 30; code < 38; code++) {
                    assert.deepEqual(colors(white("\x1b[48;5;" + color + "m\x1b[39;" + code + "mx")), colors(white("\x1b[48;5;" + color + "m\x1b[" + code + "mx")), color + " " + code);
                    assert.deepEqual(colors(white("\x1b[38;5;" + color + "m\x1b[49;" + (code + 10) + "mx")), colors(white("\x1b[38;5;" + color + "m\x1b[" + (code + 10) + "mx")), color + " " + code);
                }
            });
        });

        // The colors that the color blind theme writes are not changed when they're nested
        setTheme(COLOR_BLIND_THEME);
        let value = white("\x1b[48;5;24m\x1b[39;30mx");
        assert.deepEqual(colors(white(value)), [[0, 6]]);
        assert.deepEqual(colors(bgWhite(bold(value))), [[0, 6]]);
    });

    it("should only map a marked color in the text that the basic map doesn't write", () => {
        // The low-light map writes the normal colors, so a marked bright color is from another theme
        setTheme(LOW_LIGHT_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.equal(white("\x1b[39;31mx"), "\x1b[37m\x1b[39;31mx\x1b[39m");
        assert.equal(white("\x1b[39;91mx"), "\x1b[37m\x1b[39;31mx\x1b[39m");
        assert.equal(white("\x1b[49;101mx"), "\x1b[37m\x1b[49;41mx\x1b[39m");

        // A swapped color is written by the map, so it's not mapped again (the red and the bright red)
        setTheme(createPaletteTheme({ colors: [], basic: [0, 9, 2, 3, 4, 5, 6, 7, 8, 1] }));
        setColorLevel(ColorLevel.Basic);
        assert.equal(white("\x1b[39;31mx"), "\x1b[37m\x1b[39;31mx\x1b[39m");
        assert.equal(white("\x1b[39;91mx"), "\x1b[37m\x1b[39;91mx\x1b[39m");
        assert.equal(white("\x1b[31mx"), "\x1b[37m\x1b[39;91mx\x1b[39m");

        // The arguments of the other colors are not a mark
        assert.equal(white("\x1b[38;5;39;31mx"), "\x1b[37m\x1b[39;36;39;91mx\x1b[39m");
        assert.equal(white("\x1b[48;2;1;2;49;101mx"), "\x1b[37m\x1b[49;44;49;41mx\x1b[39m");
    });

    it("should use the black text or the white background when the basic colors of the pair are not readable", () => {
        arrForEach([LOW_LIGHT_THEME, COLOR_BLIND_THEME], (theme) => {
            setTheme(theme);
            setColorLevel(ColorLevel.Basic);

            // The dark green 22 on the green 48 is 5.9:1 with the ANSI theme, it was the green on the green, which is the
            // black text as a last resort, and a text color that was the black is kept
            assert.deepEqual(colors(white("\x1b[38;5;22;48;5;48mx")), [[0, 2]]);
            assert.deepEqual(colors(white("\x1b[48;5;48;38;5;22mx")), [[0, 2]]);
            assert.deepEqual(colors(white("\x1b[38;5;22m\x1b[48;5;48mx")), [[0, 2]]);
            assert.deepEqual(colors(white("\x1b[48;5;48m\x1b[38;5;22mx")), [[0, 2]]);

            // It's kept when the value is nested again
            assert.deepEqual(colors(bold(white("\x1b[38;5;22;48;5;48mx"))), [[0, 2]]);

            // The near black text 232 on the bright yellow 226 stays visible
            let near = colors(white("\x1b[38;5;232;48;5;226mx"))[0];
            assert.notEqual(near[0], near[1]);
            assert.isTrue(_basicContrast(near[0], near[1]) >= 3, "232 on 226 is " + near);

            // The white background is the last of the last resorts: the black text isn't readable on the low-light blue
            // that the bright blue uses, the color blind theme keeps its bright blue, which is
            assert.deepEqual(colors(white("\x1b[38;5;16;48;5;32mx")), theme === LOW_LIGHT_THEME ? [[0, 7]] : [[0, 12]]);

            // Below 4.5:1 there is no last resort (the dark green 22 on the green 40 is 4.1:1), as documented
            assert.deepEqual(colors(white("\x1b[38;5;22;48;5;40mx")), [[2, 2]]);

            // A dark text with a light hue background, where a readable pair of their own basic colors is kept
            let check = (fg: number, bg: number) => {
                let ansi = _pairContrast(_hex(ansi256ToRgb(fg)), _hex(ansi256ToRgb(bg)));
                let pair = colors(white("\x1b[38;5;" + fg + ";48;5;" + bg + "mx"))[0];
                return [ansi, _basicContrast(pair[0], pair[1]), pair[0], pair[1]];
            };

            // Of the sampled pairs that are readable with the ANSI theme, none is the same color, and few are below 3:1
            let readable = 0;
            let low = 0;
            for (let fg = 16; fg < 256; fg += 3) {
                for (let bg = 16; bg < 256; bg += 3) {
                    let result = check(fg, bg);
                    if (result[0] >= 4.5) {
                        readable++;
                        assert.notEqual(result[2], result[3], fg + " on " + bg);
                        if (result[1] < 3) {
                            low++;
                        }
                    }
                }
            }

            assert.isTrue(readable > 500, "" + readable);
            assert.isTrue(low <= readable * 0.02, low + " of " + readable + " are below 3:1");
        });
    });

    it("should only map a color once with a basic map that swaps the colors, whatever the order of the codes", () => {
        setTheme(createPaletteTheme({ colors: DEFAULT_ANSI_PALETTE.slice(), basic: [0, 4, 5, 3, 1, 2, 6, 7, 8, 12, 13, 11, 9, 10, 14, 15] }));
        setColorLevel(ColorLevel.Basic);

        // The red text (the swapped blue) on the yellow, it was the magenta when the background was first
        let expected = colors(white("\x1b[38;5;19;48;5;156mx"));
        assert.deepEqual(expected, [[1, 3]]);
        assert.deepEqual(colors(white("\x1b[48;5;156;38;5;19mx")), expected);
        assert.deepEqual(colors(white("\x1b[38;5;19m\x1b[48;5;156mx")), expected);
        assert.deepEqual(colors(white("\x1b[48;5;156m\x1b[38;5;19mx")), expected);

        // Other pairs give the same colors in either order, when they're in the same sequence or in separate sequences
        let colorCodes = [17, 19, 22, 24, 52, 88, 94, 130, 156, 196, 208, 226, 231];
        arrForEach(colorCodes, (fg) => {
            arrForEach(colorCodes, (bg) => {
                let first = colors(white("\x1b[38;5;" + fg + ";48;5;" + bg + "mx"));
                assert.deepEqual(colors(white("\x1b[48;5;" + bg + ";38;5;" + fg + "mx")), first, fg + " on " + bg);
                assert.deepEqual(colors(white("\x1b[38;5;" + fg + "m\x1b[48;5;" + bg + "mx")), first, fg + " then " + bg);
                assert.deepEqual(colors(white("\x1b[48;5;" + bg + "m\x1b[38;5;" + fg + "mx")), first, bg + " then " + fg);
            });
        });
    });

    it("should keep a dark background that a style mapped to the black, and the colors that are set in the value", () => {
        arrForEach([COLOR_BLIND_THEME, LOW_LIGHT_THEME], (theme) => {
            setTheme(theme);
            setColorLevel(ColorLevel.Basic);

            // The blue-cyan 24 is the cyan (with the default background) in the style
            assert.deepEqual(colors(bold("\x1b[38;5;24mx")), [[6, 0]]);

            // The dark cyan background 30 is the black (under the default text) in the style, and it stays the black
            // when the style is nested in a text color. A background that the style mapped to a hue is kept as that
            // hue, so it can be the same as the text color it's nested in (e.g. the blue on the blue with the dark
            // blue background 17 in blue(), see the docs)
            assert.deepEqual(colors(bold("\x1b[48;5;30mx")), [[7, 0]]);
            assert.deepEqual(colors(cyan(bold("\x1b[48;5;30mx"))), [[6, 0]]);
            assert.deepEqual(colors(blue(bold("\x1b[48;5;17mx"))), [[4, 4]]);

            // A color that is set in the value, or the formatter's own color, is still used as it is
            assert.deepEqual(colors(bgCyan(cyan("x"))), [[6, 6]]);
            assert.deepEqual(colors(bgCyan("\x1b[36mx")), [[6, 6]]);
        });
    });

    it("should not write the formatter's own color again when it's nested in itself", () => {
        arrForEach([COLOR_BLIND_THEME, LOW_LIGHT_THEME], (theme) => {
            setTheme(theme);
            arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                setColorLevel(level);
                arrForEach([red, bgBlue, brightGreen], (color) => {
                    let value = color("x");
                    assert.equal(color(value), value, level + " " + JSON.stringify(value));
                    assert.equal(color(color(value)), value, level + " " + JSON.stringify(value));
                });
            });
        });
    });
});

describe("palette values that are not strings", () => {
    it("should format null and undefined as an empty string, and any other value as its string, as the colors do", () => {
        let defs: IColorDef[][] = [
            [{ s: 31 }, { s: CSIColors.FgDefault }],
            [{ s: 41 }, { s: CSIColors.BgDefault }],
            [{ c: 208, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ s: CSIColors.Bold }, { s: CSIColors.NormalIntensity }]
        ];

        arrForEach([createPaletteTheme(LOW_LIGHT_PALETTE), createPaletteTheme(COLOR_BLIND_PALETTE)], (theme) => {
            arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                arrForEach(defs, (def) => {
                    let formatter = theme.getFormatter(level, def[0], def[1]);
                    let msg = "Level " + level + " color " + JSON.stringify(def[0]);
                    assert.strictEqual(formatter.format(null as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(undefined as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(5 as any), formatter.format("5"), msg);

                    // The string "undefined" is formatted as any other text
                    assert.includes(formatter.format("undefined"), "undefined", msg);
                    assert.strictEqual(formatter.format("undefined"), formatter.format("abcdefghi").replace("abcdefghi", "undefined"), msg);
                });
            });
        });
    });
});
