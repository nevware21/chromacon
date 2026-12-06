/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { ansi256ToRgb, ansiColorToCss, rgbToAnsi256, DEFAULT_ANSI_PALETTE } from "../../../src/ansi/ansiColors";

describe("ansiColors", () => {
    describe("ansi256ToRgb", () => {
        it("should use the default palette for the colors 0-15", () => {
            assert.deepEqual(ansi256ToRgb(0), { r: 0, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(1), { r: 205, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(12), { r: 92, g: 92, b: 255 });
            assert.deepEqual(ansi256ToRgb(15), { r: 255, g: 255, b: 255 });
        });

        it("should use the passed palette for the colors 0-15", () => {
            let palette = ["#010203", "#abc"];
            assert.deepEqual(ansi256ToRgb(0, palette), { r: 1, g: 2, b: 3 });
            assert.deepEqual(ansi256ToRgb(1, palette), { r: 170, g: 187, b: 204 });
            assert.deepEqual(ansi256ToRgb(2, palette), { r: 0, g: 205, b: 0 });
        });

        it("should resolve the 6x6x6 color cube", () => {
            assert.deepEqual(ansi256ToRgb(16), { r: 0, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(208), { r: 255, g: 135, b: 0 });
            assert.deepEqual(ansi256ToRgb(231), { r: 255, g: 255, b: 255 });
        });

        it("should resolve the greyscale ramp", () => {
            assert.deepEqual(ansi256ToRgb(232), { r: 8, g: 8, b: 8 });
            assert.deepEqual(ansi256ToRgb(244), { r: 128, g: 128, b: 128 });
            assert.deepEqual(ansi256ToRgb(255), { r: 238, g: 238, b: 238 });
        });

        it("should clamp invalid indexes", () => {
            assert.deepEqual(ansi256ToRgb(-1), { r: 0, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(300), { r: 238, g: 238, b: 238 });
            assert.deepEqual(ansi256ToRgb(NaN), { r: 0, g: 0, b: 0 });
        });
    });

    describe("rgbToAnsi256", () => {
        it("should be the inverse of ansi256ToRgb for the colors 16-255", () => {
            for (let index = 16; index < 256; index++) {
                let rgb = ansi256ToRgb(index);
                assert.equal(rgbToAnsi256(rgb.r, rgb.g, rgb.b), index, "color " + index);
            }
        });

        it("should return the nearest color cube color", () => {
            assert.equal(rgbToAnsi256(255, 0, 0), 196);
            assert.equal(rgbToAnsi256(250, 10, 10), 196);
            assert.equal(rgbToAnsi256(0, 0, 255), 21);
            assert.equal(rgbToAnsi256(255, 255, 0), 226);
            assert.equal(rgbToAnsi256(255, 128, 0), 208);
            assert.equal(rgbToAnsi256(100, 0, 0), 52);
            assert.equal(rgbToAnsi256(51, 255, 51), 83);
        });

        it("should return the nearest grey", () => {
            assert.equal(rgbToAnsi256(0, 0, 0), 16);
            assert.equal(rgbToAnsi256(255, 255, 255), 231);
            assert.equal(rgbToAnsi256(128, 128, 128), 244);
            assert.equal(rgbToAnsi256(130, 128, 126), 244);
            assert.equal(rgbToAnsi256(3, 3, 3), 16);
            assert.equal(rgbToAnsi256(10, 10, 10), 232);
            assert.equal(rgbToAnsi256(240, 240, 240), 255);
        });

        it("should never return the colors 0-15", () => {
            for (let value = 0; value < 256; value += 5) {
                assert.isTrue(rgbToAnsi256(value, 255 - value, value) >= 16);
            }
        });

        it("should handle out of range values", () => {
            assert.equal(rgbToAnsi256(-10, 300, -10), 46);
            assert.equal(rgbToAnsi256(1000, 1000, 1000), 231);
        });
    });

    describe("ansiColorToCss", () => {
        it("should return the palette color for the basic colors", () => {
            assert.equal(ansiColorToCss({ type: "basic", index: 1 }), DEFAULT_ANSI_PALETTE[1]);
            assert.equal(ansiColorToCss({ type: "basic", index: 1 }, ["", "var(--red)"]), "var(--red)");
            assert.equal(ansiColorToCss({ type: "basic", index: 2 }, ["", "var(--red)"]), DEFAULT_ANSI_PALETTE[2]);
        });

        it("should return rgb() for the 256 and rgb colors", () => {
            assert.equal(ansiColorToCss({ type: "ansi256", index: 208 }), "rgb(255, 135, 0)");
            assert.equal(ansiColorToCss({ type: "rgb", r: 1, g: 2, b: 3 }), "rgb(1, 2, 3)");
        });

        it("should convert the basic colors outside of 0-15 as the 256 colors", () => {
            assert.equal(ansiColorToCss({ type: "basic", index: 208 }), "rgb(255, 135, 0)");
            assert.equal(ansiColorToCss({ type: "basic", index: 300 }), "rgb(238, 238, 238)");
            assert.equal(ansiColorToCss({ type: "basic", index: -1 }), "rgb(0, 0, 0)");
        });

        it("should only use the palette for the colors 0-15", () => {
            let palette: string[] = [];
            for (let lp = 0; lp < 30; lp++) {
                palette.push("#123456");
            }

            assert.equal(ansiColorToCss({ type: "basic", index: 15 }, palette), "#123456");
            assert.equal(ansiColorToCss({ type: "basic", index: 20 }, palette), "rgb(0, 0, 215)");
            assert.deepEqual(ansi256ToRgb(20, palette), { r: 0, g: 0, b: 215 });
        });
    });

    describe("invalid values", () => {
        it("should use the default color for the palette entries that are not #rgb or #rrggbb", () => {
            assert.deepEqual(ansi256ToRgb(1, ["black", "red"]), { r: 205, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(1, ["", "ffffff"]), { r: 205, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(1, ["", "#ffffff80"]), { r: 205, g: 0, b: 0 });
            assert.deepEqual(ansi256ToRgb(1, ["", "#F00"]), { r: 255, g: 0, b: 0 });
        });

        it("should treat invalid rgb values as 0", () => {
            assert.equal(rgbToAnsi256(NaN, 0, 0), 16);
            assert.equal(rgbToAnsi256(undefined as any, 255, 0), 46);
        });
    });
});
