/*
 * @nevware21/chromacon-themes
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, isNode } from "@nevware21/ts-utils";
import { setTheme, getTheme, registerTheme, requestTheme, ITheme, red, bold, setColorLevel, ColorLevel } from "@nevware21/chromacon";
import {
    HTML_THEME, MARKDOWN_THEME, GREEN_THEME, AMBER_THEME, WHITE_THEME, PLAIN_THEME, LOW_LIGHT_THEME, COLOR_BLIND_THEME
} from "../../src/index";

describe("Theme registration", () => {
    afterEach(() => {
        registerTheme("html", HTML_THEME);
        registerTheme("markdown", MARKDOWN_THEME);
        registerTheme("green", GREEN_THEME);
        registerTheme("amber", AMBER_THEME);
        registerTheme("white", WHITE_THEME);
        registerTheme("plain", PLAIN_THEME);
        registerTheme("low-light", LOW_LIGHT_THEME);
        registerTheme("color-blind", COLOR_BLIND_THEME);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    // The output of red("x") with each theme (at true color), the registered theme may be from another copy of
    // the packages (e.g. the separately bundled test files of the worker tests), so the output is checked, not the object
    const RED_X: { [name: string]: string } = {
        html: "<span class=\"nwchroma-fg-1\">x</span>",
        green: "\x1b[39;38;2;36;178;36mx\x1b[39m",
        amber: "\x1b[39;38;2;178;123;0mx\x1b[39m",
        white: "\x1b[39;38;2;178;178;178mx\x1b[39m",
        "low-light": "\x1b[39;38;2;208;94;96mx\x1b[39m",
        "color-blind": "\x1b[39;38;2;248;78;4mx\x1b[39m"
    };

    // The output of bold() with the ANSI codes of red in the text with the themes that remove the codes
    const BOLD_RED_X: { [name: string]: string } = {
        html: "<span class=\"nwchroma-bold\">x</span>",
        markdown: "\u2063**x**\u2064",
        plain: "x"
    };

    it("should register all of the themes when the package is loaded", () => {
        arrForEach(["html", "green", "amber", "white", "low-light", "color-blind"], (name) => {
            assert.isTrue(setTheme(name), name);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), RED_X[name], name);
        });

        arrForEach(["html", "markdown", "plain"], (name) => {
            assert.isTrue(setTheme(name), name);
            assert.equal(bold("\x1b[31mx\x1b[39m"), BOLD_RED_X[name], name);
        });
    });

    it("should export the themes", () => {
        arrForEach([
            ["html", HTML_THEME], ["markdown", MARKDOWN_THEME], ["green", GREEN_THEME], ["amber", AMBER_THEME], ["white", WHITE_THEME],
            ["plain", PLAIN_THEME], ["low-light", LOW_LIGHT_THEME], ["color-blind", COLOR_BLIND_THEME]
        ] as [string, ITheme][], (theme) => {
            registerTheme(theme[0], theme[1]);
            assert.isTrue(setTheme(theme[0]), theme[0]);
            assert.equal(getTheme(), theme[1], theme[0]);
        });
    });

    it("should complete the requests for the registered themes", () => {
        let results: any[] = [];
        arrForEach(["html", "markdown", "plain", "low-light", "color-blind", "green", "amber", "white"], (name) => {
            requestTheme(name, () => {
                results.push(name + " not available");
            }, (isAvailable) => {
                results.push(name + " " + isAvailable);
            });
        });

        assert.deepEqual(results, [
            "html true", "markdown true", "plain true", "low-light true", "color-blind true", "green true", "amber true", "white true"
        ]);
        setColorLevel(ColorLevel.Rgb);
        assert.equal(red("x"), RED_X.white);
    });

    it("should use a theme registered by a self-contained bundle, which has its own copy of chromacon", function () {
        if (!isNode()) {
            this.skip();
            return;
        }

        // The bundle registers its own HTML theme (and theme code) via the global theme registry
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        let path = require("path");
        // eslint-disable-next-line @typescript-eslint/no-var-requires, security/detect-non-literal-require -- the built bundle
        let bundle = require(path.resolve(__dirname, "../../../html/bundle/es5/umd/chromacon-html.js"));
        assert.notEqual(bundle.HTML_THEME, HTML_THEME);

        assert.isTrue(setTheme("html"));
        assert.equal(getTheme(), bundle.HTML_THEME);
        assert.equal(red("<x>"), "<span class=\"nwchroma-fg-1\">&lt;x&gt;</span>");
    });
});
