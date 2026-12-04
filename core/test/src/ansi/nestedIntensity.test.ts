/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrMap } from "@nevware21/ts-utils";
import { bold, dim, normal, italic, underline } from "../../../src/ansi/styles";
import { red } from "../../../src/ansi/colors";
import { parseAnsiStyles } from "../../../src/ansi/parseAnsiStyles";
import { setColorLevel } from "../../../src/utils/supported";
import { ColorLevel } from "../../../src/enums/ColorLevel";

// Returns the text runs with their bold / dim attributes
function _intensity(value: string): string[] {
    return arrMap(parseAnsiStyles(value), (run) => {
        return run.text + ":" + (run.style.bold ? "bold" : "") + (run.style.bold && run.style.dim ? "," : "") + (run.style.dim ? "dim" : "");
    });
}

// Normal intensity (\x1b[22m) turns off both bold and dim, so the nested style must be turned off before restoring
describe("Nested bold and dim", () => {
    beforeEach(() => {
        setColorLevel(ColorLevel.Basic);
    });

    afterEach(() => {
        setColorLevel(ColorLevel.AutoDetect);
    });

    it("should turn off a nested dim before restoring bold", () => {
        let value = bold("a" + dim("b") + "c");
        assert.equal(value, "\x1b[1ma\x1b[2mb\x1b[22m\x1b[1mc\x1b[22m");
        assert.deepEqual(_intensity(value), ["a:bold", "b:bold,dim", "c:bold"]);
    });

    it("should turn off a nested bold before restoring dim", () => {
        let value = dim("a" + bold("b") + "c");
        assert.equal(value, "\x1b[2ma\x1b[1mb\x1b[22m\x1b[2mc\x1b[22m");
        assert.deepEqual(_intensity(value), ["a:dim", "b:bold,dim", "c:dim"]);
    });

    it("should restore through other colors and styles", () => {
        assert.deepEqual(_intensity(bold("a" + red("b" + dim("c")) + "d")), ["a:bold", "b:bold", "c:bold,dim", "d:bold"]);
        assert.deepEqual(_intensity(bold(italic("a" + dim("b") + "c"))), ["a:bold", "b:bold,dim", "c:bold"]);
        assert.deepEqual(_intensity(bold("a" + dim("b") + "c" + dim("d") + "e")), ["a:bold", "b:bold,dim", "c:bold", "d:bold,dim", "e:bold"]);
    });

    it("should not change the nesting of the same style", () => {
        assert.equal(bold("a" + bold("b") + "c"), "\x1b[1ma\x1b[1mb\x1b[1mc\x1b[22m");
        assert.equal(dim("a" + dim("b") + "c"), "\x1b[2ma\x1b[2mb\x1b[2mc\x1b[22m");
    });

    it("should not add codes when nothing follows the nested style", () => {
        assert.equal(bold("a" + dim("b")), "\x1b[1ma\x1b[2mb\x1b[22m");
        assert.equal(bold(red("a" + dim("b"))), "\x1b[1m\x1b[31ma\x1b[2mb\x1b[39m\x1b[22m");
    });

    it("should still ignore an explicit normal intensity nested in bold", () => {
        assert.equal(bold(normal("a")), "\x1b[1ma\x1b[22m");
        assert.deepEqual(_intensity(bold("a" + normal("b") + "c")), ["abc:bold"]);
    });

    it("should not treat the extended color arguments as bold or dim", () => {
        // The 2 of 38;2;r;g;b and the color index 1 or 2 of 38;5;n are not bold or dim
        assert.equal(bold("a\x1b[38;2;1;2;3mb" + bold("c") + "d"), "\x1b[1ma\x1b[38;2;1;2;3mb\x1b[1mc\x1b[1md\x1b[22m");
        assert.equal(bold("a\x1b[38;5;1mb" + bold("c") + "d"), "\x1b[1ma\x1b[38;5;1mb\x1b[1mc\x1b[1md\x1b[22m");
        assert.equal(bold("a\x1b[1;38;5;2mb" + dim("c") + "d"), "\x1b[1ma\x1b[1;38;5;2mb\x1b[2mc\x1b[22m\x1b[1md\x1b[22m");
    });
});

// Returns the text runs with the styles that are on
function _styles(value: string): string[] {
    return arrMap(parseAnsiStyles(value), (run) => {
        let style: any = run.style;
        return run.text + ":" + (style.bold ? "bold" : "") + (style.fg ? (style.bold ? "," : "") + "fg" + (style.fg.index !== undefined ? style.fg.index : "rgb") : "");
    });
}

describe("Nested compound codes", () => {
    beforeEach(() => {
        setColorLevel(ColorLevel.Basic);
    });

    afterEach(() => {
        setColorLevel(ColorLevel.AutoDetect);
    });

    it("should restore the style after a compound code with a reset", () => {
        assert.deepEqual(_styles(bold("a\x1b[0;32mb")), ["a:bold", "b:bold,fg2"]);
        assert.deepEqual(_styles(red("a\x1b[0;1mb")), ["a:fg1", "b:bold,fg1"]);
        assert.deepEqual(_styles(red("a\x1b[00;1mb")), ["a:fg1", "b:bold,fg1"]);
        assert.deepEqual(_styles(red("a\x1b[;1mb")), ["a:fg1", "b:bold,fg1"]);
    });

    it("should keep a color that is set after the reset of a compound code", () => {
        assert.deepEqual(_styles(red("a\x1b[0;32mb\x1b[0mc")), ["a:fg1", "b:fg2", "c:fg1"]);
    });

    it("should restore the style after a compound code with its disable code", () => {
        assert.deepEqual(_styles(bold("a\x1b[22;31mb")), ["a:bold", "b:bold,fg1"]);
        assert.deepEqual(_styles(red("a\x1b[39;1mb")), ["a:fg1", "b:bold,fg1"]);
        assert.deepEqual(_styles(red("a\x1b[1;39mb")), ["a:fg1", "b:bold,fg1"]);
    });

    it("should keep a default color code that is followed by a color of its kind with the color", () => {
        // A color replaced by createSgrColorMapper is marked by the default color code just before it
        assert.equal(red("a[39;38;2;1;2;3mb"), "[31ma[39;38;2;1;2;3mb[39m");
        assert.equal(red("a[39;32mb"), "[31ma[39;32mb[39m");
        assert.equal(red("a[0;39;38;5;9mb"), "[31ma[0m[31m[39;38;5;9mb[39m");
        assert.deepEqual(_styles(red("a[39;92mb")), ["a:fg1", "b:fg10"]);
    });

    it("should not take the arguments of an extended color as a reset or a disable code", () => {
        assert.deepEqual(_styles(red("a\x1b[38;5;0mb")), ["a:fg1", "b:fg0"]);
        assert.deepEqual(_styles(bold("a\x1b[38;5;22mb")), ["a:bold", "b:bold,fg22"]);
        assert.deepEqual(_styles(bold("a\x1b[38;2;22;0;0mb")), ["a:bold", "b:bold,fgrgb"]);
    });
});

describe("Nested off codes", () => {
    beforeEach(() => {
        setColorLevel(ColorLevel.Basic);
    });

    afterEach(() => {
        setColorLevel();
    });

    it("should restore the style after an off code with leading zeros", () => {
        assert.deepEqual(_intensity(bold("A\x1b[1;2mX\x1b[022mC")), ["A:bold", "X:bold,dim", "C:bold"]);
        assert.deepEqual(_styles(red("a\x1b[32mb\x1b[039mc")), ["a:fg1", "b:fg2", "c:fg1"]);
    });

    it("should restore the style after an 8-bit off code, when the value only has 8-bit codes", () => {
        assert.deepEqual(_intensity(bold("A\x9b2mB\x9b22mC")), ["A:bold", "B:bold,dim", "C:bold"]);
        assert.deepEqual(_styles(red("a\x9b32mb\x9b39mc")), ["a:fg1", "b:fg2", "c:fg1"]);
    });
});

describe("Nesting the formatted text again", () => {
    beforeEach(() => {
        setColorLevel(ColorLevel.Basic);
    });

    afterEach(() => {
        setColorLevel();
    });

    it("should restore the underline after the colon form that turns it off", () => {
        assert.equal(underline("a\x1b[4:0mb"), "\x1b[4ma\x1b[4mb\x1b[24m");
        assert.equal(underline("a\x1b[4:mb"), "\x1b[4ma\x1b[4mb\x1b[24m");

        // Any other style of underline doesn't turn it off
        assert.equal(underline("a\x1b[4:3mb"), "\x1b[4ma\x1b[4:3mb\x1b[24m");
    });

    it("should not add an enable code before a full reset at the start of the value", () => {
        let once = dim("\x1b[mP");
        assert.equal(once, "\x1b[m\x1b[2mP\x1b[22m");
        assert.equal(dim(once), once);
        assert.equal(dim(dim(once)), once);
    });

    it("should not add the codes again after a reset when the formatters are combined", () => {
        let format = (value: string) => red(dim(value));
        let once = format("a\x1b[0mb");
        let twice = format(once);

        // The codes after the reset are the same each time the value is nested again
        let codes = (value: string) => value.substring(value.indexOf("\x1b[0m"), value.indexOf("b"));
        assert.equal(codes(twice), codes(once));
        assert.equal(codes(format(twice)), codes(once));
        assert.deepEqual(_styles(twice), _styles(once));
    });

    it("should keep the last of the same code written together", () => {
        // The first 31 is replaced by the last one, which sets the same color
        assert.equal(bold("\x1b[31m\x1b[32m\x1b[31mx"), "\x1b[1m\x1b[32m\x1b[31mx\x1b[22m");

        // Also when they're not next to each other, and at the end of the value
        assert.equal(bold("\x1b[31m\x1b[4m\x1b[32m\x1b[4m\x1b[31mx"), "\x1b[1m\x1b[32m\x1b[4m\x1b[31mx\x1b[22m");
        assert.equal(bold("x\x1b[31m\x1b[32m\x1b[31m"), "\x1b[1mx\x1b[32m\x1b[31m\x1b[22m");
    });

    it("should format many different codes with no text between them in a linear time", () => {
        let codes: string[] = [];
        for (let lp = 0; lp < 40000; lp++) {
            codes.push("\x1b[38;2;" + (lp & 0xff) + ";" + (lp >> 8) + ";1m");
        }

        // It was about 13 seconds with a quadratic time
        let value = codes.join("");
        let start = new Date().getTime();
        assert.equal(bold(value + "x"), "\x1b[1m" + value + "x\x1b[22m");
        assert.equal(bold("x" + value), "\x1b[1mx" + value + "\x1b[22m");
        let time = new Date().getTime() - start;
        assert.isTrue(time < 2000, "took " + time + "ms");
    });
});
