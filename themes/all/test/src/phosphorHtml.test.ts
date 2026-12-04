/*
 * @nevware21/chromacon-themes
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { AnsiColor } from "@nevware21/chromacon";
import { ansiToHtml, AMBER_PHOSPHOR, createPhosphorColorMap, GREEN_PHOSPHOR, WHITE_PHOSPHOR } from "../../src/index";

function basic(index: number): AnsiColor {
    return { type: "basic", index };
}

// The phosphor color maps with ansiToHtml (from the html and phosphor packages)
describe("Phosphor color maps with ansiToHtml", () => {
    const green = createPhosphorColorMap(GREEN_PHOSPHOR);

    it("should map the colors with ansiToHtml", () => {
        assert.equal(ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: green }),
            "<span style=\"color:rgb(36, 178, 36)\">Error</span>");
        assert.equal(ansiToHtml("\x1b[1;37;41mx", { mapColor: green }),
            "<span class=\"nwchroma-bold\" style=\"color:rgb(48, 242, 48);background-color:rgb(28, 139, 28)\">x</span>");
    });

    it("should match the phosphor examples", () => {
        assert.equal(ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(AMBER_PHOSPHOR) }),
            "<span style=\"color:rgb(178, 123, 0)\">Error</span>");
        assert.deepEqual(createPhosphorColorMap(WHITE_PHOSPHOR)(basic(1), false), { type: "rgb", r: 178, g: 178, b: 178 });
    });

    it("should show inverse in reverse video with ansiToHtml", () => {
        // Each color is mapped by its role (the default text color as the text), then they're swapped, like the
        // GREEN_THEME in a terminal
        assert.equal(ansiToHtml("\x1b[7mx", { inlineStyles: true, mapColor: green }),
            "<span style=\"color:rgb(0, 0, 0);background-color:rgb(48, 242, 48)\">x</span>");
    });
});
