/*
 * @nevware21/chromacon-phosphor
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, arrMap } from "@nevware21/ts-utils";
import {
    red, white, black, brightWhite, bgRed, bgGreen, bgBlack, bgWhite, bold, underline, reset, ulColor, inverse, dim, italic, strikethrough,
    setTheme, getTheme, setColorLevel, ColorLevel, parseAnsiStyles, stripAnsi, ansi256ToRgb,
    CSIColors, CsiBaseColors, CsiOffsets, IColorDef,
    green, yellow, blue, magenta, cyan, gray, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan,
    bgYellow, bgBlue, bgMagenta, bgCyan, bgGray, bgBrightRed, bgBrightGreen, bgBrightYellow, bgBrightBlue,
    bgBrightMagenta, bgBrightCyan, bgBrightWhite
} from "@nevware21/chromacon";
import {
    GREEN_THEME, AMBER_THEME, WHITE_THEME, GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR, createPhosphorTheme, createPhosphorColorMap
} from "../../src/index";

function _format(theme: any, colorLevel: ColorLevel, color: IColorDef, resetDef: IColorDef): string {
    return theme.getFormatter(colorLevel, color, resetDef).format("x");
}

const FG = [
    black, red, green, yellow, blue, magenta, cyan, white,
    gray, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan, brightWhite
];

const BG = [
    bgBlack, bgRed, bgGreen, bgYellow, bgBlue, bgMagenta, bgCyan, bgWhite,
    bgGray, bgBrightRed, bgBrightGreen, bgBrightYellow, bgBrightBlue, bgBrightMagenta, bgBrightCyan, bgBrightWhite
];

describe("Phosphor themes", () => {
    afterEach(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    describe("selecting", () => {
        it("should export frozen themes, as a registered theme is shared", () => {
            assert.isTrue(Object.isFrozen(GREEN_THEME));
            assert.isTrue(Object.isFrozen(AMBER_THEME));
            assert.isTrue(Object.isFrozen(WHITE_THEME));
        });

        it("should select the green and amber themes by name", () => {
            assert.isTrue(setTheme("green"));
            assert.equal(getTheme(), GREEN_THEME);

            assert.isTrue(setTheme("Amber"));
            assert.equal(getTheme(), AMBER_THEME);
        });

        it("should use the color level set after selecting the theme", () => {
            setColorLevel(ColorLevel.Rgb);
            setTheme(GREEN_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.equal(white("x"), "\x1b[92mx\x1b[39m");
        });
    });

    describe("green", () => {
        beforeEach(() => {
            setTheme(GREEN_THEME);
        });

        it("should use the exact shades with true color", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;36;178;36mx\x1b[39m");
            assert.equal(white("x"), "\x1b[39;38;2;48;242;48mx\x1b[39m");
            assert.equal(brightWhite("x"), "\x1b[39;38;2;51;255;51mx\x1b[39m");
            assert.equal(black("x"), "\x1b[39;38;2;0;0;0mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;2;28;139;28mx\x1b[49m");
            assert.equal(bgGreen("x"), "\x1b[49;48;2;39;196;39mx\x1b[49m");
            assert.equal(bgBlack("x"), "\x1b[49;48;2;0;0;0mx\x1b[49m");
        });

        it("should use the nearest 256 colors", () => {
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;34mx\x1b[39m");
            assert.equal(white("x"), "\x1b[39;38;5;47mx\x1b[39m");
            assert.equal(black("x"), "\x1b[39;38;5;16mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;5;28mx\x1b[49m");
            assert.equal(bgGreen("x"), "\x1b[49;48;5;40mx\x1b[49m");
        });

        it("should use dim, normal and bright green with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[32mx\x1b[39m\x1b[22m");
            assert.equal(gray("x"), "\x1b[32mx\x1b[39m");
            assert.equal(white("x"), "\x1b[92mx\x1b[39m");
            assert.equal(String(red), "\x1b[2m\x1b[32m");
            assert.equal(String(white), "\x1b[92m");
        });

        it("should use the dim shade for the darker colors with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let levels = FG.map((fg) => {
                let style = parseAnsiStyles(fg("x"))[0].style;
                return (style.dim ? "dim " : "") + (style.fg as any).index;
            });

            // By the relative luminance of the colors, e.g. the bright red is the same level as the gray, and the
            // bright blue is darker
            assert.deepEqual(levels, [
                "dim 2", "dim 2", "10", "10", "dim 2", "dim 2", "10", "10",
                "2", "2", "10", "10", "dim 2", "2", "10", "10"
            ]);
        });

        it("should not show the text as black with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(black("x"), "\x1b[2m\x1b[32mx\x1b[39m\x1b[22m");
        });

        it("should restore the styles nested in a dim color with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(bold(red("x")), "\x1b[1m\x1b[2m\x1b[32mx\x1b[39m\x1b[22m");
            assert.equal(red("a" + bold("b") + "c"), "\x1b[2m\x1b[32ma\x1b[1mb\x1b[22m\x1b[2mc\x1b[39m\x1b[22m");
            assert.deepEqual(parseAnsiStyles(red("a" + bold("b") + "c")), [
                { text: "a", style: { fg: { type: "basic", index: 2 }, dim: true } },
                { text: "b", style: { fg: { type: "basic", index: 2 }, bold: true, dim: true } },
                { text: "c", style: { fg: { type: "basic", index: 2 }, dim: true } }
            ]);
            assert.deepEqual(parseAnsiStyles(bold("a" + red("b") + "c")), [
                { text: "a", style: { bold: true } },
                { text: "b", style: { fg: { type: "basic", index: 2 }, bold: true, dim: true } },
                { text: "c", style: { bold: true } }
            ]);
        });

        it("should show the backgrounds with their own shade with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            // There is no dim background color, so the dim backgrounds use reverse video with the dim phosphor
            assert.equal(bgRed("x"), "\x1b[7m\x1b[2m\x1b[32mx\x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgGray("x"), "\x1b[42m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(bgGreen("x"), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(bgWhite("x"), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(bgBlack("x"), "\x1b[40mx\x1b[49m");
            assert.equal(String(bgRed), "\x1b[7m\x1b[2m\x1b[32m\x1b[49m");
            assert.equal(String(bgGreen), "\x1b[102m\x1b[30m");
            assert.equal(String(bgBlack), "\x1b[40m\x1b[32m");
        });

        it("should not hide the text after the string form of a lit background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            const dark = { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 } };

            // The black background sets the phosphor's text
            assert.deepEqual(parseAnsiStyles(`${bgGreen} PASS ${bgBlack} ok ${reset}`), [
                { text: " PASS ", style: dark },
                { text: " ok ", style: { fg: { type: "basic", index: 2 }, bg: { type: "basic", index: 0 } } }
            ]);

            // The dim background (in reverse video) resets the background, which is shown as the text
            assert.deepEqual(parseAnsiStyles(`${bgGreen} PASS ${bgRed} FAIL ${reset}`), [
                { text: " PASS ", style: dark },
                { text: " FAIL ", style: { fg: { type: "basic", index: 2 }, inverse: true, dim: true } }
            ]);
        });

        it("should show the text dark on the backgrounds with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(bgRed(white(" FAIL ")), "\x1b[7m\x1b[2m\x1b[32m FAIL \x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgGreen(black(" PASS ")), "\x1b[102m\x1b[30m\x1b[2m PASS \x1b[22m\x1b[39m\x1b[49m");
            assert.equal(bgGreen(white("x")), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m");

            // All text is dark on the normal and bright backgrounds, the dim text stays dim (faint black)
            let dimText = [0, 1, 4, 5, 12];
            arrForEach(BG, (bg, bgIdx) => {
                let bgStyle = parseAnsiStyles(bg("x"))[0].style;
                arrForEach(FG, (fg, fgIdx) => {
                    let style = parseAnsiStyles(bg(fg("x")))[0].style;
                    let label = "Text " + fgIdx + " on background " + bgIdx;
                    if (bgStyle.inverse) {
                        // Dim backgrounds (reverse video) always show dark text
                        assert.deepEqual(style, bgStyle, label);
                    } else if (bgIdx !== 0) {
                        assert.deepEqual(style.bg, bgStyle.bg, label);
                        assert.deepEqual(style.fg, { type: "basic", index: 0 }, label);
                        assert.equal(!!style.dim, dimText.indexOf(fgIdx) !== -1, label);
                    } else {
                        // The black background, the text keeps its own (never black) shade
                        assert.deepEqual(style.bg, { type: "basic", index: 0 }, label);
                        assert.deepEqual(style.fg, parseAnsiStyles(fg("x"))[0].style.fg, label);
                        assert.isTrue(!!style.fg && style.fg.type === "basic" && style.fg.index !== 0, label);
                    }
                });
            });
        });

        it("should restore the backgrounds and shades when nested with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let dimShade = { fg: { type: "basic", index: 2 }, dim: true, inverse: true };
            assert.equal(bgRed("a" + reset("b") + "c"),
                "\x1b[7m\x1b[2m\x1b[32ma\x1b[0m\x1b[7m\x1b[2m\x1b[32mb\x1b[0m\x1b[7m\x1b[2m\x1b[32mc\x1b[39m\x1b[22m\x1b[27m");
            assert.deepEqual(parseAnsiStyles(bgRed("a" + reset("b") + "c")), [{ text: "abc", style: dimShade }]);
            assert.deepEqual(parseAnsiStyles(bgRed("a" + inverse("b") + "c")), [{ text: "abc", style: dimShade }]);
            assert.deepEqual(parseAnsiStyles(bgRed("a" + bold("b") + "c")), [
                { text: "a", style: dimShade },
                { text: "b", style: { fg: { type: "basic", index: 2 }, bold: true, dim: true, inverse: true } },
                { text: "c", style: dimShade }
            ]);

            let dark = { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 } };
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + reset("b") + "c")), [{ text: "abc", style: dark }]);
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + white("b") + "c")), [{ text: "abc", style: dark }]);
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + red("b") + "c")), [
                { text: "a", style: dark },
                { text: "b", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 }, dim: true } },
                { text: "c", style: dark }
            ]);
            assert.deepEqual(parseAnsiStyles(bgGreen("a\x1b[1;31mb\x1b[38;5;208mc")), [
                { text: "a", style: dark },
                { text: "bc", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 }, bold: true } }
            ]);
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + bold("b") + "c")), [
                { text: "a", style: dark },
                { text: "b", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 }, bold: true } },
                { text: "c", style: dark }
            ]);
        });

        it("should restore the outer colors and styles after a background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.deepEqual(parseAnsiStyles(white("a " + bgRed(" b ") + " c")), [
                { text: "a ", style: { fg: { type: "basic", index: 10 } } },
                { text: " b ", style: { fg: { type: "basic", index: 2 }, dim: true, inverse: true } },
                { text: " c", style: { fg: { type: "basic", index: 10 } } }
            ]);
            assert.deepEqual(parseAnsiStyles(bold("a " + bgRed(" b ") + " c")), [
                { text: "a ", style: { bold: true } },
                { text: " b ", style: { fg: { type: "basic", index: 2 }, bold: true, dim: true, inverse: true } },
                { text: " c", style: { bold: true } }
            ]);
            assert.deepEqual(parseAnsiStyles(white("a " + bgGreen(" b ") + " c")), [
                { text: "a ", style: { fg: { type: "basic", index: 10 } } },
                { text: " b ", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 } } },
                { text: " c", style: { fg: { type: "basic", index: 10 } } }
            ]);
        });

        it("should ignore the backgrounds nested in a lit background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let dark = { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 } };
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + bgBlack("b") + "c")), [{ text: "abc", style: dark }]);
            assert.deepEqual(parseAnsiStyles(bgGray(bgBlack(white("x")))), [{ text: "x", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 2 } } }]);
            assert.deepEqual(parseAnsiStyles(bgGreen("a" + bgGray("b") + "c")), [{ text: "abc", style: dark }]);
        });

        it("should restore a lit background after the nested 256 and true colors with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let dark = { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 } };
            // The nested (near black) background uses the black background, which is ignored on a lit background
            assert.equal(bgWhite("a\x1b[48;2;1;2;3mb"), "\x1b[102m\x1b[30mab\x1b[39m\x1b[49m");
            assert.equal(bgWhite("a\x1b[30;48;5;21mb\x1b[48;2;1;2;3mc"), "\x1b[102m\x1b[30mabc\x1b[39m\x1b[49m");
            // The nested text color is shown with the phosphor (as the basic color), which is ignored on a lit background
            assert.equal(bgWhite("a\x1b[38;5;4mb"), "\x1b[102m\x1b[30mab\x1b[39m\x1b[49m");
            assert.deepEqual(parseAnsiStyles(bgWhite("a\x1b[48;5;4mb\x1b[48;5;0mc\x1b[38;2;1;1;1;48;5;31md")), [{ text: "abcd", style: dark }]);
            assert.deepEqual(parseAnsiStyles(bgWhite("a\x1b[1;48;5;31mb")), [
                { text: "a", style: dark },
                { text: "b", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 }, bold: true } }
            ]);
        });

        it("should ignore the backgrounds nested in a dim background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let dimShade = { fg: { type: "basic", index: 2 }, dim: true, inverse: true };
            assert.equal(bgBlue("a" + bgGreen("d") + "e"), "\x1b[7m\x1b[2m\x1b[32made\x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgBlue("a\x1b[48;5;4mb"), "\x1b[7m\x1b[2m\x1b[32mab\x1b[39m\x1b[22m\x1b[27m");
            assert.deepEqual(parseAnsiStyles(bgRed("a" + bgWhite("b") + "c\x1b[1;48;2;9;9;9md")), [
                { text: "abc", style: dimShade },
                { text: "d", style: { fg: { type: "basic", index: 2 }, bold: true, dim: true, inverse: true } }
            ]);
        });

        it("should never hide the text with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            const key = (color: any, isDim?: boolean) => color ? color.type + color.index + (isDim ? " dim" : "") : "basic0";
            arrForEach(FG, (fg, fgIdx) => {
                arrForEach(BG, (bg, bgIdx) => {
                    let runs = parseAnsiStyles(bg(fg(" x ")));
                    assert.equal(runs.length, 1);

                    // The displayed text and background, the terminal's default background is black
                    let style = runs[0].style;
                    let text = style.inverse ? key(style.bg) : key(style.fg, style.dim);
                    let back = style.inverse ? key(style.fg, style.dim) : key(style.bg);
                    assert.notEqual(text, back, "Text " + fgIdx + " on background " + bgIdx + " should be visible");
                    if (back === "basic0") {
                        assert.notEqual(text, "basic0", "Text " + fgIdx + " should not be black on a black background");
                    }
                });
            });
        });

        it("should restore the nested colors", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("a " + red("b") + " c"), "\x1b[39;38;2;48;242;48ma \x1b[39;38;2;36;178;36mb\x1b[39;38;2;48;242;48m c\x1b[39m");

            setColorLevel(ColorLevel.Basic);
            assert.equal(white("a " + red("b") + " c"), "\x1b[92ma \x1b[2m\x1b[32mb\x1b[92m\x1b[22m c\x1b[39m");
            assert.equal(red("a" + blue("b") + "c"), "\x1b[2m\x1b[32ma\x1b[2m\x1b[32mb\x1b[32m\x1b[2mc\x1b[39m\x1b[22m");
        });

        it("should not change the styles or resets", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(bold("x"), "\x1b[1mx\x1b[22m");
            assert.equal(underline("x"), "\x1b[4mx\x1b[24m");
            assert.equal(reset("x"), "\x1b[0mx\x1b[0m");
        });

        it("should not format the underline color without a color, like the ANSI theme", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(ulColor("x"), "x");
        });

        it("should show the colors of the escape codes in the text as shades of green", () => {
            // e.g. the output of another program, with a true color red and a 256 color red background, the mapped
            // colors are written after the default color (39 or 49), which marks them as mapped
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("a \x1b[38;2;255;0;0mb\x1b[39m \x1b[48;5;196mc\x1b[49m"),
                "\x1b[39;38;2;48;242;48ma \x1b[39;38;2;38;191;38mb\x1b[39;38;2;48;242;48m \x1b[49;48;2;32;159;32mc\x1b[49m\x1b[39m");

            setColorLevel(ColorLevel.Ansi256);
            assert.equal(white("a \x1b[38;2;255;0;0mb\x1b[39m"), "\x1b[39;38;5;47ma \x1b[39;38;5;34mb\x1b[39m");

            // With only the basic colors, the normal or bright green for the text, and the black background for a
            // background without black text on it
            setColorLevel(ColorLevel.Basic);
            assert.equal(white("a \x1b[31mb\x1b[39m \x1b[97mc\x1b[39m \x1b[41md\x1b[49m"),
                "\x1b[92ma \x1b[39;32mb\x1b[92m \x1b[39;92mc\x1b[92m \x1b[49;40md\x1b[49m\x1b[39m");
        });

        it("should show the black text of another program with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(white("a\x1b[30mhidden\x1b[39mb"), "\x1b[92ma\x1b[39;32mhidden\x1b[92mb\x1b[39m");
        });

        it("should show the black text on a background of another program dark on the lit background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            const style = (value: string) => {
                let runs = parseAnsiStyles(white(value));
                return [(runs[0].style.fg as any).index, runs[0].style.bg && (runs[0].style.bg as any).index];
            };

            // A badge, in either order of the parameters, uses the dark text on the normal or bright green background
            assert.deepEqual(style("\x1b[30;42m PASS \x1b[0m"), [0, 2]);
            assert.deepEqual(style("\x1b[42;30m PASS \x1b[0m"), [0, 2]);
            assert.deepEqual(style("\x1b[30;43m WARN \x1b[0m"), [0, 10]);
            assert.deepEqual(style("\x1b[30;48;5;21m INFO \x1b[0m"), [0, 2]);

            // The other text on a background uses the black background, so that it's visible (in either order)
            assert.deepEqual(style("\x1b[37;41m FAIL \x1b[0m"), [10, 0]);
            assert.deepEqual(style("\x1b[37m\x1b[41m FAIL \x1b[0m"), [10, 0]);
            assert.deepEqual(parseAnsiStyles(white("\x1b[37m\x1b[41m FAIL \x1b[49m next\x1b[39m")).pop(), {
                text: " next", style: { fg: { type: "basic", index: 10 } }
            });

            setTheme(AMBER_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.deepEqual(style("\x1b[30;43m WARN \x1b[0m"), [0, 3]);
            assert.deepEqual(style("\x1b[30;42m PASS \x1b[0m"), [0, 11]);
            assert.deepEqual(style("\x1b[42;30m PASS \x1b[0m"), [0, 11]);
        });

        it("should show a badge of another program with the background and the text color in separate sequences with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            const runs = (value: string) => arrMap(parseAnsiStyles(white(value)), (run) => [run.text, run.style.fg && (run.style.fg as any).index, run.style.bg && (run.style.bg as any).index]);

            // The background before the black text (e.g. chalk, or the ANSI theme's bgRed(black(" FAIL "))) and after it
            assert.deepEqual(runs("\x1b[41m\x1b[30m FAIL \x1b[39m\x1b[49m"), [[" FAIL ", 0, 2]]);
            assert.deepEqual(runs("\x1b[30m\x1b[41m FAIL \x1b[49m\x1b[39m"), [[" FAIL ", 0, 2]]);

            setTheme(AMBER_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.equal(white("\x1b[42m\x1b[30m PASS \x1b[39m\x1b[49m"), "\x1b[93m\x1b[49;40m\x1b[49;103;30m PASS \x1b[49m\x1b[39m");
            assert.deepEqual(runs("\x1b[30ma\x1b[42m PASS \x1b[0m"), [["a", 3, undefined], [" PASS ", 0, 11]]);
            assert.deepEqual(runs("\x1b[42m\x1b[30m PASS \x1b[49m\x1b[39m next"), [[" PASS ", 0, 11], [" next", 11, undefined]]);

            // The ANSI theme's own badge
            setTheme();
            setColorLevel(ColorLevel.Basic);
            let badge = bgGreen(black(" PASS "));
            setTheme(AMBER_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.deepEqual(runs(badge), [[" PASS ", 0, 11]]);

            // The other text on a background, which is not a badge, is shown with the phosphor on the black background,
            // and a reset ends the badge
            assert.deepEqual(runs("\x1b[42m\x1b[37m FAIL \x1b[0m"), [[" FAIL ", 11, 0]]);
            assert.deepEqual(runs("\x1b[42m\x1b[0m\x1b[30m x"), [[" x", 3, undefined]]);
            assert.deepEqual(runs("\x1b[30m\x1b[39m\x1b[42m x"), [[" x", 11, 0]]);
        });

        it("should show the 256 and true color backgrounds with the phosphor, and remove the underline colors, with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(white("\x1b[48;5;21mB\x1b[49m\x1b[4;58;2;255;0;0mU"), "\x1b[92m\x1b[49;40mB\x1b[49m\x1b[4mU\x1b[39m");
            assert.equal(white("\x1b[30;48;2;0;0;255m B \x1b[0m"), "\x1b[92m\x1b[30;49;42m B \x1b[0m\x1b[39m");
            assert.equal(white("a\x1b[58;5;1mb"), "\x1b[92mab\x1b[39m");
        });

        it("should show a 256 color in the text with the same shade as the same true color", () => {
            arrForEach([GREEN_THEME, WHITE_THEME], (theme) => {
                setTheme(theme);
                arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                    setColorLevel(colorLevel);
                    for (let idx = 16; idx < 256; idx++) {
                        // e.g. 249 is the same grey as the white theme's own shade of red (178, 178, 178)
                        let rgb = ansi256ToRgb(idx);
                        arrForEach([38, 48], (kind) => {
                            assert.deepEqual(parseAnsiStyles(white("\x1b[" + kind + ";5;" + idx + "mx")),
                                parseAnsiStyles(white("\x1b[" + kind + ";2;" + rgb.r + ";" + rgb.g + ";" + rgb.b + "mx")), kind + ";5;" + idx + " at " + colorLevel);
                        });
                    }
                });
            });
        });

        it("should map the theme's own colors that are nested at another color level as the other colors", () => {
            // The white theme's 256 color red (249) is shaded as the same grey in the text
            setTheme(WHITE_THEME);
            setColorLevel(ColorLevel.Ansi256);
            let ansi256Red = red("x");
            assert.equal(ansi256Red, "\x1b[39;38;5;249mx\x1b[39m");
            setColorLevel(ColorLevel.Rgb);
            assert.deepEqual(parseAnsiStyles(white(ansi256Red))[0].style.fg, { type: "rgb", r: 216, g: 216, b: 216 });
        });

        it("should shade the colors in the text that are the same as the theme's own shades", function () {
            this.timeout(10000);

            // The white theme's shades are greys, which are often in the text, they're shaded as the color map does
            // (e.g. 249 is the same grey as the theme's own shade of red, 178, and was not shaded)
            setTheme(WHITE_THEME);
            setColorLevel(ColorLevel.Rgb);
            let greys = (value: string) => arrMap(parseAnsiStyles(white(value)), (run) => (run.style.fg as any).r);
            assert.deepEqual(greys("\x1b[38;5;248ma\x1b[38;5;249mb\x1b[38;5;250mc"), [211, 216, 222]);
            assert.deepEqual(greys("\x1b[38;2;190;190;190ma\x1b[38;2;191;191;191mb\x1b[38;2;192;192;192mc"), [223, 224]);

            // The theme's own shades are marked, so they're kept when they're nested
            assert.deepEqual(greys("a " + red("b") + bold(white(red("c")))), [242, 178, 178]);
            assert.deepEqual(greys("a \x1b[38;2;178;178;178mb"), [242, 216]);

            arrForEach([GREEN_THEME, AMBER_THEME, WHITE_THEME], (theme, idx) => {
                let mapColor = createPhosphorColorMap([GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR][idx]);
                setTheme(theme);
                arrForEach([ColorLevel.Rgb, ColorLevel.Ansi256], (colorLevel) => {
                    setColorLevel(colorLevel);
                    arrForEach([38, 48], (kind) => {
                        let isBg = kind === 48;
                        let reset = { s: isBg ? CSIColors.BgDefault : CSIColors.FgDefault };
                        let style = (value: string) => {
                            let runStyle = parseAnsiStyles(value)[0].style;
                            return isBg ? runStyle.bg : runStyle.fg;
                        };

                        // Each 256 color and grey in the text is shaded as the theme's formatter (and the color map with true
                        // color) of the same color
                        for (let value = 0; value < 256; value++) {
                            arrForEach([[value] as any, [value, value, value]], (color) => {
                                let code = "\x1b[" + kind + (color.length > 1 ? ";2;" + color.join(";") : ";5;" + value) + "mx";
                                let expected = style(_format(theme, colorLevel, { c: color.length > 1 ? color : value, s: kind }, reset));
                                assert.deepEqual(style(white(code)), expected, code + " at " + colorLevel);
                                if (colorLevel === ColorLevel.Rgb) {
                                    let rgb = color.length > 1 ? { type: "rgb", r: value, g: value, b: value } : { type: value < 16 ? "basic" : "ansi256", index: value };
                                    assert.deepEqual(expected, mapColor(rgb as any, isBg), code);
                                }
                            });
                        }
                    });
                });
            });
        });

        it("should keep the order of the greys in the text with the white theme", () => {
            setTheme(WHITE_THEME);
            arrForEach([ColorLevel.Rgb, ColorLevel.Ansi256], (colorLevel) => {
                setColorLevel(colorLevel);
                let prev = 0;
                for (let value = 1; value < 256; value++) {
                    let fg = parseAnsiStyles(white("\x1b[38;2;" + value + ";" + value + ";" + value + "mx"))[0].style.fg as any;
                    let grey = fg.type === "rgb" ? fg.r : ansi256ToRgb(fg.index).r;
                    assert.isTrue(grey >= prev, value + " is " + grey + " after " + prev + " at " + colorLevel);
                    prev = grey;
                }

                // The grey ramp of the 256 colors
                prev = 0;
                for (let idx = 232; idx < 256; idx++) {
                    let fg = parseAnsiStyles(white("\x1b[38;5;" + idx + "mx"))[0].style.fg as any;
                    let grey = fg.type === "rgb" ? fg.r : ansi256ToRgb(fg.index).r;
                    assert.isTrue(grey >= prev, idx + " is " + grey + " after " + prev + " at " + colorLevel);
                    prev = grey;
                }
            });
        });

        it("should not change the theme's own colors when they're nested", () => {
            // The black text on the background is not mapped again (to the dim shade) when it's nested
            setColorLevel(ColorLevel.Rgb);
            assert.deepEqual(parseAnsiStyles(white("a " + bgGreen(black(" PASS "))))[1], {
                text: " PASS ", style: { fg: { type: "rgb", r: 0, g: 0, b: 0 }, bg: { type: "rgb", r: 39, g: 196, b: 39 } }
            });

            // The dark text on a lit background with only the basic colors
            setColorLevel(ColorLevel.Basic);
            assert.deepEqual(parseAnsiStyles(white("a " + bgGreen(black(" PASS "))))[1], {
                text: " PASS ", style: { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 10 }, dim: true }
            });
        });

        it("should only produce shades of green", () => {
            setColorLevel(ColorLevel.Rgb);
            let output = bgRed(white("FAIL")) + " " + red("a") + bold(bgGreen(black(" b ")));
            parseAnsiStyles(output).forEach((run) => {
                [run.style.fg, run.style.bg].forEach((color: any) => {
                    if (color) {
                        // The green phosphor (#33ff33) has 5 times as much green as red and blue (allowing for the rounding)
                        assert.equal(color.type, "rgb");
                        assert.equal(color.r, color.b, "red and blue should match");
                        assert.isTrue(Math.abs(color.g - 5 * color.r) <= 3, "should be a shade of green: " + JSON.stringify(color));
                    }
                });
            });
            assert.equal(stripAnsi(output), "FAIL a b ");
        });

        it("should reset a background that ends a dim background with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            let output = bgBlue("OK \x1b[48;5;22m") + " next";
            assert.equal(output, "\x1b[7m\x1b[2m\x1b[32mOK \x1b[39m\x1b[22m\x1b[27m next");

            // A background with dark text (which would be lit) is also ignored
            output = bgBlue("OK \x1b[30;48;5;22m") + " next";
            assert.equal(output, "\x1b[7m\x1b[2m\x1b[32mOK \x1b[39m\x1b[22m\x1b[27m next");
            assert.deepEqual(parseAnsiStyles(output).pop(), { text: " next", style: {} });
            assert.deepEqual(parseAnsiStyles(bgRed("x\x1b[1;44m") + "y").pop(), { text: "y", style: {} });
        });

        it("should map the underline colors", () => {
            const format = (colorLevel: ColorLevel, color: number | number[]) => {
                let getFormatter = GREEN_THEME.getFormatter;
                return getFormatter ? getFormatter(colorLevel, { c: color, s: CSIColors.UlColor }, { s: CSIColors.UlDefaultColor }).format("x") : "";
            };

            assert.equal(format(ColorLevel.Rgb, [255, 0, 0]), "\x1b[59;58;2;38;191;38mx\x1b[59m");
            assert.equal(format(ColorLevel.Ansi256, 208), "\x1b[59;58;5;40mx\x1b[59m");
            assert.equal(format(ColorLevel.Basic, 208), "x");
        });

        it("should not format with ColorLevel.None when the theme is used directly", () => {
            const format = (color: IColorDef, reset: IColorDef) => {
                let getFormatter = GREEN_THEME.getFormatter;
                return getFormatter ? getFormatter(ColorLevel.None, color, reset).format("x") : "";
            };

            assert.equal(format({ c: { b: CsiBaseColors.Red, o: CsiOffsets.Bg } }, { s: CSIColors.BgDefault }), "x");
            assert.equal(format({ c: { b: CsiBaseColors.Green, o: CsiOffsets.Bg } }, { s: CSIColors.BgDefault }), "x");
            assert.equal(format({ c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }, { s: CSIColors.FgDefault }), "x");
        });

        it("should not format when the color level is none", () => {
            setColorLevel(ColorLevel.None);
            assert.equal(red("x"), "x");
        });
    });

    describe("amber", () => {
        beforeEach(() => {
            setTheme(AMBER_THEME);
        });

        it("should use the exact shades with true color", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;178;123;0mx\x1b[39m");
            assert.equal(brightWhite("x"), "\x1b[39;38;2;255;176;0mx\x1b[39m");
            assert.equal(bgGreen("x"), "\x1b[49;48;2;196;135;0mx\x1b[49m");
        });

        it("should use the nearest 256 colors", () => {
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;136mx\x1b[39m");
            assert.equal(white("x"), "\x1b[39;38;5;214mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;5;94mx\x1b[49m");
        });

        it("should use the 256 colors with the amber hue", () => {
            setColorLevel(ColorLevel.Ansi256);
            let check = (code: string) => {
                arrForEach(parseAnsiStyles(code), (run) => {
                    arrForEach([run.style.fg, run.style.bg], (color: any) => {
                        if (color) {
                            // A grey (e.g. black or a very dark shade), or an amber with more red than green and more
                            // green than blue, not e.g. the olive 58 (95, 95, 0) or the orange 130 (175, 95, 0)
                            assert.equal(color.type, "ansi256", code);
                            let rgb = ansi256ToRgb(color.index);
                            assert.isTrue(color.index >= 16, code);
                            assert.isTrue((rgb.r === rgb.g && rgb.g === rgb.b) || (rgb.r > rgb.g && rgb.g > rgb.b && color.index !== 130), code + " uses " + color.index);
                        }
                    });
                });
            };

            arrForEach(FG, (fg, idx) => {
                check(fg("x"));
                check(BG[idx]("x"));
            });

            for (let idx = 16; idx < 256; idx++) {
                check(white("\x1b[38;5;" + idx + "ma\x1b[48;5;" + idx + "mb"));
            }
        });

        it("should use dim, normal and bright yellow with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[33mx\x1b[39m\x1b[22m");
            assert.equal(gray("x"), "\x1b[33mx\x1b[39m");
            assert.equal(white("x"), "\x1b[93mx\x1b[39m");
            assert.equal(black("x"), "\x1b[2m\x1b[33mx\x1b[39m\x1b[22m");
            assert.equal(bgGreen("x"), "\x1b[103m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(bgRed("x"), "\x1b[7m\x1b[2m\x1b[33mx\x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgBlack("x"), "\x1b[40mx\x1b[49m");
        });
    });

    describe("white", () => {
        beforeEach(() => {
            setTheme(WHITE_THEME);
        });

        it("should select the white theme by name", () => {
            assert.isTrue(setTheme("White"));
            assert.equal(getTheme(), WHITE_THEME);
        });

        it("should use the exact shades of grey with true color", () => {
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;178;178;178mx\x1b[39m");
            assert.equal(white("x"), "\x1b[39;38;2;242;242;242mx\x1b[39m");
            assert.equal(brightWhite("x"), "\x1b[39;38;2;255;255;255mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;2;139;139;139mx\x1b[49m");
        });

        it("should use the nearest 256 colors", () => {
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;249mx\x1b[39m");
            assert.equal(white("x"), "\x1b[39;38;5;255mx\x1b[39m");
        });

        it("should use dim, normal and bright white with only the basic colors", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[37mx\x1b[39m\x1b[22m");
            assert.equal(gray("x"), "\x1b[37mx\x1b[39m");
            assert.equal(white("x"), "\x1b[97mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[7m\x1b[2m\x1b[37mx\x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgGray("x"), "\x1b[47m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(bgGreen("x"), "\x1b[107m\x1b[30mx\x1b[39m\x1b[49m");
        });

        it("should only produce shades of grey", () => {
            setColorLevel(ColorLevel.Rgb);
            arrForEach(FG, (fg) => {
                arrForEach(BG, (bg) => {
                    let style = parseAnsiStyles(bg(fg("x")))[0].style;
                    arrForEach([style.fg, style.bg], (color: any) => {
                        assert.equal(color.type, "rgb");
                        assert.isTrue(color.r === color.g && color.g === color.b, "should be grey");
                    });
                });
            });
        });
    });

    describe("createPhosphorTheme", () => {
        it("should use the custom phosphor", () => {
            setTheme(createPhosphorTheme({ color: "#ffffff", basic: 7 }));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(brightWhite("x"), "\x1b[39;38;2;255;255;255mx\x1b[39m");
            assert.equal(bgBlack("x"), "\x1b[49;48;2;0;0;0mx\x1b[49m");

            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[37mx\x1b[39m\x1b[22m");
            assert.equal(white("x"), "\x1b[97mx\x1b[39m");
        });

        it("should use the basic color of the bright colors and the SGR color codes", () => {
            arrForEach([CsiBaseColors.Green, CsiBaseColors.BrightGreen, 32, 92, 42, 102], (basic) => {
                setTheme(createPhosphorTheme({ color: "#33ff33", basic }));
                setColorLevel(ColorLevel.Basic);
                assert.equal(red("x"), "\x1b[2m\x1b[32mx\x1b[39m\x1b[22m", "basic " + basic);
                assert.equal(white("x"), "\x1b[92mx\x1b[39m", "basic " + basic);
                assert.equal(bgWhite("x"), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m", "basic " + basic);
            });
        });

        it("should use white for the other basic values, so that the text is always visible", () => {
            arrForEach([0, 8, 9, 30, -1, NaN, undefined], (basic) => {
                setTheme(createPhosphorTheme({ color: "#33ff33", basic: basic as any }));
                setColorLevel(ColorLevel.Basic);
                assert.equal(red("x"), "\x1b[2m\x1b[37mx\x1b[39m\x1b[22m", "basic " + basic);
                assert.equal(white("x"), "\x1b[97mx\x1b[39m", "basic " + basic);
                assert.equal(bgRed("x"), "\x1b[7m\x1b[2m\x1b[37mx\x1b[39m\x1b[22m\x1b[27m", "basic " + basic);
            });
        });

        it("should use a white phosphor for an invalid or missing phosphor color", () => {
            arrForEach([{ color: "green", basic: 2 }, {} as any, undefined], (phosphor) => {
                setTheme(createPhosphorTheme(phosphor));
                setColorLevel(ColorLevel.Rgb);
                assert.equal(brightWhite("x"), "\x1b[39;38;2;255;255;255mx\x1b[39m");
            });
        });

        it("should read the phosphor when the theme is created", () => {
            let phosphor = { color: "#33ff33", basic: 2 };
            setTheme(createPhosphorTheme(phosphor));
            phosphor.color = "#ff0000";
            phosphor.basic = 1;

            setColorLevel(ColorLevel.Rgb);
            assert.equal(brightWhite("x"), "\x1b[39;38;2;51;255;51mx\x1b[39m");

            setColorLevel(ColorLevel.Basic);
            assert.equal(white("x"), "\x1b[92mx\x1b[39m");
        });

        it("should copy the palette when the theme is created", () => {
            let palette = ["", "#ff5555"];
            setTheme(createPhosphorTheme(GREEN_PHOSPHOR, palette));
            setColorLevel(ColorLevel.Rgb);
            let before = red("x");
            palette[1] = "#000001";

            // A color level change recreates the formatters
            setColorLevel(ColorLevel.Ansi256);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), before);
            // The copied #ff5555 red, a 25% + 75% * 0.58 shade (the relative luminance 0.297, encoded as sRGB)
            assert.equal(bgRed("x"), "\x1b[49;48;2;35;173;35mx\x1b[49m");
        });

        it("should use the colors of a palette object for the brightness of the basic colors", () => {
            // e.g. LOW_LIGHT_PALETTE, an IPalette of the palette package
            let palette = { colors: ["#ffffff", "#ff5555"], basic: [0, 1] };
            setTheme(createPhosphorTheme(GREEN_PHOSPHOR, palette));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(black("x"), "\x1b[39;38;2;51;255;51mx\x1b[39m");
            assert.equal(bgRed("x"), "\x1b[49;48;2;35;173;35mx\x1b[49m");

            // It's copied when the theme is created
            palette.colors[1] = "#000001";
            setColorLevel(ColorLevel.Ansi256);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(bgRed("x"), "\x1b[49;48;2;35;173;35mx\x1b[49m");

            // Without the colors, the default colors are used
            setTheme(createPhosphorTheme(GREEN_PHOSPHOR, {} as any));
            assert.equal(red("x"), "\x1b[39;38;2;36;178;36mx\x1b[39m");
        });

        it("should never hide the text after a nested background with a custom phosphor", () => {
            setTheme(createPhosphorTheme({ color: "#ff6a00", basic: 1 }));
            setColorLevel(ColorLevel.Basic);
            let runs = parseAnsiStyles(red(bgBlue("a\x1b[48;5;1m") + "b"));
            assert.deepEqual(runs[runs.length - 1], { text: "b", style: { fg: { type: "basic", index: 1 }, dim: true } });
        });

        it("should use the palette for the brightness of the basic colors", () => {
            setTheme(createPhosphorTheme(GREEN_PHOSPHOR, ["#ffffff"]));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(black("x"), "\x1b[39;38;2;51;255;51mx\x1b[39m");
            assert.equal(red("x"), "\x1b[39;38;2;36;178;36mx\x1b[39m");

            setColorLevel(ColorLevel.Basic);
            assert.equal(black("x"), "\x1b[92mx\x1b[39m");
            assert.equal(bgBlack("x"), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m");
        });
    });
});

describe("phosphor dark text", () => {
    afterEach(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    // The badges of other programs (dark text on a background), with the background and the text color in the same or
    // separate sequences, and the other text on a background
    const BADGES = [
        "\x1b[42m\x1b[30m PASS \x1b[39m\x1b[49m", "\x1b[30;42m PASS \x1b[0m", "\x1b[42;30m PASS \x1b[0m", "\x1b[30m\x1b[42m PASS \x1b[49m\x1b[39m",
        "\x1b[48;5;39;30m PASS \x1b[0m", "\x1b[103m\x1b[31m PASS \x1b[0m", "\x1b[41m\x1b[37m FAIL \x1b[39m\x1b[49m"
    ];

    // The styles of the runs with the text
    const styles = (value: string) => arrMap(parseAnsiStyles(value), (run) => [run.text, run.style.fg, run.style.bg, !!run.style.bold]);

    it("should not hide the dark text of another program that was mapped before with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let normal = { type: "basic", index: entry[1] };
            let fg = (value: string) => {
                let runs = parseAnsiStyles(white(value));
                return runs[runs.length - 1].style.fg;
            };

            // The dark text written after the default text color (e.g. by another chromacon theme) is shown with the
            // phosphor on the default background, also after the dark text of a badge was mapped (and marked)
            assert.deepEqual(fg("\x1b[39;30mhidden"), normal);
            arrForEach(BADGES, (badge) => {
                white(badge);
                assert.deepEqual(fg("\x1b[39;30mhidden"), normal, badge);
                assert.deepEqual(fg("\x1b[49;39;30mhidden"), normal, badge);
                assert.deepEqual(fg("\x9b39;30mhidden"), normal, badge);

                // And in the same value as the badge
                assert.deepEqual(fg(badge + " \x1b[39;30mhidden"), normal, badge);
            });

            // And the amber theme's own mapped dark text (on its lit background) in the text
            assert.deepEqual(fg("\x1b[103m\x1b[37m A \x1b[0m \x1b[39;30mhidden"), normal);
        });

        setTheme(AMBER_THEME);
        setColorLevel(ColorLevel.Basic);
        let badge = "\x1b[42m\x1b[30m PASS \x1b[39m\x1b[49m";
        assert.equal(white(badge), "\x1b[93m\x1b[49;40m\x1b[49;103;30m PASS \x1b[49m\x1b[39m");
        assert.equal(white("\x1b[39;30mhidden\x1b[39m"), "\x1b[93m\x1b[39;33mhidden\x1b[39m");
    });

    it("should show a badge in the same way when it's nested, at every color level", () => {
        arrForEach([GREEN_THEME, AMBER_THEME, WHITE_THEME], (theme) => {
            setTheme(theme);
            arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                setColorLevel(colorLevel);
                arrForEach(BADGES, (badge) => {
                    let once = white(badge);
                    let expected = styles(once);
                    assert.deepEqual(styles(white(once)), expected, badge + " at " + colorLevel);
                    assert.deepEqual(styles(white(white(once))), expected, badge + " at " + colorLevel);
                    assert.deepEqual(arrMap(styles(white(bold(once))), (run) => run.slice(0, 3)), arrMap(expected, (run) => run.slice(0, 3)), badge + " at " + colorLevel);
                });
            });
        });
    });

    it("should show the text again with the phosphor when the other color changes with only the basic colors", () => {
        const last = (value: string) => {
            let runs = parseAnsiStyles(white(value));
            let style = runs[runs.length - 1].style;
            return [style.fg && (style.fg as any).index, style.bg && (style.bg as any).index];
        };

        // The text after a badge (black text that lit the background) is shown on the black background, and the dark
        // text on a lit background is shown with the phosphor again after the background changes or is reset
        setTheme(WHITE_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.deepEqual(last("\x1b[30;44mA\x1b[33mB"), [15, 0]);
        assert.deepEqual(last("\x1b[30;46mA\x1b[31mB"), [7, 0]);

        setTheme(GREEN_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.deepEqual(last("\x1b[30;44mA\x1b[35mB"), [2, 0]);
        assert.deepEqual(last("\x1b[30;44mA\x1b[32mB"), [2, 0]);
        assert.deepEqual(last("\x1b[37;42mA\x1b[49mB"), [10, undefined]);
        assert.deepEqual(last("\x1b[42m\x1b[37mA\x1b[49mB"), [10, undefined]);
        assert.deepEqual(last("\x1b[37;42mA\x1b[44mB"), [10, 0]);
        assert.deepEqual(last("\x1b[37;42mA\x1b[0;41mB"), [10, 0]);
        assert.deepEqual(last("\x1b[30;44mA\x1b[39mB"), [10, 0]);

        // The default text on the phosphor's own background is dark, and the phosphor's own text color on it
        assert.deepEqual(last("\x1b[42mB"), [0, 2]);
        assert.deepEqual(last("\x1b[42m\x1b[92mB"), [0, 2]);
        assert.deepEqual(last("\x1b[37;42mA\x1b[49mB\x1b[42mC"), [0, 2]);
    });

    it("should never hide the text of any sequences of colors and resets of another program with only the basic colors", function () {
        this.timeout(10000);

        // The text, background, default and reset codes, 256 colors and true colors and a marked dark text, in one
        // sequence or in separate sequences, with or without text between them
        const CODES = [
            "30", "31", "32", "33", "35", "37", "90", "92", "97", "39", "40", "41", "42", "43", "44", "46", "47", "49", "102", "107", "0",
            "38;5;196", "48;5;21", "48;5;2", "48;2;0;0;0", "39;30", "49;42"
        ];
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            arrForEach(CODES, (first) => {
                arrForEach(CODES, (second) => {
                    arrForEach(["\x1b[" + first + "mA\x1b[" + second + "mB", "\x1b[" + first + "m\x1b[" + second + "mB", "\x1b[" + first + ";" + second + "mB"], (value) => {
                        arrForEach(parseAnsiStyles(white(value)), (run) => {
                            let fg = run.style.fg as any;
                            let bg = run.style.bg as any;
                            let label = JSON.stringify(value) + " " + run.text;

                            // The dark text is only on a lit background (the phosphor's normal or bright background), and
                            // the other text (the phosphor) only on the black or default background
                            let isLit = !!bg && (bg.index & 7) === entry[1];
                            assert.equal(!!fg && fg.index === 0, isLit, label);
                            assert.isTrue(isLit || !bg || bg.index === 0, label);
                            assert.isTrue(!fg || fg.index === 0 || (fg.index & 7) === entry[1], label);
                        });
                    });
                });
            });
        });
    });

    it("should map the colors of each sequence by the original colors, not a stale one, with only the basic colors", () => {
        const runs = (value: string) => arrMap(parseAnsiStyles(white(value)), (run) => [run.text, run.style.fg && (run.style.fg as any).index, run.style.bg && (run.style.bg as any).index]);

        // The background that was mapped to the same basic color as an earlier one
        setTheme(GREEN_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.deepEqual(runs("\x1b[30;45mA\x1b[31;42mB"), [["AB", 0, 2]]);
        assert.deepEqual(runs("\x1b[31;42mB"), [["B", 0, 2]]);
        assert.deepEqual(runs("\x1b[31;42mA\x1b[46;30mB"), [["A", 0, 2], ["B", 0, 10]]);

        // The colors set earlier in the same sequence
        arrForEach([[GREEN_THEME, 10], [AMBER_THEME, 11], [WHITE_THEME, 15]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            assert.deepEqual(runs("\x1b[30mA\x1b[41;49;46mB"), [["A", entry[1] - 8, undefined], ["B", 0, entry[1]]]);
        });
    });

    it("should map a marked dark text after a 256 color or true color by its background with only the basic colors", () => {
        arrForEach([GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR], (phosphor) => {
            // A new theme, so that what was formatted before is known
            setTheme(createPhosphorTheme(phosphor));
            setColorLevel(ColorLevel.Basic);
            let value = "\x1b[37;44mA\x1b[38;5;1;39;30mB\x1b[0m";
            let fresh = white(value);

            // The dark text of a badge is remembered (marked) by the mapper, but it's not kept on another background
            white("\x1b[31;42mx\x1b[0m");
            assert.equal(white(value), fresh);
            let style = parseAnsiStyles(fresh)[1].style as any;
            assert.equal(style.fg.index, 0);
            assert.equal(style.bg.index, phosphor.basic);

            // And after a true color
            assert.equal((parseAnsiStyles(white("\x1b[37;44mA\x1b[38;2;1;2;3;39;30mB"))[1].style.bg as any).index, phosphor.basic);
        });
    });

    it("should keep the sequences with a private marker or an intermediate, which are not SGR sequences, with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let basic = entry[1];
            let dark = [[{ type: "basic", index: 0 }, { type: "basic", index: basic }]];
            const colors = (value: string) => arrMap(parseAnsiStyles(value), (run) => [run.style.fg, run.style.bg]);

            // The terminal ignores the XTMODKEYS sequence (\x1b[>4;2m), so the codes that show the text dark on the lit
            // background are written in the SGR sequence before it, not in it
            let value = white("\x1b[31m\x1b[4" + basic + "m\x1b[>4;2mX");
            assert.equal(value, "\x1b[9" + basic + "m\x1b[39;3" + basic + "m\x1b[49;4" + basic + ";30m\x1b[>4;2mX\x1b[39m");
            assert.deepEqual(colors(value), dark);

            // With the 8-bit CSI
            value = white("\x9b31m\x9b4" + basic + "m\x9b>4;2mX");
            assert.isTrue(value.indexOf("\x9b>4;2mX") !== -1, value);
            assert.deepEqual(colors(value), dark);

            // With an intermediate, or another private marker between the sequences of a badge
            value = white("\x1b[44m\x1b[30m\x1b[1 mX");
            assert.isTrue(value.indexOf("\x1b[1 mX") !== -1, value);
            assert.deepEqual(colors(value), dark);
            value = white("\x1b[44m\x1b[?1;30m\x1b[30mX");
            assert.isTrue(value.indexOf("\x1b[?1;30m") !== -1, value);
            assert.deepEqual(colors(value), dark);

            // Nested in a dim background
            assert.equal(bgRed("a\x1b[>4;2mb"), "\x1b[7m\x1b[2m\x1b[3" + basic + "ma\x1b[>4;2mb\x1b[39m\x1b[22m\x1b[27m");

            // The 0 of a private sequence (\x1b[>4;0m) is not a reset, so neither the lit background nor the outer text
            // color writes its codes again after it, and the text after it is still dark
            value = white(bgGreen("a\x1b[>4;0mb"));
            assert.equal(value, "\x1b[9" + basic + "m\x1b[10" + basic + "m\x1b[30ma\x1b[>4;0mb\x1b[49m\x1b[39m");
            assert.deepEqual(colors(value), [[{ type: "basic", index: 0 }, { type: "basic", index: basic + 8 }]]);
        });
    });

    it("should not write a color again that the same sequence resets with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let basic = entry[1];

            // The background reset (49) after a badge, nested again
            assert.equal(white(white("\x1b[44m\x1b[30mA\x1b[49mB")), "\x1b[9" + basic + "m\x1b[49;40m\x1b[49;4" + basic + ";30mA\x1b[49;3" + basic + "mB\x1b[39m");

            // A reset (0) before the text color, and a background reset after it, in the same sequence
            assert.equal(white("\x1b[30;4" + basic + "mA\x1b[0;31mB"), "\x1b[9" + basic + "m\x1b[30;4" + basic + "mA\x1b[0m\x1b[9" + basic + "m\x1b[39;3" + basic + "mB\x1b[39m");
            assert.equal(white("\x1b[37;4" + basic + "mA\x1b[31;49mB"), "\x1b[9" + basic + "m\x1b[30;4" + basic + "mA\x1b[39;3" + basic + ";49mB\x1b[39m");
        });
    });

    it("should keep the parameters of the 256 colors and true colors with only the basic colors", () => {
        setTheme(GREEN_THEME);
        setColorLevel(ColorLevel.Basic);

        // The 39 and 30 of a color are not a marked dark text, e.g. the background 39 (a badge), and the true color
        // 1, 39, 30 and then bold
        assert.deepEqual(styles(white("\x1b[48;5;39;30m X \x1b[0m")), [[" X ", { type: "basic", index: 0 }, { type: "basic", index: 10 }, false]]);
        assert.deepEqual(styles(white("\x1b[38;2;1;39;30;1m Z \x1b[0m")), [[" Z ", { type: "basic", index: 2 }, undefined, true]]);
        assert.deepEqual(styles(white("\x1b[48;2;39;30;5m Y \x1b[0m")), [[" Y ", { type: "basic", index: 10 }, { type: "basic", index: 0 }, false]]);
    });
});

describe("phosphor re-nesting", () => {
    afterEach(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    const STYLES = [bold, dim, italic, underline, inverse, strikethrough];
    const VALUES = [
        () => "x",
        () => "a " + bold("b") + " c",
        () => "a " + dim("b") + " c",
        () => "a " + red("b") + bgGreen(" P ") + bgRed(" F ") + " c",
        () => "\x1b[44m\x1b[30mA\x1b[49mB",
        () => "\x1b[31m\x1b[42m\x1b[>4;2mX\x1b[0m Y",
        () => "\x1b[30;42m PASS \x1b[0m \x1b[1;37;41m FAIL \x1b[0m \x1b[38;5;208mo\x1b[48;2;1;2;3mz\x1b[0m",
        () => "a\x1b[0mb",
        () => "D\x1b[39;49mE",
        () => "a\x1b[22;39mb",
        () => bgGreen("P") + "c",
        () => "\x1b[1m" + bgRed("A\x1b[22mB") + "C",
        () => red("a") + "b" + blue("c"),
        () => "\x1b[2m\x1b[32mx\x1b[39m\x1b[22m",
        () => "\x1b[32m\x1b[2mx",
        () => "\x1b[44m\x1b[30mA\x1b[49mB"
    ];

    const nest = (fmt: (value: string) => string, value: string, count: number): string[] => {
        let values = [value];
        for (let lp = 1; lp <= count; lp++) {
            values.push(fmt(values[lp - 1]));
        }

        return values;
    };

    it("should not change the dim text colors when they're nested again with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let enable = "\x1b[2m\x1b[3" + entry[1] + "m";
            let disable = "\x1b[39m\x1b[22m";
            arrForEach([black, red, blue, magenta, brightBlue], (fmt) => {
                arrForEach(nest(fmt, "x", 5).slice(1), (value) => {
                    assert.equal(value, enable + "x" + disable);
                });

                // Nothing is added inside the content after a reset, e.g. each nesting added `\x1b[2m\x1b[32m` here
                arrForEach(nest(fmt, "a\x1b[0mb", 5).slice(1), (value) => {
                    assert.equal(value, enable + "a\x1b[0m" + enable + "b" + disable);
                });
                arrForEach(nest(fmt, "a\x1b[0mb\x1b[0mc", 5).slice(1), (value) => {
                    assert.equal(value, enable + "a\x1b[0m" + enable + "b\x1b[0m" + enable + "c" + disable);
                });
            });

            // Another text color, which then restores the dim color after it
            let value = red(green("a") + "b");
            assert.equal(value, enable + "\x1b[9" + entry[1] + "ma\x1b[3" + entry[1] + "mb" + disable);
            assert.equal(red(red(value)), value);
        });
    });

    it("should not change the marked colors when they're nested again, at every color level", () => {
        setTheme(WHITE_THEME);
        setColorLevel(ColorLevel.Rgb);

        let enable = "\x1b[39;38;2;178;178;178m";
        assert.equal(red("x"), enable + "x\x1b[39m");
        assert.equal(red(red("x")), red("x"));
        assert.equal(red(red(red("x"))), red("x"));

        // The formatter finds its own enable code, after a reset and when the marked code follows the disable code
        assert.equal(red(red("a\x1b[0mb")), red("a\x1b[0mb"));
        let once = enable + "D" + enable + "\x1b[49mE\x1b[39m";
        assert.equal(red("D\x1b[39;49mE"), once);
        assert.equal(red(red("D\x1b[39;49mE")), once);
        assert.equal(red(red(red("D\x1b[39;49mE"))), once);
    });

    it("should not change the mapped text on a lit background when it's nested again with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let basic = entry[1];
            let once = white(bgGreen("P") + "c");

            assert.equal(once, "\x1b[9" + basic + "m\x1b[10" + basic + "m\x1b[30mP\x1b[9" + basic + "m\x1b[49mc\x1b[39m");
            arrForEach(nest(white, once, 3), (value) => {
                assert.equal(value, once);
            });

            // The dark text is written without the mark (`39;30`), so that it isn't changed when it's nested again
            once = white("\x1b[37;4" + basic + "mA\x1b[0mB");
            assert.equal(once.indexOf("39;30"), -1);
            arrForEach(nest(white, once, 3), (value) => {
                assert.equal(value, once);
            });

            // A text color that isn't shown isn't made dark, and it's made dark when it's the last sequence of the value
            assert.equal(white("\x1b[4" + basic + "m\x1b[31m\x1b[30mA"), "\x1b[9" + basic + "m\x1b[4" + basic + "m\x1b[39;3" + basic + "m\x1b[30mA\x1b[39m");
            assert.deepEqual(arrMap(parseAnsiStyles(bold("\x1b[4" + basic + "m\x1b[37m") + "A"), (run) => run.style.fg), [{ type: "basic", index: 0 }]);
        });
    });

    it("should not alternate between 2 forms when its enable code is also written after other codes", () => {
        arrForEach([GREEN_THEME, AMBER_THEME, WHITE_THEME], (theme) => {
            setTheme(theme);
            arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                setColorLevel(colorLevel);
                arrForEach([gray, brightRed, dim, inverse, black, green], (fmt, idx) => {
                    arrForEach(["\x1b[2m\x1b[32mx\x1b[39m\x1b[22m", "\x1b[32m\x1b[2mx", "\x1b[1m" + bgRed("A\x1b[22mB") + "C", "\x1b[44m\x1b[30mA\x1b[49mB"], (value) => {
                        let values = nest(fmt, value, 6);
                        let label = "formatter " + idx + " at " + colorLevel + ": " + JSON.stringify(value);
                        assert.equal(values[3], values[2], label);
                        assert.equal(values[4], values[2], label);
                        assert.equal(values[5], values[2], label);
                        assert.equal(values[6], values[2], label);
                    });
                });
            });
        });
    });

    it("should not add anything inside a dim background when it's nested again with only the basic colors", () => {
        arrForEach([[GREEN_THEME, 2], [AMBER_THEME, 3], [WHITE_THEME, 7]] as [any, number][], (entry) => {
            setTheme(entry[0]);
            setColorLevel(ColorLevel.Basic);
            let basic = entry[1];
            let once = "\x1b[7m\x1b[2m\x1b[3" + basic + "mx\x1b[39m\x1b[22m\x1b[27m";
            assert.equal(bgRed("x"), once);
            assert.equal(bgRed(bgRed(bgRed("x"))), once);

            // The normal intensity (22) that ends the nested dim is dropped, and the one that ends the nested bold is
            // kept, with the dim restored after it
            let value = "a" + bold("b") + "c" + dim("d") + "e";
            assert.equal(bgRed(value), "\x1b[7m\x1b[2m\x1b[3" + basic + "ma\x1b[1mb\x1b[22m\x1b[2mcde\x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgRed(bgRed(value)), bgRed(value));
            assert.deepEqual(arrMap(parseAnsiStyles(bgRed(bold("a") + "b")), (run) => [run.text, !!run.style.bold, !!run.style.dim]), [["a", true, true], ["b", false, true]]);

            // An outer bold is kept after the nested normal intensity, as with the ANSI theme
            assert.deepEqual(arrMap(parseAnsiStyles(bold(bgRed("a\x1b[22mb"))), (run) => [run.text, !!run.style.bold]), [["ab", true]]);

            // Nothing is added after the first time it's nested again (which restores the background after a reset that
            // ended the value, before the disable codes)
            arrForEach([bgRed, bgBlue, bgMagenta, bgBrightBlue], (bg) => {
                arrForEach(VALUES, (mk) => {
                    let second = bg(bg(mk()));
                    assert.equal(bg(bg(bg(second))), second, JSON.stringify(second));
                });
            });
        });
    });

    it("should not change after at most 2 nestings, at every color level", function () {
        this.timeout(10000);
        arrForEach([GREEN_THEME, AMBER_THEME, WHITE_THEME], (theme) => {
            setTheme(theme);
            arrForEach([ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (colorLevel) => {
                setColorLevel(colorLevel);
                arrForEach(([] as any[]).concat(FG, BG, STYLES), (fmt, idx) => {
                    arrForEach(VALUES, (mk, valueIdx) => {
                        let values = [fmt(mk())];
                        for (let lp = 1; lp < 5; lp++) {
                            values.push(fmt(values[lp - 1]));
                        }

                        let label = "formatter " + idx + " value " + valueIdx + " at " + colorLevel + ": " + JSON.stringify(values[0]);
                        assert.deepEqual(parseAnsiStyles(values[4]), parseAnsiStyles(values[0]), label);
                        // Nothing changes when it's nested again, except the full reset formatter (the first nesting
                        // writes the code of a reset that starts the value again, once, as the core's formatter does)
                        assert.equal(values[1], fmt === reset ? values[1] : values[0], label);
                        assert.equal(values[2], values[1], label);
                        assert.equal(values[3], values[1], label);
                        assert.equal(values[4], values[1], label);
                    });

                    // An empty value is written with the enable and disable codes, as with the other themes
                    assert.equal(fmt(""), fmt("x").split("x").join(""), "formatter " + idx + " at " + colorLevel);
                });
            });
        });
    });
});

describe("phosphor values that are not strings", () => {
    it("should format null and undefined as an empty string, and any other value as its string, as the colors do", () => {
        let defs: IColorDef[][] = [
            [{ s: 31 }, { s: CSIColors.FgDefault }],
            [{ s: 41 }, { s: CSIColors.BgDefault }],
            [{ c: 208, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ s: CSIColors.Bold }, { s: CSIColors.NormalIntensity }]
        ];

        arrForEach([GREEN_THEME, AMBER_THEME, WHITE_THEME], (theme) => {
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
