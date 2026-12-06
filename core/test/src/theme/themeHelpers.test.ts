/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import {
    applySgr, isSgrOff, getAnsiCsi, createAnsiFormatter, hexToRgb, setToString, ansiColorToCss, DEFAULT_ANSI_PALETTE,
    IAnsiStyle, ColorLevel, CSIColors, CsiBaseColors, CsiOffsets, ANSI_THEME, IColorDef
} from "../../../src/index";
import { PARSE_CSI_SGI_REGEXP } from "../../../src/utils/consts";

// The theme authoring functions, and their examples
describe("Theme helpers", () => {
    it("should match the isSgrOff example", () => {
        assert.isTrue(isSgrOff(39));
        assert.isFalse(isSgrOff(31));
        assert.isTrue(isSgrOff(0));
        assert.isTrue(isSgrOff(22));
        assert.isFalse(isSgrOff(1));
    });

    it("should return true for the codes that only turn an attribute off", () => {
        // The primary font, no proportional spacing, no ideogram attributes and neither superscript nor subscript
        assert.isTrue(isSgrOff(10));
        assert.isTrue(isSgrOff(50));
        assert.isTrue(isSgrOff(65));
        assert.isTrue(isSgrOff(75));
        assert.isTrue(isSgrOff(23));
        assert.isFalse(isSgrOff(11));
        assert.isFalse(isSgrOff(73));
    });

    it("should ignore the colors of applySgr with arguments that are not whole numbers from 0 to 255", () => {
        let style: any = {};
        applySgr(style, "38;5;1.5");
        applySgr(style, "48;2;-1;0;0");
        applySgr(style, "58;2;1e2;0;0");
        applySgr(style, "38;2;0x10;0;0");
        applySgr(style, "38;2; 1;0;0");
        assert.deepEqual(style, {});

        applySgr(style, "38;2;255;0;10");
        assert.deepEqual(style, { fg: { type: "rgb", r: 255, g: 0, b: 10 } });
    });

    it("should match the applySgr example", () => {
        let style: IAnsiStyle = {};
        applySgr(style, "1;31");
        assert.deepEqual(style, { bold: true, fg: { type: "basic", index: 1 } });

        applySgr(style, "22");
        assert.deepEqual(style, { fg: { type: "basic", index: 1 } });

        applySgr(style, "");
        assert.deepEqual(style, {});
    });

    it("should match the getAnsiCsi example", () => {
        assert.equal(getAnsiCsi({ c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }, ColorLevel.Basic), "31");
        assert.equal(getAnsiCsi({ s: CSIColors.Bold }, ColorLevel.Basic), "1");
        assert.equal(getAnsiCsi({ c: 208, s: CSIColors.SetFgColor }, ColorLevel.Ansi256), "38;5;208");
        assert.equal(getAnsiCsi({ c: 208, s: CSIColors.SetFgColor }, ColorLevel.Basic), "");
    });

    it("should match the createAnsiFormatter example", () => {
        const bold = createAnsiFormatter(ColorLevel.Basic, { s: CSIColors.Bold }, { s: CSIColors.NormalIntensity });
        assert.equal(bold.format("x"), "\x1b[1mx\x1b[22m");
        assert.equal(String(bold), "\x1b[1m");
    });

    it("should match the hexToRgb example", () => {
        assert.deepEqual(hexToRgb("#ff8700", "#000"), { r: 255, g: 135, b: 0 });
        assert.deepEqual(hexToRgb("#f80", "#000"), { r: 255, g: 136, b: 0 });
        assert.deepEqual(hexToRgb("orange", "#fff"), { r: 255, g: 255, b: 255 });
    });

    it("should match the setToString example", () => {
        const formatter = setToString({ format: (value: string) => "[" + value + "]" }, () => "[");
        assert.equal(String(formatter), "[");
        assert.equal(formatter.format("x"), "[x]");
    });

    it("should match the DEFAULT_ANSI_PALETTE example", () => {
        assert.equal(DEFAULT_ANSI_PALETTE[1], "#cd0000");

        let palette = DEFAULT_ANSI_PALETTE.slice();
        palette[1] = "#ff5555";
        assert.equal(ansiColorToCss({ type: "basic", index: 1 }, palette), "#ff5555");
    });
});

describe("theme helper fixes", () => {
    it("should ignore an SGR parameter that is not a number", () => {
        let style: IAnsiStyle = {};
        applySgr(style, "31.5");
        applySgr(style, "0x1f");
        applySgr(style, " 31");
        applySgr(style, "3e1");
        assert.deepEqual(style, {});

        applySgr(style, "1;x;31");
        assert.deepEqual(style, { bold: true, fg: { type: "basic", index: 1 } });
    });

    it("should keep the enable code when the disable code has no code at the color level", () => {
        const fmt = createAnsiFormatter(ColorLevel.Basic, { c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }, { c: 208, s: CSIColors.SetFgColor });
        assert.equal(fmt.format("\x1b[1mB\x1b[22mC"), "\x1b[31m\x1b[1mB\x1b[22mC");
        assert.equal(fmt.format("x"), "\x1b[31mx");
    });

    it("should find each code in the value, wherever the shared regex was left", () => {
        const fmt = createAnsiFormatter(ColorLevel.Rgb, { c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }, { s: CSIColors.FgDefault });

        // As when an earlier loop was ended part way, past the code in the value (the red is enabled again in its place)
        PARSE_CSI_SGI_REGEXP.lastIndex = 8;
        try {
            assert.equal(fmt.format("ab\x1b[39mcd"), "\x1b[31mab\x1b[31mcd\x1b[39m");
            assert.equal(PARSE_CSI_SGI_REGEXP.lastIndex, 0);
            assert.equal(fmt.format("ab\x1b[39mcd"), "\x1b[31mab\x1b[31mcd\x1b[39m");
        } finally {
            // So that a failure doesn't change the later tests
            PARSE_CSI_SGI_REGEXP.lastIndex = 0;
        }
    });

    it("should set the toString from a function, which is not enumerable", () => {
        const formatter = setToString({ format: (value: string) => "[" + value + "]" }, () => "[");
        assert.equal(String(formatter), "[");
        assert.equal(formatter.format("x"), "[x]");
        assert.isFalse(Object.prototype.propertyIsEnumerable.call(formatter, "toString"));
    });

    it("should not set a Symbol.toStringTag, which would show the opening code when the target is inspected", () => {
        const formatter = setToString({ format: (value: string) => "\x1b[31m" + value }, () => "\x1b[31m");
        assert.equal(Object.prototype.toString.call(formatter), "[object Object]");
        assert.equal(Object.getOwnPropertySymbols(formatter).length, 0);
    });

    it("should use black when neither hexToRgb color is a #rgb or #rrggbb color", () => {
        assert.deepEqual(hexToRgb("orange", "white"), { r: 0, g: 0, b: 0 });
        assert.deepEqual(hexToRgb("orange", "#ab"), { r: 0, g: 0, b: 0 });
        assert.deepEqual(hexToRgb("orange", undefined as any), { r: 0, g: 0, b: 0 });
        assert.deepEqual(hexToRgb(null as any, null as any), { r: 0, g: 0, b: 0 });
        assert.deepEqual(hexToRgb("#abc", "white"), { r: 170, g: 187, b: 204 });
    });

    it("should write whole numbers from 0 to 255 in the rgb() of ansiColorToCss", () => {
        assert.equal(ansiColorToCss({ type: "rgb", r: 300, g: -5, b: 12.7 }), "rgb(255, 0, 12)");
        assert.equal(ansiColorToCss({ type: "rgb", r: NaN, g: Infinity, b: "x" as any }), "rgb(0, 255, 0)");
        assert.equal(ansiColorToCss({ type: "rgb", r: 1, g: 2, b: 3 }), "rgb(1, 2, 3)");
    });

    it("should format null and undefined as an empty string, and any other value as its string, as the colors do", () => {
        let defs: IColorDef[][] = [
            [{ s: 31 }, { s: CSIColors.FgDefault }],
            [{ c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ s: CSIColors.Bold }, { s: CSIColors.NormalIntensity }]
        ];

        arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
            arrForEach(defs, (def) => {
                arrForEach([createAnsiFormatter(level, def[0], def[1]), ANSI_THEME.getFormatter(level, def[0], def[1])], (formatter) => {
                    let msg = "Level " + level + " color " + JSON.stringify(def[0]);
                    assert.strictEqual(formatter.format(null as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(undefined as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(5 as any), formatter.format("5"), msg);

                    // The string "undefined" is formatted as any other text
                    assert.strictEqual(formatter.format("undefined"), formatter.format("abcdefghi").replace("abcdefghi", "undefined"), msg);
                });
            });
        });

        assert.equal(createAnsiFormatter(ColorLevel.Basic, { s: 31 }, { s: CSIColors.FgDefault }).format(null as any), "\x1b[31m\x1b[39m");
        assert.equal(createAnsiFormatter(ColorLevel.Basic, { s: 31 }, { s: CSIColors.FgDefault }).format("undefined"), "\x1b[31mundefined\x1b[39m");
    });
});
