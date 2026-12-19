/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { red, bgRed, bgGreen, bold, reset, setTheme, setColorLevel, ColorLevel, ANSI_THEME, ITheme } from "../../../src/index";

// A theme that would show a null value as "null", so the values must be converted before the theme is used
const BRACKETS: ITheme = {
    getFormatter: () => ({
        format: (value: string) => "[" + value + "]",
        toString: () => "["
    })
};

describe("null and undefined values", () => {
    afterEach(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    arrForEach([["ansi", ANSI_THEME], ["custom", BRACKETS]] as [string, ITheme][], (themeDef) => {
        let theme = themeDef[0];
        it("should format null and undefined as an empty string with the " + theme + " theme", () => {
            setTheme(themeDef[1]);
            arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                setColorLevel(level);
                arrForEach([red, bgRed, bgGreen, bold, reset], (format) => {
                    let label = theme + " at color level " + level;
                    assert.equal(format(null as any), format(""), label);
                    assert.equal(format(undefined as any), format(""), label);
                    assert.equal(format(null as any).indexOf("null"), -1, label);
                });
            });
        });
    });

    arrForEach([["ansi", ANSI_THEME], ["custom", BRACKETS]] as [string, ITheme][], (themeDef) => {
        let theme = themeDef[0];
        it("should format a value that is not a string as its string with the " + theme + " theme", () => {
            setTheme(themeDef[1]);
            arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                setColorLevel(level);
                let label = theme + " at color level " + level;
                assert.equal(red(123 as any), red("123"), label);
                assert.equal(red(true as any), red("true"), label);
                assert.equal(red({ toString: () => "obj" } as any), red("obj"), label);
                if (typeof Symbol === "function") {
                    assert.equal(red((Symbol as any)("s")), red("Symbol(s)"), label);
                }
            });
        });
    });

    it("should format the strings \"undefined\" and \"null\" as the text", () => {
        arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
            setColorLevel(level);
            let start = level ? "\x1b[31m" : "";
            let end = level ? "\x1b[39m" : "";
            assert.equal(red("undefined"), start + "undefined" + end, "Level " + level);
            assert.equal(red("null"), start + "null" + end, "Level " + level);

            // As any other text, with every color and style
            arrForEach([red, bgRed, bgGreen, bold, reset], (format) => {
                assert.includes(format("undefined"), "undefined", "Level " + level);
                assert.includes(format("null"), "null", "Level " + level);
                assert.equal(format("undefined"), format("abcdefghi").replace("abcdefghi", "undefined"), "Level " + level);
                assert.equal(format("null"), format("abcd").replace("abcd", "null"), "Level " + level);
            });
        });

        setTheme(BRACKETS);
        setColorLevel(ColorLevel.Basic);
        assert.equal(red("undefined"), "[undefined]");
    });

    it("should format a nested null as an empty string", () => {
        setTheme(BRACKETS);
        setColorLevel(ColorLevel.Basic);
        assert.equal(bgRed(red(null as any)), bgRed(red("")));
        assert.equal(bold("a" + bgGreen(undefined as any) + "b"), bold("a" + bgGreen("") + "b"));
    });
});
