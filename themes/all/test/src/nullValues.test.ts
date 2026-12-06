/*
 * @nevware21/chromacon-themes
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { red, bgRed, bgGreen, bold, reset, setTheme, setColorLevel, ColorLevel } from "@nevware21/chromacon";
import "../../src/index";

describe("null and undefined values", () => {
    afterEach(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    arrForEach(["ansi", "green", "amber", "white", "html", "markdown", "plain", "low-light", "color-blind"], (theme) => {
        it("should format null and undefined as an empty string with the " + theme + " theme", () => {
            setTheme(theme);
            arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                setColorLevel(level);
                arrForEach([red, bgRed, bgGreen, bold, reset], (format) => {
                    let label = theme + " at color level " + level;
                    assert.equal(format(null as any), format(""), label);
                    assert.equal(format(undefined as any), format(""), label);
                    assert.equal(format(null as any).indexOf("null"), -1, label);
                    assert.equal(format(undefined as any).indexOf("undefined"), -1, label);
                });
            });
        });
    });

    it("should format a nested null as an empty string", () => {
        setTheme("green");
        setColorLevel(ColorLevel.Basic);
        assert.equal(bgRed(red(null as any)), bgRed(red("")));
        assert.equal(bold("a" + bgGreen(undefined as any) + "b"), bold("a" + bgGreen("") + "b"));

        arrForEach(["html", "markdown"], (theme) => {
            setTheme(theme);
            assert.equal(bgRed(red(null as any)), "", theme);
            assert.equal(bold("a" + bgGreen(undefined as any) + "b"), bold("ab"), theme);
        });
    });
});
