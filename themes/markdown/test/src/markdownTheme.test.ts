/*
 * @nevware21/chromacon-markdown
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, arrMap, getGlobal, getInst, isString, objDefine, objForEachKey, strRepeat, utcNow } from "@nevware21/ts-utils";
import {
    red, blue, green, black, bgGreen, bgRed, bgBlue, bgWhite, bold, dim, italic, underline, strikethrough, inverse, hidden, blink, overlined, normal,
    reset, setTheme, getTheme, registerTheme, requestTheme, ANSI_THEME, setColorLevel, getColorLevel, setColorDetector,
    ColorLevel, CSIColors, ChromaStyle, ChromaColor, IColorDef
} from "@nevware21/chromacon";
import {
    createMarkdownTheme, escapeMarkdown, getMarkdownHost, MARKDOWN_THEME, MarkdownHost, setMarkdownHost, toMarkdownCell
} from "../../src/index";
import { _readLevel, _readValue } from "../../src/markdownTheme";

const HOSTS: MarkdownHost[] = ["github", "gitlab", "azure-devops", "bitbucket", "generic", "commonmark"];

// The invisible markers around the output of each color and style
const START = "\u2063";
const END = "\u2064";

// Returns the Markdown between the markers, as the colors and styles return it
function _m(markdown: string): string {
    return START + markdown + END;
}

// Returns the number of the markers in the value
function _countMarkers(value: string): number {
    return value.replace(/[^\u2063\u2064]/g, "").length;
}

// Returns the markdown-it renderer, with the tildes next to a * or _ ignored when it's checked whether it opens or closes
// the emphasis, as cmark-gfm (and comrak) do, e.g. the a and b are next to the ** in a~~**b
function _skipTildes(renderer: any): any {
    let base = renderer.inline.State;

    function State(this: any) {
        base.apply(this, arguments);
    }

    State.prototype = Object.create(base.prototype);
    State.prototype.scanDelims = function (start: number, canSplitWord: boolean) {
        let state = this;
        let chr = this.src.charAt(start);
        if (chr !== "~") {
            let end = start;
            while (end < this.posMax && this.src.charAt(end) === chr) {
                end++;
            }

            let before = this.src.substring(0, start).replace(/~+$/, "");
            let after = this.src.substring(end, this.posMax).replace(/^~+/, "");

            // Another punctuation, as it's not the same run
            after = after.charAt(0) === chr ? "!" + after.substring(1) : after;
            state = { src: before + this.src.substring(start, end) + after };
            state.posMax = state.src.length;
            start = before.length;
        }

        return base.prototype.scanDelims.call(state, start, canSplitWord);
    };

    renderer.inline.State = State;

    return renderer;
}

// The markdown-it renderers (a dev dependency of the repository): with inline HTML and the GFM tables and strikethrough
// for the hosts that render HTML, without the HTML for Bitbucket, and CommonMark (without the extensions or the HTML),
// which are only loaded in node, so the rendered HTML is not checked in a browser or a worker
let _renderers: { [name: string]: any };

function _markdownIt(host?: MarkdownHost): any {
    if (!_renderers) {
        _renderers = {};
        try {
            // Not called as require(), so that the bundlers of the browser and worker tests don't include it
            let load: any = typeof require === "function" ? require : null;
            let proc = getInst<any>("process");
            let MarkdownIt = proc && proc.versions && proc.versions.node && !getInst("window") && load && load("markdown-it");
            if (MarkdownIt) {
                _renderers.html = new MarkdownIt({ html: true });
                _renderers.text = new MarkdownIt({ html: false });
                _renderers.commonmark = new MarkdownIt("commonmark", { html: false });
                _renderers.gfm = _skipTildes(new MarkdownIt({ html: true }));
            }
        } catch (e) {
            // Not available
        }
    }

    return _renderers[host === "commonmark" ? "commonmark" : (host === "bitbucket" ? "text" : "html")] || null;
}

// Asserts the HTML of the Markdown rendered by markdown-it (for the host), when it's available, the markers (which are
// text in the Markdown, like letters) are removed from the HTML
function _assertHtml(markdown: string, html: string, host?: MarkdownHost) {
    let renderer = _markdownIt(host);
    if (renderer) {
        assert.equal(renderer.render(markdown).replace(/[\u2063\u2064]/g, ""), html, JSON.stringify(markdown));
        if (renderer === _renderers.html) {
            assert.equal(_renderers.gfm.render(markdown).replace(/[\u2063\u2064]/g, ""), html, "GFM " + JSON.stringify(markdown));
        }
    }
}

// The formatting of the (non white space) characters of the HTML rendered by markdown-it, each as the character and
// its sorted formatting (b, i, s, u, and f= or g= with the innermost text or background color), any other element
// (e.g. a heading, a link or code) is added as !tag, and an end tag that doesn't match as !/tag
const HTML_REGEXP = /<(\/?)([a-z0-9]+)([^>]*)>|&(#?\w+);|([^<&]+)/g;
const HTML_ENTITIES: { [name: string]: string } = { "lt": "<", "gt": ">", "amp": "&", "quot": "\"" };
const HTML_STYLES: { [tag: string]: string } = { "strong": "b", "b": "b", "em": "i", "i": "i", "s": "s", "del": "s", "ins": "u" };

// The characters that are not compared: the white space, the word joiner and the markers
const SKIP_REGEXP = /\s|\u2060|\u2063|\u2064/;

function _formatSig(styles: string[]): string {
    let flags: string[] = [];
    let colors: { [kind: string]: string } = {};
    arrForEach(styles, (style) => {
        if (style[1] === "=") {
            colors[style[0]] = style;
        } else if (flags.indexOf(style) === -1) {
            flags.push(style);
        }
    });

    objForEachKey(colors, (kind, value) => {
        flags.push(value);
    });

    return flags.sort().join(",");
}

function _htmlChars(html: string): string[] {
    let result: string[] = [];
    let stack: { t: string, s: string[] }[] = [];
    let styles: string[] = [];
    let match: RegExpExecArray | null;

    function _text(text: string) {
        let sig = _formatSig(styles);
        for (let idx = 0; idx < text.length; idx++) {
            // markdown-it replaces a NUL with U+FFFD
            let chr = text[idx] === "\ufffd" ? "\0" : text[idx];
            if (!SKIP_REGEXP.test(chr)) {
                result.push(chr + "{" + sig + "}");
            }
        }
    }

    HTML_REGEXP.lastIndex = 0;
    while ((match = HTML_REGEXP.exec(html))) {
        if (match[2]) {
            let tag = match[2];
            if (tag === "p" || tag === "br") {
                continue;
            }

            if (match[1]) {
                let top = stack.pop();
                if (!top || top.t !== tag) {
                    result.push("!/" + tag);
                }
            } else {
                let added: string[] = [];
                let style = /style="([^"]*)"/.exec(match[3]);
                if (HTML_STYLES[tag]) {
                    added.push(HTML_STYLES[tag]);
                } else if (tag === "span" && style) {
                    arrForEach(style[1].split(";"), (decl) => {
                        let parts = decl.split(":");
                        added.push((parts[0] === "color" ? "f=" : "g=") + parts[1]);
                    });
                } else {
                    result.push("!" + tag);
                }

                stack.push({ t: tag, s: added });
            }

            styles = [];
            arrForEach(stack, (item) => {
                styles = styles.concat(item.s);
            });
        } else if (match[4]) {
            let name = match[4];
            _text(name[0] === "#" ? String.fromCharCode(name[1] === "x" ? parseInt(name.substring(2), 16) : +name.substring(1)) : (HTML_ENTITIES[name] || "&" + name + ";"));
        } else {
            _text(match[5]);
        }
    }

    if (stack.length) {
        result.push("!unclosed");
    }

    return result;
}

// The formatting of the (non white space) characters of a value as the colors and styles read it, and its text
function _readChars(value: string, host: MarkdownHost): { t: string, c: string[] } {
    let result = { t: "", c: [] as string[] };
    arrForEach(_readValue(value, host), (segment) => {
        let sig = _formatSig(segment.f);
        result.t += segment.t;
        for (let idx = 0; idx < segment.t.length; idx++) {
            let chr = segment.t[idx];
            if (!SKIP_REGEXP.test(chr)) {
                result.c.push(chr + "{" + sig + "}");
            }
        }
    });

    return result;
}

// The random nesting of the styles and colors, with the formatting that each one adds (the off codes, such as normal
// and reset, and dim don't change the formatting, as the color or style applies to all of its value)
interface _IFuzzStyle {
    fn: ChromaStyle | ChromaColor;
    on?: string;
}

const FUZZ_STYLES: _IFuzzStyle[] = [
    { fn: bold, on: "b" }, { fn: italic, on: "i" }, { fn: strikethrough, on: "s" }, { fn: underline, on: "u" },
    { fn: bold, on: "b" }, { fn: italic, on: "i" }, { fn: strikethrough, on: "s" },
    { fn: red, on: "f=#cd0000" }, { fn: blue, on: "f=#0000ee" }, { fn: bgGreen, on: "g=#00cd00" },
    { fn: normal }, { fn: reset }, { fn: dim }
];

// The text, including a stray end marker (which can't be in a pair, as the colors and styles only write pairs)
const FUZZ_TEXT = [
    "a", "b", "xy", "1", "a1", ".", ",", "(", ")", "[", "]", "*", "**", "_", "__", "a_b", "~", "~~", "`", "<", ">",
    "&", "&amp;", "\\", "\\*", "#", "#1", "@x", ":+1:", "|", "$", "!", "-", "+", "1.", "/", ":", " ", " ", "  ", "a b",
    "\u00e9", "\u6ce8\u610f", "\uff1a", "\ud83c\udf89", "\u2713", "\ud835\udc00", "\u00a0", "www.x", "http://x", "a.", ".b",
    "\n", "\n- ", "\n    ", "\n\n", "\n=", ";;;", "\u2060", "a\u2060", "&#8288;", "&#x2060;", "\0", "\ud800", END
];

// The text without spaces, so that the delimiters are next to each other, letters and punctuation, and a stray start
// marker
const FUZZ_TIGHT_TEXT = [
    "a", "b", "1", ".", "(", ")", "*", "_", "a_b", "\\", "\u00e9", "\ud83c\udf89", "\uff1a", "~", "<", "&", "#1", "@",
    "\u2060", "\0", START
];

// A seeded (Park-Miller) random number generator, so that a failure can be repeated
function _random(seed: number): () => number {
    let state = seed % 2147483647 || 1;
    return () => {
        state = state * 48271 % 2147483647;
        return (state - 1) / 2147483646;
    };
}

interface _IFuzzValue {
    v: string;
    t: string;
    c: string[];
}

// Returns a random value (the colors and styles of the text, as nested calls) with its text and the formatting of its
// characters, with the formatting that the host supports
function _fuzzValue(rand: () => number, depth: number, formats: string[], supported: (format: string) => boolean, leaves: string[]): _IFuzzValue {
    let result: _IFuzzValue = { v: "", t: "", c: [] };
    let count = 1 + Math.floor(rand() * 3);
    for (let lp = 0; lp < count; lp++) {
        if (depth > 0 && rand() < 0.6) {
            let value = _fuzzStyle(rand, depth, formats, supported, leaves);
            result.v += value.v;
            result.t += value.t;
            result.c = result.c.concat(value.c);
        } else {
            let text = leaves[Math.floor(rand() * leaves.length)];
            let sig = _formatSig(formats);
            result.v += text;
            for (let idx = 0; idx < text.length; idx++) {
                let chr = text[idx];
                if (chr !== START && chr !== END) {
                    result.t += chr;
                    if (!SKIP_REGEXP.test(chr)) {
                        result.c.push(chr + "{" + sig + "}");
                    }
                }
            }
        }
    }

    return result;
}

// Returns a random value with a random color or style around it
function _fuzzStyle(rand: () => number, depth: number, formats: string[], supported: (format: string) => boolean, leaves: string[]): _IFuzzValue {
    let style = FUZZ_STYLES[Math.floor(rand() * FUZZ_STYLES.length)];
    let inner: string[] = [];
    arrForEach(formats, (format) => {
        if (!style.on || style.on[1] !== "=" || format[0] !== style.on[0]) {
            inner.push(format);
        }
    });

    if (style.on && supported(style.on)) {
        inner.push(style.on);
    }

    let value = _fuzzValue(rand, depth - 1, inner, supported, leaves);
    value.v = style.fn(value.v);

    return value;
}

function _hostSupports(host: MarkdownHost): (format: string) => boolean {
    return (format: string) => {
        let kind = format[0];
        if (kind === "s") {
            return host !== "commonmark";
        }

        if (kind === "u") {
            return host === "github" || host === "gitlab" || host === "azure-devops" || host === "generic";
        }

        if (kind === "f" || kind === "g") {
            return host === "azure-devops" || host === "generic";
        }

        return true;
    };
}

describe("Markdown theme", () => {
    afterEach(() => {
        registerTheme("markdown", MARKDOWN_THEME);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
        setMarkdownHost();
    });

    describe("registration", () => {
        it("should export a frozen theme, as a registered theme is shared", () => {
            assert.isTrue(Object.isFrozen(MARKDOWN_THEME));
        });

        it("should register the markdown theme when the package is loaded", () => {
            // The registered theme may be from another copy of the package (e.g. the separately bundled test files
            // of the worker tests), so the output is checked
            assert.isTrue(setTheme("markdown"));
            assert.equal(bold("x"), _m("**x**"));

            registerTheme("markdown", MARKDOWN_THEME);
            assert.isTrue(setTheme("Markdown"));
            assert.equal(getTheme(), MARKDOWN_THEME);
        });

        it("should complete a request for the markdown theme", () => {
            let results: any[] = [];
            requestTheme("markdown", null, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), MARKDOWN_THEME);
        });

        it("should detect the true color level with the markdown theme", () => {
            setTheme("markdown");
            setColorLevel(ColorLevel.None);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Rgb);
        });

        it("should switch existing styles between the ANSI and markdown themes", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(bold("x"), "\x1b[1mx\x1b[22m");

            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(bold("x"), _m("**x**"));

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(bold("x"), "\x1b[1mx\x1b[22m");
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should use the theme's own detector again when setColorDetector is called without a detector", () => {
            setTheme("markdown");
            setColorDetector(() => ColorLevel.Basic);
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorDetector();
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Rgb);
        });

        it("should format the values with the formatters and formatText", () => {
            assert.isFunction(MARKDOWN_THEME.getFormatter);
            assert.isFunction(MARKDOWN_THEME.formatText);
            assert.isUndefined((MARKDOWN_THEME as any).render);

            let formatter = createMarkdownTheme({ host: "github" }).getFormatter(ColorLevel.Rgb, { s: CSIColors.Bold }, { s: CSIColors.NormalIntensity });
            assert.equal(formatter.format("a*b"), _m("**a\\*b**"));
            assert.equal(formatter.toString(), "");
            assert.equal(createMarkdownTheme({ host: "github" }).formatText(_m("**a**") + "*"), _m("a\\*"));
        });
    });

    describe("formatting", () => {
        beforeEach(() => {
            setTheme("markdown");
            setMarkdownHost("github");
        });

        it("should format the styles with markdown", () => {
            assert.equal(bold("x"), _m("**x**"));
            assert.equal(italic("x"), _m("*x*"));
            assert.equal(strikethrough("x"), _m("~~x~~"));
            assert.equal(underline("x"), _m("<ins>x</ins>"));
        });

        it("should return the final Markdown between the markers", () => {
            assert.equal(bold("x"), "\u2063**x**\u2064");
            assert.equal(red("plain *text*"), _m("plain \\*text\\*"));
            _assertHtml(bold("x") + " and " + italic("y"), "<p><strong>x</strong> and <em>y</em></p>\n");
        });

        it("should format a double underline as an underline", () => {
            let formatter = MARKDOWN_THEME.getFormatter(ColorLevel.Rgb, { s: CSIColors.DoubleUnderline }, { s: CSIColors.NotUnderline });
            assert.equal(formatter.format("x"), _m("<ins>x</ins>"));
        });

        it("should not change the text of the colors and the other styles", () => {
            assert.equal(red("x"), _m("x"));
            assert.equal(bgGreen("x"), _m("x"));
            assert.equal(dim("x"), _m("x"));
            assert.equal(inverse("x"), _m("x"));
            assert.equal(hidden("x"), _m("x"));
            assert.equal(blink("x"), _m("x"));
            assert.equal(overlined("x"), _m("x"));
        });

        it("should not change the text of the codes that only turn attributes off", () => {
            assert.equal(reset("x"), _m("x"));
            assert.equal(normal("x"), _m("x"));
        });

        it("should nest the styles", () => {
            assert.equal(red("Error: " + bold("file")), _m("Error: **file**"));
            assert.equal(bold("a " + italic("b")), _m("**a *b***"));
            assert.equal(bold(italic("x")), _m("***x***"));
            assert.equal(italic("a " + underline(strikethrough("b")) + " c"), _m("*a <ins>~~b~~</ins> c*"));
            _assertHtml(bold("a " + italic("b")), "<p><strong>a <em>b</em></strong></p>\n");
            _assertHtml(bold(italic("x")), "<p><em><strong>x</strong></em></p>\n");
            _assertHtml(strikethrough(bold("x")), "<p><s><strong>x</strong></s></p>\n");
            _assertHtml(underline(bold(blue("x"))), "<p><ins><strong>x</strong></ins></p>\n");
            _assertHtml(italic("a " + underline(strikethrough("b")) + " c"), "<p><em>a <ins><s>b</s></ins> c</em></p>\n");
        });

        it("should read the nested values in their order and nesting", () => {
            assert.equal(bold(italic("x") + "y"), _m("***x*y**"));
            assert.equal(italic(bold("x") + "y"), _m("***x**y*"));
            assert.equal(red(bold(italic("x") + "y") + " " + italic(bold("x") + "y")), _m("***x*y** ***x**y*"));
            _assertHtml(bold(italic("x") + "y"), "<p><strong><em>x</em>y</strong></p>\n");
            _assertHtml(italic(bold("x") + "y"), "<p><em><strong>x</strong>y</em></p>\n");
        });

        it("should not turn off the style that the value is in with an off code", () => {
            // As with the ANSI theme, the color or style applies to all of its value
            assert.equal(bold("a " + normal("b") + " c"), _m("**a b c**"));
            assert.equal(bold("a " + italic("b " + reset("c") + " d") + " e"), _m("**a *b c d* e**"));
            assert.equal(normal(bold("x")), _m("**x**"));
            assert.equal(reset(italic("x") + " y"), _m("*x* y"));
        });

        it("should keep the spaces around the text outside of the markup", () => {
            assert.equal(bold(" a "), _m(" **a** "));
            assert.equal(bold("  a b\t"), _m("  **a b**\t"));
            assert.equal(italic("a " + bold(" b ")), _m("*a  **b*** "));
            assert.equal(red(bold("a") + " " + bold("b")), _m("**a** **b**"));
            assert.equal(bold("a" + italic(" ") + "b"), _m("**a b**"));
        });

        it("should not format an empty value, or a blank value that ends with a line end", () => {
            assert.equal(bold(""), "");
            assert.equal(bold("\n"), "\n");
            assert.equal(bold("  \n"), "  \n");
            assert.equal(bold("\n\t\n"), "\n\t\n");
            assert.equal(red(""), "");
            assert.equal(bold(null as any), "");
            assert.equal(bold(undefined as any), "");
            assert.equal(red(bold("") + italic("")), "");
        });

        it("should keep the spaces at the end of a value between the markers, so they're not the indent of the next value", () => {
            // The spaces and tabs after the last line end (or of a blank value), with the first one as an entity
            assert.equal(bold("   "), _m("&#32;  "));
            assert.equal(red("\t"), _m("&#9;"));
            assert.equal(red("    code\n    "), _m("&#32;   code\n&#32;   "));
            assert.equal(red("\n  "), "\n" + _m("&#32; "));

            // A blank value (or the spaces at its end) and the value after it don't start an indented code block
            let value = red("    ") + green("ok");
            assert.equal(value, _m("&#32;   ") + _m("ok"));
            _assertHtml(value, "<p>    ok</p>\n");
            _assertHtml(reset("\t") + bold("x"), "<p>\t<strong>x</strong></p>\n");
            _assertHtml(reset("  ") + reset("  ") + bold("x"), "<p>    <strong>x</strong></p>\n");
            value = bold("a\n\n    ") + bold("b");
            assert.equal(value, _m("**a**\n\n&#32;   ") + _m("**b**"));
            _assertHtml(value, "<p><strong>a</strong></p>\n<p>    <strong>b</strong></p>\n");

            // Nor a paragraph of a list item
            _assertHtml("- a\n\n" + reset("  ") + bold("b"), "<ul>\n<li>a</li>\n</ul>\n<p>  <strong>b</strong></p>\n");

            // And the spaces are read back as text
            assert.equal(reset(red("    ") + green("ok")), _m("&#32;   ok"));
            assert.deepEqual(_readValue(red("    ") + bold("x"), "github"), [{ t: "    ", f: [] }, { t: "x", f: ["b"] }]);
        });

        it("should format each line on its own", () => {
            assert.equal(bold("a\nb"), _m("**a**\n**b**"));
            assert.equal(bold("a\n\n  b"), _m("**a**\n\n  **b**"));
            assert.equal(bold("a\r\nb\r\n"), _m("**a**\r\n**b**") + "\r\n");
            assert.equal(italic(bold("a\nb")), _m("***a***\n***b***"));
            assert.equal(bold("a\r\rb\rc"), _m("**a**\r\r**b**\r**c**"));
            assert.equal(italic("a " + bold("b\nc") + " d"), _m("*a **b***\n***c** d*"));
            _assertHtml(italic("a " + bold("b\nc") + " d"), "<p><em>a <strong>b</strong></em>\n<em><strong>c</strong> d</em></p>\n");
        });

        it("should keep the blank lines at the start and end outside of the markers", () => {
            assert.equal(bold("\na\n\n"), "\n" + _m("**a**") + "\n\n");
            assert.equal(red("  \n  b  \n  \n"), "  \n" + _m("  b  ") + "\n  \n");
            assert.equal("a\n" + red("\nb"), "a\n\n" + _m("b"));
            _assertHtml("a\n" + red("\nb"), "<p>a</p>\n<p>b</p>\n");
            _assertHtml(red("a\n") + "\nb", "<p>a</p>\n<p>b</p>\n");
            assert.equal(red(bold("\na\n") + "\n"), "\n" + _m("**a**") + "\n\n");
        });

        it("should not change a blank line", () => {
            assert.equal(red("para one\n    \npara two"), _m("para one\n    \npara two"));
            assert.equal(bold("a\n\t\nb"), _m("**a**\n\t\n**b**"));
            assert.equal(red("    code\n    \n"), _m("&#32;   code") + "\n    \n");
        });

        it("should escape the text", () => {
            assert.equal(bold("src/*/test/*.ts"), _m("**src/\\*/test/\\*.ts**"));
            assert.equal(red("2*3*4"), _m("2\\*3\\*4"));
            assert.equal(bold("Array<string>"), _m("<b>Array&#60;string></b>"));
            assert.equal(red("x " + bold("Array<string>") + " y"), _m("x **Array&#60;string>** y"));
            assert.equal(italic("[docs](https://example.com)"), _m("<i>\\[docs\\](https:\u2060//example.com)</i>"));
            _assertHtml(italic("[docs](https://example.com)"), "<p><i>[docs](https:\u2060//example.com)</i></p>\n");
            assert.equal(red("Run `npm test` for $5 | ~/x &amp; R&D"), _m("Run \\`npm test\\` for \\$5 \\| \\~/x \\&amp; R&D"));
            assert.equal(red("# title\n- item\n1. item\n> quote\n+ x\n==="), _m("\\# title\n\\- item\n1\\. item\n\\> quote\n\\+ x\n\\==="));
            _assertHtml(red("# title\n- item\n1. item\n> quote"), "<p># title\n- item\n1. item\n&gt; quote</p>\n");
        });

        it("should not escape an underscore within a word", () => {
            assert.equal(bold("my_file_name.ts"), _m("**my_file_name.ts**"));
            assert.equal(bold("__init__ _x"), _m("<b>\\_\\_init\\_\\_ \\_x</b>"));

            // Next to the markup of another color or style, which may be a delimiter
            assert.equal(red(red("a_") + bold("b")), _m("a\\_**b**"));
            _assertHtml(red(red("a_") + bold("b")), "<p>a_<strong>b</strong></p>\n");
            assert.equal(red(bold("a") + "_b"), _m("**a**\\_b"));
        });

        it("should show the backslashes in the text as is", () => {
            assert.equal(red("C:\\Users\\me\\.config"), _m("C:\\Users\\me\\\\.config"));
            assert.equal(red("\\\\server\\share\\"), _m("\\\\\\server\\share\\\\"));
            assert.equal(red("D:\\a\\_temp"), _m("D:\\a\\\\\\_temp"));
            _assertHtml(red("D:\\a\\_temp \\* \\\\"), "<p>D:\\a\\_temp \\* \\\\</p>\n");

            // A backslash before the markup of another color or style is escaped
            assert.equal(bold(red("C:\\dir\\") + "x"), _m("**C:\\dir\\x**"));
            assert.equal(bold("C:\\dir\\ ") + "x", _m("**C:\\dir\\\\** ") + "x");
            _assertHtml(bold("C:\\dir\\ ") + "x", "<p><strong>C:\\dir\\</strong> x</p>\n");
            assert.equal(red(red("C:\\") + bold("x")), _m("C:\\\\**x**"));
            _assertHtml(red(red("C:\\") + bold("x")), "<p>C:\\<strong>x</strong></p>\n");
        });

        it("should escape the text once when it's nested", () => {
            assert.equal(bold(red("a*b") + " " + dim("C:\\.x")), _m("**a\\*b C:\\\\.x**"));
            assert.equal(italic(red("# a\n1. b")), _m("<i>\\# a</i>\n*1\\. b*"));
            assert.equal(bold("Duration: " + dim("2.5s")), _m("**Duration: 2.5s**"));
            _assertHtml(bold("Total: " + dim("\\.") + italic("(x)")), "<p><b>Total: \\.<em>(x)</em></b></p>\n");
            _assertHtml(red(bold("Total: " + dim("\\.") + italic("(x)")) + " s"), "<p><strong>Total: \\.<em>(x)</em></strong> s</p>\n");
            assert.equal(red(red(red("a*b"))), _m("a\\*b"));
        });

        it("should remove the ANSI escape codes in the text", () => {
            assert.equal(bold("\x1b[31mx\x1b[39m"), _m("**x**"));
            assert.equal(red("\x1b[1m*\x1b[22m"), _m("\\*"));
        });

        it("should be an empty string when used as a string", () => {
            assert.equal(`${bold}`, "");
            assert.equal(`${bold}x${normal} y`, "x y");
            assert.equal(red(`a ${italic}b ${bold}c${normal} d${reset} e`), _m("a b c d e"));
            assert.equal(bold(`a ${italic}b`) + " c", _m("**a b**") + " c");
        });

        it("should only escape the text when the color level is none", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            setColorLevel(ColorLevel.None);
            assert.equal(bold("a*b"), _m("a\\*b"));
            assert.equal(bold(red("a*b") + " " + italic("_c_")), _m("a\\*b \\_c\\_"));
            assert.equal(`${bold}x${normal} y`, "x y");
            assert.equal(red("\x1b[1m*\x1b[22m") + bold("x"), _m("\\*") + _m("x"));
            assert.equal(bold(""), "");
            _assertHtml(red("# a*b <c>"), "<p># a*b &lt;c&gt;</p>\n");
        });

        it("should read the nested values when the color level is none", () => {
            setTheme(createMarkdownTheme({ host: "github" }));

            // A value formatted with the colors and styles is written without them
            let value = bold("a*" + italic("b"));
            assert.equal(value, _m("**a\\**b***"));
            setColorLevel(ColorLevel.None);
            assert.equal(red(value + " c_"), _m("a\\*b c\\_"));

            // And a value formatted without them is not escaped again
            let plain = red("x*" + bold("y"));
            assert.equal(plain, _m("x\\*y"));
            setColorLevel(ColorLevel.Rgb);
            assert.equal(italic(plain), _m("*x\\*y*"));
            assert.equal(italic(plain + bold("z")), _m("*x\\*y**z***"));
        });

        it("should keep or remove the escape codes when the color level is none", () => {
            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "keep" }));
            setColorLevel(ColorLevel.None);
            let value = bold("\x1b[31mx" + italic("\x1b[1my"));
            assert.equal(value, _m("\\x1b\\[31mx\\x1b\\[1my"));
            assert.equal(red(value), value);
            setColorLevel(ColorLevel.Rgb);
            assert.equal(bold(value), _m("<b>\\x1b\\[31mx\\x1b\\[1my</b>"));

            setTheme(createMarkdownTheme({ host: "github" }));
            setColorLevel(ColorLevel.None);
            assert.equal(bold("\x1b[31mx" + italic("\x1b[1my\x1b")), _m("xy"));
        });
    });

    describe("markers", () => {
        beforeEach(() => {
            setTheme(createMarkdownTheme({ host: "github" }));
        });

        it("should only keep the markers of the outermost value", () => {
            let value = red("a " + bold("b " + italic("c")) + " " + underline("d"));
            assert.equal(value, _m("a **b *c*** <ins>d</ins>"));
            assert.equal(_countMarkers(value), 2);
            assert.equal(_countMarkers(bold("a") + bold("b")), 4);
        });

        it("should remove the markers that are not in a pair", () => {
            assert.equal(red("a\u2063b"), _m("ab"));
            assert.equal(red("a\u2064b"), _m("ab"));
            assert.equal(red(END + bold("x") + START), _m("**x**"));
            assert.equal(red(START + START + "a" + END), _m("a"));
            assert.equal(red(START + bold("x")), _m("**x**"));
            assert.equal(red(bold("x") + END + END), _m("**x**"));

            // The text around a marker is escaped with its context
            assert.equal(red("1\u2064. x"), _m("1\\. x"));
            assert.equal(red("www\u2063.x"), _m("www\u2060.x"));
        });

        it("should read a pair of markers in the text, which can only add formatting", () => {
            let value = red(START + "**a** [b](http://x) <i>c</i> <script> &lt; `d` # e" + END);
            assert.equal(value, _m("**a** \\[b\\](http:\u2060//x) *c* &#60;script> \\&lt; \\`d\\` # e"));
            _assertHtml(value, "<p><strong>a</strong> [b](http:\u2060//x) <em>c</em> &lt;script&gt; &amp;lt; `d` # e</p>\n");

            // Only the tags with a valid color
            value = red(START + "<span style=\"color:red\" onclick=\"x\">a</span> <span style=\"color:#cd0000\">b</span>" + END);
            assert.equal(value, _m("&#60;span style=\"color:red\" onclick=\"x\">a&#60;/span> b"));
            setTheme(createMarkdownTheme({ host: "generic" }));
            assert.equal(reset(START + "<span style=\"background-color:rgb(1, 2, 3)\">a</span><span style=\"color:#CD0000\">b</span>" + END),
                _m("<span style=\"background-color:rgb(1, 2, 3)\">a</span>&#60;span style=\"color:#CD0000\">b&#60;/span>"));

            // An HTML tag that doesn't open or close a style is text, and the styles end at the end of a line
            assert.equal(reset(START + "</b>**a\nb**</i>" + END), _m("&#60;/b>**a**\nb<b>&#60;/i></b>"));
            assert.equal(reset(START + "****a**** ~a~ ~~~b~~~" + END), _m("\\*\\*\\*\\*a\\*\\*\\*\\* \\~a\\~ \\~\\~\\~b\\~\\~\\~"));
            assert.equal(reset(START + "***a\nb***" + END), _m("***a***\nb"));
        });

        it("should show the innermost of the colors that a pair of markers opens, and the colors it's in when it's closed", () => {
            setTheme(createMarkdownTheme({ host: "generic" }));
            let value = "";
            let expected: string[] = [];

            // More colors than are kept, with a style that is turned on and off between them
            for (let lp = 0; lp < 12; lp++) {
                value += "<span style=\"color:#" + (0x100000 + lp).toString(16) + "\">a" + (lp === 5 ? "<i>" : (lp === 9 ? "</i>" : ""));
                expected.push("a{b,f=#" + (0x100000 + lp).toString(16) + (lp > 5 && lp <= 9 ? ",i" : "") + "}");
            }

            for (let lp = 11; lp > 0; lp--) {
                value += "</span>c";
                expected.push("c{b,f=#" + (0x100000 + lp - 1).toString(16) + "}");
            }

            // And the end of a color when none is on is text
            value += "</span>d</span>e";
            expected = expected.concat(arrMap("d</span>e".split(""), (chr) => chr + "{b}"));
            let result = bold(START + value + END);
            assert.deepEqual(_readChars(result, "generic").c, expected);
            assert.equal(reset(result), result);
            let renderer = _markdownIt("generic");
            if (renderer) {
                assert.deepEqual(_htmlChars(renderer.render(result)), expected, result);
            }
        });

        it("should read the markers that are nested in each other", () => {
            let value = red("a x b").replace("x", bold("y"));
            assert.equal(value, _m("a " + _m("**y**") + " b"));
            assert.equal(italic(value), _m("*a **y** b*"));

            value = bold("a x b").replace("x", italic("y"));
            assert.equal(reset(value), _m("**a *y* b**"));
        });

        it("should write the value again as it was read", () => {
            let values = [
                red("Error in " + bold("src/*.ts")), bold(italic("x") + "y"), italic(bold("x") + "y"), bold("[WARN]") + " msg",
                italic(bold("a") + "b" + bold("c")), red("C:\\dir\\") + bold("x"), red("#1 @me :smile: https://x www.y ;;;"),
                bold("a\u2060b \\\u2060") + strikethrough(" c "), bold("\na\n\n    b\n")
            ];

            arrForEach(HOSTS, (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                arrForEach(values, (value) => {
                    let formatted = reset(value);
                    assert.equal(reset(formatted), formatted, host + " " + JSON.stringify(formatted));
                });
            });
        });

        it("should keep the word joiners of the text", () => {
            let value = red("a\u2060b \\\u2060 @\u2060c");
            assert.equal(value, _m("a&#x2060;b \\\\&#x2060; @&#8288;&#x2060;c"));
            _assertHtml(value, "<p>a\u2060b \\\u2060 @\u2060\u2060c</p>\n");
            assert.deepEqual(_readValue(value, "github"), [{ t: "a\u2060b \\\u2060 @\u2060c", f: [] }]);
        });

        it("should keep the markers in a table cell and remove them from the escaped text", () => {
            assert.equal(toMarkdownCell(bold("pass\ned"), "github"), _m("**pass**<br>**ed**"));
            assert.equal(escapeMarkdown("a " + bold("b") + "\u2063*", "github"), "a \\*\\*b\\*\\*\\*");
        });
    });

    describe("the review repros", () => {
        beforeEach(() => {
            setTheme(createMarkdownTheme({ host: "github" }));
        });

        it("should not break a style that contains a shorter style", () => {
            let value = red(bold("ok") + " " + italic("ok"));
            assert.equal(value, _m("**ok** *ok*"));
            _assertHtml(value, "<p><strong>ok</strong> <em>ok</em></p>\n");
        });

        it("should not escape the escapes again", () => {
            let value = red(bold("Duration: " + dim("2.5s")) + " " + red("(" + bold("\\.") + ")"));
            assert.equal(value, _m("**Duration: 2.5s** (**\\\\.**)"));
            _assertHtml(value, "<p><strong>Duration: 2.5s</strong> (<strong>\\.</strong>)</p>\n");
        });

        it("should not put the children of a merged style next to each other", () => {
            let value = bold(bold("." + italic("a")) + italic("b"));
            _assertHtml(value, "<p><b>.<em>ab</em></b></p>\n");
        });

        it("should not close a strikethrough with a nested strikethrough", () => {
            let value = strikethrough("x " + italic("y" + strikethrough("a") + "z") + " w");
            assert.equal(value, _m("~~x *yaz* w~~"));
            _assertHtml(value, "<p><s>x <em>yaz</em> w</s></p>\n");

            value = strikethrough("a " + bold("b " + strikethrough("c " + italic(strikethrough("d")) + " e") + " f") + " g");
            assert.equal(value, _m("~~a **b c *d* e f** g~~"));
            _assertHtml(value, "<p><s>a <strong>b c <em>d</em> e f</strong> g</s></p>\n");
        });

        it("should not lose an italic nested in a bold in an italic", () => {
            let value = italic(bold(italic("x")));
            assert.equal(value, _m("***x***"));
            _assertHtml(value, "<p><em><strong>x</strong></em></p>\n");
            assert.equal(italic("a" + bold(italic("b")) + "c"), _m("*a**b**c*"));
            _assertHtml(italic("a" + bold(italic("b")) + "c"), "<p><em>a<strong>b</strong>c</em></p>\n");
        });

        it("should keep every nested style, without a scan budget", () => {
            let words: string[] = [];
            let expected: string[] = [];
            for (let lp = 0; lp < 2000; lp++) {
                words.push(bold("w" + lp));
                expected.push("**w" + lp + "**");
            }

            assert.equal(red("Summary: " + italic(words.join(" "))), _m("Summary: *" + expected.join(" ") + "*"));

            let spans: string[] = [];
            let expectedSpans: string[] = [];
            setTheme(createMarkdownTheme({ host: "generic" }));
            for (let lp = 0; lp < 100; lp++) {
                spans.push(blue("w" + lp));
                expectedSpans.push("<span style=\"color:#0000ee\">w" + lp + "</span>");
            }

            assert.equal(bold(red(spans.join(" "))), _m("<b><span style=\"color:#cd0000\">" + expectedSpans.join(" ") + "</span></b>"));
        });
    });

    describe("redundant and adjacent styles", () => {
        beforeEach(() => {
            setTheme(createMarkdownTheme({ host: "github" }));
        });

        it("should not write the same style nested in itself again", () => {
            assert.equal(bold(bold("x")), _m("**x**"));
            assert.equal(bold("v" + bold("1") + "x"), _m("**v1x**"));
            assert.equal(italic("a " + italic("b") + " c"), _m("*a b c*"));
            assert.equal(strikethrough(strikethrough("x")), _m("~~x~~"));
            assert.equal(strikethrough("a " + strikethrough("b")), _m("~~a b~~"));
            assert.equal(underline("a " + bold(underline("b"))), _m("<ins>a **b**</ins>"));

            setTheme(createMarkdownTheme({ host: "generic" }));
            assert.equal(red("a " + red("b")), _m("<span style=\"color:#cd0000\">a b</span>"));
        });

        it("should merge the same formatting next to itself", () => {
            assert.equal(red(bold("a") + bold("b")), _m("**ab**"));
            assert.equal(bold(italic("a") + italic("b")), _m("***ab***"));
            assert.equal(strikethrough(bold("a") + bold("b")), _m("<s>**ab**</s>"));
            assert.equal(red("x " + strikethrough(bold("a") + bold("b")) + " c"), _m("x ~~**ab**~~ c"));
            assert.equal(red(bold("a") + bold("b") + bold("c")), _m("**abc**"));
        });

        it("should use the HTML tags when an emphasis is nested between letters or digits", () => {
            let value = italic(bold("a") + "b" + bold("c"));
            assert.equal(value, _m("<i>**a**b**c**</i>"));
            _assertHtml(value, "<p><i><strong>a</strong>b<strong>c</strong></i></p>\n");

            value = bold(italic("x") + "y" + italic("z"));
            assert.equal(value, _m("<b>*x*y*z*</b>"));
            _assertHtml(value, "<p><b><em>x</em>y<em>z</em></b></p>\n");

            value = bold("x " + strikethrough("a" + italic("b") + "c") + " y");
            assert.equal(value, _m("**x ~~a*b*c~~ y**"));
            _assertHtml(value, "<p><strong>x <s>a<em>b</em>c</s> y</strong></p>\n");
            _assertHtml(strikethrough("a" + bold("b") + "c"), "<p><s>a<strong>b</strong>c</s></p>\n");

            // Next to each other, the delimiters would be merged
            value = red(bold("a") + italic("b"));
            assert.equal(value, _m("**a**<i>b</i>"));
            _assertHtml(value, "<p><strong>a</strong><i>b</i></p>\n");
        });

        it("should use the other delimiter or a word joiner when the host doesn't render HTML", () => {
            arrForEach(["commonmark", "bitbucket"] as MarkdownHost[], (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                let value = italic(bold("a") + "b" + bold("c"));
                assert.equal(value, _m("*\u2060**a**b**c**\u2060*"));
                _assertHtml(value, "<p><em>\u2060<strong>a</strong>b<strong>c</strong>\u2060</em></p>\n", host);

                value = red("x " + italic(bold("a") + "b" + bold("c")) + " y");
                assert.equal(value, _m("x _**a**b**c**_ y"));
                _assertHtml(value, "<p>x <em><strong>a</strong>b<strong>c</strong></em> y</p>\n", host);

                value = red("x " + bold(italic("x") + "y" + italic("z")) + " y");
                assert.equal(value, _m("x __*x*y*z*__ y"));
                _assertHtml(value, "<p>x <strong><em>x</em>y<em>z</em></strong> y</p>\n", host);

                _assertHtml(red(bold("a") + italic("b")), "<p><strong>a</strong>\u2060<em>b</em></p>\n", host);
                _assertHtml(bold("a" + italic(bold("b")) + "c"), "<p><strong>a<em>b</em>c</strong></p>\n", host);
                _assertHtml(red("x" + bold("a" + italic("b") + ".") + "y"), "<p>x<strong>a<em>b</em>.\u2060</strong>y</p>\n", host);
            });
        });
    });

    describe("punctuation", () => {
        it("should use the HTML tags when the text starts or ends with punctuation next to a letter", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red(bold("a.") + "b"), _m("<b>a.</b>b"));
            assert.equal(red(bold("[WARN]") + "msg"), _m("<b>\\[WARN\\]</b>msg"));
            assert.equal(red("x" + strikethrough("(a)")), _m("x<s>(a)</s>"));
            assert.equal(red(underline(bold("a.")) + "b"), _m("<ins>**a.**</ins>b"));

            // The markers are like letters, so a value that starts (or ends) with punctuation uses the HTML tags
            assert.equal(bold("a."), _m("<b>a.</b>"));
            assert.equal(bold("[WARN]") + " Disk full", _m("<b>\\[WARN\\]</b>") + " Disk full");
            _assertHtml(bold("[WARN]") + "Disk full", "<p><b>[WARN]</b>Disk full</p>\n");

            // Next to a space (or the start or end of a line) the emphasis renders
            assert.equal(red("x " + bold("a.") + " y"), _m("x **a.** y"));
            assert.equal(red("x " + italic("(a)") + " b"), _m("x *(a)* b"));
            assert.equal(red("x " + bold("[WARN]") + " Disk full"), _m("x **\\[WARN\\]** Disk full"));
            _assertHtml(red("x " + bold("[WARN]") + " Disk full"), "<p>x <strong>[WARN]</strong> Disk full</p>\n");
            // The lines in the value are after (or before) a line end
            assert.equal(red(bold("a.") + "\n" + bold("[b]") + "\nc"), _m("**a.**\n**\\[b\\]**\nc"));
        });

        it("should use the HTML tags next to the Unicode punctuation and symbols", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red(bold("\u6ce8\u610f\uff1a") + "\u30c6\u30ad\u30b9\u30c8"), _m("<b>\u6ce8\u610f\uff1a</b>\u30c6\u30ad\u30b9\u30c8"));
            assert.equal(red("\u30c6\u30ad\u30b9\u30c8" + bold("\u300c\u91cd\u8981\u300d")), _m("\u30c6\u30ad\u30b9\u30c8<b>\u300c\u91cd\u8981\u300d</b>"));
            assert.equal(red("a" + bold("\u201cq\u201d") + "b"), _m("a<b>\u201cq\u201d</b>b"));
            assert.equal(red(bold("Loading\u2026") + "done"), _m("<b>Loading\u2026</b>done"));
            assert.equal(red("\u0915" + bold("\u0920\u0940\u0915\u0964") + "\u0916"), _m("\u0915<b>\u0920\u0940\u0915\u0964</b>\u0916"));
            assert.equal(red("x" + bold("\ud83c\udf89") + "y"), _m("x<b>\ud83c\udf89</b>y"));
            _assertHtml(red("x" + bold("a\ud83c\udf89") + "y"), "<p>x<b>a\ud83c\udf89</b>y</p>\n");

            // The letters (and the characters outside of the punctuation and symbol blocks) use the Markdown markup
            assert.equal(red(bold("\u6ce8\u610f") + "\u30c6\u30ad\u30b9\u30c8"), _m("**\u6ce8\u610f**\u30c6\u30ad\u30b9\u30c8"));
            assert.equal(bold("caf\u00e9"), _m("**caf\u00e9**"));
            assert.equal(red("x" + bold("\ud835\udc00") + "y"), _m("x**\ud835\udc00**y"));
            assert.equal(italic("\u2713 passed"), _m("<i>\u2713 passed</i>"));
            assert.equal(red("x " + italic("\u2713 passed")), _m("x *\u2713 passed*"));
            _assertHtml(red("x" + bold("\ud835\udc00") + "y"), "<p>x<strong>\ud835\udc00</strong>y</p>\n");
        });

        it("should use the markup that renders with both markdown-it and cmark-gfm next to a vertical tab or newer punctuation", () => {
            // A vertical tab is white space in markdown-it and a letter in cmark-gfm, and the punctuation of Unicode 8.0
            // and later (e.g. U+2E43, and the punctuation outside of the BMP) is a letter in cmark-gfm
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("a\v" + bold("[x]") + " b"), _m("a\v<b>\\[x\\]</b> b"));
            assert.equal(red("a\u2e43" + bold("[x]") + " b"), _m("a\u2e43<b>\\[x\\]</b> b"));
            assert.equal(red("a\ud83a\udd5e" + bold("[x]") + " b"), _m("a\ud83a\udd5e<b>\\[x\\]</b> b"));
            assert.equal(red("a " + bold("[x]") + "\u2e43b"), _m("a <b>\\[x\\]</b>\u2e43b"));
            _assertHtml(red("a\v" + bold("[x]") + " b"), "<p>a\v<b>[x]</b> b</p>\n");

            // Inside the emphasis, a vertical tab is white space
            assert.equal(red("x " + bold("\va") + " y"), _m("x <b>\va</b> y"));

            // The punctuation that cmark-gfm has is still punctuation
            assert.equal(red("x \u300c" + bold("[x]") + "\u300d y"), _m("x \u300c**\\[x\\]**\u300d y"));

            setTheme(createMarkdownTheme({ host: "commonmark" }));
            assert.equal(red("a\v" + bold("[x]") + " b"), _m("a\v**\u2060\\[x\\]\u2060** b"));
            assert.equal(red("a\u2e43" + bold("[x]") + " b"), _m("a\u2e43**\u2060\\[x\\]\u2060** b"));
            _assertHtml(red("a\u2e43" + bold("[x]") + " b"), "<p>a\u2e43<strong>\u2060[x]\u2060</strong> b</p>\n", "commonmark");
        });

        it("should use the markup that renders with both markdown-it and cmark-gfm next to a strikethrough", () => {
            // cmark-gfm (and comrak) ignore the ~ next to a * or _, so the ** of **Was:**~~10~~ is next to the 1
            arrForEach(["github", "gitlab", "azure-devops", "generic"] as MarkdownHost[], (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                let supported = host === "github" || host === "gitlab";
                let start = supported ? "" : "<span style=\"color:#cd0000\">";
                let end = supported ? "" : "</span>";
                let value = red("x " + bold("Was:") + strikethrough("10"));
                assert.equal(value, _m(start + "x <b>Was:</b>~~10~~" + end), host);
                _assertHtml(value, "<p>" + start + "x <b>Was:</b><s>10</s>" + end + "</p>\n");

                value = red("x " + strikethrough("a") + italic(".b") + " y");
                assert.equal(value, _m(start + "x ~~a~~<i>.b</i> y" + end), host);
                _assertHtml(value, "<p>" + start + "x <s>a</s><i>.b</i> y" + end + "</p>\n");
            });

            // It's in the same emphasis, and it could close it
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = bold(italic("x") + " y" + strikethrough("a") + italic("z"));
            _assertHtml(value, "<p><b><em>x</em> y<s>a</s><em>z</em></b></p>\n");
            value = bold("a" + strikethrough("b") + bold("c") + italic("d") + " e");
            _assertHtml(value, "<p><strong>a<s>b</s>c<em>d</em> e</strong></p>\n");

            // The Markdown markup is still used when both of them render it
            assert.equal(red("x " + bold("Was") + strikethrough("10")), _m("x **Was**~~10~~"));
            assert.equal(red("x " + bold("Was:") + " " + strikethrough("10")), _m("x **Was:** ~~10~~"));
            assert.equal(red("x " + bold(strikethrough("Was:")) + " 10"), _m("x **~~Was:~~** 10"));
            assert.equal(red("x " + strikethrough(bold("Was:")) + " 10"), _m("x ~~**Was:**~~ 10"));
            assert.equal(red("x" + strikethrough(" " + bold("[Was]") + " ") + "10"), _m("x ~~**\\[Was\\]**~~ 10"));
            assert.equal(red("~" + bold("a") + "~"), _m("\\~**a**\\~"));
            _assertHtml(red("a~" + bold("b") + "~c"), "<p>a~<strong>b</strong>~c</p>\n");

            // Also with the hosts that don't render HTML, where the emphasis of the Markdown is read in the same way
            arrForEach(["bitbucket"] as MarkdownHost[], (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                let values = [
                    red("x " + bold("Was:") + strikethrough("10")),
                    bold(italic("x") + " y" + strikethrough("a") + italic("z")),
                    red("x " + strikethrough("a") + italic(".b") + " y")
                ];
                let html = [
                    "<p>x <strong>Was:</strong><s>10</s></p>\n",
                    "<p><strong><em>x</em> y<s>a</s><em>z</em></strong></p>\n",
                    "<p>x <s>a</s><em>.b</em> y</p>\n"
                ];
                arrForEach(values, (value, idx) => {
                    let renderer = _markdownIt(host);
                    if (renderer) {
                        arrForEach([renderer, _renderers.gfm], (theRenderer) => {
                            assert.equal(theRenderer.render(value).replace(/[\u2060\u2063\u2064]/g, ""), html[idx], JSON.stringify(value));
                        });
                    }
                });
            });
        });

        it("should treat a NUL and a surrogate that's not in a pair as a symbol", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("x" + bold("\0") + "y"), _m("x<b>\0</b>y"));
            _assertHtml(red("x" + bold("\0") + "y"), "<p>x<b>\ufffd</b>y</p>\n");
            assert.equal(red("x" + bold("a\ud800") + "y"), _m("x<b>a\ud800</b>y"));
            assert.equal(red("x" + bold("\udc00a") + "y"), _m("x<b>\udc00a</b>y"));
            _assertHtml(red("x" + bold("\ud800") + "y"), "<p>x<b>\ud800</b>y</p>\n");

            // A pair is a letter (or punctuation)
            assert.equal(red("x" + bold("\ud835\udc00") + "y"), _m("x**\ud835\udc00**y"));

            setTheme(createMarkdownTheme({ host: "commonmark" }));
            _assertHtml(red("x" + bold("\0") + "y"), "<p>x<strong>\u2060\ufffd\u2060</strong>y</p>\n", "commonmark");
        });

        it("should add a word joiner between the markup and the punctuation when the host doesn't render HTML", () => {
            setTheme(createMarkdownTheme({ host: "commonmark" }));
            assert.equal(red(bold("a.") + "b"), _m("**a.\u2060**b"));
            _assertHtml(red(bold("a.") + "b"), "<p><strong>a.\u2060</strong>b</p>\n", "commonmark");
            assert.equal(bold("\u6ce8\u610f"), _m("**\u6ce8\u610f**"));
            assert.equal(bold("[WARN]"), _m("**\u2060\\[WARN\\]\u2060**"));

            setTheme(createMarkdownTheme({ host: "bitbucket" }));
            assert.equal(red("x" + strikethrough("(a)") + "y"), _m("x~~\u2060(a)\u2060~~y"));
            _assertHtml(red("x" + strikethrough("(a)") + "y"), "<p>x<s>\u2060(a)\u2060</s>y</p>\n", "bitbucket");
        });

        it("should not apply the emphasis to the text between punctuated styles when the host doesn't render HTML", () => {
            arrForEach(["commonmark", "bitbucket"] as MarkdownHost[], (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                let value = red(bold("a.") + "b y" + bold(".c"));
                assert.equal(value, _m("**a.\u2060**b y**\u2060.c**"));
                _assertHtml(value, "<p><strong>a.\u2060</strong>b y<strong>\u2060.c</strong></p>\n", host);
                _assertHtml(red("x " + bold("[WARN]") + "y"), "<p>x <strong>\u2060[WARN]\u2060</strong>y</p>\n", host);
            });
        });
    });

    describe("blocks and links", () => {
        it("should render the Markdown with markdown-it in node", () => {
            let proc = getInst<any>("process");
            if (proc && proc.versions && proc.versions.node && !getInst("window")) {
                assert.equal(_markdownIt().render("*a*"), "<p><em>a</em></p>\n");
            }
        });

        it("should escape an indent before a style", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = red("    " + bold("PASS") + " x");
            assert.equal(value, _m("&#32;   **PASS** x"));
            _assertHtml(value, "<p>    <strong>PASS</strong> x</p>\n");
            _assertHtml(value.substring(1), "<p>    <strong>PASS</strong> x</p>\n");
            assert.equal(red("\t" + bold("PASS")), _m("&#9;**PASS**"));
            _assertHtml(red("\t" + bold("PASS")), "<p>\t<strong>PASS</strong></p>\n");
            _assertHtml(red("a\n\n    " + bold("b")), "<p>a</p>\n<p>    <strong>b</strong></p>\n");
            assert.equal(bold("    " + italic("x")), _m("&#32;   ***x***"));

            // An indent of 3 columns, and a blank line, are not escaped
            assert.equal(red("   " + bold("b")), _m("   **b**"));
            assert.equal(red("a\n    \n" + bold("b")), _m("a\n    \n**b**"));

            setTheme(createMarkdownTheme({ host: "generic" }));
            value = dim("    " + green("ok") + " test");
            assert.equal(value, _m("&#32;   <span style=\"color:#00cd00\">ok</span> test"));
            _assertHtml(value, "<p>    <span style=\"color:#00cd00\">ok</span> test</p>\n");
        });

        it("should escape the start of each line, after any line end", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("a\n# b\r\n- c\r+ d\n\n> e"), _m("a\n\\# b\r\n\\- c\r\\+ d\n\n\\> e"));
            _assertHtml(red("a\n# b\r\n- c\r+ d\n\n> e"), "<p>a\n# b\n- c\n+ d</p>\n<p>&gt; e</p>\n");
            assert.equal(red("x\n" + bold("1. a")), _m("x\n**1\\. a**"));
        });

        it("should not start an indented code block or an HTML block", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("    code"), _m("&#32;   code"));
            assert.equal(red("\tcode"), _m("&#9;code"));
            assert.equal(red("   x"), _m("   x"));
            assert.equal(bold("    code"), _m("&#32;   **code**"));
            assert.equal(red("<div>\n*x*"), _m("&#60;div>\n\\*x\\*"));
            _assertHtml(red(underline("x") + "\n" + underline("y")), "<p><ins>x</ins>\n<ins>y</ins></p>\n");
        });

        it("should not start a table", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = red("a | b\n:-");
            assert.equal(value, _m("a \\| b\n\\:-"));
            _assertHtml(value, "<p>a | b\n:-</p>\n");
            _assertHtml(red("a | b\n  :--: | -"), "<p>a | b\n:\u2060--: | -</p>\n");
            _assertHtml(red("| a |\n| - |"), "<p>| a |\n| - |</p>\n");
            _assertHtml(red("a | b\n" + bold(":-")), "<p>a | b\n<b>:-</b></p>\n");
        });

        it("should not create the links of a host", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("see https://x.test, www.x.test, a@b.test, @me and #12"),
                _m("see https:\u2060//x.test, www\u2060.x.test, a@&#8288;b.test, @&#8288;me and #&#8288;12"));
            assert.equal(red("a: b # c"), _m("a: b # c"));
            assert.equal(red("://x\nhttp:" + bold("//x")), _m("\\:\u2060//x\nhttp:\u2060<b>//x</b>"));
        });

        it("should add a word joiner to the links with every host", () => {
            arrForEach(HOSTS, (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                assert.equal(dim("http://x.test and www.x.test"), _m("http:\u2060//x.test and www\u2060.x.test"), host);
                _assertHtml(dim("http://x.test and www.x.test"), "<p>http:\u2060//x.test and www\u2060.x.test</p>\n", host);
            });

            assert.equal(escapeMarkdown("http://x.test www.x.test", "gitlab"), "http:\u2060//x.test www\u2060.x.test");
        });

        it("should escape the www. of a link after an underscore or other punctuation, but not in a word", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("a_www.example.com"), _m("a_www\u2060.example.com"));
            assert.equal(red("_www.x.test *www.x.test (www.x.test"), _m("\\_www\u2060.x.test \\*www\u2060.x.test (www\u2060.x.test"));
            _assertHtml(red("a_www.example.com"), "<p>a_www\u2060.example.com</p>\n");
            assert.equal(red("awww.x.test wwww.x.test 1www.x.test"), _m("awww.x.test wwww.x.test 1www.x.test"));
            assert.equal(escapeMarkdown("www.x.test"), "www\u2060.x.test");
        });

        it("should escape the www. of a link after a delimiter, which the GFM links", () => {
            arrForEach(HOSTS, (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                assert.equal(reset(bold("x") + "www.example.com"), _m("**x**www\u2060.example.com"), host);
                assert.equal(reset(italic("see") + "www.example.com"), _m("*see*www\u2060.example.com"), host);
                assert.equal(reset("x" + bold("www.example.com")), _m("x**www\u2060.example.com**"), host);
                _assertHtml(reset(bold("x") + "www.example.com"), "<p><strong>x</strong>www\u2060.example.com</p>\n", host);
            });

            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(reset(strikethrough("x") + "www.example.com"), _m("~~x~~www\u2060.example.com"));
            assert.equal(reset("x" + strikethrough("www.example.com")), _m("x~~www\u2060.example.com~~"));

            // Not after an HTML tag, or when the www. is split by the markup
            assert.equal(reset(underline("x") + "www.x.test"), _m("<ins>x</ins>www.x.test"));
            assert.equal(reset("x" + bold("ww") + "w.x.test"), _m("x**ww**w.x.test"));
        });

        it("should add a word joiner to the emoji shortcodes", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = red(":smile: :+1: :white_check_mark: :100:");
            assert.equal(value, _m("\\:&#8288;smile: :&#8288;+1: :&#8288;white_check_mark: :&#8288;100:"));
            _assertHtml(value, "<p>:\u2060smile: :\u2060+1: :\u2060white_check_mark: :\u2060100:</p>\n");

            // Not the digits of a time, or a : before a space
            assert.equal(red("at 10:30:00, a: b :c d:"), _m("at 10:30:00, a: b :c d:"));
        });

        it("should add a word joiner to the mentions and references, which the hosts find in the rendered text", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("Fixed GH-12 and owner/repo#3 for @me"), _m("Fixed GH-&#8288;12 and owner/repo#&#8288;3 for @&#8288;me"));
            assert.equal(red("#1 is first\n\\#2 is next"), _m("\\#&#8288;1 is first\n\\\\#&#8288;2 is next"));
            assert.equal(red("gh-1 GH-x GHI-1 a#b"), _m("gh-&#8288;1 GH-x GHI-1 a#b"));
            assert.equal(red("ARGH-1"), _m("ARGH-&#8288;1"));

            // The GL-1 issue references of GitLab
            assert.equal(red("See GL-12"), _m("See GL-12"));
            setTheme(createMarkdownTheme({ host: "gitlab" }));
            assert.equal(red("See GL-12, gl-1, GH-12 and GL-x"), _m("See GL-&#8288;12, gl-&#8288;1, GH-&#8288;12 and GL-x"));
            assert.equal(red("URL-1 and GLX-1"), _m("URL-1 and GLX-1"));
            assert.equal(red("a" + bold("GL-1")), _m("a**GL-&#8288;1**"));
            assert.equal(escapeMarkdown("GL-12", "gitlab"), "GL-&#8288;12");
            assert.equal(escapeMarkdown("GL-12", "azure-devops"), "GL-12");
            setTheme(createMarkdownTheme({ host: "github" }));

            // Split by the markup of another color or style
            assert.equal(red("#" + bold("12") + " @" + italic("me")), _m("\\#&#8288;**12** @&#8288;*me*"));

            // The GitLab references only with the gitlab host
            assert.equal(red("!12 &3 %v1 ~bug $4"), _m("!12 &3 %v1 \\~bug \\$4"));
        });

        it("should add a word joiner to the GitLab references", () => {
            setTheme(createMarkdownTheme({ host: "gitlab" }));
            assert.equal(red("!12 &3 %v1 %\"a b\" ~bug ~\"a b\" $4 @me #5"),
                _m("!&#8288;12 &&#8288;3 %&#8288;v1 %&#8288;\"a b\" \\~&#8288;bug \\~&#8288;\"a b\" \\$&#8288;4 @&#8288;me #&#8288;5"));
            assert.equal(red("50% done ~/x $ !"), _m("50% done \\~/x \\$ !"));

            let value = red("[vulnerability:1] [feature_flag:1] [cadence:\"x\"] [epic:2] [x]");
            assert.equal(value, _m("\\[&#8288;vulnerability:1\\] \\[&#8288;feature_flag:1\\] \\[&#8288;cadence:\"x\"\\] \\[&#8288;epic:2\\] \\[x\\]"));
            _assertHtml(value, "<p>[\u2060vulnerability:1] [\u2060feature_flag:1] [\u2060cadence:&quot;x&quot;] [\u2060epic:2] [x]</p>\n");

            value = red("[TOC]\n[[_TOC_]]\n{+ add +} {- del -} [+ add +] [- del -] *iteration:5");
            assert.equal(value, _m("\\[&#8288;TOC\\]\n\\[&#8288;\\[\\_TOC\\_\\]\\]\n{&#8288;+ add +} {&#8288;- del -} \\[&#8288;+ add +\\] " +
                "\\[&#8288;- del -\\] \\*&#8288;iteration:5"));
            _assertHtml(value, "<p>[\u2060TOC]\n[\u2060[_TOC_]]\n{\u2060+ add +} {\u2060- del -} [\u2060+ add +] [\u2060- del -] *\u2060iteration:5</p>\n");

            // Only with the gitlab host
            assert.equal(escapeMarkdown("[TOC] {+ a +} *iteration:5 [vulnerability:1]", "github"), "\\[TOC\\] {+ a +} \\*iteration:5 \\[vulnerability:1\\]");
        });

        it("should add a word joiner to the Azure DevOps pull requests", () => {
            setTheme(createMarkdownTheme({ host: "azure-devops" }));
            let value = red("See !12, !x and " + bold("!3"));
            assert.equal(value, _m("<span style=\"color:#cd0000\">See !&#8288;12, !x and **!&#8288;3**</span>"));
            _assertHtml(value, "<p><span style=\"color:#cd0000\">See !\u206012, !x and <strong>!\u20603</strong></span></p>\n");

            // Only the pull requests, not the other GitLab references
            assert.equal(escapeMarkdown("!34 &5 %v1 ~bug $6 [TOC] @me #7", "azure-devops"), "!&#8288;34 &5 %v1 \\~bug \\$6 \\[TOC\\] @&#8288;me #&#8288;7");
            setMarkdownHost("azure-devops");
            assert.equal(escapeMarkdown("See !34"), "See !&#8288;34");
            assert.equal(escapeMarkdown("See !34", "generic"), "See !34");
        });

        it("should escape the GitLab quick actions and front matter at the start of a line, with every host", () => {
            arrForEach(HOSTS, (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                let value = dim("/close\n  /merge\r\n/approve me\r/label ~bug\nsee /close");
                assert.equal(value, _m("\\/close\n  \\/merge\r\n\\/approve me\r\\/label " + (host === "gitlab" ? "\\~&#8288;bug" : "\\~bug") + "\nsee /close"), host);
                assert.equal(reset("x\n" + bold("/close")), _m("x\n**\\/close**"), host);
                _assertHtml(dim("/close"), "<p>/close</p>\n", host);

                assert.equal(dim(";;;\n{}\n;;;\na;b"), _m("\\;;;\n{}\n\\;;;\na;b"), host);
                _assertHtml(dim(";;;\n{}\n;;;"), "<p>;;;\n{}\n;;;</p>\n", host);
            });

            assert.equal(escapeMarkdown("/close\n/merge", "gitlab"), "\\/close\n\\/merge");
            assert.equal(escapeMarkdown(";;;\n  ;", "gitlab"), "\\;;;\n  \\;");
        });

        it("should not escape the escapes and entities of the text again", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = red("&#60;a> \\* &#8288; &#x2060;");
            assert.equal(value, _m("\\&#&#8288;60;a> \\\\\\* \\&#&#8288;8288; \\&#x2060;"));
            _assertHtml(value, "<p>&amp;#\u206060;a&gt; \\* &amp;#\u20608288; &amp;#x2060;</p>\n");
            assert.equal(bold(value), _m("<b>\\&#&#8288;60;a> \\\\\\* \\&#&#8288;8288; \\&#x2060;</b>"));
        });
    });

    describe("escape codes", () => {
        const CODES = [
            "\x1b[31mred\x1b[39m", "\x1b[1;4mx\x1b[0m", "\x1b]8;;https://x.test\x07link\x1b]8;;\x07", "a\x1bb", "\x9b31mc\x9b0m",
            "\x1b]0;title", "\x1b", "\x85x\x9f", "\x1b[", "\x1bP1$r\x1b\\", "\x1b]8;;\u2063\x07x\u2064"
        ];

        it("should remove the escape codes by default", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red(bold("\x1b[31mred\x1b[39m") + " " + "\x1b]8;;https://x.test\x07link\x1b]8;;\x07"), _m("**red** link"));
            assert.equal(red(red("x\x1b") + " " + red("\x9b31mc\x9b0m") + " \x85d"), _m("x c d"));

            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "strip" }));
            assert.equal(bold("\x1b[1mx\x1b[22m"), _m("**x**"));
        });

        it("should remove the whole introducer of a string that is not ended and keep its text", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            arrForEach(["\x1b]", "\x1bP", "\x1bX", "\x1b^", "\x1b_", "\x9d", "\x90", "\x98", "\x9e", "\x9f"], (code) => {
                assert.equal(red("a" + code + "0;title"), _m("a0;title"), JSON.stringify(code));
                assert.equal(bold("a" + code + "b"), _m("**ab**"), JSON.stringify(code));
                arrForEach(HOSTS, (host) => {
                    assert.equal(escapeMarkdown("a" + code + "0;title", host), "a0;title", JSON.stringify(code) + host);
                });
            });

            // Before the output of a nested color or style, and at the start of the text
            assert.equal(red("a\x1b]0;" + bold("b")), _m("a0;**b**"));
            assert.equal(red("\x1b]0;title"), _m("0;title"));

            // A string that would be ended after the output of a nested color or style doesn't remove it
            assert.equal(red("Note \x1b]0;" + bold("WARNING") + "\x1b\\ end"), _m("Note 0;**WARNING** end"));
            assert.equal(red("Note \x1b]0;" + bold("WARNING") + "\x07 end"), _m("Note 0;**WARNING**\x07 end"));
            assert.equal(red("a\x1bP" + italic("b") + "\x1b\\c"), _m("a*b*c"));
            assert.equal(red("a\x1b[3" + bold("b") + "1mc"), _m("a**b**1mc"));

            // And escapeMarkdown() removes them in the same way, from each text between the output of the colors and styles
            assert.equal(escapeMarkdown("Note \x1b]0;" + bold("WARNING") + "\x1b\\ end", "github"), "Note 0;\\*\\*WARNING\\*\\* end");
            assert.equal(escapeMarkdown("a\x1b]0;" + bold("b"), "github"), "a0;\\*\\*b\\*\\*");
            assert.equal(escapeMarkdown("a\x1bP" + italic("b") + "\x1b\\c", "github"), "a\\*b\\*c");
            assert.equal(escapeMarkdown("a\x1b[3" + bold("b") + "1mc", "github"), "a\\*\\*b\\*\\*1mc");

            // A marker that isn't in a pair is removed, and the text around it is joined (so the string is ended), as in
            // the theme
            assert.equal(red("a\x1b]0;ti\u2063tle\x07b"), _m("ab"));
            assert.equal(red("a\x1b]0;ti\u2064tle\x07b"), _m("ab"));
            assert.equal(escapeMarkdown("a\x1b]0;ti\u2063tle\x07b", "github"), "ab");
            assert.equal(escapeMarkdown("a\x1b]0;ti\u2064tle\x07b", "github"), "ab");

            // While the output of a color or style still ends the text before it, also with a marker that isn't in a pair
            // after it (before the end of the string)
            assert.equal(red("a\x1b]0;" + bold("b") + "\u2064\x1b\\c"), _m("a0;**b**c"));
            assert.equal(escapeMarkdown("a\x1b]0;" + bold("b") + "\u2064\x1b\\c", "github"), "a0;\\*\\*b\\*\\*c");

            // Only the character after the ESC is a part of the introducer, the rest is the text (and is escaped)
            assert.equal(red("\x1b]]x"), _m("\\]x"));
            assert.equal(red("\x1b_a_"), _m("a\\_"));

            // Any other ESC is removed on its own, and a string that is ended is removed with its text
            assert.equal(red("a\x1b"), _m("a"));
            assert.equal(red("a\x1b]0;title\x07b"), _m("ab"));
            assert.equal(red("a\x1bPq\x1b\\b"), _m("ab"));

            // The escape codes that are kept as text are not changed
            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "keep" }));
            assert.equal(red("a\x1b]0;title"), _m("a\\x1b\\]0;title"));
            assert.equal(red("a\x1bP0;title"), _m("a\\x1bP0;title"));
            assert.equal(red("a\x9d0;title"), _m("a\\x9d0;title"));
        });

        it("should keep the escape codes as text", () => {
            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "keep" }));
            let value = bold("\x1b[31mred\x1b[39m");
            assert.equal(value, _m("<b>\\x1b\\[31mred\\x1b\\[39m</b>"));
            _assertHtml(value, "<p><b>\\x1b[31mred\\x1b[39m</b></p>\n");
            assert.equal(red("a\x1bb\x9b"), _m("a\\x1bb\\x9b"));
            assert.equal(red("\x1b]8;;https://x.test\x07link\x1b]8;;\x07"), _m("\\x1b\\]8;;https:\u2060//x.test\\x07link\\x1b\\]8;;\\x07"));

            // The escape codes of a nested value are not escaped again
            assert.deepEqual(_readValue(italic(value + " " + red("\x1b[1m")), "github"),
                [{ t: "\\x1b[31mred\\x1b[39m", f: ["i", "b"] }, { t: " \\x1b[1m", f: ["i"] }]);

            // A string that would be ended after the output of a nested color or style is shown with it
            assert.equal(red("a\x1b]0;" + bold("b") + "\x07c"), _m("a\\x1b\\]0;**b**\x07c"));
            assert.equal(red("a\x1b]0;b\x07c"), _m("a\\x1b\\]0;b\\x07c"));
        });

        it("should never write an ESC or a C1 control", () => {
            arrForEach([undefined, "strip", "keep"], (escapeCodes: any) => {
                arrForEach(HOSTS, (host) => {
                    setTheme(createMarkdownTheme({ host: host, escapeCodes: escapeCodes }));
                    arrForEach(CODES, (code) => {
                        let value = red(bold("a" + code + italic(code + "b")) + code);
                        // eslint-disable-next-line no-control-regex
                        assert.isFalse(/[\x1b\x80-\x9f]/.test(value), JSON.stringify(value));

                        // And in the Markdown read from a pair of markers in the text
                        value = red(START + "**" + code + "**" + END);
                        // eslint-disable-next-line no-control-regex
                        assert.isFalse(/[\x1b\x80-\x9f]/.test(value), JSON.stringify(value));
                    });
                });
            });
        });

        it("should remove the escape codes of a value formatted with the ANSI theme", () => {
            setColorLevel(ColorLevel.Basic);
            let value = bold("x") + " " + red("y");
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red(value), _m("x y"));

            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "keep" }));
            assert.equal(red(value), _m("\\x1b\\[1mx\\x1b\\[22m \\x1b\\[31my\\x1b\\[39m"));
        });

        it("should keep the Markdown of a value formatted with the ANSI theme", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = bold("x");
            setTheme();
            setColorLevel(ColorLevel.Basic);
            value = red(value);
            assert.equal(value, "\x1b[31m" + _m("**x**") + "\x1b[39m");

            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(italic(value), _m("***x***"));
        });
    });

    describe("hosts", () => {
        it("should format the styles supported by each host", () => {
            let results: string[] = [];
            arrForEach(HOSTS, (host) => {
                setTheme(createMarkdownTheme({ host: host }));
                results.push(reset([bold("b"), italic("i"), strikethrough("s"), underline("u"), red("r"), bgGreen("g"), dim("d")].join(" ")));
            });

            assert.deepEqual(results, [
                _m("**b** *i* ~~s~~ <ins>u</ins> r g d"),
                _m("**b** *i* ~~s~~ <ins>u</ins> r g d"),
                _m("**b** *i* ~~s~~ <ins>u</ins> <span style=\"color:#cd0000\">r</span> <span style=\"background-color:#00cd00\">g</span> d"),
                _m("**b** *i* ~~s~~ u r g d"),
                _m("**b** *i* ~~s~~ <ins>u</ins> <span style=\"color:#cd0000\">r</span> <span style=\"background-color:#00cd00\">g</span> d"),
                _m("**b** *i* s u r g d")
            ]);
        });

        it("should nest the colors", () => {
            setTheme(createMarkdownTheme({ host: "generic" }));
            assert.equal(red("Error: " + bold("file")), _m("<span style=\"color:#cd0000\">Error: **file**</span>"));
            assert.equal(bold(red("x")), _m("<b><span style=\"color:#cd0000\">x</span></b>"));
            assert.equal(red("a " + blue("b") + " c"), _m("<span style=\"color:#cd0000\">a <span style=\"color:#0000ee\">b</span> c</span>"));
            assert.equal(bgGreen(black(bold("PASS"))),
                _m("<span style=\"background-color:#00cd00\"><span style=\"color:#000000\">**PASS**</span></span>"));
            assert.equal(green("</span>"), _m("<span style=\"color:#00cd00\">&#60;/span></span>"));
            assert.equal(reset(red("a") + blue("b") + " c"), _m("<span style=\"color:#cd0000\">a</span><span style=\"color:#0000ee\">b</span> c"));
            _assertHtml(reset("x" + bold(red("y")) + "z"), "<p>x<b><span style=\"color:#cd0000\">y</span></b>z</p>\n");
        });

        it("should open the colors of a kind in their nesting, as the innermost is shown", () => {
            let red1 = "<span style=\"color:#cd0000\">";
            let green1 = "<span style=\"color:#00cd00\">";
            let blue1 = "<span style=\"color:#0000ee\">";
            setTheme(createMarkdownTheme({ host: "generic" }));

            // The inner color is in the next value too, but in another color
            let value = reset(red(green("a")) + blue(green("b")));
            assert.equal(value, _m(red1 + green1 + "a</span></span>" + blue1 + green1 + "b</span></span>"));
            assert.deepEqual(_readChars(value, "generic").c, ["a{f=#00cd00}", "b{f=#00cd00}"]);
            _assertHtml(value, "<p>" + red1 + green1 + "a</span></span>" + blue1 + green1 + "b</span></span></p>\n");
            value = reset("x " + red(green("a")) + blue(green("b") + "c"));
            assert.equal(value, _m("x " + red1 + green1 + "a</span></span>" + blue1 + green1 + "b</span>c</span>"));

            // And the background colors with azure-devops
            setTheme(createMarkdownTheme({ host: "azure-devops" }));
            value = reset(bgRed(bgWhite("a")) + bgBlue(bgWhite("b")));
            assert.equal(value, _m("<span style=\"background-color:#cd0000\"><span style=\"background-color:#e5e5e5\">a</span></span>" +
                "<span style=\"background-color:#0000ee\"><span style=\"background-color:#e5e5e5\">b</span></span>"));
            assert.deepEqual(_readChars(value, "azure-devops").c, ["a{g=#e5e5e5}", "b{g=#e5e5e5}"]);
        });

        it("should keep the outermost and the innermost colors of a kind", () => {
            setTheme(createMarkdownTheme({ host: "generic" }));
            let value = "x";
            for (let lp = 0; lp < 12; lp++) {
                value = (lp & 1 ? red : blue)(value);
            }

            assert.equal((value.match(/<span/g) || []).length, 8);
            assert.equal(red(red(value)), value);
            assert.equal(value.substring(0, 29), START + "<span style=\"color:#cd0000\">");
            assert.deepEqual(_readChars(value, "generic").c, ["x{f=#0000ee}"]);
        });

        it("should write the nesting of more colors of a kind in a linear size", () => {
            setTheme(createMarkdownTheme({ host: "generic" }));
            arrForEach([9, 16, 64], (depth) => {
                // The colors of a kind nested in each other, each with a character before and after its value
                let value = "x";
                let expected: string[] = ["x{f=#00cd00}"];
                for (let lp = 0; lp < depth; lp++) {
                    let color = lp & 1 ? "#cd0000" : "#00cd00";
                    value = (lp & 1 ? red : green)("a" + value + "b");
                    expected = ["a{f=" + color + "}"].concat(expected, ["b{f=" + color + "}"]);
                }

                assert.isTrue(value.length < 20 * (2 * depth + 1), depth + ": " + value.length);
                assert.deepEqual(_readChars(value, "generic").c, expected, "" + depth);
                assert.equal(reset(value), value);
                let renderer = _markdownIt("generic");
                if (renderer) {
                    assert.deepEqual(_htmlChars(renderer.render(value)), expected, "" + depth);
                }
            });
        });

        it("should use the host set with setMarkdownHost", () => {
            setTheme("markdown");
            setMarkdownHost("commonmark");
            assert.equal(getMarkdownHost(), "commonmark");
            assert.equal(underline(bold("x")), _m("**x**"));

            setMarkdownHost("generic");
            assert.equal(getMarkdownHost(), "generic");
            assert.equal(underline(red("x")), _m("<ins><span style=\"color:#cd0000\">x</span></ins>"));

            // The host is used when the color or style is called
            let value = underline("x");
            setMarkdownHost("bitbucket");
            assert.equal(underline("x"), _m("x"));
            assert.equal(bold(value), _m("**x**"));
        });

        it("should use the host of the theme before the host set with setMarkdownHost", () => {
            setTheme(createMarkdownTheme({ host: "bitbucket" }));
            setMarkdownHost("generic");
            assert.equal(underline(red("x")), _m("x"));
        });

        it("should copy the options when the theme is created", () => {
            let options: { host: MarkdownHost, escapeCodes: "strip" | "keep" } = { host: "generic", escapeCodes: "keep" };
            setTheme(createMarkdownTheme(options));
            options.host = "commonmark";
            options.escapeCodes = "strip";
            assert.equal(underline("x\x1b"), _m("<ins>x\\x1b</ins>"));
        });

        it("should detect the host from the CI environment", () => {
            let proc = getInst<any>("process");
            let env = proc && proc.env;
            if (!env) {
                // A browser
                setMarkdownHost();
                assert.equal(getMarkdownHost(), "generic");
                return;
            }

            let names = ["GITHUB_ACTIONS", "GITLAB_CI", "TF_BUILD", "BITBUCKET_BUILD_NUMBER"];
            let saved: { [name: string]: any } = {};
            arrForEach(names, (name) => {
                saved[name] = env[name];
                delete env[name];
            });

            function _detect(values: { [name: string]: string }): string {
                objForEachKey(values, (name, value) => {
                    env[name] = value;
                });
                setMarkdownHost();
                let host = getMarkdownHost();
                objForEachKey(values, (name) => {
                    delete env[name];
                });
                return host;
            }

            try {
                assert.equal(_detect({}), "generic");
                assert.equal(_detect({ GITHUB_ACTIONS: "true" }), "github");
                assert.equal(_detect({ GITLAB_CI: "true" }), "gitlab");
                assert.equal(_detect({ TF_BUILD: "True" }), "azure-devops");
                assert.equal(_detect({ BITBUCKET_BUILD_NUMBER: "42" }), "bitbucket");
                assert.equal(_detect({ GITHUB_ACTIONS: "true", TF_BUILD: "True" }), "github");

                // The detected host is kept until it's detected again
                assert.equal(_detect({}), "generic");
                env.GITLAB_CI = "true";
                assert.equal(getMarkdownHost(), "generic");
                setMarkdownHost("bitbucket");
                assert.equal(getMarkdownHost(), "bitbucket");
                setMarkdownHost();
                assert.equal(getMarkdownHost(), "gitlab");

                // escapeMarkdown and toMarkdownCell use the detected host too
                assert.equal(escapeMarkdown("!1"), "!&#8288;1");
                assert.equal(toMarkdownCell("a\nb"), "a<br>b");
                delete env.GITLAB_CI;
            } finally {
                arrForEach(names, (name) => {
                    if (saved[name] === undefined) {
                        delete env[name];
                    } else {
                        env[name] = saved[name];
                    }
                });
            }
        });

        it("should only detect the host from the environment variables of Deno with their env permission", () => {
            let global = getGlobal() as any;
            let orgDeno = global.Deno;
            let proc = getInst<any>("process");
            let env = proc && proc.env;
            let orgGitHub = env && env.GITHUB_ACTIONS;
            let reads = 0;

            // Like the Deno global, whose env is read with methods and needs the env permission of each variable (with
            // the state of all of them, e.g. "granted" for --allow-env, or the states of some, e.g. { GITLAB_CI:
            // "granted" } for --allow-env=GITLAB_CI, or { "*": "granted", SECRET: "denied" } for --allow-env
            // --deny-env=SECRET, where the others are "prompt"), without a state it's like a version of Deno without
            // Deno.permissions.querySync()
            function _detect(vars: { [name: string]: string }, state?: string | { [variable: string]: string }): string {
                reads = 0;
                objDefine(global, "Deno", {
                    v: {
                        env: {
                            get: (name: string) => {
                                reads++;
                                return vars[name];
                            },
                            toObject: () => {
                                reads++;
                                return vars;
                            }
                        },
                        permissions: !state ? {} : {
                            querySync: (desc: { name: string, variable?: string }) => {
                                if (state === "throw") {
                                    throw new Error("Not supported");
                                }

                                if (desc.name === "env") {
                                    return { state: isString(state) ? state : (state[desc.variable || ""] || state["*"] || "prompt") };
                                }

                                return { state: "prompt" };
                            }
                        }
                    }
                });
                setMarkdownHost();
                return getMarkdownHost();
            }

            try {
                if (env) {
                    // Like the global process of Deno 2, whose env also needs the env permission, so it's not read
                    env.GITHUB_ACTIONS = "true";
                }

                assert.equal(_detect({ GITHUB_ACTIONS: "true" }, "granted"), "github");
                assert.equal(reads, 1);
                assert.equal(_detect({ GITLAB_CI: "true" }, "granted"), "gitlab");
                assert.equal(_detect({}, "granted"), "generic");

                arrForEach(["prompt", "denied", undefined, "throw"], (state) => {
                    assert.equal(_detect({ GITLAB_CI: "true" }, state), "generic", "" + state);
                    assert.equal(reads, 0, "" + state);
                });

                // The permission of only some of the variables (e.g. --allow-env=GITLAB_CI)
                assert.equal(_detect({ GITHUB_ACTIONS: "true", GITLAB_CI: "true" }, { GITLAB_CI: "granted" }), "gitlab");
                assert.equal(reads, 1);
                assert.equal(_detect({ GITHUB_ACTIONS: "true" }, { GITLAB_CI: "granted" }), "generic");
                assert.equal(reads, 1, "only GITLAB_CI is read");

                // A denied variable (e.g. --allow-env --deny-env=GITHUB_ACTIONS), which Deno.env.toObject() can't read
                assert.equal(_detect({ GITHUB_ACTIONS: "true", TF_BUILD: "True" }, { "*": "granted", GITHUB_ACTIONS: "denied" }), "azure-devops");
                assert.equal(_detect({ GITLAB_CI: "true", SECRET: "x" }, { "*": "granted", SECRET: "denied" }), "gitlab");
            } finally {
                if (orgDeno) {
                    objDefine(global, "Deno", { v: orgDeno });
                } else {
                    delete global.Deno;
                }

                if (env) {
                    if (orgGitHub === undefined) {
                        delete env.GITHUB_ACTIONS;
                    } else {
                        env.GITHUB_ACTIONS = orgGitHub;
                    }
                }

                setMarkdownHost();
            }
        });
    });

    describe("nesting fuzz", () => {
        it("should write the random nesting of the styles and colors as nested Markdown, and read it back, with each host", function () {
            this.timeout(120000);
            arrForEach(HOSTS, (host) => {
                let renderer = _markdownIt(host);

                // Also as GitHub and GitLab read the emphasis next to a ~ (the other hosts don't)
                let renderers = renderer ? (renderer === _renderers.html || host === "bitbucket" ? [renderer, _renderers.gfm] : [renderer]) : [];
                let rand = _random(0x5eed + host.length * 7919);
                let prev: _IFuzzValue | null = null;
                setTheme(createMarkdownTheme({ host: host }));
                for (let lp = 0; lp < 2000; lp++) {
                    // Real nested calls, e.g. red("a " + bold("b" + italic("c"))), with a color or style around the value
                    let value = _fuzzStyle(rand, 2 + (lp % 4), [], _hostSupports(host), lp & 1 ? FUZZ_TIGHT_TEXT : FUZZ_TEXT);
                    let markdown = value.v;
                    let label = host + " " + JSON.stringify(markdown);
                    // eslint-disable-next-line no-control-regex
                    assert.isFalse(/[\x1b\x80-\x9f]/.test(markdown), label);
                    assert.isTrue(_countMarkers(markdown) <= 2, label);

                    // The Markdown is read back as the text and its formatting, and written again as it was
                    let read = _readChars(markdown, host);
                    assert.equal(read.t, value.t, label);
                    assert.deepEqual(read.c, value.c, label);
                    assert.equal(reset(markdown), markdown, label);

                    arrForEach(renderers, (theRenderer) => {
                        let html = theRenderer.render(markdown);
                        assert.deepEqual(_htmlChars(html), value.c, label + "\n" + html);

                        // The markers keep the Markdown of the values next to each other apart
                        if (prev && markdown.charAt(0) === START && markdown.charAt(markdown.length - 1) === END) {
                            html = theRenderer.render(prev.v + markdown);
                            assert.deepEqual(_htmlChars(html), prev.c.concat(value.c), label + " after " + JSON.stringify(prev.v) + "\n" + html);
                        }
                    });

                    if (markdown.charAt(0) === START && markdown.charAt(markdown.length - 1) === END) {
                        prev = value;
                    }
                }
            });
        });
    });

    describe("performance", () => {
        it("should take a linear time for a long line of styles", function () {
            this.timeout(30000);
            setTheme(createMarkdownTheme({ host: "github" }));
            let parts: string[] = [];
            for (let lp = 0; lp < 40000; lp++) {
                parts.push(bold("key" + lp) + ": " + lp + ", ");
            }

            let start = utcNow();
            let value = italic(parts.join(""));
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(value.substring(0, 28), START + "***key0**: 0, **key1**: 1, ");
            assert.equal(_countMarkers(value), 2);

            start = utcNow();
            assert.equal(reset(value), value);
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
        });

        it("should merge many styles next to each other in a linear time", function () {
            this.timeout(30000);
            setTheme(createMarkdownTheme({ host: "github" }));
            let value = strRepeat(bold("w"), 16000);
            let start = utcNow();
            let result = red(value);
            assert.isTrue(utcNow() - start < 1500, "took " + (utcNow() - start) + " ms");
            assert.equal(result, _m("**" + strRepeat("w", 16000) + "**"));
        });

        it("should take a linear time for many lines and many nested styles", function () {
            this.timeout(30000);
            setTheme(createMarkdownTheme({ host: "github" }));
            let lines: string[] = [];
            for (let lp = 0; lp < 64000; lp++) {
                lines.push(bold("PASS") + " test " + lp);
            }

            let start = utcNow();
            let value = italic(lines.join("\n"));
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(value.substring(0, 23), START + "***PASS** test 0*\n***P");

            let words = arrMap(strRepeat("y", 32000).split(""), (chr) => italic(chr));
            start = utcNow();
            assert.equal(bold(words.join(" ")), _m("**" + strRepeat("*y* ", 31999) + "*y***"));
            assert.isTrue(utcNow() - start < 1500, "took " + (utcNow() - start) + " ms");
        });

        it("should take a linear time for many colors and long text", function () {
            this.timeout(30000);
            setTheme(createMarkdownTheme({ host: "generic" }));
            let colors: string[] = [];
            for (let lp = 0; lp < 20000; lp++) {
                colors.push((lp & 1 ? red : blue)("x"));
            }

            let start = utcNow();
            let result = reset(colors.join(""));
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(result.substring(0, 73), START + "<span style=\"color:#0000ee\">x</span><span style=\"color:#cd0000\">x</span>");

            start = utcNow();
            result = red(strRepeat("a*b.\\ ", 50000) + strRepeat(" ", 100000) + "x\\");
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(result.substring(0, 50), START + "<span style=\"color:#cd0000\">a\\*b.\\ a\\*b.\\ a\\*b.\\ ");
            assert.equal(result.substring(result.length - 12), " x\\\\</span>" + END);

            // Without any spaces
            start = utcNow();
            result = bold(strRepeat("a*b.", 100000));
            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(result, _m("<b>" + strRepeat("a\\*b.", 100000) + "</b>"));
        });

        it("should take a linear time for deep nesting", function () {
            this.timeout(30000);
            setTheme(createMarkdownTheme({ host: "generic" }));
            let styles: ChromaStyle[] = [bold, italic, red, underline, blue, strikethrough, bgGreen];
            let value = "x";
            let start = utcNow();
            for (let lp = 0; lp < 2000; lp++) {
                value = styles[lp % styles.length](value);
            }

            assert.isTrue(utcNow() - start < 3000, "took " + (utcNow() - start) + " ms");
            assert.equal(_countMarkers(value), 2);
            assert.isTrue(value.length < 1000, JSON.stringify(value));

            // Each value adds text, so each color or style reads and writes the whole value again, in a linear time
            value = "x";
            start = utcNow();
            for (let lp = 0; lp < 250; lp++) {
                value = styles[lp % styles.length]("a " + value + " b");
            }

            assert.isTrue(utcNow() - start < 6000, "took " + (utcNow() - start) + " ms");
            assert.equal(_countMarkers(value), 2);

            // In a linear size, as the colors of a kind past the ones that are kept don't open the outer ones again
            assert.isTrue(value.length > 1000 && value.length < 5000, "" + value.length);

            start = utcNow();
            assert.equal(reset(value), value);
            assert.isTrue(utcNow() - start < 1000, "took " + (utcNow() - start) + " ms");
        });

        it("should read the colors and styles that a pair of markers doesn't close in a linear time", function () {
            this.timeout(60000);
            setTheme(createMarkdownTheme({ host: "generic" }));
            let spans: string[] = [];
            for (let lp = 0; lp < 20000; lp++) {
                spans.push("<span style=\"color:#" + (0x100000 + lp).toString(16) + "\">x");
            }

            // Each color is kept (as it's shown again when the colors in it are closed), and only the innermost is shown
            let start = utcNow();
            let result = bold(START + spans.join("") + END);
            assert.isTrue(utcNow() - start < 5000, "took " + (utcNow() - start) + " ms");
            let chars = _readChars(result, "generic").c;
            assert.equal(chars.length, 20000);
            assert.equal(chars[0], "x{b,f=#100000}");
            assert.equal(chars[19999], "x{b,f=#104e1f}");

            // With the styles turned on and off after them, and the colors closed
            start = utcNow();
            result = bold(START + spans.join("") + strRepeat("<i>y</i>", 20000) + strRepeat("</span>z", 19999) + END);
            assert.isTrue(utcNow() - start < 5000, "took " + (utcNow() - start) + " ms");
            chars = _readChars(result, "generic").c;
            assert.equal(chars.length, 59999);
            assert.equal(chars[39999], "y{b,f=#104e1f,i}");
            assert.equal(chars[40000], "z{b,f=#104e1e}");
            assert.equal(chars[59998], "z{b,f=#100000}");

            // With a host that doesn't support the colors
            setTheme(createMarkdownTheme({ host: "github" }));
            start = utcNow();
            result = bold(START + spans.join("") + strRepeat("<i>y</i>", 20000) + END);
            assert.isTrue(utcNow() - start < 5000, "took " + (utcNow() - start) + " ms");
            assert.equal(result, _m("**" + strRepeat("x", 20000) + "*" + strRepeat("y", 20000) + "***"));
        });

        it("should keep the colors that a pair of markers doesn't close without text between them in a linear size", function () {
            this.timeout(60000);
            function _hex(idx: number): string {
                return "#" + (0x100000 + idx).toString(16);
            }

            // Returns the number of the objects and arrays in the value (and in them)
            function _countObjects(value: any): number {
                let result = 0;
                let stack: any[] = [value];
                while (stack.length) {
                    let item = stack.pop();
                    if (item && typeof item === "object" && !item.__c) {
                        item.__c = true;
                        result++;
                        objForEachKey(item, (key, next) => {
                            stack.push(next);
                        });
                    }
                }

                return result;
            }

            // Add the character of the text after the colors (the even ones) and the background colors (the odd ones) to
            // the last one that is open, as the innermost color of each kind is shown
            function _spanChar(chars: string[], chr: string, last: number, styles: string) {
                chars.push(chr + "{b,f=" + _hex(last & ~1) + (last ? ",g=" + _hex(last - 1 + (last & 1)) : "") + styles + "}");
            }

            let count = 20000;
            let spans: string[] = [];
            for (let lp = 0; lp < count; lp++) {
                spans.push("<span style=\"" + (lp & 1 ? "background-" : "") + "color:" + _hex(lp) + "\">");
            }

            // Each color only keeps the color that it replaced (when there are too many of its kind), not a copy of the
            // formatting of the text after it, so it's a few objects for each color (rather than one for each color of
            // the formatting)
            let objects = _countObjects(_readLevel(spans.join("") + "<i>x", "generic"));
            assert.isTrue(objects < 3 * count, "" + objects);
            objects = _countObjects(_readLevel(spans.join("") + "x" + strRepeat("</span>", count / 2) + "<b>y", "generic"));
            assert.isTrue(objects < 3 * count, "" + objects);

            // Each color that is closed shows the ones before it again
            setTheme(createMarkdownTheme({ host: "generic" }));
            let start = utcNow();
            let result = bold(START + spans.join("") + "x" + strRepeat("</span>z", count - 1) + END);
            assert.isTrue(utcNow() - start < 5000, "took " + (utcNow() - start) + " ms");
            let expected: string[] = [];
            _spanChar(expected, "x", count - 1, "");
            for (let lp = count - 2; lp >= 0; lp--) {
                _spanChar(expected, "z", lp, "");
            }

            assert.deepEqual(_readChars(result, "generic").c, expected);

            // And with a style turned off before all of them (and on again), and after each one
            start = utcNow();
            result = bold(START + "<i>" + spans.join("") + "x</i>y<i>" + strRepeat("</span>z", count - 1) + END);
            assert.isTrue(utcNow() - start < 5000, "took " + (utcNow() - start) + " ms");
            expected = [];
            _spanChar(expected, "x", count - 1, ",i");
            _spanChar(expected, "y", count - 1, "");
            for (let lp = count - 2; lp >= 0; lp--) {
                _spanChar(expected, "z", lp, ",i");
            }

            assert.deepEqual(_readChars(result, "generic").c, expected);

            // With a host that doesn't support the colors
            setTheme(createMarkdownTheme({ host: "github" }));
            result = bold(START + spans.join("") + "x" + strRepeat("</span>z", count - 1) + END);
            assert.equal(result, _m("**x" + strRepeat("z", count - 1) + "**"));
        });
    });

    describe("documentation examples", () => {
        it("should match the examples of the README and the TSDoc", () => {
            setTheme("markdown");
            setMarkdownHost("github");
            assert.equal(red("Error in " + bold("src/*.ts")), _m("Error in **src/\\*.ts**"));
            assert.equal(bold("a " + italic("b")), _m("**a *b***"));
            assert.equal(strikethrough("old"), _m("~~old~~"));
            assert.equal(underline("new"), _m("<ins>new</ins>"));
            assert.equal(red("Error: " + bold("my_file*.ts")), _m("Error: **my_file\\*.ts**"));
            assert.equal(bold("[WARN]") + " Disk full", _m("<b>\\[WARN\\]</b>") + " Disk full");
            assert.equal(red("- " + bold("[WARN]") + " Disk full"), _m("\\- **\\[WARN\\]** Disk full"));
            assert.equal(red(bold("[WARN]") + "msg"), _m("<b>\\[WARN\\]</b>msg"));
            assert.equal(italic(bold("a") + "b" + bold("c")), _m("<i>**a**b**c**</i>"));
            assert.equal(red("D:\\a\\_temp"), _m("D:\\a\\\\\\_temp"));
            assert.equal(strikethrough("a " + italic("b" + strikethrough("c")) + " d"), _m("~~a *bc* d~~"));
            assert.equal(bold(" a \nb"), _m(" **a** \n**b**"));
            assert.equal(red(bold("a") + bold("b")), _m("**ab**"));
            assert.equal(bold(italic("a") + italic("b")), _m("***ab***"));
            assert.equal(bold("a " + normal("b")), _m("**a b**"));
            assert.equal(`${bold}Error${normal}: disk full`, "Error: disk full");
            assert.equal(red(bold("\u6ce8\u610f\uff1a") + "\u30c6\u30ad\u30b9\u30c8"), _m("<b>\u6ce8\u610f\uff1a</b>\u30c6\u30ad\u30b9\u30c8"));
            assert.equal("- [" + bold("Docs") + "](https://nevware21.github.io/chromacon/)", "- [" + _m("**Docs**") + "](https://nevware21.github.io/chromacon/)");
            _assertHtml("- [" + bold("Docs") + "](https://nevware21.github.io/chromacon/)",
                "<ul>\n<li><a href=\"https://nevware21.github.io/chromacon/\"><strong>Docs</strong></a></li>\n</ul>\n");
            assert.equal("| " + toMarkdownCell(escapeMarkdown("my_file*.ts\nb|c")) + " | " + toMarkdownCell(green("passed")) + " |",
                "| my_file\\*.ts<br>b\\|c | " + _m("passed") + " |");
            assert.equal("| " + toMarkdownCell(escapeMarkdown("a|b\nc")) + " | " + toMarkdownCell(bold("pass\ned")) + " |",
                "| a\\|b<br>c | " + _m("**pass**<br>**ed**") + " |");
            assert.equal(toMarkdownCell("line 1\nline 2", "commonmark"), "line 1 line 2");
            assert.equal(escapeMarkdown("a*b " + bold("c")), "a\\*b \\*\\*c\\*\\*");
            assert.equal(reset("a*b " + bold("c")), _m("a\\*b **c**"));
            assert.equal(toMarkdownCell(bold("a\nb")), _m("**a**<br>**b**"));
            assert.equal(bold(""), "");
            assert.equal(bold("x"), "\u2063**x**\u2064");
            assert.equal(red("x " + bold("[WARN]") + " msg"), _m("x **\\[WARN\\]** msg"));
            assert.equal(red("Fixed #12 for @me"), _m("Fixed #&#8288;12 for @&#8288;me"));
            assert.equal(red("    " + bold("PASS")), _m("&#32;   **PASS**"));
            assert.equal(bold(italic("x") + "y"), _m("***x*y**"));
            assert.equal(italic(bold("x") + "y"), _m("***x**y*"));
            _assertHtml(bold("a") + bold("b"), "<p><strong>a</strong><strong>b</strong></p>\n");
            assert.equal(_countMarkers(red("Error: " + bold("file"))), 2);

            // Without the markers, and with raw emphasis around a value (which isn't supported)
            _assertHtml((bold("a") + bold("b")).replace(/[\u2063\u2064]/g, ""), "<p><strong>a****b</strong></p>\n");
            assert.equal("**Total: " + green(bold("3") + " ok") + "**", "**Total: " + _m("**3** ok") + "**");
            _assertHtml("**Total: " + green(bold("3") + " ok") + "**", "<p><strong>Total: </strong>3** ok**</p>\n");
            assert.equal(bold("Total: " + green(bold("3") + " ok")), _m("**Total: 3 ok**"));
            assert.equal(red("    "), _m("&#32;   "));
            assert.equal(red("ok   "), _m("ok   "));

            // A line that only has a blank value doesn't end the paragraph
            _assertHtml(arrMap(["a", "  ", "b"], (line) => red(line)).join("\n"), "<p>a\n  \nb</p>\n");
            _assertHtml(red("a\n  \nb"), "<p>a</p>\n<p>b</p>\n");
            _assertHtml(arrMap(["a", "", "b"], (line) => red(line)).join("\n"), "<p>a</p>\n<p>b</p>\n");
            _assertHtml(red("a") + "\n\n" + red("b"), "<p>a</p>\n<p>b</p>\n");
            assert.equal(red(""), "");
            assert.equal(bold("\n"), "\n");
            assert.equal(escapeMarkdown("    "), "&#32;   ");
            assert.equal(reset(bold("x") + "www.example.com"), _m("**x**www\u2060.example.com"));

            assert.equal(escapeMarkdown("src/*.ts", "github"), "src/\\*.ts");
            assert.equal(escapeMarkdown("my_file [1/2]", "github"), "my_file \\[1/2\\]");
            assert.equal(escapeMarkdown("# Not a heading", "github"), "\\# Not a heading");
            assert.equal(escapeMarkdown("Fixed #12 for @me :tada:", "github"), "Fixed #&#8288;12 for @&#8288;me :&#8288;tada:");
            assert.equal(escapeMarkdown("See !34\n/close", "gitlab"), "See !&#8288;34\n\\/close");

            setMarkdownHost("generic");
            assert.equal(red("Error"), _m("<span style=\"color:#cd0000\">Error</span>"));
            assert.equal(red("Error: " + bold("file")), _m("<span style=\"color:#cd0000\">Error: **file**</span>"));
            assert.equal(bold("Total: " + green(bold("3") + " ok")), _m("<b>Total: <span style=\"color:#00cd00\">3 ok</span></b>"));
            assert.equal(red(bold("\u6ce8\u610f\uff1a") + "\u30c6\u30ad\u30b9\u30c8"), _m("<span style=\"color:#cd0000\"><b>\u6ce8\u610f\uff1a</b>\u30c6\u30ad\u30b9\u30c8</span>"));

            setTheme(createMarkdownTheme({ host: "gitlab" }));
            assert.equal(red("Error: " + bold("file")), _m("Error: **file**"));

            setTheme(createMarkdownTheme({ host: "commonmark" }));
            assert.equal(underline(bold("new")), _m("**new**"));
            assert.equal(red("x " + italic(bold("a") + "b" + bold("c")) + " y"), _m("x _**a**b**c**_ y"));
            assert.equal(italic(bold("a") + "b" + bold("c")), _m("*\u2060**a**b**c**\u2060*"));
            assert.equal(bold("a."), _m("**a.\u2060**"));
            assert.equal(bold("[WARN]") + "msg", _m("**\u2060\\[WARN\\]\u2060**") + "msg");

            setTheme(createMarkdownTheme({ host: "bitbucket" }));
            assert.equal(red("x " + italic(bold("a") + "b" + bold("c")) + " y"), _m("x _**a**b**c**_ y"));
            assert.equal(italic(bold("a") + "b" + bold("c")), _m("*\u2060**a**b**c**\u2060*"));
            assert.equal(bold("a."), _m("**a.\u2060**"));

            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(underline("Note"), _m("<ins>Note</ins>"));
            assert.equal(bold("\x1b[31mred\x1b[39m"), _m("**red**"));

            setTheme(createMarkdownTheme({ host: "generic", escapeCodes: "keep" }));
            assert.equal(red("Error in " + bold("src/*.ts")), _m("<span style=\"color:#cd0000\">Error in **src/\\*.ts**</span>"));
            assert.equal(bold("\x1b[31mred\x1b[39m"), _m("<b>\\x1b\\[31mred\\x1b\\[39m</b>"));

            setTheme(createMarkdownTheme({ host: "github", escapeCodes: "keep" }));
            assert.equal(red("Got " + bold("\x1b[31mred\x1b[39m")), _m("Got **\\x1b\\[31mred\\x1b\\[39m**"));
        });
    });

    describe("escapeMarkdown", () => {
        it("should escape the characters that have a meaning anywhere in the text", () => {
            assert.equal(escapeMarkdown("`*_~[]<|$", "github"), "\\`\\*\\_\\~\\[\\]&#60;\\|\\$");
            assert.equal(escapeMarkdown("my_file*.ts", "github"), "my_file\\*.ts");
            assert.equal(escapeMarkdown("[link](url) &copy; &#169; & a", "github"), "\\[link\\](url) \\&copy; \\&#&#8288;169; & a");
        });

        it("should escape the text as the theme does", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            let text = "# a *b* _c_ [d] <e> `f` |g| $h \\i \\. @j #1 :k: www.l https://m\n  1. n\n    o\n/p\n:-\n;q";
            assert.equal(_m(escapeMarkdown(text, "github")), reset(text));
            _assertHtml(escapeMarkdown(text, "github"), "<p># a *b* _c_ [d] &lt;e&gt; `f` |g| $h \\i \\. @\u2060j #\u20601 :\u2060k: www\u2060.l https:\u2060//m\n" +
                "1. n\n    o\n/p\n:-\n;q</p>\n");
        });

        it("should add a word joiner to the mentions and references", () => {
            assert.equal(escapeMarkdown("Fixed #12 for @me", "github"), "Fixed #&#8288;12 for @&#8288;me");
            assert.equal(escapeMarkdown("See !34", "gitlab"), "See !&#8288;34");
            assert.equal(escapeMarkdown("See !34", "github"), "See !34");
        });

        it("should use the host of getMarkdownHost when the host is not set", () => {
            setMarkdownHost("gitlab");
            assert.equal(escapeMarkdown("See !34"), "See !&#8288;34");
            setMarkdownHost("github");
            assert.equal(escapeMarkdown("See !34"), "See !34");
        });

        it("should not escape the indent of a blank line", () => {
            assert.equal(escapeMarkdown("a\n    \n\t\nb", "github"), "a\n    \n\t\nb");
            assert.equal(escapeMarkdown("    \n", "github"), "    \n");
            assert.equal(escapeMarkdown("     x", "github"), "&#32;    x");
        });

        it("should escape the first space or tab at the end of the text, which would be the indent of the text after it", () => {
            assert.equal(escapeMarkdown("    ", "github"), "&#32;   ");
            assert.equal(escapeMarkdown(" ", "github"), "&#32;");
            assert.equal(escapeMarkdown("a\n\t", "github"), "a\n&#9;");
            assert.equal(escapeMarkdown("a  ", "github"), "a  ");
            setTheme(createMarkdownTheme({ host: "github" }));
            _assertHtml(escapeMarkdown("    ", "github") + bold("x"), "<p>    <strong>x</strong></p>\n");
            _assertHtml(escapeMarkdown("  ", "github") + escapeMarkdown("  ", "github") + "x", "<p>    x</p>\n");
        });

        it("should escape the characters that have a meaning at the start of a line", () => {
            assert.equal(escapeMarkdown("# a\n  - b\n+ c\n===", "github"), "\\# a\n  \\- b\n\\+ c\n\\===");
            assert.equal(escapeMarkdown("1. a\r\n\t2) b", "github"), "1\\. a\r\n&#9;2\\) b");
            assert.equal(escapeMarkdown("1. a\r\n  2) b\r3.", "github"), "1\\. a\r\n  2\\) b\r3\\.");
            assert.equal(escapeMarkdown("> quote\n:- \n/close\n;;;", "github"), "\\> quote\n\\:- \n\\/close\n\\;;;");
        });

        it("should not escape those characters after the start of a line", () => {
            assert.equal(escapeMarkdown("a # b - c + d = e > f 1. g 2) h : i / j ; k", "github"), "a # b - c + d = e > f 1. g 2) h : i / j ; k");
            assert.equal(escapeMarkdown("Hello, world! a", "github"), "Hello, world! a");
        });

        it("should escape a ! at the end of the text, so that a link after it is not an image", () => {
            assert.equal(escapeMarkdown("Wow!", "github"), "Wow\\!");
            assert.equal(escapeMarkdown("!", "gitlab"), "\\!");
            assert.equal(escapeMarkdown("a!!", "github"), "a!\\!");
            assert.equal(escapeMarkdown("a\\!", "github"), "a\\\\\\!");
            assert.equal(escapeMarkdown("a!\nb!", "github"), "a!\nb\\!");
            assert.equal(escapeMarkdown("a! ", "github"), "a! ");
            assert.equal(escapeMarkdown("a!\n", "github"), "a!\n");
            _assertHtml(escapeMarkdown("Wow!", "github") + "[docs](http://x)", "<p>Wow!<a href=\"http://x\">docs</a></p>\n");
            _assertHtml(escapeMarkdown("a\\!", "github") + "[docs](http://x)", "<p>a\\!<a href=\"http://x\">docs</a></p>\n");

            // The marker is between a formatted value and the link
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(reset("Wow!"), _m("Wow!"));
            _assertHtml(reset("Wow!") + "[docs](http://x)", "<p>Wow!<a href=\"http://x\">docs</a></p>\n");
        });

        it("should escape the # characters at the end of a line, so that they're not the end of a heading", () => {
            assert.equal(escapeMarkdown("Page #", "github"), "Page \\#");
            assert.equal(escapeMarkdown("Page ##  ", "github"), "Page \\##  ");
            assert.equal(escapeMarkdown("Page\t###\t", "github"), "Page\t\\###\t");
            assert.equal(escapeMarkdown("a #\nb ##\r\nc", "github"), "a \\#\nb \\##\r\nc");
            _assertHtml("## " + escapeMarkdown("Page #", "github"), "<h2>Page #</h2>\n");
            _assertHtml("## " + escapeMarkdown("Page # ##", "github"), "<h2>Page # ##</h2>\n");
            _assertHtml("## " + escapeMarkdown("Page ##  ", "github") + "\ntext", "<h2>Page ##</h2>\n<p>text</p>\n");
            _assertHtml("# " + escapeMarkdown("#", "github"), "<h1>#</h1>\n");
            _assertHtml("# " + escapeMarkdown("# #", "github"), "<h1># #</h1>\n");

            // Not the ones that are not at the end, or that are part of a word
            assert.equal(escapeMarkdown("a # b", "github"), "a # b");
            assert.equal(escapeMarkdown("C#", "github"), "C#");
            assert.equal(escapeMarkdown("a #b", "github"), "a #b");
            _assertHtml("# " + escapeMarkdown("C# or F#", "github"), "<h1>C# or F#</h1>\n");

            // Also the lines of a formatted value
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(red("Page #\nb"), _m("Page \\#\nb"));
            _assertHtml("# " + red(bold("Page") + " #\nb"), "<h1><strong>Page</strong> #</h1>\n<p>b</p>\n");
            assert.equal(reset(red("Page #\nb ##")), red("Page #\nb ##"));
        });

        it("should take a linear time for many # characters", () => {
            arrForEach([strRepeat(" #", 50000), strRepeat("#", 100000), " " + strRepeat("#", 100000) + "a", "a" + strRepeat("#  ", 50000), strRepeat("a #\n", 50000)], (value, idx) => {
                let start = utcNow();
                escapeMarkdown(value, "github");
                let time = utcNow() - start;
                assert.isTrue(time < 3000, idx + ": took " + time + "ms");
            });
        });

        it("should escape a backslash before punctuation, a word joiner or at the end of a line", () => {
            assert.equal(escapeMarkdown("a\\b \\. \\\\ c\\\nd\\", "github"), "a\\b \\\\. \\\\\\ c\\\\\nd\\\\");
            _assertHtml(escapeMarkdown("a\\b \\. \\\\ c\\\nd\\", "github"), "<p>a\\b \\. \\\\ c\\\nd\\</p>\n");
            assert.equal(escapeMarkdown("a\\\u2060b", "github"), "a\\\\&#x2060;b");
            _assertHtml(escapeMarkdown("a\\\u2060b", "github"), "<p>a\\\u2060b</p>\n");
        });

        it("should escape the escapes again", () => {
            assert.equal(escapeMarkdown("\\* \\_ \\`", "github"), "\\\\\\* \\\\\\_ \\\\\\`");
            assert.equal(escapeMarkdown(escapeMarkdown("a*b", "github"), "github"), "a\\\\\\*b");
            _assertHtml(escapeMarkdown(escapeMarkdown("a*b", "github"), "github"), "<p>a\\*b</p>\n");
        });

        it("should remove the ANSI escape codes", () => {
            assert.equal(escapeMarkdown("\x1b[31m*\x1b[39m\x1b", "github"), "\\*");
        });

        it("should escape a formatted value as text, without the markers", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(escapeMarkdown(bold("a") + " " + italic("b"), "github"), "\\*\\*a\\*\\* \\*b\\*");
            assert.equal(escapeMarkdown(START + "x" + END + END, "github"), "x");
            _assertHtml(escapeMarkdown(bold("a"), "github"), "<p>**a**</p>\n");
        });

        it("should return an empty string for null and undefined", () => {
            assert.equal(escapeMarkdown(null as any), "");
            assert.equal(escapeMarkdown(undefined as any), "");
            assert.equal(escapeMarkdown(42 as any), "42");
        });
    });

    describe("toMarkdownCell", () => {
        let header = "| file | status |\n|---|---|\n";

        it("should replace the line ends with <br> when the host renders HTML", () => {
            let value = toMarkdownCell(escapeMarkdown("a\nb\r\nc\rd", "github"), "github");
            assert.equal(value, "a<br>b<br>c<br>d");
            _assertHtml(header + "| " + value + " | x |",
                "<table>\n<thead>\n<tr>\n<th>file</th>\n<th>status</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>a<br>b<br>c<br>d</td>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n");
        });

        it("should replace the line ends with a space when the host doesn't render HTML", () => {
            assert.equal(toMarkdownCell("a\nb", "commonmark"), "a b");
            assert.equal(toMarkdownCell("a\r\nb", "bitbucket"), "a b");
        });

        it("should use the host of getMarkdownHost when the host is not set", () => {
            setMarkdownHost("commonmark");
            assert.equal(toMarkdownCell("a\nb"), "a b");
            setMarkdownHost("gitlab");
            assert.equal(toMarkdownCell("a\nb"), "a<br>b");
        });

        it("should escape a | that isn't escaped, and keep the other escapes", () => {
            assert.equal(toMarkdownCell("a|b \\| c||d \\* e", "github"), "a\\|b \\| c\\|\\|d \\* e");
            assert.equal(toMarkdownCell(escapeMarkdown("x|y", "github"), "github"), "x\\|y");
            assert.equal(toMarkdownCell(escapeMarkdown("x\\|y", "github"), "github"), "x\\\\\\|y");

            // A backslash before a line end (a line break) is replaced too
            assert.equal(toMarkdownCell("a\\\nb", "github"), "a<br>b");
            _assertHtml(header + "| " + toMarkdownCell("`c|d`", "github") + " | x |",
                "<table>\n<thead>\n<tr>\n<th>file</th>\n<th>status</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td><code>c|d</code></td>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n");
        });

        it("should write a backslash at the end of the cell as an entity, as it would escape the | after it", () => {
            assert.equal(toMarkdownCell(escapeMarkdown("C:\\temp\\", "github"), "github"), "C:\\temp&#92;");
            assert.equal(toMarkdownCell("a\\", "github"), "a&#92;");
            assert.equal(toMarkdownCell("a\\\\", "github"), "a&#92;");
            assert.equal(toMarkdownCell("a\\\\\\", "github"), "a\\\\&#92;");
            assert.equal(toMarkdownCell("a\\\\\\\\", "commonmark"), "a\\\\&#92;");
            assert.equal(toMarkdownCell("\\\\", "bitbucket"), "&#92;");

            // Not the other ones
            assert.equal(toMarkdownCell("a\\\\ ", "github"), "a\\\\ ");
            assert.equal(toMarkdownCell("a\\\\b", "github"), "a\\\\b");
            assert.equal(toMarkdownCell("a\\\n", "github"), "a<br>");
            assert.equal(toMarkdownCell("a\\|", "github"), "a\\|");
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(toMarkdownCell(red("a\\"), "github"), _m("a\\\\"));

            arrForEach(["C:\\temp\\", "a\\\\", "a\\\\\\", "\\"], (value) => {
                let cell = toMarkdownCell(escapeMarkdown(value, "github"), "github");
                _assertHtml(header + "|" + cell + "|ok|",
                    "<table>\n<thead>\n<tr>\n<th>file</th>\n<th>status</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>" + value + "</td>\n<td>ok</td>\n</tr>\n</tbody>\n</table>\n");
            });
        });

        it("should keep the formatting (and the markers) of the formatted values", () => {
            setTheme(createMarkdownTheme({ host: "github" }));
            assert.equal(toMarkdownCell(bold("pass\ned"), "github"), _m("**pass**<br>**ed**"));
            assert.equal(toMarkdownCell(bold("a\nb") + " " + red("x|y"), "github"), _m("**a**<br>**b**") + " " + _m("x\\|y"));

            // The markers keep the delimiters of the values next to each other apart
            let value = toMarkdownCell(bold("a") + bold("b"), "github");
            _assertHtml(header + "| " + value + " | x |",
                "<table>\n<thead>\n<tr>\n<th>file</th>\n<th>status</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td><strong>a</strong><strong>b</strong></td>\n<td>x</td>\n</tr>\n</tbody>\n</table>\n");

            setTheme(createMarkdownTheme({ host: "generic" }));
            value = toMarkdownCell(green("pass\ned"), "generic");
            assert.equal(value, _m("<span style=\"color:#00cd00\">pass</span><br><span style=\"color:#00cd00\">ed</span>"));
            _assertHtml(header + "| " + toMarkdownCell(escapeMarkdown("my_file*.ts\n2", "generic"), "generic") + " | " + value + " |",
                "<table>\n<thead>\n<tr>\n<th>file</th>\n<th>status</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>my_file*.ts<br>2</td>\n" +
                "<td><span style=\"color:#00cd00\">pass</span><br><span style=\"color:#00cd00\">ed</span></td>\n</tr>\n</tbody>\n</table>\n");

            setTheme(createMarkdownTheme({ host: "commonmark" }));
            value = toMarkdownCell(red(bold("[a]\n(b)") + "c"), "commonmark");
            _assertHtml("| x |\n|---|\n| " + value + " |", "<p>| x |\n|---|\n| <strong>\u2060[a]\u2060</strong> <strong>\u2060(b)\u2060</strong>c |</p>\n", "commonmark");
        });

        it("should return an empty string for null and undefined", () => {
            assert.equal(toMarkdownCell(null as any), "");
            assert.equal(toMarkdownCell(undefined as any), "");
            assert.equal(toMarkdownCell(42 as any), "42");
        });
    });
});

describe("markdown values that are not strings", () => {
    it("should format null and undefined as an empty string, and any other value as its string, as the colors do", () => {
        let defs: IColorDef[][] = [
            [{ s: 31 }, { s: CSIColors.FgDefault }],
            [{ s: 41 }, { s: CSIColors.BgDefault }],
            [{ c: 208, s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ c: [200, 100, 50], s: CSIColors.SetFgColor }, { s: CSIColors.FgDefault }],
            [{ s: CSIColors.Bold }, { s: CSIColors.NormalIntensity }]
        ];

        arrForEach([MARKDOWN_THEME, createMarkdownTheme({ host: "github" }), createMarkdownTheme({ host: "commonmark" })], (theme) => {
            arrForEach([ColorLevel.None, ColorLevel.Basic, ColorLevel.Ansi256, ColorLevel.Rgb], (level) => {
                arrForEach(defs, (def) => {
                    let formatter = theme.getFormatter(level, def[0], def[1]);
                    let msg = "Level " + level + " color " + JSON.stringify(def[0]);
                    assert.strictEqual(formatter.format(null as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(undefined as any), formatter.format(""), msg);
                    assert.strictEqual(formatter.format(5 as any), formatter.format("5"), msg);

                    // The string "undefined" is formatted as any other text
                    assert.includes(formatter.format("undefined"), "undefined", msg);
                    assert.strictEqual(formatter.format("undefined"), formatter.format("abcdefghi").replace("abcdefghi", "undefined"), msg);
                });
            });
        });
    });

    it("should format null and undefined as an empty string with formatText", () => {
        let formatText = createMarkdownTheme({ host: "github" }).formatText as (value: any) => string;
        assert.strictEqual(formatText(null), "");
        assert.strictEqual(formatText(undefined), "");
        assert.strictEqual(formatText(5), formatText("5"));
        assert.includes(formatText("undefined"), "undefined");
        assert.strictEqual(formatText("undefined"), formatText("abcdefghi").replace("abcdefghi", "undefined"));
    });

    it("should escape the string \"undefined\" as text", () => {
        assert.equal(escapeMarkdown("undefined", "github"), "undefined");
        assert.equal(escapeMarkdown("*undefined*", "github"), "\\*undefined\\*");
        assert.equal(toMarkdownCell("undefined", "github"), "undefined");
        assert.equal(toMarkdownCell("a|undefined", "github"), "a\\|undefined");
    });
});
