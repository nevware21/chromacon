/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import {
    applySgr, isSgrOff, getAnsiCsi, createAnsiFormatter, hexToRgb, setToString, ansiColorToCss, DEFAULT_ANSI_PALETTE,
    IAnsiStyle, ColorLevel, CSIColors, CsiBaseColors, CsiOffsets
} from "../../../src/index";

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

    it("should set the toString from a function, which is not enumerable", () => {
        const formatter = setToString({ format: (value: string) => "[" + value + "]" }, () => "[");
        assert.equal(String(formatter), "[");
        assert.equal(formatter.format("x"), "[x]");
        assert.isFalse(Object.prototype.propertyIsEnumerable.call(formatter, "toString"));
    });
});
