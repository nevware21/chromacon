/*
 * @nevware21/chromacon-phosphor
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { AnsiColor, DEFAULT_ANSI_PALETTE } from "@nevware21/chromacon";
import { AMBER_PHOSPHOR, createPhosphorColorMap, GREEN_PHOSPHOR, WHITE_PHOSPHOR } from "../../src/index";

function basic(index: number): AnsiColor {
    return { type: "basic", index };
}

function _linear(value: number): number {
    value /= 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

// The relative luminance of the (rgb) color
function _luminance(color: any): number {
    return 0.2126 * _linear(color.r) + 0.7152 * _linear(color.g) + 0.0722 * _linear(color.b);
}

describe("createPhosphorColorMap", () => {
    const green = createPhosphorColorMap(GREEN_PHOSPHOR);
    const amber = createPhosphorColorMap(AMBER_PHOSPHOR);

    it("should show the brightest foreground colors at full brightness", () => {
        assert.deepEqual(green(basic(15), false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(green({ type: "rgb", r: 255, g: 255, b: 255 }, false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(amber(basic(15), false), { type: "rgb", r: 255, g: 176, b: 0 });
    });

    it("should show the foreground colors by their brightness", () => {
        assert.deepEqual(green(basic(7), false), { type: "rgb", r: 48, g: 242, b: 48 });
        assert.deepEqual(green(basic(1), false), { type: "rgb", r: 36, g: 178, b: 36 });
        assert.deepEqual(amber(basic(1), false), { type: "rgb", r: 178, g: 123, b: 0 });
    });

    it("should show the colors with the same relative luminance with the same shade", () => {
        // The bright red and the gray have the same relative luminance (0.2126 and 0.212)
        assert.deepEqual(green(basic(9), false), green(basic(8), false));
        assert.deepEqual(green({ type: "rgb", r: 255, g: 0, b: 0 }, true), green({ type: "rgb", r: 127, g: 127, b: 127 }, true));

        // The shades are in the order of the relative luminance of the colors, e.g. the bright blue (0.17) is darker
        // than the bright red
        let colors: AnsiColor[] = [];
        for (let idx = 0; idx < 256; idx++) {
            colors.push({ type: "ansi256", index: idx });
        }

        colors.sort((a, b) => _luminance(green(a, false)) - _luminance(green(b, false)));
        for (let lp = 1; lp < colors.length; lp++) {
            let prev = _luminance(green(colors[lp - 1], false));
            let next = _luminance(green(colors[lp], false));
            assert.isTrue(next >= prev, "the shades should be sorted");
            if (next > prev) {
                assert.isTrue(_luminance(green(colors[lp - 1], true)) <= _luminance(green(colors[lp], true)), "the background shades should be in the same order");
            }
        }

        assert.isTrue((green(basic(12), false) as any).g < (green(basic(9), false) as any).g, "the bright blue should be darker than the bright red");
    });

    it("should show the text at least 3:1 on black with each built-in phosphor", () => {
        arrForEach([GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR], (phosphor) => {
            let map = createPhosphorColorMap(phosphor);
            let darkest = { type: "rgb", r: 0, g: 0, b: 1 } as AnsiColor;
            arrForEach([darkest, basic(4), basic(1), { type: "ansi256", index: 17 } as AnsiColor, { type: "ansi256", index: 232 } as AnsiColor], (color) => {
                let contrast = (_luminance(map(color, false)) + 0.05) / 0.05;
                assert.isTrue(contrast >= 3, phosphor.color + " " + JSON.stringify(color) + " is " + contrast + ":1");
            });

            // The default blue is distinct from the darkest shade
            assert.isTrue(_luminance(map(basic(4), false)) > 1.2 * _luminance(map(darkest, false)), phosphor.color);
        });
    });

    it("should keep black as black", () => {
        assert.deepEqual(green(basic(0), false), { type: "rgb", r: 0, g: 0, b: 0 });
        assert.deepEqual(green(basic(0), true), { type: "rgb", r: 0, g: 0, b: 0 });
        assert.deepEqual(green({ type: "rgb", r: 0, g: 0, b: 0 }, false), { type: "rgb", r: 0, g: 0, b: 0 });
    });

    it("should keep the dark foreground colors visible", () => {
        assert.deepEqual(green({ type: "rgb", r: 1, g: 1, b: 1 }, false), { type: "rgb", r: 26, g: 128, b: 26 });
        assert.deepEqual(green(basic(4), false), { type: "rgb", r: 33, g: 163, b: 33 });
    });

    it("should limit the shades of the colors outside of 0-255", () => {
        assert.deepEqual(green({ type: "rgb", r: 300, g: 300, b: 300 }, false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(green({ type: "rgb", r: 300, g: 300, b: 300 }, true), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(amber({ type: "rgb", r: 1000, g: 0, b: 0 }, false), amber({ type: "rgb", r: 255, g: 0, b: 0 }, false));
        assert.deepEqual(amber({ type: "rgb", r: 255, g: -10, b: 0 }, true), amber({ type: "rgb", r: 255, g: 0, b: 0 }, true));
        assert.deepEqual(green({ type: "rgb", r: -5, g: -5, b: -5 }, false), { type: "rgb", r: 0, g: 0, b: 0 });
        assert.deepEqual(green({ type: "rgb", r: NaN, g: NaN, b: NaN }, true), { type: "rgb", r: 0, g: 0, b: 0 });
    });

    it("should show the background colors by their brightness", () => {
        assert.deepEqual(green(basic(1), true), { type: "rgb", r: 28, g: 139, b: 28 });
        assert.deepEqual(green(basic(2), true), { type: "rgb", r: 39, g: 196, b: 39 });
        assert.deepEqual(green(basic(7), true), { type: "rgb", r: 47, g: 236, b: 47 });
    });

    it("should map the 256 colors", () => {
        assert.deepEqual(green({ type: "ansi256", index: 231 }, false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(green({ type: "ansi256", index: 16 }, true), { type: "rgb", r: 0, g: 0, b: 0 });
    });

    it("should order the shades by the brightness of the source colors", () => {
        // blue < red < magenta < green < cyan < yellow < white
        let order = [4, 1, 5, 2, 6, 3, 7];
        for (let lp = 1; lp < order.length; lp++) {
            let prev = green(basic(order[lp - 1]), false) as any;
            let next = green(basic(order[lp]), false) as any;
            assert.isTrue(next.g > prev.g, order[lp] + " should be brighter than " + order[lp - 1]);
        }
    });

    it("should use the passed palette for the basic colors", () => {
        let map = createPhosphorColorMap(GREEN_PHOSPHOR, ["#ffffff"]);
        assert.deepEqual(map(basic(0), false), { type: "rgb", r: 51, g: 255, b: 51 });
    });

    it("should use the colors of a palette object", () => {
        let colors = DEFAULT_ANSI_PALETTE.slice();
        colors[1] = "#ffffff";
        let palette = { colors };
        let map = createPhosphorColorMap(GREEN_PHOSPHOR, palette);
        assert.deepEqual(map(basic(1), false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(map(basic(2), false), green(basic(2), false));

        // It's copied, and a palette without colors uses the default colors
        colors[1] = "#000001";
        assert.deepEqual(map(basic(1), false), { type: "rgb", r: 51, g: 255, b: 51 });
        assert.deepEqual(createPhosphorColorMap(GREEN_PHOSPHOR, {} as any)(basic(1), false), green(basic(1), false));
    });

    it("should map the colors to shades of grey with the white phosphor", () => {
        let white = createPhosphorColorMap(WHITE_PHOSPHOR);
        assert.deepEqual(white(basic(15), false), { type: "rgb", r: 255, g: 255, b: 255 });
        assert.deepEqual(white(basic(1), false), { type: "rgb", r: 178, g: 178, b: 178 });
        assert.deepEqual(white(basic(1), true), { type: "rgb", r: 139, g: 139, b: 139 });
    });

    it("should support custom phosphors and #rgb colors", () => {
        let map = createPhosphorColorMap({ color: "#fff", basic: 7 });
        assert.deepEqual(map(basic(15), false), { type: "rgb", r: 255, g: 255, b: 255 });
        assert.deepEqual(map(basic(0), true), { type: "rgb", r: 0, g: 0, b: 0 });
    });

    it("should use a white phosphor for an invalid or missing phosphor color", () => {
        let white = createPhosphorColorMap(WHITE_PHOSPHOR);
        assert.deepEqual(createPhosphorColorMap({ color: "green", basic: 2 })(basic(1), false), white(basic(1), false));
        assert.deepEqual(createPhosphorColorMap({} as any)(basic(15), false), { type: "rgb", r: 255, g: 255, b: 255 });
        assert.deepEqual(createPhosphorColorMap(undefined as any)(basic(15), false), { type: "rgb", r: 255, g: 255, b: 255 });
    });

    it("should copy the palette when the color map is created", () => {
        let palette = ["#ffffff"];
        let map = createPhosphorColorMap(GREEN_PHOSPHOR, palette);
        palette[0] = "#000001";
        assert.deepEqual(map(basic(0), false), { type: "rgb", r: 51, g: 255, b: 51 });
    });

    it("should read the phosphor when the color map is created", () => {
        let phosphor = { color: "#33ff33", basic: 2 };
        let map = createPhosphorColorMap(phosphor);
        phosphor.color = "#ff0000";
        assert.deepEqual(map(basic(15), false), { type: "rgb", r: 51, g: 255, b: 51 });
    });
});
