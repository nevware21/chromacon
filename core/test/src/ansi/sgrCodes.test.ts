/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { getSgrName } from "../../../src/ansi/sgrCodes";
import { ansi256ToRgb } from "../../../src/ansi/ansiColors";
import { Csi256BaseColors, CsiBaseColors, CSIColors, CsiOffsets } from "../../../src/enums/CsiColors";

describe("getSgrName", () => {
    it("should return the CSIColors names of the attribute codes", () => {
        assert.equal(getSgrName(0), "Reset");
        assert.equal(getSgrName(1), "Bold");
        assert.equal(getSgrName(21), "DoubleUnderline");
        assert.equal(getSgrName(22), "NormalIntensity");
        assert.equal(getSgrName(38), "SetFgColor");
        assert.equal(getSgrName(59), "UlDefaultColor");
        assert.equal(getSgrName(75), "NotSuperSubScript");
    });

    it("should return the font names", () => {
        assert.equal(getSgrName(10), "PrimaryFont");
        assert.equal(getSgrName(11), "AltFont1");
        assert.equal(getSgrName(19), "AltFont9");
        assert.equal(getSgrName(20), "Fraktur");
    });

    it("should return the CSIColors names of the color codes", () => {
        assert.equal(getSgrName(30), "FgBlack");
        assert.equal(getSgrName(31), "FgRed");
        assert.equal(getSgrName(47), "BgWhite");
        assert.equal(getSgrName(90), "FgGray");
        assert.equal(getSgrName(91), "FgBrightRed");
        assert.equal(getSgrName(100), "BgGray");
        assert.equal(getSgrName(107), "BgBrightWhite");
    });

    it("should match the names of the CSIColors members", () => {
        let names: [number, string][] = [
            [CSIColors.Dim, "Dim"], [CSIColors.Italic, "Italic"], [CSIColors.Underline, "Underline"],
            [CSIColors.Blink, "Blink"], [CSIColors.RapidBlink, "RapidBlink"], [CSIColors.Inverse, "Inverse"],
            [CSIColors.Hidden, "Hidden"], [CSIColors.Strikethrough, "Strikethrough"], [CSIColors.NotItalic, "NotItalic"],
            [CSIColors.NotUnderline, "NotUnderline"], [CSIColors.NotBlink, "NotBlink"],
            [CSIColors.ProportionalSpacing, "ProportionalSpacing"], [CSIColors.NotInverse, "NotInverse"],
            [CSIColors.NotHidden, "NotHidden"], [CSIColors.NotStrikethrough, "NotStrikethrough"],
            [CSIColors.FgDefault, "FgDefault"], [CSIColors.SetBgColor, "SetBgColor"], [CSIColors.BgDefault, "BgDefault"],
            [CSIColors.DisableProportionalSpacing, "DisableProportionalSpacing"], [CSIColors.Framed, "Framed"],
            [CSIColors.Encircled, "Encircled"], [CSIColors.Overlined, "Overlined"], [CSIColors.NotFramed, "NotFramed"],
            [CSIColors.NotOverlined, "NotOverlined"], [CSIColors.UlColor, "UlColor"], [CSIColors.Superscript, "Superscript"],
            [CSIColors.Subscript, "Subscript"], [CSIColors.FgCyan, "FgCyan"], [CSIColors.FgBrightCyan, "FgBrightCyan"],
            [CSIColors.BgMagenta, "BgMagenta"], [CSIColors.BgBrightYellow, "BgBrightYellow"]
        ];

        arrForEach(names, (name) => {
            assert.equal(getSgrName(name[0]), name[1], "Code " + name[0]);
        });
    });

    it("should return undefined for unknown codes", () => {
        assert.equal(getSgrName(-31), undefined);
        assert.equal(getSgrName(31.5), undefined);
        assert.equal(getSgrName(10.5), undefined);
        assert.equal(getSgrName(15.5), undefined);
        assert.equal(getSgrName(NaN), undefined);
        assert.equal(getSgrName(38.5), undefined);
        assert.equal(getSgrName(56), undefined);
        assert.equal(getSgrName(98), undefined);
        assert.equal(getSgrName(150), undefined);
        assert.equal(getSgrName(999), undefined);
    });
});

describe("CSI color enums", () => {
    it("should have the offsets of the SGR color codes", () => {
        assert.equal(CsiOffsets.None, 0);
        assert.equal(CsiOffsets.Fg, 30);
        assert.equal(CsiOffsets.Bg, 40);
        assert.equal(CsiOffsets.BrightDelta, 60);
    });

    it("should form the SGR codes of the basic colors", () => {
        assert.equal(CsiOffsets.Fg + CsiBaseColors.Red, CSIColors.FgRed);
        assert.equal(CsiOffsets.Bg + CsiBaseColors.White, CSIColors.BgWhite);
        assert.equal(CsiOffsets.Fg + CsiBaseColors.BrightRed, 91);
        assert.equal(CsiOffsets.Bg + CsiBaseColors.BrightWhite, CSIColors.BgBrightWhite);
        assert.equal(CsiBaseColors.Grey, CsiOffsets.BrightDelta);
        assert.equal(CsiBaseColors.Gray, CsiBaseColors.Grey);
        assert.equal(CsiBaseColors.BrightGreen, 62);
        assert.equal(getSgrName(CsiOffsets.Fg + CsiBaseColors.Gray), "FgGray");

        // The CsiOffsets and CsiBaseColors examples
        assert.equal(getSgrName(CsiOffsets.Bg + CsiBaseColors.Red), "BgRed");
        assert.equal(getSgrName(CsiOffsets.Fg + CsiBaseColors.BrightRed), "FgBrightRed");
    });

    it("should have the 256 color indexes of the basic colors", () => {
        assert.equal(Csi256BaseColors.Black, 0);
        assert.equal(Csi256BaseColors.White, 7);
        assert.equal(Csi256BaseColors.Grey, 8);
        assert.equal(Csi256BaseColors.Gray, Csi256BaseColors.Grey);
        assert.equal(Csi256BaseColors.BrightRed, CsiBaseColors.Red + 8);
        assert.equal(Csi256BaseColors.BrightWhite, 15);

        // The Csi256BaseColors example
        assert.deepEqual(ansi256ToRgb(Csi256BaseColors.BrightRed), { r: 255, g: 0, b: 0 });
    });
});
