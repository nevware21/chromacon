/*
 * @nevware21/chromacon-themes
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, isNode } from "@nevware21/ts-utils";
import {
    red, blue, green, white, black, gray, brightRed, bgRed, bgGreen, bgGray, bold, dim, italic, strikethrough, underline, inverse, normal,
    reset, setTheme, getTheme, registerTheme, ANSI_THEME, ITheme, parseAnsiStyles, createAnsiStyleParser, ansi256ToRgb, rgbToAnsi256,
    ansiColorToCss, getSgrName, setColorLevel, getColorLevel, isColorSupported, ColorLevel, stripAnsi, hexToRgb, DEFAULT_ANSI_PALETTE
} from "@nevware21/chromacon";
import {
    createHtmlTheme, createPhosphorTheme, createPhosphorColorMap, HTML_THEME, GREEN_THEME, AMBER_THEME,
    GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR, ansiToHtml, createMarkdownTheme, escapeMarkdown, getMarkdownHost,
    setMarkdownHost, toMarkdownCell, LOW_LIGHT_THEME, COLOR_BLIND_THEME, LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE, createPaletteTheme,
    createPaletteColorMap
} from "../../src/index";

// The examples from docs/Themes.md
describe("Themes Documentation Examples", () => {
    afterEach(() => {
        registerTheme("html-inline", null);
        registerTheme("plasma", null);
        registerTheme("brackets", null);
        registerTheme("html-green", null);
        registerTheme("html-amber", null);
        registerTheme("my-palette", null);
        registerTheme("html-color-blind", null);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    describe("Selecting a Theme", () => {
        it("should select themes by name or object", () => {
            assert.isTrue(setTheme("html"));
            assert.isTrue(setTheme(HTML_THEME));
            assert.equal(getTheme(), HTML_THEME);

            // A theme that is not available uses the default ANSI theme
            assert.isFalse(setTheme("unknown"));
            assert.equal(getTheme(), ANSI_THEME);

            setTheme("html");
            setTheme();
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should register a named theme", () => {
            registerTheme("html-inline", createHtmlTheme({ inlineStyles: true }));
            assert.isTrue(setTheme("html-inline"));
            assert.equal(red("Error"), "<span style=\"color:#cd0000\">Error</span>");
        });
    });

    describe("Theme Packages", () => {
        it("should return the final HTML with the html theme, and the escape codes with the ANSI theme", () => {
            setTheme("html");
            assert.equal(red("Error"), "<span class=\"nwchroma-fg-1\">Error</span>");
            assert.equal(red("Error: " + bold("<file>")),
                "<span class=\"nwchroma-fg-1\">Error: <span class=\"nwchroma-bold\">&lt;file&gt;</span></span>");
            assert.equal(`${red}Error${reset} done`, "<span class=\"nwchroma-fg-1\">Error</span> done");

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("Error"), "\x1b[31mError\x1b[39m");
        });
    });

    describe("HTML Theme", () => {
        it("should format with classes", () => {
            setTheme("html");
            assert.equal(red("Error"), "<span class=\"nwchroma-fg-1\">Error</span>");
            assert.equal(bold(red("Error")), "<span class=\"nwchroma-bold\"><span class=\"nwchroma-fg-1\">Error</span></span>");
            assert.equal(red("a < " + blue("b")), "<span class=\"nwchroma-fg-1\">a &lt; <span class=\"nwchroma-fg-4\">b</span></span>");
        });

        it("should format with inline styles", () => {
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(red(bold("Error")), "<span style=\"color:#cd0000\"><span style=\"font-weight:bold\">Error</span></span>");
        });

        it("should strip the escape codes in the text, or keep them as text", () => {
            setTheme("html");
            assert.equal(red("\x1b[1mError"), "<span class=\"nwchroma-fg-1\">Error</span>");

            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("\x1b[1mError"), "<span class=\"nwchroma-fg-1\">\\x1b[1mError</span>");
        });

        it("should use the opening tag of a color or style used as a string, and a closing tag for an off code", () => {
            setTheme("html");
            assert.equal(String(red), "<span class=\"nwchroma-fg-1\">");
            assert.equal(String(reset), "</span>");
            assert.equal(String(normal), "</span>");
            assert.equal(`${red}Error${reset}`, "<span class=\"nwchroma-fg-1\">Error</span>");
            assert.equal(`${red}Error${reset} done`, "<span class=\"nwchroma-fg-1\">Error</span> done");
            assert.equal(`${bold}Bold${normal} text`, "<span class=\"nwchroma-bold\">Bold</span> text");

            // The string isn't passed to the theme, so it's not balanced, and an off code only closes one span
            assert.equal(`${red}never ended`, "<span class=\"nwchroma-fg-1\">never ended");
            assert.equal(`${bold}Bold ${red}red${normal} red`,
                "<span class=\"nwchroma-bold\">Bold <span class=\"nwchroma-fg-1\">red</span> red");
            assert.equal(`${red}a${blue}b${reset}`, "<span class=\"nwchroma-fg-1\">a<span class=\"nwchroma-fg-4\">b</span>");
        });

        it("should escape and balance a string passed to a color or style", () => {
            setTheme("html");
            assert.equal(reset(`${red}a${blue}<b>${reset}`), "<span class=\"nwchroma-fg-1\">a<span class=\"nwchroma-fg-4\">&lt;b&gt;</span></span>");
            assert.equal(reset(`${red}never ended`), "<span class=\"nwchroma-fg-1\">never ended</span>");
            assert.equal(reset(`done${reset}`), "done&lt;/span&gt;");

            // The themes/html README example
            assert.equal(reset(`${red}${bold}<b>${reset}`), "<span class=\"nwchroma-fg-1\"><span class=\"nwchroma-bold\">&lt;b&gt;</span></span>");
        });

        it("should have a stylesheet rule for every class", function () {
            if (!isNode()) {
                this.skip();
            }

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed path relative to this file
            let doc: string = fs.readFileSync(path.resolve(__dirname, "../../../../docs/Themes.md"), "utf8").replace(/\r\n/g, "\n");
            let css = /<!-- theme-css -->\n```css\n([\s\S]*?)```/.exec(doc)[1];

            let html = ansiToHtml("\x1b[1;2;3;4;5;7;8;9;21;51;52;53mx");
            for (let idx = 0; idx < 8; idx++) {
                html += ansiToHtml("\x1b[" + (30 + idx) + ";" + (40 + idx) + "mx\x1b[" + (90 + idx) + ";" + (100 + idx) + "mx");
            }

            let classes: string[] = [];
            html.replace(/class="([^"]*)"/g, (match: string, names: string) => {
                classes = classes.concat(names.split(" "));
                return match;
            });

            // 8 attributes, 3 text decorations, double underline and the 16 fg and bg colors
            assert.equal(classes.length, 12 + 32);
            arrForEach(classes, (name) => {
                assert.isTrue(css.indexOf("." + name + " ") !== -1, "The stylesheet should have a rule for ." + name);
            });
        });
    });

    describe("Escaping and Nesting", () => {
        it("should escape any other tags and entities in the text, and keep the theme's own markup", () => {
            setTheme("html");
            assert.equal(red("a</span>b"), "<span class=\"nwchroma-fg-1\">a&lt;/span&gt;b</span>");
            assert.equal(red("&lt; &nbsp;"), "<span class=\"nwchroma-fg-1\">&lt; &amp;nbsp;</span>");
            assert.equal(red("a < " + bold("b")), "<span class=\"nwchroma-fg-1\">a &lt; <span class=\"nwchroma-bold\">b</span></span>");
            assert.equal(red("<b> &amp; " + bold("x")), "<span class=\"nwchroma-fg-1\">&lt;b&gt; &amp; <span class=\"nwchroma-bold\">x</span></span>");
            assert.equal(red("</span><span class=\"nwchroma-bold\">b"),
                "<span class=\"nwchroma-fg-1\">&lt;/span&gt;<span class=\"nwchroma-bold\">b</span></span>");
            assert.equal(red(""), "");

            // A formatted value is nested, its markup is not escaped again
            assert.equal(blue(red("x")), "<span class=\"nwchroma-fg-4\"><span class=\"nwchroma-fg-1\">x</span></span>");
        });

        it("should not turn off the enclosing style with an off code, and nest a style in itself", () => {
            setTheme("html");
            assert.equal(bold("a" + normal("b") + "c"), "<span class=\"nwchroma-bold\">abc</span>");
            assert.equal(bold(bold("x")), "<span class=\"nwchroma-bold\"><span class=\"nwchroma-bold\">x</span></span>");
        });

        it("should give each span its own colors with inline styles", () => {
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(red(dim("x")), "<span style=\"color:#cd0000\"><span style=\"color:color-mix(in srgb, currentColor 60%, transparent)\">x</span></span>");
            assert.equal(inverse(red("x")), "<span style=\"color:#000000;background-color:#e5e5e5\"><span style=\"color:#cd0000\">x</span></span>");

            // The inverse swaps the default colors, so it doesn't show the red it's nested in as the background
            assert.equal(red(inverse("x")), "<span style=\"color:#cd0000\"><span style=\"color:#000000;background-color:#e5e5e5\">x</span></span>");

            // While the escape codes of the ANSI theme swap the red that the inverse is nested in
            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(ansiToHtml(red(inverse("x")), { inlineStyles: true }), "<span style=\"color:#000000;background-color:#cd0000\">x</span>");
        });
    });

    describe("Markdown Theme", () => {
        afterEach(() => {
            setMarkdownHost();
        });

        it("should format the styles with markdown", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(red("Error in " + bold("src/*.ts")), "\u2063Error in **src/\\*.ts**\u2064");
            assert.equal(bold("a " + italic("b")), "\u2063**a *b***\u2064");
            assert.equal(strikethrough("old"), "\u2063~~old~~\u2064");
            assert.equal(underline("new"), "\u2063<ins>new</ins>\u2064");
            assert.equal(dim("x") + inverse("y"), "\u2063x\u2064\u2063y\u2064");
        });

        it("should match the code, markdown and displayed table", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(bold("text"), "\u2063**text**\u2064");
            assert.equal(italic("text"), "\u2063*text*\u2064");
            assert.equal(strikethrough("text"), "\u2063~~text~~\u2064");
            assert.equal(underline("text"), "\u2063<ins>text</ins>\u2064");
            assert.equal(bold("[WARN]") + "msg", "\u2063<b>\\[WARN\\]</b>\u2064msg");

            setMarkdownHost("generic");
            assert.equal(red("Error"), "\u2063<span style=\"color:#cd0000\">Error</span>\u2064");
            setMarkdownHost("azure-devops");
            assert.equal(red("Error"), "\u2063<span style=\"color:#cd0000\">Error</span>\u2064");
            assert.equal(bgGreen("x"), "\u2063<span style=\"background-color:#00cd00\">x</span>\u2064");
        });

        it("should match the hosts examples", () => {
            setTheme("markdown");
            setMarkdownHost("generic");
            assert.equal(getMarkdownHost(), "generic");
            assert.equal(red("Error: " + bold("file")), "\u2063<span style=\"color:#cd0000\">Error: **file**</span>\u2064");

            setMarkdownHost();
            setTheme(createMarkdownTheme({ host: "gitlab" }));
            assert.equal(red("Error: " + bold("file")), "\u2063Error: **file**\u2064");
        });

        it("should match the markers examples", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(bold("x"), "\u2063**x**\u2064");

            // Only the outer markers are kept
            assert.equal(red("Error: " + bold("file")), "\u2063Error: **file**\u2064");

            // The Markdown of the values next to each other doesn't mix, and a value that starts or ends with punctuation
            // uses the HTML tags
            assert.equal(bold("a") + bold("b"), "\u2063**a**\u2064\u2063**b**\u2064");
            assert.equal(bold("[WARN]"), "\u2063<b>\\[WARN\\]</b>\u2064");
            assert.equal(bold("[WARN]") + " msg", "\u2063<b>\\[WARN\\]</b>\u2064 msg");
            assert.equal(red("- " + bold("[WARN]") + " Disk full"), "\u2063\\- **\\[WARN\\]** Disk full\u2064");

            // The blank lines at the start and end are outside of the markers, an empty value (or a blank value that ends
            // with a line end) is as is, and the spaces at the end of a value are kept between the markers
            assert.equal(bold("\n\nx\n\n"), "\n\n\u2063**x**\u2064\n\n");
            assert.equal(bold(""), "");
            assert.equal(bold("\n"), "\n");
            assert.equal(bold("  "), "\u2063&#32; \u2064");
            assert.equal(red("    "), "\u2063&#32;   \u2064");

            // escapeMarkdown() removes the markers, toMarkdownCell() keeps them
            assert.equal(escapeMarkdown("a*b " + bold("c")), "a\\*b \\*\\*c\\*\\*");
            assert.equal(toMarkdownCell(bold("c")), "\u2063**c**\u2064");
        });

        it("should match the escaping and nesting examples", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(bold("2*3*4"), "\u2063**2\\*3\\*4**\u2064");
            assert.equal(red("C:\\_temp"), "\u2063C:\\\\\\_temp\u2064");
            assert.equal(red("D:\\a\\_temp"), "\u2063D:\\a\\\\\\_temp\u2064");
            assert.equal(red(bold("a") + bold("b")), "\u2063**ab**\u2064");
            assert.equal(bold(italic("a") + italic("b")), "\u2063***ab***\u2064");
            assert.equal(strikethrough("a " + italic("b" + strikethrough("c")) + " d"), "\u2063~~a *bc* d~~\u2064");
            assert.equal(bold(italic("x") + "y"), "\u2063***x*y**\u2064");
            assert.equal(italic(bold("x") + "y"), "\u2063***x**y*\u2064");
            assert.equal(bold("a " + normal("b")), "\u2063**a b**\u2064");
            assert.equal(bold("a " + normal("b") + " c"), "\u2063**a b c**\u2064");
            assert.equal(red(bold("[WARN]") + "msg"), "\u2063<b>\\[WARN\\]</b>msg\u2064");
            assert.equal(red("x " + bold("[WARN]") + " msg"), "\u2063x **\\[WARN\\]** msg\u2064");
            assert.equal(italic(bold("a") + "b" + bold("c")), "\u2063<i>**a**b**c**</i>\u2064");
            assert.equal(red("    " + bold("PASS")), "\u2063&#32;   **PASS**\u2064");
            assert.equal(red("Fixed #12 for @me"), "\u2063Fixed #&#8288;12 for @&#8288;me\u2064");
            assert.equal("- [" + bold("Docs") + "](https://nevware21.github.io/chromacon/)", "- [\u2063**Docs**\u2064](https://nevware21.github.io/chromacon/)");
            assert.equal("| " + toMarkdownCell(escapeMarkdown("my_file*.ts\nb|c")) + " | " + toMarkdownCell(green("passed")) + " |",
                "| my_file\\*.ts<br>b\\|c | \u2063passed\u2064 |");
            assert.equal(bold("a\nb"), "\u2063**a**\n**b**\u2064");
            assert.equal(toMarkdownCell(bold("a\nb")), "\u2063**a**<br>**b**\u2064");
            assert.equal(bold(" a \nb"), "\u2063 **a** \n**b**\u2064");
            assert.equal(reset("a*b " + bold("c")), "\u2063a\\*b **c**\u2064");

            // The hosts that don't render HTML use the other delimiter
            setTheme(createMarkdownTheme({ host: "commonmark" }));
            assert.equal(red("x " + italic(bold("a") + "b" + bold("c")) + " y"), "\u2063x _**a**b**c**_ y\u2064");

            // The escape codes in the text are removed, or shown as text
            setTheme("markdown");
            assert.equal(bold("\x1b[31mred\x1b[39m"), "\u2063**red**\u2064");
            setTheme(createMarkdownTheme({ escapeCodes: "keep" }));
            assert.equal(red("Got " + bold("\x1b[31mred\x1b[39m")), "\u2063Got **\\x1b\\[31mred\\x1b\\[39m**\u2064");

            // On its own the value starts with punctuation (the backslash of the escape), so it uses the HTML tags
            assert.equal(bold("\x1b[31mred\x1b[39m"), "\u2063<b>\\x1b\\[31mred\\x1b\\[39m</b>\u2064");

            // The text is still escaped without the styles
            setTheme("markdown");
            setColorLevel(ColorLevel.None);
            assert.equal(bold("2*3*4"), "\u20632\\*3\\*4\u2064");
        });

        it("should be an empty string when used as a string", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(String(bold), "");
            assert.equal(String(normal), "");
            assert.equal(`${bold}Error${normal}`, "Error");
            assert.equal(`${bold}Error${normal}: disk full`, "Error: disk full");
            assert.equal(`${bold}Error`, "Error");
        });
    });

    describe("Plain Theme", () => {
        it("should output plain text", () => {
            setTheme("plain");
            assert.equal(red("Error: " + bold("file")), "Error: file");
            assert.equal(red("\x1b[32mpassed\x1b[39m"), "passed");
            assert.equal(`${red}Error${reset}`, "Error");
            assert.equal(getColorLevel(), ColorLevel.Rgb);
            assert.isTrue(isColorSupported());
        });

        it("should remove the escape codes with ColorLevel.None, which another theme leaves as is", () => {
            setTheme();
            setColorLevel(ColorLevel.None);
            assert.equal(red("\x1b[32mpassed\x1b[39m"), "\x1b[32mpassed\x1b[39m");

            setTheme("plain");
            setColorLevel(ColorLevel.None);
            assert.equal(red("\x1b[32mpassed\x1b[39m"), "passed");
        });
    });

    describe("Low-Light and Color Blind Themes", () => {
        it("should show the colors with the palettes", () => {
            setTheme("color-blind");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("Error"), "\x1b[39;38;2;248;78;4mError\x1b[39m");

            setTheme("low-light");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("Error"), "\x1b[39;38;2;208;94;96mError\x1b[39m");
            assert.equal(stripAnsi(white("Tests: " + red("1 failed") + ", " + green("27 passed"))), "Tests: 1 failed, 27 passed");
        });

        it("should match the color levels table", () => {
            arrForEach([
                [LOW_LIGHT_THEME, "\x1b[39;38;2;208;94;96mx\x1b[39m", "\x1b[39;38;5;167mx\x1b[39m", "\x1b[31mx\x1b[39m"],
                [COLOR_BLIND_THEME, "\x1b[39;38;2;248;78;4mx\x1b[39m", "\x1b[39;38;5;202mx\x1b[39m", "\x1b[31mx\x1b[39m"]
            ] as [ITheme, string, string, string][], (row) => {
                setTheme(row[0]);
                setColorLevel(ColorLevel.Rgb);
                assert.equal(red("x"), row[1]);
                setColorLevel(ColorLevel.Ansi256);
                assert.equal(red("x"), row[2]);
                setColorLevel(ColorLevel.Basic);
                assert.equal(red("x"), row[3]);
            });

            // The low-light theme uses the normal colors for the bright colors with only the basic colors
            setTheme(LOW_LIGHT_THEME);
            setColorLevel(ColorLevel.Basic);
            assert.equal(brightRed("x"), "\x1b[31mx\x1b[39m");
        });

        it("should match the RGB and 256 colors examples", () => {
            setTheme("color-blind");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("Tests: \x1b[38;2;0;255;0m27 passed\x1b[39m, \x1b[38;2;255;136;0m1 skipped\x1b[39m"),
                "\x1b[39;38;2;216;216;216mTests: \x1b[39;38;2;63;255;188m27 passed\x1b[39;38;2;216;216;216m, \x1b[39;38;2;253;169;91m1 skipped\x1b[39m");

            setTheme("low-light");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("\x1b[38;2;255;0;0mError\x1b[39m \x1b[38;2;0;128;0mok\x1b[39m"),
                "\x1b[39;38;2;164;160;151m\x1b[39;38;2;211;123;88mError\x1b[39;38;2;164;160;151m \x1b[39;38;2;96;125;90mok\x1b[39m");

            // The default bright red as a 256 color
            assert.equal(white("\x1b[38;5;196mError\x1b[39m"), "\x1b[39;38;2;164;160;151m\x1b[39;38;2;211;123;88mError\x1b[39m");
        });

        it("should match the phosphor example of the colors in the text", () => {
            setTheme("green");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("\x1b[38;2;255;0;0mError\x1b[39m"), "\x1b[39;38;2;48;242;48m\x1b[39;38;2;38;191;38mError\x1b[39m");

            // With only the basic colors, a badge is dark text on the lit background, and the other text on a background
            // is the bright phosphor on black
            setColorLevel(ColorLevel.Basic);
            let style = (value: string) => parseAnsiStyles(white(value))[0].style;
            assert.deepEqual(style("\x1b[30;42m PASS \x1b[0m"), { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 2 } });
            assert.deepEqual(style("\x1b[42;30m PASS \x1b[0m"), { fg: { type: "basic", index: 0 }, bg: { type: "basic", index: 2 } });
            assert.deepEqual(style("\x1b[37;41m FAIL \x1b[0m"), { fg: { type: "basic", index: 10 }, bg: { type: "basic", index: 0 } });
        });

        it("should create a custom palette theme", () => {
            const colors = COLOR_BLIND_PALETTE.colors.slice();
            colors[4] = "#5aa0ff";
            registerTheme("my-palette", createPaletteTheme({ colors, basic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7] }));
            assert.isTrue(setTheme("my-palette"));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(blue("x"), "\x1b[39;38;2;90;160;255mx\x1b[39m");
            setColorLevel(ColorLevel.Basic);
            assert.equal(brightRed("x"), "\x1b[31mx\x1b[39m");
        });

        it("should match the palette properties table", () => {
            assert.deepEqual(LOW_LIGHT_PALETTE.basic, [0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7]);
            assert.equal(LOW_LIGHT_PALETTE.minContrast, 4.5);
            assert.equal(LOW_LIGHT_PALETTE.maxContrast, 11.25);
            assert.isUndefined(COLOR_BLIND_PALETTE.basic);
            assert.isUndefined(COLOR_BLIND_PALETTE.minContrast);
            assert.isUndefined(COLOR_BLIND_PALETTE.maxContrast);
        });

        it("should use the palettes for HTML", () => {
            const mapColor = createPaletteColorMap(COLOR_BLIND_PALETTE);
            assert.equal(ansiToHtml("\x1b[31mError\x1b[39m \x1b[38;5;46mpassed\x1b[39m \x1b[38;2;255;136;0mskipped\x1b[39m", { inlineStyles: true, mapColor }),
                "<span style=\"color:rgb(248, 78, 4)\">Error</span> <span style=\"color:rgb(63, 255, 188)\">passed</span> " +
                "<span style=\"color:rgb(253, 169, 91)\">skipped</span>");

            assert.equal(ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, palette: LOW_LIGHT_PALETTE.colors }), "<span style=\"color:#d05e60\">Error</span>");

            registerTheme("html-color-blind", createHtmlTheme({ inlineStyles: true, mapColor }));
            setTheme("html-color-blind");
            assert.equal(green("passed"), "<span style=\"color:rgb(0, 175, 113)\">passed</span>");
        });

        it("should match the palettes in the docs", function () {
            if (!isNode()) {
                this.skip();
            }

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed path relative to this file
            let doc: string = fs.readFileSync(path.resolve(__dirname, "../../../../docs/Themes.md"), "utf8").replace(/\r\n/g, "\n");
            let css = /<!-- palette-css -->\n```css\n([\s\S]*?)```/.exec(doc)[1];
            let table = /<!-- palette-table -->\n([\s\S]*?)\n\n/.exec(doc)[1];

            // The css variables of each palette class
            arrForEach([["low-light", LOW_LIGHT_PALETTE.colors], ["color-blind", COLOR_BLIND_PALETTE.colors]] as [string, readonly string[]][], (entry) => {
                let start = css.indexOf(".nwchroma-" + entry[0] + " {");
                assert.isTrue(start !== -1, entry[0] + " rule");
                let rule = css.substring(start, css.indexOf("}", start));
                arrForEach(entry[1], (color, idx) => {
                    assert.isTrue(rule.indexOf("--nwchroma-" + idx + ": " + color + ";") !== -1, entry[0] + " color " + idx);
                });
            });
            assert.isTrue(css.indexOf("--nwchroma-default-fg: " + LOW_LIGHT_PALETTE.colors[7] + ";") !== -1);

            // The colors and their contrast on black in the table
            let contrast = (hex: string) => {
                let rgb = hexToRgb(hex, "#000");
                let lin = (value: number) => {
                    let srgb = value / 255;
                    return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
                };
                return ((0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b) + 0.05) / 0.05).toFixed(1);
            };

            let rows = table.split("\n").slice(2);
            assert.equal(rows.length, 16);
            arrForEach(rows, (row, idx) => {
                let cells = row.split(" | ");
                assert.equal(cells[0], "| " + idx);
                arrForEach([DEFAULT_ANSI_PALETTE, LOW_LIGHT_PALETTE.colors, COLOR_BLIND_PALETTE.colors], (palette, col) => {
                    let color = palette[idx];
                    let expected = "`" + color + "`" + (idx ? " (" + contrast(color) + ":1)" : "");
                    assert.equal(cells[2 + col].replace(" |", ""), expected, "row " + idx + " column " + col);
                });
            });
        });
    });

    describe("README and Usage Examples", () => {
        it("should match the README theming examples", () => {
            // The README's ansiToHtml example is the same as the one in "Converting ANSI Output"
            assert.deepEqual(parseAnsiStyles("\x1b[1;31mFAIL\x1b[22m still red"), [
                { text: "FAIL", style: { fg: { type: "basic", index: 1 }, bold: true } },
                { text: " still red", style: { fg: { type: "basic", index: 1 } } }
            ]);

            setTheme("html");
            assert.equal(red("a < " + blue("b")), "<span class=\"nwchroma-fg-1\">a &lt; <span class=\"nwchroma-fg-4\">b</span></span>");
        });

        it("should match the usage examples", () => {
            setTheme("html");
            assert.equal(red("Error"), "<span class=\"nwchroma-fg-1\">Error</span>");

            setTheme("green");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("Error"), "\x1b[39;38;2;36;178;36mError\x1b[39m");

            // The docs show the Markdown without the invisible markers around it
            setTheme("markdown");
            assert.equal(bold("my_file*.ts"), "\u2063**my_file\\*.ts**\u2064");
            assert.equal(bold("Error"), "\u2063**Error**\u2064");

            setTheme("plain");
            assert.equal(bold(red("Error")), "Error");
            assert.equal(red("Error"), "Error");

            setTheme("color-blind");
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("Error"), "\x1b[39;38;2;248;78;4mError\x1b[39m");

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(ansiToHtml(red("Error")), "<span class=\"nwchroma-fg-1\">Error</span>");
        });
    });

    describe("Green, Amber and White Themes", () => {
        it("should show the output in shades of green", () => {
            setTheme("green");
            setColorLevel(ColorLevel.Rgb);
            let output = white("Tests: " + red("1 failed") + ", " + green("27 passed"));
            assert.equal(stripAnsi(output), "Tests: 1 failed, 27 passed");
            arrForEach(parseAnsiStyles(output), (run) => {
                let fg = run.style.fg as any;
                assert.equal(fg.type, "rgb");
                assert.equal(fg.r, fg.b);
            });
        });

        it("should round similar text and background shades to the same 256 color", () => {
            setTheme(GREEN_THEME);
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(bgGray(red("x")), "\x1b[49;48;5;34m\x1b[39;38;5;34mx\x1b[39m\x1b[49m");
        });

        it("should match the color level table", () => {
            let expected: { [level: number]: string[] } = {
                [ColorLevel.Rgb]: ["\x1b[39;38;2;36;178;36mx\x1b[39m", "\x1b[39;38;2;178;123;0mx\x1b[39m"],
                [ColorLevel.Ansi256]: ["\x1b[39;38;5;34mx\x1b[39m", "\x1b[39;38;5;136mx\x1b[39m"],
                [ColorLevel.Basic]: ["\x1b[2m\x1b[32mx\x1b[39m\x1b[22m", "\x1b[2m\x1b[33mx\x1b[39m\x1b[22m"]
            };

            arrForEach([ColorLevel.Rgb, ColorLevel.Ansi256, ColorLevel.Basic], (level) => {
                setTheme(GREEN_THEME);
                setColorLevel(level);
                assert.equal(red("x"), expected[level][0]);

                setTheme(AMBER_THEME);
                setColorLevel(level);
                assert.equal(red("x"), expected[level][1]);
            });
        });

        it("should match the 16 color examples of the backgrounds, black text and dim nesting", () => {
            setTheme("green");
            setColorLevel(ColorLevel.Basic);
            assert.equal(bgRed(white(" FAIL ")), "\x1b[7m\x1b[2m\x1b[32m FAIL \x1b[39m\x1b[22m\x1b[27m");
            assert.equal(bgGreen(black(" PASS ")), "\x1b[102m\x1b[30m\x1b[2m PASS \x1b[22m\x1b[39m\x1b[49m");
            assert.equal(bgGreen(white("x")), "\x1b[102m\x1b[30mx\x1b[39m\x1b[49m");
            assert.equal(black("x"), "\x1b[2m\x1b[32mx\x1b[39m\x1b[22m");
            assert.equal(gray("x"), "\x1b[32mx\x1b[39m");
            assert.equal(white("x"), "\x1b[92mx\x1b[39m");
        });

        it("should register a custom phosphor", () => {
            registerTheme("plasma", createPhosphorTheme({ color: "#ff6a00", basic: 1 }));
            assert.isTrue(setTheme("plasma"));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(white("x"), "\x1b[39;38;2;242;101;0mx\x1b[39m");
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[31mx\x1b[39m\x1b[22m");
            assert.equal(white("x"), "\x1b[91mx\x1b[39m");
        });

        it("should match the white theme examples", () => {
            assert.isTrue(setTheme("white"));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(red("x"), "\x1b[39;38;2;178;178;178mx\x1b[39m");
            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "\x1b[39;38;5;249mx\x1b[39m");
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[2m\x1b[37mx\x1b[39m\x1b[22m");
        });

        it("should convert the ANSI output to green, amber and white HTML", () => {
            assert.equal(ansiToHtml("\x1b[1;37;41m FAIL \x1b[0m", { inlineStyles: true, mapColor: createPhosphorColorMap(GREEN_PHOSPHOR) }),
                "<span style=\"font-weight:bold;color:rgb(48, 242, 48);background-color:rgb(28, 139, 28)\"> FAIL </span>");
            assert.equal(ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(WHITE_PHOSPHOR) }),
                "<span style=\"color:rgb(178, 178, 178)\">Error</span>");

            setTheme(createHtmlTheme({ inlineStyles: true, mapColor: createPhosphorColorMap(AMBER_PHOSPHOR) }));
            assert.equal(bgRed(white(bold(" FAIL "))),
                "<span style=\"background-color:rgb(139, 96, 0)\"><span style=\"color:rgb(242, 167, 0)\"><span style=\"font-weight:bold\"> FAIL </span></span></span>");
        });

        it("should not have built-in green, amber or white HTML themes", () => {
            assert.isFalse(setTheme("html-white"));
            assert.isFalse(setTheme("html-green"));
            assert.isFalse(setTheme("html-amber"));
        });

        it("should convert to green and amber HTML", () => {
            setTheme(createHtmlTheme({ inlineStyles: true, mapColor: createPhosphorColorMap(GREEN_PHOSPHOR) }));
            assert.equal(red("Error"), "<span style=\"color:rgb(36, 178, 36)\">Error</span>");

            registerTheme("html-green", createHtmlTheme({ inlineStyles: true, mapColor: createPhosphorColorMap(GREEN_PHOSPHOR) }));
            registerTheme("html-amber", createHtmlTheme({ inlineStyles: true, mapColor: createPhosphorColorMap(AMBER_PHOSPHOR) }));
            assert.isTrue(setTheme("html-amber"));
            assert.equal(red("Error"), "<span style=\"color:rgb(178, 123, 0)\">Error</span>");
            assert.isTrue(setTheme("html-green"));
            assert.equal(red("Error"), "<span style=\"color:rgb(36, 178, 36)\">Error</span>");

            assert.equal(ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(AMBER_PHOSPHOR) }),
                "<span style=\"color:rgb(178, 123, 0)\">Error</span>");
        });
    });

    describe("Converting ANSI Output", () => {
        it("should convert with ansiToHtml", () => {
            assert.equal(ansiToHtml("\x1b[1;31mFAIL\x1b[0m done"), "<span class=\"nwchroma-bold nwchroma-fg-1\">FAIL</span> done");
            assert.equal(ansiToHtml("\x1b[31mred", { inlineStyles: true }), "<span style=\"color:#cd0000\">red</span>");
            assert.equal(ansiToHtml("\x1b]8;;https://example.com\x07docs\x1b]8;;\x07"),
                "<a href=\"https://example.com\" rel=\"noopener noreferrer\">docs</a>");
        });

        it("should parse with parseAnsiStyles", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[1;31mFAIL\x1b[22m still red\x1b[0m plain"), [
                { text: "FAIL", style: { fg: { type: "basic", index: 1 }, bold: true } },
                { text: " still red", style: { fg: { type: "basic", index: 1 } } },
                { text: " plain", style: {} }
            ]);
        });

        it("should parse chunks with createAnsiStyleParser", () => {
            let parser = createAnsiStyleParser();
            parser.push("\x1b[31mred line");
            assert.deepEqual(parser.push("still red"), [{ text: "still red", style: { fg: { type: "basic", index: 1 } } }]);
            assert.deepEqual(parser.state(), { fg: { type: "basic", index: 1 } });
        });
    });

    describe("Color Helpers", () => {
        it("should match the helpers table", () => {
            assert.deepEqual(ansi256ToRgb(208), { r: 255, g: 135, b: 0 });
            assert.equal(rgbToAnsi256(255, 135, 0), 208);
            assert.equal(ansiColorToCss({ type: "ansi256", index: 208 }), "rgb(255, 135, 0)");
            assert.equal(getSgrName(31), "FgRed");
        });
    });

    describe("Custom Themes", () => {
        it("should use the custom theme", () => {
            const BRACKETS_THEME: ITheme = {
                colorLevel: ColorLevel.Basic,
                getFormatter: (colorLevel, color, reset) => ({
                    format: (value: string) => "[" + value + "]",
                    toString: () => ""
                })
            };

            registerTheme("brackets", BRACKETS_THEME);
            setTheme("brackets");
            assert.equal(red("Error"), "[Error]");
        });
    });
});
