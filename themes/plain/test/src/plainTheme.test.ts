/*
 * @nevware21/chromacon-plain
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import {
    red, blue, bgGreen, bold, underline, normal, reset, setTheme, getTheme, registerTheme, requestTheme, ANSI_THEME,
    setColorLevel, getColorLevel, isColorSupported, ColorLevel, CSIColors
} from "@nevware21/chromacon";
import { PLAIN_THEME } from "../../src/index";

describe("Plain theme", () => {
    afterEach(() => {
        registerTheme("plain", PLAIN_THEME);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    describe("registration", () => {
        it("should export a frozen theme, as a registered theme is shared", () => {
            assert.isTrue(Object.isFrozen(PLAIN_THEME));
        });

        it("should register the plain theme when the package is loaded", () => {
            // The registered theme may be from another copy of the package (e.g. the separately bundled test files
            // of the worker tests), so the output is checked
            assert.isTrue(setTheme("plain"));
            assert.equal(red("\x1b[1mx"), "x");

            registerTheme("plain", PLAIN_THEME);
            assert.isTrue(setTheme("Plain"));
            assert.equal(getTheme(), PLAIN_THEME);
        });

        it("should complete a request for the plain theme", () => {
            let results: any[] = [];
            requestTheme("plain", null, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), PLAIN_THEME);
        });

        it("should detect the true color level with the plain theme", () => {
            setTheme("plain");
            setColorLevel(ColorLevel.None);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Rgb);
            assert.isTrue(isColorSupported());
        });

        it("should switch existing colors between the ANSI and plain themes", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");

            setTheme("plain");
            assert.equal(red("x"), "x");

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
            assert.equal(getTheme(), ANSI_THEME);
        });
    });

    describe("formatting", () => {
        beforeEach(() => {
            setTheme("plain");
        });

        it("should not format the colors and styles", () => {
            assert.equal(red("x"), "x");
            assert.equal(bgGreen("x"), "x");
            assert.equal(bold("x"), "x");
            assert.equal(underline("x"), "x");
            assert.equal(reset("x"), "x");
            assert.equal(normal("x"), "x");
            assert.equal(red("Error: " + bold(blue("file"))), "Error: file");
        });

        it("should remove the ANSI escape codes from the text", () => {
            assert.equal(red("\x1b[32mpassed\x1b[39m"), "passed");
            assert.equal(bold("\x1b[38;2;255;0;0mx\x1b[0m y"), "x y");
            assert.equal(reset("\x1b]8;;https://example.com\x07link\x1b]8;;\x07"), "link");
        });

        it("should remove the introducer of a string that is not ended, and keep the rest of the text", () => {
            // stripAnsi() leaves a string that is not ended (e.g. a stray introducer), so only its introducer is removed
            assert.equal(red("a\x1b]0;title"), "a0;title");
            assert.equal(red("a\x9d8;;u"), "a8;;u");
            assert.equal(red("a\x1bP1$r"), "a1$r");
            // The strings that are interrupted by another escape sequence end there (and are removed)
            assert.equal(red("a\x1bXsos\x1b^pm\x1b_apc"), "aapc");
            assert.equal(red("a\x90b\x98c\x9ed\x9fe"), "ae");
            assert.equal(red("a\x9fe"), "ae");

            // The other ESC and 8-bit (C1) control characters that stripAnsi() leaves
            assert.equal(red("a\x1b\nb\x1b(\x80"), "a\nb(");
            assert.equal(bold("\x1b[31mred\x1b]8;;https://example.com"), "red8;;https://example.com");
        });

        it("should never return an escape code", () => {
            // eslint-disable-next-line no-control-regex
            const ESCAPE_REGEXP = /[\x1b\x80-\x9f]/;
            let introducers = ["\x1b", "\x1b[", "\x1b]", "\x1bP", "\x1bX", "\x1b^", "\x1b_", "\x1b(", "\x1b\\", "\x9b", "\x9c", "\x90", "\x9d"];
            arrForEach(introducers, (first) => {
                arrForEach(introducers, (second) => {
                    let value = "a" + first + "1;2" + second + "b\x07c";
                    assert.isFalse(ESCAPE_REGEXP.test(red(value)), JSON.stringify(value) + " is " + JSON.stringify(red(value)));
                });
            });
        });

        it("should keep the text as is", () => {
            assert.equal(red(" a < b & *c*\n"), " a < b & *c*\n");
            assert.equal(red(""), "");
        });

        it("should return an empty string when used as a string", () => {
            assert.equal(`${red}x${reset}`, "x");
            assert.equal(`${bold}x${normal}`, "x");
        });

        it("should remove the escape codes when the color level is none", () => {
            setColorLevel(ColorLevel.None);
            assert.equal(red("\x1b[1mx"), "x");
            assert.equal(red("a\x1b]0;title"), "a0;title");
            assert.equal(red(bold("x")), "x");
            assert.equal(`${red}x${reset}`, "x");

            // Another theme returns the value as is
            setTheme(ANSI_THEME);
            setColorLevel(ColorLevel.None);
            assert.equal(red("\x1b[1mx"), "\x1b[1mx");
        });

        it("should format null and undefined as an empty string", () => {
            assert.equal(red(null as any), "");
            assert.equal(red(undefined as any), "");
            setColorLevel(ColorLevel.None);
            assert.equal(red(null as any), "");
        });
    });
});

describe("plain values that are not strings", () => {
    it("should format null and undefined as an empty string, and any other value as its string, as the colors do", () => {
        let formatText = PLAIN_THEME.formatText as (value: any) => string;
        arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
            let formatter = PLAIN_THEME.getFormatter(level, { s: CSIColors.FgRed }, { s: CSIColors.FgDefault });
            arrForEach([formatter.format as (value: any) => string, formatText], (format) => {
                let msg = "Level " + level;
                assert.strictEqual(format(null), "", msg);
                assert.strictEqual(format(undefined), "", msg);
                assert.strictEqual(format(5), "5", msg);
                assert.strictEqual(format("undefined"), "undefined", msg);

                // The escape codes of its string are removed
                assert.strictEqual(format({ toString: () => "\x1b[31mx\x1b]0;y" }), "x0;y", msg);
            });
        });
    });
});
