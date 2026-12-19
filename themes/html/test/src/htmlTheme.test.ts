/*
 * @nevware21/chromacon-html
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, encodeAsHtml, strRepeat, utcNow } from "@nevware21/ts-utils";
import {
    red, blue, bold, dim, italic, inverse, hidden, normal, reset, underline, framed, encircled, strikethrough, blink,
    brightRed, bgGreen, bgBlue, bgRed, ulColor, ulDefaultColor, notFramed, notOverlined, disableProportionalSpacing,
    escapeAnsi, setTheme, getTheme, registerTheme, requestTheme, ANSI_THEME, setColorLevel, getColorLevel,
    setColorDetector, AnsiColor, ColorLevel, CSIColors, IColorDef, ITheme, IThemeFormatter
} from "@nevware21/chromacon";
import { ansiToHtml, createHtmlTheme, HTML_THEME } from "../../src/index";

const RED = "<span class=\"nwchroma-fg-1\">";
const BLUE = "<span class=\"nwchroma-fg-4\">";
const BOLD = "<span class=\"nwchroma-bold\">";
const INVERSE = "<span class=\"nwchroma-inverse\">";
const HIDDEN = "<span class=\"nwchroma-hidden\">";
const END = "</span>";

// The inline styles of the default colors
const INLINE_RED = "<span style=\"color:#cd0000\">";
const INLINE_BLUE = "<span style=\"color:#0000ee\">";
const INLINE_BOLD = "<span style=\"font-weight:bold\">";
const INLINE_INVERSE = "<span style=\"color:#000000;background-color:#e5e5e5\">";
const INLINE_DIM = "<span style=\"color:color-mix(in srgb, currentColor 60%, transparent)\">";

// The 256 color 208 (an inline style), as a text and a background color, a true color and an underline color
const ORANGE: IColorDef = { c: 208, s: CSIColors.SetFgColor };
const BG_ORANGE: IColorDef = { c: 208, s: CSIColors.SetBgColor };
const TRUE_COLOR: IColorDef = { c: [1, 2, 3], s: CSIColors.SetFgColor };
const UL_RED: IColorDef = { c: 1, s: CSIColors.UlColor };
const RESET: IColorDef = { s: CSIColors.Reset };

// Maps every color to the green phosphor shade of red (as createPhosphorColorMap(GREEN_PHOSPHOR) does for red)
const GREEN_RED = (): AnsiColor => ({ type: "rgb", r: 24, g: 118, b: 24 });

// The formatter of the color definition with the theme
function _formatter(theme: ITheme, color: IColorDef, level: ColorLevel = ColorLevel.Rgb): IThemeFormatter {
    return (theme.getFormatter as any)(level, color, RESET);
}

// The time (in ms) that a value of the timing tests may take, which is far less than the time a quadratic algorithm
// would take for these values, with room for a slow (or instrumented) test run
const MAX_TIME = 5000;

function _timed<T>(fn: () => T): T {
    let start = utcNow();
    let result = fn();
    let time = utcNow() - start;
    assert.isTrue(time < MAX_TIME, "Took " + time + "ms");

    return result;
}

// Returns the number of times that a text is checked for the escape codes while the function runs, as stripAnsi and
// escapeAnsi replace the matches of the expression of the escape sequences (which starts with "(?:(?:\x1b\[|\x9b)")
function _countAnsiChecks(fn: () => void): number {
    let proto: any = String.prototype;
    let replace = proto.replace;
    let count = 0;

    proto.replace = function (search: any) {
        if (search instanceof RegExp && search.source.indexOf("\\x1b\\[") !== -1) {
            count++;
        }

        return replace.apply(this, arguments);
    };

    try {
        fn();
    } finally {
        proto.replace = replace;
    }

    return count;
}

describe("HTML theme", () => {
    afterEach(() => {
        registerTheme("html", HTML_THEME);
        registerTheme("html-inline", null);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
    });

    describe("registration", () => {
        it("should export a frozen theme, as a registered theme is shared", () => {
            assert.isTrue(Object.isFrozen(HTML_THEME));
        });

        it("should register the html theme when the package is loaded", () => {
            // The registered theme may be from another copy of the package (e.g. the separately bundled test files
            // of the worker tests), so the output is checked
            assert.isTrue(setTheme("html"));
            assert.equal(red("x"), RED + "x" + END);

            registerTheme("html", HTML_THEME);
            assert.isTrue(setTheme("HTML"));
            assert.equal(getTheme(), HTML_THEME);
        });

        it("should complete a request for the html theme", () => {
            let results: any[] = [];
            requestTheme("html", null, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), HTML_THEME);
        });

        it("should detect the true color level with the HTML theme", () => {
            setTheme("html");
            setColorLevel(ColorLevel.None);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Rgb);
        });

        it("should set the registered HTML themes by name", () => {
            let theme = createHtmlTheme({ inlineStyles: true });
            registerTheme("Html-Inline", theme);
            assert.isTrue(setTheme("html-inline"));
            assert.equal(getTheme(), theme);
            assert.equal(red("x"), INLINE_RED + "x" + END);
        });

        it("should switch existing colors between the ANSI and HTML themes", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");

            // The color level that was set is kept, until it's reset
            setTheme("html");
            assert.equal(red("x"), RED + "x" + END);
            assert.equal(getColorLevel(), ColorLevel.Basic);
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Rgb);

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should keep the color level when setting the active theme again", () => {
            setTheme("html");
            setColorLevel(ColorLevel.None);
            setTheme(HTML_THEME);
            assert.equal(getColorLevel(), ColorLevel.None);
            assert.equal(red("<x>"), "&lt;x&gt;");
        });

        it("should use the theme's own detector again when setColorDetector is called without a detector", () => {
            setTheme("html");
            setColorDetector(() => ColorLevel.Basic);
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorDetector();
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Rgb);
        });

        it("should format with the formatters and the text formatter", () => {
            assert.isFunction(HTML_THEME.getFormatter);
            assert.isFunction(HTML_THEME.formatText);
            assert.isUndefined((HTML_THEME as any).render);
        });
    });

    describe("formatting", () => {
        beforeEach(() => {
            setTheme("html");
        });

        it("should return the HTML of the colors and styles", () => {
            assert.equal(red("Error"), RED + "Error" + END);
            assert.equal(brightRed("x"), "<span class=\"nwchroma-fg-9\">x</span>");
            assert.equal(bgGreen("x"), "<span class=\"nwchroma-bg-2\">x</span>");
            assert.equal(bold("x"), BOLD + "x" + END);
            assert.equal(underline("x"), "<span class=\"nwchroma-underline\">x</span>");
            assert.equal(italic("x"), "<span class=\"nwchroma-italic\">x</span>");
            assert.equal(dim("x"), "<span class=\"nwchroma-dim\">x</span>");
            assert.equal(inverse("x"), INVERSE + "x" + END);
            assert.equal(hidden("x"), HIDDEN + "x" + END);
            assert.equal(blink("x"), "<span class=\"nwchroma-blink\">x</span>");
            assert.equal(framed("x"), "<span class=\"nwchroma-framed\">x</span>");
            assert.equal(encircled("x"), "<span class=\"nwchroma-encircled\">x</span>");
            assert.equal(strikethrough("x"), "<span class=\"nwchroma-strikethrough\">x</span>");
        });

        it("should escape the text", () => {
            assert.equal(red("a < b & \"c\" 'd' >"), RED + "a &lt; b &amp; &quot;c&quot; &#39;d&#39; &gt;" + END);
            assert.equal(reset("<b>"), "&lt;b&gt;");
            assert.equal(red("<img src=x onerror=alert(1)>"), RED + "&lt;img src=x onerror=alert(1)&gt;" + END);

            // Only the entities that the theme writes are kept
            assert.equal(red("&nbsp; &#60; &#x3c; &LT; &lt &amp"), RED + "&amp;nbsp; &amp;#60; &amp;#x3c; &amp;LT; &amp;lt &amp;amp" + END);
            assert.equal(red(""), "");
            assert.equal(red(null as any), "");
            assert.equal(red(undefined as any), "");
            assert.equal(red(5 as any), RED + "5" + END);
            assert.equal(red("undefined"), RED + "undefined" + END);
        });

        it("should keep the entities that the theme writes, so a nested value is not escaped again", () => {
            assert.equal(red("&amp; &lt; &gt; &quot; &#39;"), RED + "&amp; &lt; &gt; &quot; &#39;" + END);
            assert.equal(blue(red("a & <b>")), BLUE + RED + "a &amp; &lt;b&gt;" + END + END);
            assert.equal(bold(bold("&")), BOLD + BOLD + "&amp;" + END + END);
        });

        it("should nest the spans like the calls", () => {
            assert.equal(red("a < " + blue("b & c") + " d"), RED + "a &lt; " + BLUE + "b &amp; c" + END + " d" + END);
            assert.equal(bold(red("<x>")), BOLD + RED + "&lt;x&gt;" + END + END);
            assert.equal(red("a") + blue("b"), RED + "a" + END + BLUE + "b" + END);
            assert.equal(red(red("x")), RED + RED + "x" + END + END);
            assert.equal(italic("a" + bold(red("b") + "c") + "d"),
                "<span class=\"nwchroma-italic\">a" + BOLD + RED + "b" + END + "c" + END + "d" + END);
        });

        it("should not write a span for an empty value", () => {
            assert.equal(red(""), "");
            assert.equal(red(bold("")), "");
            assert.equal(red("") + "x", "x");
            assert.equal(red(bold("") + "x"), RED + "x" + END);

            // Or a value that is empty without its escape codes
            assert.equal(red("\x1b[1m\x1b[22m"), "");
        });

        it("should only escape and balance the value of an off code called as a function", () => {
            assert.equal(reset("x"), "x");
            assert.equal(normal("<b>"), "&lt;b&gt;");
            assert.equal(reset(red("x")), RED + "x" + END);
            assert.equal(reset("a</span>"), "a&lt;/span&gt;");
            assert.equal(reset(BOLD + "x"), BOLD + "x" + END);

            // It doesn't turn off the colors and styles it's in
            assert.equal(bold("a" + normal("b") + "c"), BOLD + "abc" + END);
            assert.equal(red("a" + reset(blue("b")) + "c"), RED + "a" + BLUE + "b" + END + "c" + END);
        });

        it("should add a span for each color and style, including a style nested in itself", () => {
            assert.equal(bold(bold("x")), BOLD + BOLD + "x" + END + END);
            assert.equal(framed("a" + framed("b")), "<span class=\"nwchroma-framed\">a<span class=\"nwchroma-framed\">b" + END + END);
        });

        it("should nest the text decorations", () => {
            assert.equal(strikethrough(underline("x")),
                "<span class=\"nwchroma-strikethrough\"><span class=\"nwchroma-underline\">x</span></span>");

            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(strikethrough(underline("x")),
                "<span style=\"text-decoration:line-through\"><span style=\"text-decoration:underline\">x</span></span>");
        });

        it("should only escape the text while the HTML theme is the active theme", () => {
            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("<b>"), "\x1b[31m<b>\x1b[39m");
        });
    });

    describe("string usage", () => {
        beforeEach(() => {
            setTheme("html");
        });

        it("should return the opening tag of a color or style", () => {
            assert.equal(`${red}`, RED);
            assert.equal(String(bold), BOLD);
            assert.equal(red + "x", RED + "x");
            assert.equal(`${red}Error${reset} done`, RED + "Error" + END + " done");
            assert.equal(`${bold}x${normal}`, BOLD + "x" + END);
            assert.equal(`${inverse}x${reset}`, INVERSE + "x" + END);
        });

        it("should return a closing tag for the off codes", () => {
            arrForEach([reset, normal, ulDefaultColor, notFramed, notOverlined, disableProportionalSpacing], (off) => {
                assert.equal(`${off}`, END);
            });

            // The default colors
            assert.equal(String(_formatter(HTML_THEME, { s: CSIColors.FgDefault })), END);
            assert.equal(String(_formatter(HTML_THEME, { s: CSIColors.BgDefault })), END);
            assert.equal(String(_formatter(HTML_THEME, { s: CSIColors.NotItalic })), END);
        });

        it("should return a span without attributes for a color or style that has no style", () => {
            // No code at the color level, or no style for the code
            assert.equal(String(_formatter(HTML_THEME, ORANGE, ColorLevel.Basic)), "<span>");
            assert.equal(String(_formatter(HTML_THEME, UL_RED)), "<span>");
            assert.equal(`${ulColor}x${ulDefaultColor}`, "<span>x</span>");

            // Blink has no inline style
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(`${blink}x${reset}`, "<span>x</span>");
            assert.equal(blink("x"), "x");

            // A mapped color that is null
            setTheme(createHtmlTheme({ mapColor: () => null as any }));
            assert.equal(`${red}x${reset}`, "<span>x</span>");
        });

        it("should only balance and escape the colors and styles used as strings in a value that is formatted", () => {
            // The string is not passed to the theme
            assert.equal(`${red}a${blue}b${reset}`, RED + "a" + BLUE + "b" + END);
            assert.equal(`${red}<b>${reset}`, RED + "<b>" + END);

            // Unless it's formatted, e.g. by an off code which has no span
            assert.equal(reset(`${red}a${blue}b${reset}`), RED + "a" + BLUE + "b" + END + END);
            assert.equal(reset(`${red}<b>${reset}`), RED + "&lt;b&gt;" + END);
            assert.equal(reset(`x${reset}`), "x&lt;/span&gt;");
            assert.equal(bold(`${red}never ended`), BOLD + RED + "never ended" + END + END);
            assert.equal(underline(`a${red}b`) + "c", "<span class=\"nwchroma-underline\">a" + RED + "b" + END + END + "c");
            assert.equal(bold(`${bold}B${red}R${normal}r${reset}x`), BOLD + BOLD + "B" + RED + "R" + END + "r" + END + "x" + END);

            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(reset(`${blink}x${reset}${red}y`), "<span>x</span>" + INLINE_RED + "y" + END);
        });

        it("should return empty strings with ColorLevel.None", () => {
            setColorLevel(ColorLevel.None);
            assert.equal(`${red}a${reset}`, "a");
            assert.equal(`${bold}`, "");
            assert.equal(String(_formatter(HTML_THEME, RESET, ColorLevel.None)), "");
            assert.equal(String(_formatter(HTML_THEME, { s: CSIColors.Bold }, ColorLevel.None)), "");
        });
    });

    describe("colors", () => {
        it("should write the 256 and rgb colors as inline styles", () => {
            assert.equal(_formatter(HTML_THEME, ORANGE).format("x"), "<span style=\"color:rgb(255, 135, 0)\">x</span>");
            assert.equal(_formatter(HTML_THEME, BG_ORANGE).format("x"), "<span style=\"background-color:rgb(255, 135, 0)\">x</span>");
            assert.equal(_formatter(HTML_THEME, TRUE_COLOR).format("x"), "<span style=\"color:rgb(1, 2, 3)\">x</span>");
            assert.equal(String(_formatter(HTML_THEME, ORANGE)), "<span style=\"color:rgb(255, 135, 0)\">");

            // Only the colors of the color level
            assert.equal(_formatter(HTML_THEME, ORANGE, ColorLevel.Ansi256).format("x"), "<span style=\"color:rgb(255, 135, 0)\">x</span>");
            assert.equal(_formatter(HTML_THEME, TRUE_COLOR, ColorLevel.Ansi256).format("<x>"), "&lt;x&gt;");
            assert.equal(_formatter(HTML_THEME, ORANGE, ColorLevel.Basic).format("<x>"), "&lt;x&gt;");
        });

        it("should format with any color definition", () => {
            assert.equal(_formatter(HTML_THEME, {}).format("<b>"), "&lt;b&gt;");
            assert.equal(_formatter(HTML_THEME, { c: { b: 1, o: 40 } }).format("x"), "<span class=\"nwchroma-bg-1\">x</span>");
        });

        it("should not write the underline colors, which only apply to the underline in the same style", () => {
            assert.equal(_formatter(HTML_THEME, UL_RED).format("x"), "x");
            assert.equal(_formatter(createHtmlTheme({ inlineStyles: true }), UL_RED).format("x"), "x");

            // A double underline
            assert.equal(_formatter(HTML_THEME, { s: CSIColors.DoubleUnderline }).format("x"),
                "<span class=\"nwchroma-underline nwchroma-double-underline\">x</span>");
            assert.equal(_formatter(createHtmlTheme({ inlineStyles: true }), { s: CSIColors.DoubleUnderline }).format("x"),
                "<span style=\"text-decoration:underline double\">x</span>");
        });

        it("should use the mapped colors", () => {
            setTheme(createHtmlTheme({ inlineStyles: true, mapColor: GREEN_RED }));
            assert.equal(red("x"), "<span style=\"color:rgb(24, 118, 24)\">x</span>");

            // With classes, a mapped color that is not a basic color uses an inline style
            setTheme(createHtmlTheme({ mapColor: GREEN_RED }));
            assert.equal(red(bold("x")), "<span style=\"color:rgb(24, 118, 24)\">" + BOLD + "x" + END + END);
            setTheme(createHtmlTheme({ mapColor: () => ({ type: "basic", index: 2 }) }));
            assert.equal(red("x"), "<span class=\"nwchroma-fg-2\">x</span>");

            // By their role, when each formatter is created (on its first use)
            let isBg: boolean[] = [];
            setTheme(createHtmlTheme({
                mapColor: (color, bg) => {
                    isBg.push(bg);
                    return color;
                }
            }));
            assert.equal(red(bgGreen("x")), RED + "<span class=\"nwchroma-bg-2\">x</span>" + END);
            assert.equal(red(bgGreen("y")), RED + "<span class=\"nwchroma-bg-2\">y</span>" + END);
            assert.deepEqual(isBg, [true, false]);

            // Only whole numbers from 0 to 255
            setTheme(createHtmlTheme({ mapColor: () => ({ type: "rgb", r: "0);background-image:url(https://evil.test/x);x:(" as any, g: 300, b: 1.7 }) }));
            assert.equal(red("x"), "<span style=\"color:rgb(0, 255, 1)\">x</span>");
        });

        it("should not throw, or write a color, when the mapped color is null", () => {
            setTheme(createHtmlTheme({ mapColor: () => null as any }));
            assert.equal(red("x"), "x");
            assert.equal(inverse(red("x")), INVERSE + "x" + END);

            setTheme(createHtmlTheme({ inlineStyles: true, mapColor: () => undefined as any }));
            assert.equal(red(inverse("x")), "x");
        });

        it("should use the palette", () => {
            setTheme(createHtmlTheme({ inlineStyles: true, palette: ["", "var(--red)"] }));
            assert.equal(red(bold("x")), "<span style=\"color:var(--red)\"><span style=\"font-weight:bold\">x</span></span>");
            assert.equal(bgGreen("x"), "<span style=\"background-color:#00cd00\">x</span>");

            // A palette color that is not a safe CSS value uses the default color
            setTheme(createHtmlTheme({ inlineStyles: true, palette: ["", "red;position:fixed"] }));
            assert.equal(red("x"), INLINE_RED + "x" + END);
            setTheme(createHtmlTheme({ inlineStyles: true, palette: ["", "red/*"] }));
            assert.equal(red("x"), INLINE_RED + "x" + END);
            assert.equal(blue(red("x")), INLINE_BLUE + INLINE_RED + "x" + END + END);

            // Or that has a line terminator, so that its tag is kept when it's nested (as for the other palette colors)
            arrForEach(["red\n", "red\r", "red\u2028", "red\u2029", "r\ned"], (color) => {
                setTheme(createHtmlTheme({ inlineStyles: true, palette: ["#000", color] }));
                assert.equal(bold(red("x")), INLINE_BOLD + INLINE_RED + "x" + END + END, escapeAnsi(color));
                assert.equal(red("<span style=\"color:" + color + "\">x"), INLINE_RED + encodeAsHtml("<span style=\"color:" + color + "\">x") + END);
            });

            // A palette color that is safe is written as it is, and is kept when it's nested
            setTheme(createHtmlTheme({ inlineStyles: true, palette: ["", "banana\t"] }));
            assert.equal(bold(red("x")), INLINE_BOLD + "<span style=\"color:banana\t\">x</span>" + END);

            // The palette is only used for the inline styles
            setTheme(createHtmlTheme({ palette: ["", "var(--red)"] }));
            assert.equal(red("x"), RED + "x" + END);
        });

        it("should use the default color for an empty palette entry, so that its tag is kept when it's nested", () => {
            // An entry that is an empty string as a string (e.g. []), as an empty string is a missing entry
            let palette: any[] = [];
            palette[1] = [];
            palette[9] = [];
            setTheme(createHtmlTheme({ inlineStyles: true, palette }));
            assert.equal(red("x"), INLINE_RED + "x" + END);
            assert.equal(bold(red("x")), INLINE_BOLD + INLINE_RED + "x" + END + END);
            assert.equal(bold(brightRed("x")), INLINE_BOLD + "<span style=\"color:#ff0000\">x</span>" + END);
            assert.equal(bold(inverse(red("x"))), INLINE_BOLD + INLINE_INVERSE + INLINE_RED + "x" + END + END + END);

            // And with a palette object
            setTheme(createHtmlTheme({ inlineStyles: true, palette: { colors: palette } }));
            assert.equal(bold(red("x")), INLINE_BOLD + INLINE_RED + "x" + END + END);
        });

        it("should use the colors of a palette object, which are copied", () => {
            let palette = { colors: ["#000000", "#111111"] };
            setTheme(createHtmlTheme({ inlineStyles: true, palette }));
            palette.colors[1] = "#222222";
            assert.equal(red("x"), "<span style=\"color:#111111\">x</span>");
            assert.equal(blue(red("x")), INLINE_BLUE + "<span style=\"color:#111111\">x</span>" + END);
        });

        it("should remove the control characters of the class prefix, and keep its own tags", () => {
            setTheme(createHtmlTheme({ classPrefix: "\x01" }));
            assert.equal(red("x"), "<span class=\"fg-1\">x</span>");
            assert.equal(bold(red("x")), "<span class=\"bold\"><span class=\"fg-1\">x</span></span>");

            setTheme(createHtmlTheme({ classPrefix: "c\x7f-" }));
            assert.equal(red(bold("x")), "<span class=\"c-fg-1\"><span class=\"c-bold\">x</span></span>");

            // The class prefix before its controls are removed is not the theme's own
            assert.equal(reset("<span class=\"c\x7f-bold\">x"), "&lt;span class=&quot;c-bold&quot;&gt;x");

            // The prefix is escaped after the controls are removed, and ansiToHtml with the same options is kept
            setTheme(createHtmlTheme({ classPrefix: "a\x01\"b<" }));
            assert.equal(red("x"), "<span class=\"a&quot;b&lt;fg-1\">x</span>");
            setTheme(createHtmlTheme({ classPrefix: "c\x85-" }));
            assert.equal(bold(ansiToHtml("\x1b[31mx", { classPrefix: "c\x85-" })), "<span class=\"c-bold\"><span class=\"c-fg-1\">x</span></span>");
        });

        it("should remove the whitespace of the class prefix, so that its own tags are kept when they're nested", () => {
            setTheme(createHtmlTheme({ classPrefix: "my prefix-" }));
            assert.equal(red("x"), "<span class=\"myprefix-fg-1\">x</span>");
            assert.equal(bold(red("x")), "<span class=\"myprefix-bold\"><span class=\"myprefix-fg-1\">x</span></span>");
            assert.equal(red(bold("a") + "b"), "<span class=\"myprefix-fg-1\"><span class=\"myprefix-bold\">a</span>b</span>");

            setTheme(createHtmlTheme({ classPrefix: "\tc\r\n\f-" }));
            assert.equal(red(bold("x")), "<span class=\"c-fg-1\"><span class=\"c-bold\">x</span></span>");
        });

        it("should use the theme options, which are copied", () => {
            setTheme(createHtmlTheme({ classPrefix: "c-" }));
            assert.equal(red(bold("x")), "<span class=\"c-fg-1\"><span class=\"c-bold\">x</span></span>");

            setTheme(createHtmlTheme({ classPrefix: "" }));
            assert.equal(red(bold("x")), "<span class=\"fg-1\"><span class=\"bold\">x</span></span>");

            setTheme(createHtmlTheme({ classPrefix: null as any }));
            assert.equal(red("x"), RED + "x" + END);

            setTheme(createHtmlTheme({ classPrefix: "a\"b<" }));
            assert.equal(red(bold("x")), "<span class=\"a&quot;b&lt;fg-1\"><span class=\"a&quot;b&lt;bold\">x</span></span>");

            let options = { inlineStyles: false };
            setTheme(createHtmlTheme(options));
            options.inlineStyles = true;
            assert.equal(red("x"), RED + "x" + END);

            let palette = ["#000000", "#111111"];
            setTheme(createHtmlTheme({ inlineStyles: true, palette }));
            palette[1] = "#222222";
            assert.equal(red("x"), "<span style=\"color:#111111\">x</span>");
        });
    });

    describe("inverse, dim and hidden", () => {
        it("should swap the colors of the classes with the stylesheet", () => {
            setTheme("html");
            assert.equal(inverse(red("x")), INVERSE + RED + "x" + END + END);
            assert.equal(red(inverse("x")), RED + INVERSE + "x" + END + END);
            assert.equal(inverse(bold("x")), INVERSE + BOLD + "x" + END + END);
            assert.equal(bgRed(inverse(bold("x"))), "<span class=\"nwchroma-bg-1\">" + INVERSE + BOLD + "x" + END + END + END);
        });

        it("should keep the inline colors nested in an inverse with classes", () => {
            assert.equal(_formatter(HTML_THEME, { s: CSIColors.Inverse }).format(_formatter(HTML_THEME, ORANGE).format("x")),
                INVERSE + "<span style=\"color:rgb(255, 135, 0)\">x</span>" + END);
        });

        it("should swap the default colors of an inverse with inline styles, and keep the colors nested in it", () => {
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(inverse("x"), INLINE_INVERSE + "x" + END);
            assert.equal(inverse(red("x")), INLINE_INVERSE + INLINE_RED + "x" + END + END);
            assert.equal(red(inverse("x")), INLINE_RED + INLINE_INVERSE + "x" + END + END);
            assert.equal(bgBlue(inverse(red("x"))), "<span style=\"background-color:#0000ee\">" + INLINE_INVERSE + INLINE_RED + "x" + END + END + END);
            assert.equal(inverse(bold("x")), INLINE_INVERSE + INLINE_BOLD + "x" + END + END);
            assert.equal(`${inverse}x${reset}`, INLINE_INVERSE + "x" + END);
        });

        it("should map the default colors by their role before swapping them for inverse", () => {
            // The text colors are red and the backgrounds are green, with the index of the color as the blue
            let mapColor = (color: AnsiColor, isBg: boolean): AnsiColor => ({ type: "rgb", r: isBg ? 0 : 255, g: isBg ? 255 : 0, b: (color as any).index });
            setTheme(createHtmlTheme({ inlineStyles: true, mapColor }));
            assert.equal(inverse("x"), "<span style=\"color:rgb(0, 255, 0);background-color:rgb(255, 0, 7)\">x</span>");
            assert.equal(bgGreen(inverse("x")), "<span style=\"background-color:rgb(0, 255, 2)\">" +
                "<span style=\"color:rgb(0, 255, 0);background-color:rgb(255, 0, 7)\">x</span></span>");
        });

        it("should dim the text with inline styles, and keep the colors nested in it", () => {
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(dim("x"), INLINE_DIM + "x" + END);
            assert.equal(red(dim("x")), INLINE_RED + INLINE_DIM + "x" + END + END);
            assert.equal(dim(red("x")), INLINE_DIM + INLINE_RED + "x" + END + END);
            assert.equal(dim(bold("x")), INLINE_DIM + INLINE_BOLD + "x" + END + END);

            // With classes, the stylesheet dims the classes in it
            setTheme("html");
            assert.equal(dim(red("x")), "<span class=\"nwchroma-dim\">" + RED + "x" + END + END);
        });

        it("should hide the text", () => {
            setTheme("html");
            assert.equal(hidden("x"), HIDDEN + "x" + END);
            assert.equal(hidden(red("x")), HIDDEN + RED + "x" + END + END);
            assert.equal(hidden("a" + reset("b")), HIDDEN + "ab" + END);
            assert.equal(`${hidden}secret${reset} shown`, HIDDEN + "secret" + END + " shown");

            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(hidden("x"), "<span style=\"visibility:hidden\">x</span>");
            assert.equal(hidden(red("x")), "<span style=\"visibility:hidden\">" + INLINE_RED + "x" + END + END);
        });
    });

    describe("ColorLevel.None", () => {
        beforeEach(() => {
            setTheme("html");
        });

        it("should write only the escaped text", () => {
            setColorLevel(ColorLevel.None);
            assert.equal(red("x"), "x");
            assert.equal(red("<img src=x onerror=alert(1)>"), "&lt;img src=x onerror=alert(1)&gt;");
            assert.equal(bold(red("a & <b>")), "a &amp; &lt;b&gt;");
            assert.equal(bold("a" + normal("b")), "ab");
            assert.equal(red(""), "");
        });

        it("should keep and balance the theme's markup in the text", () => {
            let value = red("<x>") + "y";
            setColorLevel(ColorLevel.None);
            assert.equal(bold(value), value);
            assert.equal(bold(value + "</span>"), value + "&lt;/span&gt;");
            assert.equal(bold(BOLD + "x"), BOLD + "x" + END);
            assert.equal(bold("<span class=\"other-bold\">x"), "&lt;span class=&quot;other-bold&quot;&gt;x");
        });

        it("should remove (or show) the escape codes in the text", () => {
            setColorLevel(ColorLevel.None);
            assert.equal(red("\x1b[1ma\x1b[22m <b>"), "a &lt;b&gt;");

            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("\x1b[1ma"), "\\x1b[1ma");
        });

        it("should format the text with the text formatter", () => {
            let formatText = HTML_THEME.formatText as (value: string) => string;
            assert.equal(formatText("<b>"), "&lt;b&gt;");
            assert.equal(formatText(RED + "x"), RED + "x" + END);
            assert.equal(formatText("x" + END), "x&lt;/span&gt;");
            assert.equal(formatText(""), "");
            assert.strictEqual(formatText("undefined"), "undefined");
            assert.strictEqual(formatText(null as any), "");
            assert.strictEqual(formatText(5 as any), "5");

            // And the formatters at ColorLevel.None (which the colors and styles don't use)
            assert.equal(_formatter(HTML_THEME, { s: CSIColors.Bold }, ColorLevel.None).format("<b>"), "&lt;b&gt;");
        });

        it("should format a value that is not a string, with null and undefined as an empty string", () => {
            let formatText = HTML_THEME.formatText as (value: any) => string;
            assert.equal(formatText(null), "");
            assert.equal(formatText(undefined), "");
            assert.equal(formatText(5), "5");
            assert.equal(formatText(false), "false");

            let themes = [HTML_THEME, createHtmlTheme({ inlineStyles: true }), createHtmlTheme({ escapeCodes: "keep" })];
            arrForEach(themes, (theme) => {
                arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                    arrForEach([{ s: CSIColors.Bold }, { s: 31 }, ORANGE, TRUE_COLOR, RESET], (color: IColorDef) => {
                        let formatter = _formatter(theme, color, level);
                        let msg = "Level " + level + " color " + JSON.stringify(color);
                        assert.equal(formatter.format(null as any), formatter.format(""), msg);
                        assert.equal(formatter.format(undefined as any), "", msg);
                        assert.equal(formatter.format(5 as any), formatter.format("5"), msg);
                        assert.equal(formatter.format({ toString: () => "<b>" } as any), formatter.format("<b>"), msg);
                    });
                });
            });

            assert.equal(_formatter(HTML_THEME, { s: 31 }).format(5 as any), RED + "5" + END);
        });
    });

    describe("the theme's own markup in the text", () => {
        beforeEach(() => {
            setTheme("html");
        });

        it("should use the theme's own markup in the text as formatting", () => {
            arrForEach([
                BOLD + "x" + END, "<span>x</span>", "<span class=\"nwchroma-bold nwchroma-fg-4 nwchroma-bg-15\">x</span>",
                "<span class=\"nwchroma-underline nwchroma-double-underline\">x</span>",
                "<span class=\"nwchroma-fg-1\" style=\"color:rgb(1, 2, 3)\">x</span>",
                "<span style=\"background-color:rgb(255, 135, 0);text-decoration-color:rgb(0, 0, 0)\">x</span>",
                "<span style=\"color:rgb(1, 2, 3);color:color-mix(in srgb, rgb(1, 2, 3) 60%, transparent)\">x</span>",
                "<span class=\"nwchroma-dim\" style=\"color:color-mix(in srgb, currentColor 60%, transparent)\">x</span>",
                "a &amp; &lt;b&gt; &quot;c&quot; &#39;d&#39;",

                // Any safe CSS color, as for the palette
                "<span style=\"color:#cd0000\">x</span>", "<span style=\"color:red;background-color:currentColor\">x</span>",
                "<span style=\"color:var(--x);text-decoration-color:hsl(0, 100%, 50%)\">x</span>",
                "<span style=\"background-color:color-mix(in srgb, var(--x) 50%, transparent)\">x</span>"
            ], (value) => {
                assert.equal(red(value), RED + value + END, value);
            });

            setTheme(createHtmlTheme({ inlineStyles: true }));
            arrForEach([
                INLINE_BOLD + "x" + END, "<span>x</span>", "<span style=\"font-weight:bold;font-style:italic;visibility:hidden\">x</span>",
                "<span style=\"border:1px solid;border-radius:50%\">x</span>",
                "<span style=\"text-decoration:underline line-through overline double\">x</span>",
                "<span style=\"color:#cd0000;background-color:#ffffff\">x</span>", INLINE_DIM + "x" + END,
                "<span style=\"color:#cd0000;color:color-mix(in srgb, #cd0000 60%, transparent)\">x</span>"
            ], (value) => {
                assert.equal(red(value), INLINE_RED + value + END, value);
            });

            // The colors of the palette
            setTheme(createHtmlTheme({ inlineStyles: true, palette: ["", "var(--red)"] }));
            assert.equal(blue(red("x")), INLINE_BLUE + "<span style=\"color:var(--red)\">x</span>" + END);
            assert.equal(blue("<span style=\"color:var(--red)\">x"), INLINE_BLUE + "<span style=\"color:var(--red)\">x</span>" + END);

            // The class prefix
            setTheme(createHtmlTheme({ classPrefix: "c-" }));
            assert.equal(red("<span class=\"c-bold\">x"), "<span class=\"c-fg-1\"><span class=\"c-bold\">x</span></span>");
        });

        it("should escape the text that looks like the theme's markup", () => {
            const LOOKALIKES = [
                // Another class or prefix, or other attributes
                "<span class=\"other-bold\">", "<span class=\"nwchroma-evil\">", "<span class=\"nwchroma-fg-16\">", "<span class=\"nwchroma-bg-01\">",
                "<span class=\"nwchroma-\">", "<span class=\"nwchroma-bold\" onclick=\"alert(1)\">", "<span onclick=\"alert(1)\">",
                "<span class=\"nwchroma-bold\" id=\"x\">", "<span id=\"x\" class=\"nwchroma-bold\">",

                // Another syntax
                "<span class=\"nwchroma-bold\" >", "<span  class=\"nwchroma-bold\">", "<span class='nwchroma-bold'>", "<span class=nwchroma-bold>",
                "<SPAN class=\"nwchroma-bold\">", "<span CLASS=\"nwchroma-bold\">", "<span style=\"color:rgb(1, 2, 3)\" class=\"nwchroma-bold\">",
                "<span class=\"\">", "<span style=\"\">", "<span class=\"nwchroma-bold  nwchroma-dim\">", "<span class=\" nwchroma-bold\">",
                "<span class=\"nwchroma-bold \">", "<span class=\"nwchroma-bold\nnwchroma-dim\">", "<span class=\"nwchroma-bold\"\n>",
                "<span/>", "<span class=\"nwchroma-bold\"/>", "<span class=\"nwchroma-bold\"", "<span", "</span >", "</SPAN>", "< span>",

                // A style that the theme doesn't write (with these options), or that is not a safe CSS color
                "<span style=\"font-weight:bold\">", "<span style=\"visibility:hidden\">", "<span style=\"color:rgb(1, 2, 3);\">",
                "<span style=\";color:rgb(1, 2, 3)\">", "<span style=\"color:rgb(1, 2, 3);;color:red\">", "<span style=\"color:\">",
                "<span style=\"color:rgb(1, 2, 3);position:fixed\">", "<span style=\"position:fixed;color:rgb(1, 2, 3)\">",
                "<span style=\"background-image:url(https://evil.test/x)\">", "<span style=\"color:url(https://evil.test/x)\">",
                "<span style=\"background:red\">", "<span style=\"color :red\">", "<span style=\"COLOR:rgb(1, 2, 3)\">",
                "<span style=\"color:rgb(1, 2, 3)/**/\">", "<span style=\"color:red !important\">", "<span style=\"color:expression(alert(1))\">",
                "<span style=\"color:attr(x)\">", "<span style=\"color:env(x)\">", "<span style=\"color:image-set(x)\">",
                "<span style=\"color:rgb(1, 2, 3\">", "<span style=\"color:rgb(1, 2, 3))\">", "<span style=\"color:a\\b\">",
                "<span style=\"color:var(--x) url(x)\">",

                // Other markup
                "<a href=\"https://x.test\">x</a>", "<b>", "<img src=x onerror=alert(1)>", "<script>alert(1)</script>", "<!-- x -->",
                "<![CDATA[x]]>", "<div>", "</div>", "<style>*{}</style>", "<svg onload=alert(1)>", "<textarea>", "<"
            ];

            arrForEach(LOOKALIKES, (value) => {
                assert.equal(red(value + "x"), RED + encodeAsHtml(value + "x") + END, value);
            });

            // The classes with the inline styles, and the styles that the inline styles don't write
            setTheme(createHtmlTheme({ inlineStyles: true }));
            arrForEach([BOLD, RED, "<span class=\"nwchroma-bold\" style=\"font-weight:bold\">", "<span style=\"font-weight:normal\">",
                "<span style=\"border:2px solid\">", "<span style=\"border-radius:0\">", "<span style=\"text-decoration:blink\">",
                "<span style=\"text-decoration:\">", "<span style=\"text-decoration:underline;\">", "<span style=\"visibility:visible\">",
                "<span style=\"font-style:italic;position:fixed\">"
            ], (value) => {
                assert.equal(bold(value + "x"), INLINE_BOLD + encodeAsHtml(value + "x") + END, value);
            });
        });

        it("should balance the theme's tags", () => {
            assert.equal(red("a</span>b"), RED + "a&lt;/span&gt;b" + END);
            assert.equal(red("</span>" + BOLD + "x"), RED + "&lt;/span&gt;" + BOLD + "x" + END + END);
            assert.equal(red(BOLD + "a" + END + END + "b"), RED + BOLD + "a" + END + "&lt;/span&gt;b" + END);
            assert.equal(red(BOLD + BOLD + "x"), RED + BOLD + BOLD + "x" + END + END + END);
            assert.equal(blue(red("x") + "</span>"), BLUE + RED + "x" + END + "&lt;/span&gt;" + END);
            assert.equal(red("<span class=\"evil\">a</span>b"), RED + "&lt;span class=&quot;evil&quot;&gt;a&lt;/span&gt;b" + END);

            // A cut value
            let value = red("<b>");
            assert.equal(bold(value.substring(0, value.length - 1)), BOLD + RED + "&lt;b&gt;&lt;/span" + END + END);
            assert.equal(bold(value.substring(3)), BOLD + "an class=&quot;nwchroma-fg-1&quot;&gt;&lt;b&gt;&lt;/span&gt;" + END);
        });

        it("should keep the entities as text", () => {
            assert.equal(red("&lt;b&gt;"), RED + "&lt;b&gt;" + END);
            assert.equal(red("&lt;span class=&quot;nwchroma-bold&quot;&gt;"), RED + "&lt;span class=&quot;nwchroma-bold&quot;&gt;" + END);
            assert.equal(red("&amp;lt;"), RED + "&amp;lt;" + END);
        });

        it("should keep the entities in a tag that only looks like the theme's own, like in any other tag", () => {
            // A tag with the theme's attributes and values that it doesn't write is escaped like any other tag, so the
            // entities in its attributes are kept (and shown as their characters)
            assert.equal(reset("<span class=\"a&amp;b\">x"), "&lt;span class=&quot;a&amp;b&quot;&gt;x");
            assert.equal(reset("<span class=\"a&amp;b\">x"), reset("<span id=\"a&amp;b\">x").replace("id", "class"));
            assert.equal(red("<span style=\"color:&amp;\">x"), RED + "&lt;span style=&quot;color:&amp;&quot;&gt;x" + END);
            assert.equal(red("<span class=\"nwchroma-bold\" style=\"color:red&lt;\">x"),
                RED + "&lt;span class=&quot;nwchroma-bold&quot; style=&quot;color:red&lt;&quot;&gt;x" + END);
            assert.equal(red("<span class=\"nwchroma-fg-1 &quot;\">x"), RED + "&lt;span class=&quot;nwchroma-fg-1 &quot;&quot;&gt;x" + END);

            // And it's still paired with its closing tag
            assert.equal(reset(`${bold}<span class="a&amp;b">a</span>b${reset}c`), BOLD + "&lt;span class=&quot;a&amp;b&quot;&gt;a&lt;/span&gt;b" + END + "c");
            assert.equal(reset(`${hidden}<span style="color:&amp;">a</span>secret${reset} public`),
                HIDDEN + "&lt;span style=&quot;color:&amp;&quot;&gt;a&lt;/span&gt;secret" + END + " public");

            // With the inline styles
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(reset("<span class=\"nwchroma-bold&amp;\">x"), "&lt;span class=&quot;nwchroma-bold&amp;&quot;&gt;x");
        });

        it("should never nest the output more than 257 spans deep, and escape the deeper own tags with their closing tags", () => {
            // A browser doesn't nest the elements beyond a limit (512 in Chrome), which would move the hidden text out of
            // its span, so the deeper tags are shown as text, a value without a span (e.g. of reset) keeps 257 spans
            assert.equal(reset(strRepeat("<span>", 300) + "x"), strRepeat("<span>", 257) + strRepeat("&lt;span&gt;", 43) + "x" + strRepeat(END, 257));
            assert.equal(reset(strRepeat(BOLD, 300) + "x" + strRepeat(END, 300) + "y"),
                strRepeat(BOLD, 257) + strRepeat(encodeAsHtml(BOLD), 43) + "x" + strRepeat("&lt;/span&gt;", 43) + strRepeat(END, 257) + "y");
            assert.equal(reset(strRepeat("<span>", 512) + hidden("a " + bold("SECRET"))),
                strRepeat("<span>", 257) + encodeAsHtml(strRepeat("<span>", 255) + HIDDEN + "a " + BOLD + "SECRET" + END + END) + strRepeat(END, 257));
            assert.equal(normal(strRepeat(BOLD, 258) + "x"), strRepeat(BOLD, 257) + encodeAsHtml(BOLD) + "x" + strRepeat(END, 257));

            // Up to 256 spans in the value of a color or style, which adds its own span
            let value = strRepeat(BOLD, 256) + "x" + strRepeat(END, 256);
            assert.equal(red(value), RED + value + END);
            assert.equal(red(BOLD + value + END), RED + BOLD + strRepeat(BOLD, 255) + encodeAsHtml(BOLD) + "x" + "&lt;/span&gt;" + strRepeat(END, 256) + END);

            // The spans after the deep spans are kept, as the depth is the nesting (rather than the number of spans)
            assert.equal(reset(value + value + hidden("z")), value + value + HIDDEN + "z" + END);
            assert.equal(reset(strRepeat(BOLD + "x" + END, 1000)), strRepeat(BOLD + "x" + END, 1000));

            // Nested calls, which nest their own span around their value
            let nested = "x";
            for (let lp = 0; lp < 300; lp++) {
                nested = bold(nested);
            }

            assert.equal(nested, strRepeat(BOLD, 257) + strRepeat(encodeAsHtml(BOLD), 43) + "x" + strRepeat("&lt;/span&gt;", 43) + strRepeat(END, 257));

            // With the inline styles, the escape codes kept and ColorLevel.None (without the span of the color or style)
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(bold(strRepeat(INLINE_RED, 257) + "x"),
                INLINE_BOLD + strRepeat(INLINE_RED, 256) + encodeAsHtml(INLINE_RED) + "x" + strRepeat(END, 257));
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(reset(strRepeat("<span>", 258) + "\x1b[1mx"), strRepeat("<span>", 257) + "&lt;span&gt;\\x1b[1mx" + strRepeat(END, 257));
            setTheme(HTML_THEME);
            setColorLevel(ColorLevel.None);
            assert.equal(bold(strRepeat(BOLD, 258) + "x"), strRepeat(BOLD, 257) + encodeAsHtml(BOLD) + "x" + strRepeat(END, 257));
        });

        it("should keep the formatted values after untrusted text when the text is formatted before it's combined", () => {
            let user = strRepeat("<span>", 256);

            // The text uses up the depth of the value that it's added to, so the value after it is shown as text
            assert.equal(red("Error: " + user + hidden("TOKEN")),
                RED + "Error: " + user + encodeAsHtml(HIDDEN) + "TOKEN&lt;/span&gt;" + strRepeat(END, 257));

            // While a formatter closes the spans of the text
            assert.equal(red(reset(user) + hidden("TOKEN")), RED + user + strRepeat(END, 256) + HIDDEN + "TOKEN" + END + END);
            assert.equal(red("Error: " + reset(user) + " " + hidden("TOKEN")),
                RED + "Error: " + user + strRepeat(END, 256) + " " + HIDDEN + "TOKEN" + END + END);
        });

        it("should not change an output that is 257 spans deep when it's formatted again without a span", () => {
            // The output of a color or style is its span and up to 256 spans in its value
            let nested = "x";
            for (let lp = 0; lp < 300; lp++) {
                nested = (lp % 2 ? hidden : bold)(nested);
            }

            let deep = red(strRepeat(BOLD, 256) + "y" + strRepeat(END, 256));
            assert.equal(deep, RED + strRepeat(BOLD, 256) + "y" + strRepeat(END, 257));
            arrForEach([nested, deep, reset(strRepeat("<span>", 300) + "z")], (out) => {
                assert.equal(reset(out), out);
                assert.equal(normal(out), out);
                assert.equal(reset(reset(out)), out);
            });

            // While a color or style around it escapes its deepest own span
            assert.equal(blue(deep), BLUE + RED + strRepeat(BOLD, 255) + encodeAsHtml(BOLD) + "y" + "&lt;/span&gt;" + strRepeat(END, 256) + END);

            // And with ColorLevel.None, where the colors and styles only escape and balance their value
            setColorLevel(ColorLevel.None);
            assert.equal(red(deep), deep);
            assert.equal(reset(deep), deep);
        });

        it("should escape the markup of another theme, or other options", () => {
            let value = red("x");
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(blue(value), INLINE_BLUE + encodeAsHtml(value) + END);

            setTheme(createHtmlTheme({ classPrefix: "c-" }));
            assert.equal(blue(value), "<span class=\"c-fg-4\">" + encodeAsHtml(value) + END);
        });

        it("should escape the closing tag of a tag that is escaped, rather than closing one of the theme's spans", () => {
            setTheme(createHtmlTheme({ inlineStyles: true }));
            let ib = bold("x");
            let ibr = bold(red("x"));
            setTheme(HTML_THEME);
            assert.equal(reset(`${red}A${ib}B${reset}`), RED + "A" + encodeAsHtml(ib) + "B" + END);

            // A closing tag closes the last tag that is open, the inline red (a safe color) is kept in the escaped bold
            assert.equal(blue(ibr), BLUE + encodeAsHtml(INLINE_BOLD) + INLINE_RED + "x" + END + encodeAsHtml(END) + END);
            assert.equal(red("<span class=\"evil\">a" + BOLD + "b" + END + "c" + END + "d" + END + "e"),
                RED + "&lt;span class=&quot;evil&quot;&gt;a" + BOLD + "b" + END + "c&lt;/span&gt;d&lt;/span&gt;e" + END);
            assert.equal(red(BOLD + "a<span class=\"evil\">b" + END + "c" + END + "d"),
                RED + BOLD + "a&lt;span class=&quot;evil&quot;&gt;b&lt;/span&gt;c" + END + "d" + END);

            // A tag that is escaped and not closed
            assert.equal(reset(`${bold}a<span class="evil">b${reset}c`), BOLD + "a&lt;span class=&quot;evil&quot;&gt;b&lt;/span&gt;c" + END);

            // And with ColorLevel.None
            setColorLevel(ColorLevel.None);
            assert.equal(reset(RED + "A" + ib + "B" + END), RED + "A" + encodeAsHtml(ib) + "B" + END);
        });

        it("should pair any other span tag with its closing tag like a browser, so it never closes one of the theme's spans", () => {
            // Any other opening span tag (in any case, followed by a space, "/" or ">") is escaped, and its closing tag too
            assert.equal(reset(`${bold}<span id="x">a</span>b${reset}`), BOLD + "&lt;span id=&quot;x&quot;&gt;a&lt;/span&gt;b" + END);
            assert.equal(reset(`${hidden}<span title="t">a</span>secret${reset}`), HIDDEN + "&lt;span title=&quot;t&quot;&gt;a&lt;/span&gt;secret" + END);
            arrForEach([
                "<span id=\"x\">", "<span title='t'>", "<span class='nwchroma-bold'>", "<span class=\"nwchroma-bold\" id=\"x\">", "<SPAN>",
                "<Span class=\"nwchroma-bold\">", "<span\tclass=\"nwchroma-bold\">", "<span\nid=x>", "<span\r\n>", "<span\f>", "<span/>",
                "<span >", "<span  class=\"nwchroma-bold\">", "<span class=\"nwchroma-bold\"", "<span "
            ], (tag) => {
                assert.equal(reset(`${bold}${tag}a</span>b${reset}`), BOLD + encodeAsHtml(tag + "a</span>b") + END, escapeAnsi(tag));
                assert.equal(red(tag + "a" + bold("b") + "</span>c"), RED + encodeAsHtml(tag + "a") + BOLD + "b" + END + "&lt;/span&gt;c" + END, escapeAnsi(tag));
            });

            // A tag that a browser doesn't read as a span tag is only text, and the tags are paired as they're shown, so
            // after a control in the tag is removed (or shown)
            assert.equal(reset(`${bold}<spanx>a</span>b${reset}`), BOLD + "&lt;spanx&gt;a" + END + "b&lt;/span&gt;");
            assert.equal(reset(`${bold}<span\x0b>a</span>b${reset}c`), BOLD + "&lt;span&gt;a&lt;/span&gt;b" + END + "c");
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(reset(`${bold}<span\x0b>a</span>b${reset}`), BOLD + "&lt;span\\x0b&gt;a" + END + "b&lt;/span&gt;");
            setTheme(HTML_THEME);

            // Any other closing span tag is escaped, and only closes a tag that is escaped, so it never closes one of the
            // theme's spans, and the theme's closing tag after it closes the theme's span
            arrForEach(["</SPAN>", "</Span>", "</span >", "</span\n>", "</span\t>", "</span/>", "</span x>", "</span "], (tag) => {
                assert.equal(reset(`${bold}a${tag}b${reset}c`), BOLD + encodeAsHtml("a" + tag + "b") + END + "c", escapeAnsi(tag));
                assert.equal(reset(`${hidden}<span class="evil">a${tag}secret${reset}`), HIDDEN + encodeAsHtml("<span class=\"evil\">a" + tag + "secret") + END, escapeAnsi(tag));
                assert.equal(reset(`${bold}<SPAN>a${tag}b${reset}c`), BOLD + encodeAsHtml("<SPAN>a" + tag + "b") + END + "c", escapeAnsi(tag));
                assert.equal(red(tag + "x"), RED + encodeAsHtml(tag + "x") + END, escapeAnsi(tag));
            });

            // The tags that are escaped are nested, and a tag that is escaped and not closed is closed by the theme's
            // closing tag (like a browser)
            assert.equal(red("<SPAN>a<span id=\"x\">b" + bold("c") + "</SPAN>d</span>e</span>f"),
                RED + "&lt;SPAN&gt;a&lt;span id=&quot;x&quot;&gt;b" + BOLD + "c" + END + "&lt;/SPAN&gt;d&lt;/span&gt;e&lt;/span&gt;f" + END);
            assert.equal(reset(`${bold}<SPAN>a${reset}b`), BOLD + "&lt;SPAN&gt;a&lt;/span&gt;b" + END);

            // The value isn't parsed as HTML, so the theme's markup in an attribute of a tag that is escaped is used
            assert.equal(reset(`${bold}<span title="&amp;">a</span>b${reset}`), BOLD + "&lt;span title=&quot;&amp;&quot;&gt;a&lt;/span&gt;b" + END);

            // With the inline styles and ColorLevel.None
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(reset(`${hidden}<span title="t">a</span>secret${reset}`),
                "<span style=\"visibility:hidden\">&lt;span title=&quot;t&quot;&gt;a&lt;/span&gt;secret</span>");
            setTheme(HTML_THEME);
            setColorLevel(ColorLevel.None);
            assert.equal(reset(HIDDEN + "<span title=\"t\">a</span>secret" + END), HIDDEN + "&lt;span title=&quot;t&quot;&gt;a&lt;/span&gt;secret" + END);
            assert.equal(reset(HIDDEN + "a</SPAN>secret" + END), HIDDEN + "a&lt;/SPAN&gt;secret" + END);
        });

        it("should keep the spans of ansiToHtml with the same options, but not its links", () => {
            assert.equal(bold(ansiToHtml("\x1b[31mx\x1b[1;4my")), BOLD + RED + "x" + END + "<span class=\"nwchroma-bold nwchroma-underline nwchroma-fg-1\">y" + END + END);
            assert.equal(bold(ansiToHtml("\x1b[38;5;208;2mx")), BOLD + ansiToHtml("\x1b[38;5;208;2mx") + END);
            assert.equal(bold(ansiToHtml("\x1b]8;;https://x.test\x07d\x1b]8;;\x07")),
                BOLD + "&lt;a href=&quot;https://x.test&quot; rel=&quot;noopener noreferrer&quot;&gt;d&lt;/a&gt;" + END);

            setTheme(createHtmlTheme({ inlineStyles: true }));
            let html = ansiToHtml("\x1b[1;3;4;9;53;8;51;52;31;42mx\x1b[0;2;7;38;5;208mx\x1b[0;58;5;1;4mx", { inlineStyles: true });
            assert.equal(bold(html), INLINE_BOLD + html + END);
        });
    });

    describe("escape codes in the text", () => {
        // The values with escape codes (some of them incomplete or malformed)
        const VALUES = [
            "a \x1b[1mb\x1b[22m c", "\x9b4mx", "\x1b]8;;https://x.test\x07d\x1b]8;;\x07", "a\x90payload\x9cb", "a\x98p\x9cb",
            "a\x9ep\x9cb", "a\x9fp\x9cb", "Title\x1b]0;never ended", "a\x1b[31\x7fm", "\x1b[\x9c31m", "\x1b(\x1b[0m0", "a\x1b",
            "a\x85b\x8eAc", "\x1bc", "\x1b[38;5;208mx", "a\x1b]8;;https://x.test/<b>\x1b\\d", "<sp\x1b[1man>", "&am\x9bp;"
        ];

        it("should remove the escape codes in the text by default", () => {
            setTheme("html");
            assert.equal(red("a \x1b[1mb\x1b[22m c"), RED + "a b c" + END);
            assert.equal(red("\x9b4mx"), RED + "x" + END);
            assert.equal(red("\x1b[1m<b>"), RED + "&lt;b&gt;" + END);
            assert.equal(reset("\x1b[31mx\x1b[0m"), "x");

            // The links are not converted
            assert.equal(red("\x1b]8;;https://x.test\x07d\x1b]8;;\x07 e"), RED + "d e" + END);

            // The 8-bit strings
            assert.equal(red("a\x90payload\x9cb"), RED + "ab" + END);
            assert.equal(red("a\x98payload\x9cb"), RED + "ab" + END);
            assert.equal(red("a\x9epayload\x9cb"), RED + "ab" + END);
            assert.equal(red("a\x9fpayload\x9cb"), RED + "ab" + END);

            // The introducer of a string that is not ended is removed, and so is any ESC or C1 control that is left
            assert.equal(red("Title\x1b]0;never ended"), RED + "Title0;never ended" + END);
            assert.equal(reset("\x1b[\x9c31m"), "[31m");

            setTheme(createHtmlTheme({ escapeCodes: "strip" }));
            assert.equal(red("a \x1b[1mb"), RED + "a b" + END);
            setTheme(createHtmlTheme({ escapeCodes: "x" as any }));
            assert.equal(red("a \x1b[1mb"), RED + "a b" + END);
        });

        it("should remove the whole introducer of a string that is not ended, like the plain theme", () => {
            setTheme("html");
            arrForEach(["\x1b]", "\x1bP", "\x1bX", "\x1b^", "\x1b_", "\x9d", "\x90", "\x98", "\x9e", "\x9f"], (intro) => {
                assert.equal(red("a" + intro + "0;t"), RED + "a0;t" + END, JSON.stringify(intro));
            });

            // The plain theme example
            assert.equal(reset("a\x1b]0;title"), "a0;title");

            // The characters of the introducer are only removed with its ESC, and the ESC of any other sequence
            // that is not complete is the only character that's removed
            assert.equal(red("a]P^_b"), RED + "a]P^_b" + END);
            assert.equal(reset("\x1b[\x9c31m"), "[31m");
            assert.equal(reset("a\x1b(\x1b[0mb"), "a(b");

            // Each text between the theme's own markup on its own
            assert.equal(reset("\x1b]" + bold("]x")), BOLD + "]x" + END);

            // And with the inline styles and ColorLevel.None
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(red("a\x1bXt"), INLINE_RED + "at" + END);
            setTheme("html");
            setColorLevel(ColorLevel.None);
            assert.equal(red("a\x1b]0;t"), "a0;t");
            setColorLevel();

            // While the escape codes that are kept are shown as text, with their introducer
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("a\x1b]0;t"), RED + "a\\x1b]0;t" + END);
            assert.equal(red("a\x1bPt"), RED + "a\\x1bPt" + END);
            assert.equal(red("a\x9d0;t"), RED + "a\\x9d0;t" + END);
        });

        it("should remove the escape codes of a value formatted with the ANSI theme", () => {
            setColorLevel(ColorLevel.Basic);
            let value = red("a" + bold("<b>"));
            setTheme("html");
            setColorLevel();
            assert.equal(blue(value), BLUE + "a&lt;b&gt;" + END);
        });

        it("should show the escape codes in the text when they're kept", () => {
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("a \x1b[1mb\x1b[22m c"), RED + "a \\x1b[1mb\\x1b[22m c" + END);
            assert.equal(red("\x9b4mx"), RED + "\\x9b4mx" + END);
            assert.equal(reset("Title\x1b]0;never ended"), "Title\\x1b]0;never ended");

            // Like escapeAnsi, with the text escaped
            assert.equal(red("a\x1b]8;;https://x.test/<b>\x07d"), RED + "a\\x1b]8;;https://x.test/&lt;b&gt;\\x07d" + END);
            assert.equal(bold("\x1b]8;;https://x.test\x07d\x1b]8;;\x07"), BOLD + escapeAnsi("\x1b]8;;https://x.test\x07d\x1b]8;;\x07") + END);

            // With the theme's markup
            assert.equal(bold(red("\x1b[1mx")), BOLD + RED + "\\x1b[1mx" + END + END);
        });

        it("should remove the escape codes of each text between the theme's markup on its own", () => {
            setTheme("html");

            // A sequence that is not complete doesn't remove the start of the markup after it (ESC < is a complete
            // sequence, and so is CSI <s or CSI </s), and the text after the markup is kept
            assert.equal(reset("name: x\x1b[" + hidden("secret") + " end"), "name: x" + HIDDEN + "secret" + END + " end");
            assert.equal(reset(`${hidden}x\x1b[${reset} must be visible`), HIDDEN + "x" + END + " must be visible");
            assert.equal(reset("x\x9b" + hidden("secret") + " end"), "x" + HIDDEN + "secret" + END + " end");
            assert.equal(reset(`${hidden}x\x9b${reset} must be visible`), HIDDEN + "x" + END + " must be visible");
            assert.equal(reset("x\x1b" + hidden("secret") + " end"), "x" + HIDDEN + "secret" + END + " end");
            assert.equal(reset(`${hidden}x\x1b${reset} must be visible`), HIDDEN + "x" + END + " must be visible");
            assert.equal(reset("a\x1b[31" + bold("b") + "c"), "a" + BOLD + "b" + END + "c");

            // Or an entity
            assert.equal(reset("x\x1b" + reset("<b>")), "x&lt;b&gt;");
            assert.equal(reset("x\x9b" + reset("&")), "x&amp;");

            // A string that is not ended keeps its text (without its introducer), and the text of a nested call doesn't
            // end it (its BEL is not in a sequence, so it's removed)
            assert.equal(reset("\x1b]0;" + bold("b\x07") + " tail"), "0;" + BOLD + "b" + END + " tail");
            assert.equal(reset("a\x1b]0;" + bold("b") + "c\x1b\\d"), "a0;" + BOLD + "b" + END + "cd");
            assert.equal(reset("a\x1b]8;;https://x.test" + hidden("b") + "c"), "a8;;https://x.test" + HIDDEN + "b" + END + "c");

            // A complete sequence in a text is still removed
            assert.equal(reset("a\x1b[1m" + bold("b\x1b[22m") + "\x1b]0;t\x07c"), "a" + BOLD + "b" + END + "c");

            // With the inline styles
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(reset("x\x1b[" + hidden("secret") + " end"), "x<span style=\"visibility:hidden\">secret</span> end");
            assert.equal(reset(`${hidden}x\x1b${reset} must be visible`), "<span style=\"visibility:hidden\">x</span> must be visible");

            // With ColorLevel.None (and the text formatter)
            setTheme("html");
            setColorLevel(ColorLevel.None);
            assert.equal(reset("name: x\x1b[" + HIDDEN + "secret" + END + " end"), "name: x" + HIDDEN + "secret" + END + " end");
            assert.equal(reset(HIDDEN + "x\x1b[" + END + " must be visible"), HIDDEN + "x" + END + " must be visible");
            let formatText = HTML_THEME.formatText as (value: string) => string;
            assert.equal(formatText("x\x1b" + BOLD + "b" + END + " end"), "x" + BOLD + "b" + END + " end");

            // And when the escape codes are kept, as the same text is shown
            setColorLevel();
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(reset("name: x\x1b[" + hidden("secret") + " end"), "name: x\\x1b[" + HIDDEN + "secret" + END + " end");
            assert.equal(reset(`${hidden}x\x1b${reset} must be visible`), HIDDEN + "x\\x1b" + END + " must be visible");
            assert.equal(reset("\x1b]0;" + bold("b\x1b\\") + " tail"), "\\x1b]0;" + BOLD + "b\\x1b\\" + END + " tail");
        });

        it("should only pair the other span tags that are left in the text after its escape codes are removed", () => {
            setTheme("html");

            // A tag that is removed with an escape sequence doesn't keep the tag that it's in open, or close it
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>\x07secret${reset} public`), HIDDEN + "secret" + END + " public");
            assert.equal(reset(`${red}\x1b[<span \x07err${reset} ok`), RED + "pan err" + END + " ok");
            assert.equal(reset(`${red}\x1bP<span/>\x1b\\err${reset} ok`), RED + "err" + END + " ok");
            assert.equal(reset(`${hidden}\x9d0;<SPAN>\x9csecret${reset} public`), HIDDEN + "secret" + END + " public");
            assert.equal(reset(`${bold}<span id=x>a\x1b]0;</span >\x07b</span>c${reset}d`), BOLD + "&lt;span id=x&gt;ab&lt;/span&gt;c" + END + "d");

            // While the theme's own markup is found first, so a sequence never removes it (and here the tag that is shown
            // is paired with it)
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>${reset}\x07 public`), HIDDEN + "0;&lt;span id=x&gt;&lt;/span&gt; public" + END);
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>${bold}\x07b${reset}${reset}c`), HIDDEN + "0;&lt;span id=x&gt;" + BOLD + "b" + END + "&lt;/span&gt;c" + END);

            // A tag that is left after a sequence (or a control) is removed from it is paired
            assert.equal(reset(`${bold}<span\x1b[31m id=x>a</span>b${reset}c`), BOLD + "&lt;span id=x&gt;a&lt;/span&gt;b" + END + "c");
            assert.equal(reset(`${bold}<span\x00>a</span>b${reset}c`), BOLD + "&lt;span&gt;a&lt;/span&gt;b" + END + "c");

            // With the inline styles and ColorLevel.None
            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>\x07secret${reset} public`), "<span style=\"visibility:hidden\">secret</span> public");
            setTheme("html");
            setColorLevel(ColorLevel.None);
            assert.equal(reset(HIDDEN + "\x1b]0;<span id=x>\x07secret" + END + " public"), HIDDEN + "secret" + END + " public");

            // When the escape codes are kept, the tags are shown, so they're paired
            setColorLevel();
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>\x07secret${reset} public`), HIDDEN + "\\x1b]0;&lt;span id=x&gt;\\x07secret&lt;/span&gt; public" + END);
            assert.equal(reset(`${red}\x1b[<span \x07err${reset} ok`), RED + "\\x1b[&lt;span \\x07err&lt;/span&gt; ok" + END);
        });

        it("should remove (or show) the other control characters, other than tab, LF, FF and CR", () => {
            setTheme("html");

            // A BEL, CAN or SUB that is not in a sequence, e.g. the BEL that ends a string that is cut by the theme's markup
            assert.equal(reset("\x1b]0;" + bold("b") + "\x07tail"), "0;" + BOLD + "b" + END + "tail");
            assert.equal(red("a\x07b\x18c\x1ad"), RED + "abcd" + END);

            // And NUL, DEL and the other C0 controls, without an ESC or C1 control in the value
            assert.equal(red("a\x00b\x7fc\x01\x08\x0b\x0e\x1fd"), RED + "abcd" + END);
            assert.equal(reset("a\x07" + bold("b\x00") + "c\x7f"), "a" + BOLD + "b" + END + "c");

            // The ASCII whitespace is kept
            assert.equal(red("a\tb\nc\fd\re\r\n"), RED + "a\tb\nc\fd\re\r\n" + END);
            assert.equal(red("\x1b[1ma\tb\nc\fd\re"), RED + "a\tb\nc\fd\re" + END);

            // Or shown as text when the escape codes are kept, like escapeAnsi shows them
            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(reset("\x1b]0;" + bold("b") + "\x07tail"), "\\x1b]0;" + BOLD + "b" + END + "\\x07tail");
            assert.equal(red("a\x07b\x18c\x1ad\x00e\x7ff\x01\x1fg"), RED + "a\\x07b\\x18c\\x1ad\\x00e\\x7ff\\x01\\x1fg" + END);
            assert.equal(red("\x1b]0;a\x00b\x07c\x07"), RED + escapeAnsi("\x1b]0;a\x00b\x07") + "c\\x07" + END);
            assert.equal(red("a\tb\nc\fd\re"), RED + "a\tb\nc\fd\re" + END);

            // And with ColorLevel.None
            setColorLevel(ColorLevel.None);
            assert.equal(red("a\x07b"), "a\\x07b");
            setTheme("html");
            assert.equal(red("a\x07b"), "ab");
        });

        it("should never write a control character other than tab, LF, FF and CR", () => {
            // eslint-disable-next-line no-control-regex
            const CONTROL = /[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/;
            let values = VALUES.concat(["a\x07b", "a\x18\x1a\x00\x7f\x01\x0bb", "\x1b]0;" + BOLD + "b" + END + "\x07c", "\x1b]0;a\x00b\x07"]);
            let themes = [HTML_THEME, createHtmlTheme({ escapeCodes: "keep" }), createHtmlTheme({ inlineStyles: true })];
            for (let lp = 0; lp < themes.length; lp++) {
                setTheme(themes[lp]);
                for (let idx = 0; idx < values.length; idx++) {
                    let html = red(values[idx]) + reset(values[idx]) + bold(`${blue}${values[idx]}`) + bold(red(values[idx]) + values[idx]);
                    assert.isFalse(CONTROL.test(html), "Theme " + lp + " value " + idx + ": " + escapeAnsi(html));
                }
            }
        });

        it("should only check the texts that have a control for the escape codes", () => {
            arrForEach([HTML_THEME, createHtmlTheme({ escapeCodes: "keep" })], (theme) => {
                setTheme(theme);
                let isKeep = theme !== HTML_THEME;
                let value = bold("b");
                let many = strRepeat(value, 1000);

                // A value with many texts and a control in the first and last text, only those texts are checked (as
                // many times as for a value with only those texts)
                let html = "";
                let count = _countAnsiChecks(() => {
                    html = reset("\x1b" + many + "\x07");
                });

                assert.equal(count, _countAnsiChecks(() => reset("\x1b" + value + "\x07")));
                assert.equal(html, isKeep ? "\\x1b" + many + "\\x07" : many);
                assert.equal(_countAnsiChecks(() => reset(many)), 0);
            });
        });
    });

    describe("long values and deep nesting", function () {
        // Each value may take up to MAX_TIME, so the tests (with more than one value) have more time than the default
        this.timeout(MAX_TIME * 3);

        beforeEach(() => {
            setTheme("html");
        });

        it("should format deeply nested calls", () => {
            let count = 1000;
            let value = _timed(() => {
                let result = "<x>";
                for (let lp = 0; lp < count; lp++) {
                    result = (lp % 2 ? red : blue)(result);
                }

                return result;
            });

            // The spans are nested up to 257 deep (the span of the call, and 256 spans in its value), so the tags of the
            // inner calls are escaped (and the outer 257 are kept), and the escaped tags are not escaped again
            assert.equal(value, strRepeat(RED + BLUE, 128) + RED + strRepeat(encodeAsHtml(BLUE + RED), (count - 257 - 1) / 2) + encodeAsHtml(BLUE) +
                "&lt;x&gt;" + strRepeat("&lt;/span&gt;", count - 257) + strRepeat(END, 257));

            value = _timed(() => {
                let result = "x";
                for (let lp = 0; lp < count; lp++) {
                    result = bold(result + "&");
                }

                return result;
            });

            assert.equal(value, strRepeat(BOLD, 257) + strRepeat(encodeAsHtml(BOLD), count - 257) + "x" + strRepeat("&amp;&lt;/span&gt;", count - 257) +
                strRepeat("&amp;" + END, 257));
        });

        it("should format a deeply nested value in linear time", () => {
            let count = 100000;
            let nested = strRepeat(BOLD, count) + "<x>" + strRepeat(END, count);
            assert.equal(_timed(() => red(nested)), RED + strRepeat(BOLD, 256) + strRepeat(encodeAsHtml(BOLD), count - 256) + "&lt;x&gt;" +
                strRepeat("&lt;/span&gt;", count - 256) + strRepeat(END, 257));

            // The spans that are not closed
            assert.equal(_timed(() => red(strRepeat(BOLD, count) + "x")), RED + strRepeat(BOLD, 256) + strRepeat(encodeAsHtml(BOLD), count - 256) + "x" + strRepeat(END, 257));

            // And the closing tags that don't close a span
            assert.equal(_timed(() => red(strRepeat(END, count) + "x")), RED + strRepeat("&lt;/span&gt;", count) + "x" + END);

            // And the tags that are escaped
            let tag = "<span class=\"nwchroma-bold\" id=\"x\">";
            assert.equal(_timed(() => red(strRepeat(tag, count))), RED + strRepeat(encodeAsHtml(tag), count) + END);
        });

        it("should format a long value in linear time", () => {
            let count = 100000;
            let text = "a < b & \"c\" 'd' > e ";
            assert.equal(_timed(() => red(strRepeat(text, count))), RED + strRepeat(encodeAsHtml(text), count) + END);

            // With the attributes of a tag that are not ended
            assert.equal(_timed(() => red(strRepeat("<span class=\"", count))), RED + strRepeat("&lt;span class=&quot;", count) + END);
            assert.equal(_timed(() => red(strRepeat("<span style=\"color:rgb(1, 2, 3)", count) + ">")),
                RED + strRepeat("&lt;span style=&quot;color:rgb(1, 2, 3)", count) + "&gt;" + END);

            // And a long tag, which is validated once
            let classes = strRepeat("nwchroma-bold ", count) + "nwchroma-dim";
            assert.equal(_timed(() => red("<span class=\"" + classes + "\">x")), RED + "<span class=\"" + classes + "\">x" + END + END);
            assert.equal(_timed(() => red("<span class=\"" + classes + " \">x")), RED + encodeAsHtml("<span class=\"" + classes + " \">x") + END);

            // And the escape codes
            assert.equal(_timed(() => red(strRepeat("\x1b[1m<b>\x9b", count))), RED + strRepeat("&lt;b&gt;", count) + END);
        });

        it("should format many colors used as strings", () => {
            let count = 10000;
            let value = strRepeat(`${red}x${blue}y${reset}`, count);

            // Each reset only closes the blue, so the reds are nested, up to 256 deep
            assert.equal(_timed(() => bold(value)), BOLD + strRepeat(RED + "x" + BLUE + "y" + END, 255) + RED + "x" + encodeAsHtml(BLUE + "y" + END) +
                strRepeat(encodeAsHtml(RED + "x" + BLUE + "y" + END), count - 256) + strRepeat(END, 256) + END);

            value = strRepeat(`${red}x${reset}`, count);
            assert.equal(_timed(() => bold(value)), BOLD + value + END);
        });
    });

    describe("documented examples", () => {
        it("should match the TSDoc examples", () => {
            assert.isTrue(setTheme(createHtmlTheme({ inlineStyles: true })));
            assert.equal(red("Error: " + bold("<file>")), "<span style=\"color:#cd0000\">Error: <span style=\"font-weight:bold\">&lt;file&gt;</span></span>");
            assert.equal(`${red}Error${reset} done`, "<span style=\"color:#cd0000\">Error</span> done");
            assert.equal(reset(`${red}<b>`), "<span style=\"color:#cd0000\">&lt;b&gt;</span>");

            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("\u001b[1mx"), "<span class=\"nwchroma-fg-1\">\\x1b[1mx</span>");

            assert.isTrue(setTheme(HTML_THEME));
            assert.equal(red("Error"), RED + "Error" + END);
            assert.equal(red("a < " + blue("b")), RED + "a &lt; " + BLUE + "b" + END + END);
        });

        it("should match the README examples", () => {
            setTheme("html");
            assert.equal(red("Error"), RED + "Error" + END);
            assert.equal(red("a < " + blue("b")), RED + "a &lt; " + BLUE + "b" + END + END);
            assert.equal(`${red}Error${reset} done`, RED + "Error" + END + " done");
            assert.equal(reset(`${red}${bold}<b>${reset}`), RED + BOLD + "&lt;b&gt;" + END + END);

            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(red(bold("Error")), INLINE_RED + INLINE_BOLD + "Error" + END + END);
        });

        it("should match the Themes.md examples", () => {
            setTheme("html");
            assert.equal(bold(red("Error")), BOLD + RED + "Error" + END + END);
            assert.equal(red("a < " + bold("b")), RED + "a &lt; " + BOLD + "b" + END + END);
            assert.equal(red("<b> &amp; " + bold("x")), RED + "&lt;b&gt; &amp; " + BOLD + "x" + END + END);
            assert.equal(red("</span><span class=\"nwchroma-bold\">b"), RED + "&lt;/span&gt;" + BOLD + "b" + END + END);
            assert.equal(reset(`${bold}<span id="x">a</span>b${reset}`), "<span class=\"nwchroma-bold\">&lt;span id=&quot;x&quot;&gt;a&lt;/span&gt;b</span>");
            assert.equal(reset("\x1b]8;;https://x.test/?a=1&amp;b=2\x1b\\link\x1b]8;;\x1b\\ end"), "8;;https://x.test/?a=1&amp;b=2link end");
            assert.equal(reset("<span class=\"a&amp;b\">x"), "&lt;span class=&quot;a&amp;b&quot;&gt;x");
            assert.equal(reset("<span id=\"a&amp;b\">x"), "&lt;span id=&quot;a&amp;b&quot;&gt;x");
            assert.equal(reset(`${hidden}\x1b]0;<span id=x>\x07secret${reset} public`), "<span class=\"nwchroma-hidden\">secret</span> public");
            assert.equal(reset(strRepeat("<span>", 300) + "x"), strRepeat("<span>", 257) + strRepeat("&lt;span&gt;", 43) + "x" + strRepeat("</span>", 257));
            assert.equal(bold("a" + normal("b") + "c"), BOLD + "abc" + END);
            assert.equal(bold(bold("x")), BOLD + BOLD + "x" + END + END);

            // String Usage
            assert.equal(`${red}Error${reset} done`, RED + "Error" + END + " done");
            assert.equal(`${bold}Bold${normal} text`, BOLD + "Bold" + END + " text");
            assert.equal(`${red}a${blue}b${reset}`, RED + "a" + BLUE + "b" + END);
            assert.equal(reset(`${red}a${blue}<b>${reset}`), RED + "a" + BLUE + "&lt;b&gt;" + END + END);
            assert.equal(reset(`${red}never ended`), RED + "never ended" + END);
            assert.equal(reset(`done${reset}`), "done&lt;/span&gt;");

            setTheme(createHtmlTheme({ inlineStyles: true }));
            assert.equal(red(bold("Error")), INLINE_RED + INLINE_BOLD + "Error" + END + END);
            assert.equal(inverse(red("x")), INLINE_INVERSE + INLINE_RED + "x" + END + END);
            assert.equal(red(inverse("x")), INLINE_RED + INLINE_INVERSE + "x" + END + END);

            setTheme(createHtmlTheme({ escapeCodes: "keep" }));
            assert.equal(red("\x1b[1mError"), RED + "\\x1b[1mError" + END);

            setColorLevel(ColorLevel.None);
            assert.equal(red("<b>"), "&lt;b&gt;");
        });
    });
});
