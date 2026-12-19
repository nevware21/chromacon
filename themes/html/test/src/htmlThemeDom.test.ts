/*
 * @nevware21/chromacon-html
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { doAwait } from "@nevware21/ts-async";
import { arrForEach, arrIndexOf, isNode, strRepeat } from "@nevware21/ts-utils";
import {
    red, blue, bold, dim, italic, inverse, hidden, normal, reset, underline, framed, encircled, strikethrough, blink, bgGreen,
    ulDefaultColor, setTheme, setColorLevel, ColorLevel, ITheme, ChromaColor
} from "@nevware21/chromacon";
import { createHtmlTheme, HTML_THEME } from "../../src/index";

// The parts of the text of the values: the theme's markup, text that looks like it, other markup, entities and escape
// codes, which are combined at random
const PARTS = [
    "x", " ", "<", ">", "&", "\"", "'", "=", "/", "&amp;", "&lt;", "&gt;", "&quot;", "&#39;", "&nbsp;", "&#60;", "&#x3c;",
    "<span>", "</span>", "<span class=\"nwchroma-bold\">", "<span class=\"nwchroma-fg-1 nwchroma-bg-2\">", "<span class=\"c-bold\">",
    "<span style=\"color:rgb(1, 2, 3)\">", "<span style=\"font-weight:bold\">", "<span style=\"color:#cd0000\">",
    "<span class=\"nwchroma-bold\" style=\"color:rgb(1, 2, 3)\">", "<span class=\"nwchroma-bold\" onclick=\"alert(1)\">",
    "<span onmouseover=\"alert(1)\">", "<span style=\"background-image:url(https://evil.test/x.png)\">",
    "<span style=\"color:rgb(1, 2, 3);background:url(https://evil.test/x.png)\">", "<span class='nwchroma-bold'>",
    "<span style=\"color:var(--x)\">", "<span style=\"background-color:color-mix(in srgb, red 50%, transparent)\">",
    "<span style=\"color:url(https://evil.test/x.png)\">", "<span style=\"color:image-set(https://evil.test/x.png)\">",
    "<span style=\"color:red/**/;position:fixed\">", "<span style=\"color:rgb(1, 2, 3\">", "<span style=\"text-decoration:underline double\">",
    "<span class=\"nwchroma-bold\"", "<span", "</span", "</SPAN>", "<SPAN>", "<span/>", " class=\"nwchroma-bold\">",
    "<img src=\"https://evil.test/x.png\" onerror=\"alert(1)\">", "<script>alert(1)</script>", "<a href=\"https://evil.test\">",
    "</a>", "<!--", "-->", "<![CDATA[", "]]>", "</div>", "<div>", "<style>", "</style>", "<svg onload=\"alert(1)\">",
    "<iframe src=\"https://evil.test\"></iframe>", "<textarea>", "<title>", "<plaintext>", "<xmp>", "<noscript>", "<template>",
    "<table>", "<td>", "<p>", "<li>", "<math>", "<base href=\"https://evil.test/\">", "<link rel=\"stylesheet\" href=\"https://evil.test/x.css\">",
    "\x1b[31m", "\x1b[0m", "\x9b1m", "\x1b]8;;https://evil.test\x07", "\x1b]8;;\x07", "\x1b", "\x9b", "\x90", "\x9c", "\x85",
    "\u0000", "\r\n", "\u2028"
];

// The colors and styles that format the values, the last are off codes
const FORMATS: ChromaColor[] = [red, blue, bold, dim, italic, inverse, hidden, underline, framed, encircled, strikethrough, blink, bgGreen, reset, normal];
const OFF_CODES: ChromaColor[] = [reset, normal, ulDefaultColor];

// The class names (after the prefix) and the declarations that the theme writes
const CLASS_NAMES = ["bold", "dim", "italic", "blink", "inverse", "hidden", "framed", "encircled", "underline", "double-underline", "strikethrough", "overlined"];
const COLOR_CLASS_REGEXP = /^[fb]g-(?:\d|1[0-5])$/;
const INLINE_REGEXP = /^(?:font-weight:bold|font-style:italic|visibility:hidden|border:1px solid|border-radius:50%|text-decoration:[a-z -]+)$/;

// A color declaration, with only the characters of a CSS color (no other declaration, comment, quote or escape) and
// only the color functions (so no url() or other resource)
const COLOR_REGEXP = /^(?:color|background-color|text-decoration-color):[\w\s.,%#\/+()-]+$/;
const FUNCTION_REGEXP = /([\w-]*)\(/g;
const COLOR_FUNCTIONS = ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color", "color-mix", "light-dark", "var"];

function _isColorDeclaration(declaration: string): boolean {
    let result = COLOR_REGEXP.test(declaration);
    declaration.replace(FUNCTION_REGEXP, (match: string, name: string) => {
        result = result && arrIndexOf(COLOR_FUNCTIONS, name.toLowerCase()) !== -1;
        return match;
    });

    return result;
}

// The themes (and color levels) to check, with the class prefix, and whether they use the inline styles
interface _ICheck {
    name: string;
    theme: ITheme;
    level: ColorLevel;
    prefix: string;
    inline: boolean;
}

const CHECKS: _ICheck[] = [
    { name: "classes", theme: HTML_THEME, level: ColorLevel.Rgb, prefix: "nwchroma-", inline: false },
    { name: "inline styles", theme: createHtmlTheme({ inlineStyles: true }), level: ColorLevel.Rgb, prefix: "", inline: true },
    { name: "class prefix", theme: createHtmlTheme({ classPrefix: "c-" }), level: ColorLevel.Rgb, prefix: "c-", inline: false },
    { name: "escape codes kept", theme: createHtmlTheme({ escapeCodes: "keep" }), level: ColorLevel.Basic, prefix: "nwchroma-", inline: false },
    { name: "color level none", theme: HTML_THEME, level: ColorLevel.None, prefix: "nwchroma-", inline: false }
];

// The number of values for each theme
const COUNT = 400;

// A fixed (Park-Miller) random sequence, so that the values are the same for each run
let _seed = 1;
function _random(max: number): number {
    _seed = (_seed * 16807) % 2147483647;
    return _seed % max;
}

function _text(): string {
    let result = "";
    for (let count = 1 + _random(6); count > 0; count--) {
        result += PARTS[_random(PARTS.length)];
    }

    return result;
}

// A value formatted by the theme, with the text, nested values and the colors and styles used as strings
function _value(depth: number): string {
    let content = "";
    for (let count = 1 + _random(4); count > 0; count--) {
        let kind = depth > 0 ? _random(4) : 0;
        if (kind === 0) {
            content += _text();
        } else if (kind === 1) {
            content += _value(depth - 1);
        } else if (kind === 2) {
            content += FORMATS[_random(FORMATS.length)] + _text();
        } else {
            content += OFF_CODES[_random(OFF_CODES.length)] + _text();
        }
    }

    return FORMATS[_random(FORMATS.length)](content);
}

// Returns the number of opening span tags in the HTML
function _countSpans(html: string): number {
    return html.split("<span").length - 1;
}

// The puppeteer module (in Node), which is not called as require() so that the bundlers of the browser and worker
// tests don't include it
function _loadPuppeteer(): any {
    let result: any = null;
    try {
        let load: any = typeof require === "function" ? require : null;
        result = isNode() && load && load("puppeteer");
    } catch (e) {
        // Not available
    }

    return result;
}

describe("HTML theme output in a browser", function () {
    let puppeteer: any;
    let browser: any;
    let page: any;
    let requests: string[] = [];
    let dialogs: string[] = [];

    this.timeout(120000);

    before(function () {
        puppeteer = _loadPuppeteer();
        if (!puppeteer) {
            // Only in Node, where puppeteer (a dev dependency) is used to run a headless browser
            this.skip();
        }

        return doAwait(doAwait(puppeteer.launch({ headless: true, args: ["--no-sandbox"] }), (value: any) => {
            browser = value;
            return browser.newPage();
        }), (value: any) => {
            page = value;

            // The content is set from a string, so any request (e.g. of an image or a style) is blocked, and any
            // dialog (e.g. of a script) is dismissed, they're checked by the tests
            page.on("request", (request: any) => {
                requests.push(request.url());
                request.abort();
            });
            page.on("dialog", (dialog: any) => {
                dialogs.push(dialog.message());
                return dialog.dismiss();
            });

            return page.setRequestInterception(true);
        });
    });

    after(() => {
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
        return browser && browser.close();
    });

    arrForEach(CHECKS, (check) => {
        it("should only write the theme's spans, with the " + check.name, () => {
            setTheme(check.theme);
            setColorLevel(check.level);

            let values: string[] = [];
            for (let idx = 0; idx < COUNT; idx++) {
                values.push(_value(3));
            }

            // Each value in its own element, with an element after them, which the values must not change
            let content = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>chromacon</title></head><body><div id=\"values\">";
            arrForEach(values, (html) => {
                content += "<div class=\"value\">" + html + "</div>";
            });
            content += "</div><div id=\"end\"></div></body></html>";

            return doAwait(doAwait(page.setContent(content, { waitUntil: "load" }), () => {
                return page.evaluate(() => {
                    // eslint-disable-next-line no-control-regex
                    let control = /[\x1b\x80-\x9f]/;
                    let doc: any = document;
                    let root = doc.getElementById("values");
                    let end = doc.getElementById("end");
                    let errors: string[] = [];
                    let result: any = { values: [], errors: errors, end: !!end && end.parentNode === doc.body && root.parentNode === doc.body };
                    let children = root.childNodes;
                    for (let idx = 0; idx < children.length; idx++) {
                        let value = children[idx];
                        let spans: any[] = [];
                        if (value.nodeType !== 1 || value.tagName !== "DIV" || value.className !== "value") {
                            errors.push("Child " + idx + " is not a value: " + value.nodeName);
                            continue;
                        }

                        let walker = doc.createTreeWalker(value, 0xFFFFFFFF);
                        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                            if (node.nodeType === 1) {
                                let names: string[] = [];
                                for (let lp = 0; lp < node.attributes.length; lp++) {
                                    names.push(node.attributes[lp].name);
                                }

                                spans.push({ tag: node.tagName, names: names, cls: node.getAttribute("class"), style: node.getAttribute("style") });
                            } else if (node.nodeType !== 3) {
                                errors.push("Value " + idx + " has a " + node.nodeName + " node");
                            } else if (control.test(node.nodeValue)) {
                                errors.push("Value " + idx + " has a control character");
                            }
                        }

                        result.values.push(spans);
                    }

                    return result;
                });
            }), (result: any) => {
                assert.deepEqual(result.errors, []);
                assert.isTrue(result.end, "The values should be closed and not change the page");
                assert.equal(result.values.length, values.length);
                assert.deepEqual(requests, [], "No request should be made");
                assert.deepEqual(dialogs, [], "No script should run");

                arrForEach(result.values, (spans: any[], idx: number) => {
                    let label = "Value " + idx + ": " + JSON.stringify(values[idx]);

                    // The same spans as the HTML, so no tag was dropped or added
                    assert.equal(spans.length, _countSpans(values[idx]), label);
                    arrForEach(spans, (span: any) => {
                        assert.equal(span.tag, "SPAN", label);
                        assert.isTrue(span.names.length <= 2, label);
                        arrForEach(span.names, (name: string) => {
                            assert.isTrue(name === "style" || (name === "class" && !check.inline), label + " has the " + name + " attribute");
                        });

                        if (span.cls !== null) {
                            arrForEach(span.cls.split(" "), (cls: string) => {
                                let name = cls.substring(check.prefix.length);
                                assert.isTrue(cls.indexOf(check.prefix) === 0 && (arrIndexOf(CLASS_NAMES, name) !== -1 || COLOR_CLASS_REGEXP.test(name)),
                                    label + " has the " + cls + " class");
                            });
                        }

                        if (span.style !== null) {
                            arrForEach(span.style.split(";"), (declaration: string) => {
                                assert.isTrue(_isColorDeclaration(declaration) || (check.inline && INLINE_REGEXP.test(declaration)),
                                    label + " has the " + declaration + " declaration");
                            });
                        }
                    });
                });
            });
        });
    });

    arrForEach([CHECKS[0], CHECKS[1]], (check) => {
        it("should keep the deeply nested spans in the spans that they're in, with the " + check.name, () => {
            setTheme(check.theme);
            setColorLevel(check.level);

            // The theme's own spans in a user's text before (or around) the hidden text, deeper than the limit of the
            // browser (512 in Chrome), and the spans of nested calls
            let nested = "SECRET";
            for (let lp = 0; lp < 600; lp++) {
                nested = (lp % 2 ? hidden : bold)(nested);
            }

            let values = [
                reset(strRepeat("<span>", 512) + hidden("a " + bold("SECRET"))),
                reset(strRepeat("<span>", 1000) + "x" + hidden("a " + bold("SECRET"))),
                reset(strRepeat("<span>", 200) + hidden("a " + bold("SECRET"))),
                reset(strRepeat(String(bold), 600) + "x" + strRepeat(String(reset), 600) + hidden(bold("SECRET"))),
                red(reset(strRepeat("<span>", 600) + "u") + hidden("A " + bold("SECRET"))),
                nested
            ];

            // Whether the SECRET of each value is in a span that hides it
            let isHidden = [false, false, true, true, true, true];

            let content = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>chromacon</title>" +
                "<style>.nwchroma-hidden { visibility: hidden; }</style></head><body>";
            arrForEach(values, (html) => {
                content += "<div class=\"value\">" + html + "</div>";
            });
            content += "</body></html>";

            return doAwait(doAwait(page.setContent(content, { waitUntil: "load" }), () => {
                return page.evaluate(() => {
                    let doc: any = document;
                    let results: any[] = [];
                    let divs = doc.querySelectorAll("div.value");
                    for (let idx = 0; idx < divs.length; idx++) {
                        let div = divs[idx];
                        let depth = 0;
                        let spans = div.querySelectorAll("*");
                        for (let lp = 0; lp < spans.length; lp++) {
                            let count = 0;
                            for (let node = spans[lp]; node !== div; node = node.parentNode) {
                                count++;
                            }

                            depth = Math.max(depth, count);
                        }

                        // The visibility of the text that has the SECRET (the text of a span that is escaped included)
                        let hidden: boolean[] = [];
                        let walker = doc.createTreeWalker(div, 4);
                        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                            if (node.nodeValue.indexOf("SECRET") !== -1) {
                                hidden.push(doc.defaultView.getComputedStyle(node.parentNode).visibility === "hidden");
                            }
                        }

                        results.push({ depth: depth, spans: spans.length, html: div.innerHTML, hidden: hidden });
                    }

                    return results;
                });
            }), (results: any[]) => {
                assert.equal(results.length, values.length);
                assert.deepEqual(requests, [], "No request should be made");
                arrForEach(results, (result: any, idx: number) => {
                    let label = "Value " + idx;

                    // Never deeper than the 256 spans of a value and the span of its color or style, and the browser
                    // keeps the spans as they're written
                    assert.isTrue(result.depth <= 257, label + " is " + result.depth + " deep");
                    assert.equal(result.spans, _countSpans(values[idx]), label);
                    assert.equal(result.html, values[idx].replace(/&quot;/g, "\"").replace(/&#39;/g, "'"), label);
                    assert.deepEqual(result.hidden, [isHidden[idx]], label);
                });
            });
        });
    });
});
