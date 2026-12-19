/*
 * @nevware21/chromacon-html
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, strRepeat } from "@nevware21/ts-utils";
import { AnsiColor, DEFAULT_ANSI_PALETTE } from "@nevware21/chromacon";
import { ansiToHtml, createAnsiToHtmlParser } from "../../src/index";

// Maps every color to the green phosphor shade of red (as createPhosphorColorMap(GREEN_PHOSPHOR) does for red)
const GREEN_RED = (): AnsiColor => ({ type: "rgb", r: 24, g: 118, b: 24 });

describe("ansiToHtml", () => {
    describe("text", () => {
        it("should return the escaped text without spans when there is no style", () => {
            assert.equal(ansiToHtml("a <b> & \"c\" 'd'"), "a &lt;b&gt; &amp; &quot;c&quot; &#39;d&#39;");
            assert.equal(ansiToHtml("\x1b[2K\x1b[0mplain"), "plain");
            assert.equal(ansiToHtml(""), "");
            assert.equal(ansiToHtml(null as any), "");
        });

        it("should convert the values that are not strings to strings", () => {
            assert.equal(ansiToHtml(123 as any), "123");
            assert.equal(ansiToHtml(true as any), "true");
            assert.equal(ansiToHtml(["a", "b"] as any), "a,b");
            assert.equal(ansiToHtml({ toString: () => "<b>\x1b[31mx" } as any), "&lt;b&gt;<span class=\"nwchroma-fg-1\">x</span>");
            assert.equal(ansiToHtml(undefined as any), "");
            assert.equal(ansiToHtml("undefined"), "undefined");
            assert.equal(ansiToHtml("\x1b[1mundefined"), "<span class=\"nwchroma-bold\">undefined</span>");
        });
    });

    describe("classes", () => {
        it("should emit classes for the attributes and basic colors", () => {
            assert.equal(ansiToHtml("\x1b[1;31m<a>\x1b[0m"), "<span class=\"nwchroma-bold nwchroma-fg-1\">&lt;a&gt;</span>");
            assert.equal(ansiToHtml("\x1b[3;9;53;94;101mx"), "<span class=\"nwchroma-italic nwchroma-strikethrough nwchroma-overlined nwchroma-fg-12 nwchroma-bg-9\">x</span>");
            assert.equal(ansiToHtml("\x1b[21mx"), "<span class=\"nwchroma-underline nwchroma-double-underline\">x</span>");
            assert.equal(ansiToHtml("\x1b[7mx"), "<span class=\"nwchroma-inverse\">x</span>");
        });

        it("should use the class prefix", () => {
            assert.equal(ansiToHtml("\x1b[1;31mx", { classPrefix: "t-" }), "<span class=\"t-bold t-fg-1\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "" }), "<span class=\"bold\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: null as any }), "<span class=\"nwchroma-bold\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "undefined" }), "<span class=\"undefinedbold\">x</span>");
        });

        it("should remove the control characters of the class prefix", () => {
            assert.equal(ansiToHtml("\x1b[1;31mx", { classPrefix: "a\x01-" }), "<span class=\"a-bold a-fg-1\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "\x01" }), "<span class=\"bold\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "\x00a\x7f\x85" }), "<span class=\"abold\">x</span>");

            // The whitespace would split each class, so it's removed too
            assert.equal(ansiToHtml("\x1b[1;31mx", { classPrefix: " my \t\n\f\rprefix- " }), "<span class=\"myprefix-bold myprefix-fg-1\">x</span>");
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "a\u00a0b-" }), "<span class=\"a\u00a0b-bold\">x</span>");

            // And the rest is still HTML-escaped
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "a\x01\"" }), "<span class=\"a&quot;bold\">x</span>");
            assert.equal(createAnsiToHtmlParser({ classPrefix: "\x1f" }).push("\x1b[1mx"), "<span class=\"bold\">x</span>");
        });

        it("should use inline styles for the mapped basic colors without a class", () => {
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "basic", index: 20 }) }), "<span style=\"color:rgb(0, 0, 215)\">x</span>");
        });

        it("should use the dim class, or an inline dim for the inline colors", () => {
            assert.equal(ansiToHtml("\x1b[2;31mx"), "<span class=\"nwchroma-dim nwchroma-fg-1\">x</span>");
            assert.equal(ansiToHtml("\x1b[2;38;5;208mx"),
                "<span class=\"nwchroma-dim\" style=\"color:rgb(255, 135, 0);color:color-mix(in srgb, rgb(255, 135, 0) 60%, transparent)\">x</span>");
        });

        it("should use inline styles for the 256 and rgb colors", () => {
            assert.equal(ansiToHtml("\x1b[1;38;5;208mx"), "<span class=\"nwchroma-bold\" style=\"color:rgb(255, 135, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[48;2;1;2;3mx"), "<span style=\"background-color:rgb(1, 2, 3)\">x</span>");
        });

        it("should split the text into a span per run", () => {
            assert.equal(ansiToHtml("\x1b[31ma\x1b[1mb\x1b[0m c"), "<span class=\"nwchroma-fg-1\">a</span><span class=\"nwchroma-bold nwchroma-fg-1\">b</span> c");
        });
    });

    describe("inline styles", () => {
        const inline = { inlineStyles: true };

        it("should emit inline styles for the attributes and colors", () => {
            assert.equal(ansiToHtml("\x1b[1;31mx", inline), "<span style=\"font-weight:bold;color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[2;3;8mx", inline), "<span style=\"font-style:italic;visibility:hidden;color:color-mix(in srgb, currentColor 60%, transparent)\">x</span>");
            assert.equal(ansiToHtml("\x1b[38;5;208mx", inline), "<span style=\"color:rgb(255, 135, 0)\">x</span>");
        });

        it("should use the palette for the basic colors", () => {
            assert.equal(ansiToHtml("\x1b[31;42mx", { inlineStyles: true, palette: ["", "red"] }), "<span style=\"color:red;background-color:#00cd00\">x</span>");

            // The DEFAULT_ANSI_PALETTE example
            assert.equal(DEFAULT_ANSI_PALETTE[1], "#cd0000");
            let palette = DEFAULT_ANSI_PALETTE.slice();
            palette[1] = "#ff5555";
            assert.equal(ansiToHtml("\x1b[31mError", { inlineStyles: true, palette }), "<span style=\"color:#ff5555\">Error</span>");
        });

        it("should combine the text decorations into one declaration", () => {
            assert.equal(ansiToHtml("\x1b[4;9;53mx", inline), "<span style=\"text-decoration:underline line-through overline\">x</span>");
            assert.equal(ansiToHtml("\x1b[21mx", inline), "<span style=\"text-decoration:underline double\">x</span>");
        });

        it("should use the underline color", () => {
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", inline), "<span style=\"text-decoration:underline;text-decoration-color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[58;5;1mx", inline), "x");
        });

        it("should map the underline color", () => {
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, mapColor: GREEN_RED }),
                "<span style=\"text-decoration:underline;text-decoration-color:rgb(24, 118, 24)\">x</span>");

            // The text, background and underline colors
            let isBg: boolean[] = [];
            ansiToHtml("\x1b[4;31;42;58;5;3mx", {
                mapColor: (color, bg) => {
                    isBg.push(bg);
                    return color;
                }
            });
            assert.deepEqual(isBg, [false, true, false]);
        });

        it("should swap the colors for inverse", () => {
            assert.equal(ansiToHtml("\x1b[7;31;42mx", inline), "<span style=\"color:#00cd00;background-color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[7mx", inline), "<span style=\"color:#000000;background-color:#e5e5e5\">x</span>");
        });

        it("should map the colors by their role before swapping them for inverse, like the classes", () => {
            // The text colors are red and the backgrounds are green, with the index of the color as the blue
            let mapColor = (color: AnsiColor, isBg: boolean): AnsiColor => ({ type: "rgb", r: isBg ? 0 : 255, g: isBg ? 255 : 0, b: (color as any).index });
            assert.equal(ansiToHtml("\x1b[7;31;42mx", { inlineStyles: true, mapColor }), "<span style=\"color:rgb(0, 255, 2);background-color:rgb(255, 0, 1)\">x</span>");
            assert.equal(ansiToHtml("\x1b[7;31;42mx", { mapColor }), "<span class=\"nwchroma-inverse\" style=\"background-color:rgb(255, 0, 1);color:rgb(0, 255, 2)\">x</span>");

            // The default colors, the default background (0) is shown as the text and the default text color (7) as the background
            assert.equal(ansiToHtml("\x1b[7mx", { inlineStyles: true, mapColor }), "<span style=\"color:rgb(0, 255, 0);background-color:rgb(255, 0, 7)\">x</span>");
        });

        it("should only dim the text and not the background", () => {
            assert.equal(ansiToHtml("\x1b[2;31;42mx", inline),
                "<span style=\"color:#cd0000;background-color:#00cd00;color:color-mix(in srgb, #cd0000 60%, transparent)\">x</span>");
            assert.equal(ansiToHtml("\x1b[2;7mx", inline),
                "<span style=\"color:#000000;background-color:#e5e5e5;color:color-mix(in srgb, #000000 60%, transparent)\">x</span>");
        });

        it("should not emit a span for attributes without an inline style", () => {
            assert.equal(ansiToHtml("\x1b[5mx", inline), "x");
        });

        it("should only add the border once when framed and encircled", () => {
            assert.equal(ansiToHtml("\x1b[51mx", inline), "<span style=\"border:1px solid\">x</span>");
            assert.equal(ansiToHtml("\x1b[52mx", inline), "<span style=\"border:1px solid;border-radius:50%\">x</span>");
            assert.equal(ansiToHtml("\x1b[51;52mx", inline), "<span style=\"border:1px solid;border-radius:50%\">x</span>");
            assert.equal(ansiToHtml("\x1b[51;52mx"), "<span class=\"nwchroma-framed nwchroma-encircled\">x</span>");
        });

        it("should not use the palette colors that are not safe CSS values", () => {
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", "red\"><b>"] }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", "red;position:fixed"] }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", "url(javascript:x)"] }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", "rgb(1, 2, 3)"] }), "<span style=\"color:rgb(1, 2, 3)\">x</span>");
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, palette: ["", "red;x"] }), "<span style=\"text-decoration:underline;text-decoration-color:#cd0000\">x</span>");

            // A line terminator, which the HTML theme doesn't keep in its own tags
            arrForEach(["red\n", "red\r", "red\u2028", "red\u2029", "r\ned", "red\f"], (color) => {
                assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", color] }), "<span style=\"color:#cd0000\">x</span>", JSON.stringify(color));
            });

            // Spaces and tabs are kept
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", "rgb(1,\t2, 3)"] }), "<span style=\"color:rgb(1,\t2, 3)\">x</span>");
        });

        it("should use the default color for an empty palette entry", () => {
            // An entry that is an empty string as a string (e.g. []), as an empty string is a missing entry
            let palette: any[] = ["", []];
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[41mx", { inlineStyles: true, palette }), "<span style=\"background-color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, palette }), "<span style=\"text-decoration:underline;text-decoration-color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: { colors: palette } }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", ""] }), "<span style=\"color:#cd0000\">x</span>");
        });

        it("should write the safe palette colors as they are, which are not checked to be colors", () => {
            const red = (color: string) => ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: ["", color] });
            assert.equal(red("banana"), "<span style=\"color:banana\">x</span>");
            assert.equal(red("1px solid"), "<span style=\"color:1px solid\">x</span>");
            assert.equal(red("rgb(foo)"), "<span style=\"color:rgb(foo)\">x</span>");
        });

        it("should only use the palette colors that are CSS colors", () => {
            const red = (color: string) => ansiToHtml("\x1b[31;42mx", { inlineStyles: true, palette: ["", color] });
            const DEFAULT = "<span style=\"color:#cd0000;background-color:#00cd00\">x</span>";

            // A comment or an unclosed function would remove the following declarations
            assert.equal(red("red/*"), DEFAULT);
            assert.equal(red("*/red"), DEFAULT);
            assert.equal(red("rgb(1, 2, 3"), DEFAULT);
            assert.equal(red("red)"), DEFAULT);
            assert.equal(red("url(x"), DEFAULT);
            assert.equal(red("url(https://x.test/x.png)"), DEFAULT);
            assert.equal(red("URL(x)"), DEFAULT);
            assert.equal(red("expression(alert(1))"), DEFAULT);
            assert.equal(red("image-set(x)"), DEFAULT);
            assert.equal(red("x-rgb(1, 2, 3)"), DEFAULT);

            assert.equal(red("#ff5555"), "<span style=\"color:#ff5555;background-color:#00cd00\">x</span>");
            assert.equal(red("currentColor"), "<span style=\"color:currentColor;background-color:#00cd00\">x</span>");
            assert.equal(red("var(--nwchroma-1, #cd0000)"), "<span style=\"color:var(--nwchroma-1, #cd0000);background-color:#00cd00\">x</span>");
            assert.equal(red("RGB(1 2 3 / 50%)"), "<span style=\"color:RGB(1 2 3 / 50%);background-color:#00cd00\">x</span>");
            assert.equal(red("color-mix(in oklch, var(--a) 40%, hsl(0 50% 50%))"),
                "<span style=\"color:color-mix(in oklch, var(--a) 40%, hsl(0 50% 50%));background-color:#00cd00\">x</span>");
        });
    });

    describe("links", () => {
        it("should emit OSC 8 links as anchors", () => {
            assert.equal(ansiToHtml("\x1b]8;;https://x.test\x07d\x1b]8;;\x07"), "<a href=\"https://x.test\" rel=\"noopener noreferrer\">d</a>");
            assert.equal(ansiToHtml("\x1b]8;;https://x.test/?a=1&b=\"2\"\x07d"), "<a href=\"https://x.test/?a=1&amp;b=&quot;2&quot;\" rel=\"noopener noreferrer\">d</a>");
        });

        it("should keep one anchor for runs with the same link", () => {
            assert.equal(ansiToHtml("a\x1b]8;;mailto:x@x.test\x07b\x1b[1mc\x1b]8;;\x07d"),
                "a<a href=\"mailto:x@x.test\" rel=\"noopener noreferrer\">b<span class=\"nwchroma-bold\">c</span></a><span class=\"nwchroma-bold\">d</span>");
        });

        it("should not emit links when disabled", () => {
            assert.equal(ansiToHtml("\x1b]8;;https://x.test\x07d\x1b]8;;\x07", { links: false }), "d");
        });

        it("should only emit links with safe schemes", () => {
            assert.equal(ansiToHtml("\x1b]8;;javascript:alert(1)\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;JavaScript:alert(1)\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;; javascript:alert(1)\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;java\tscript:alert(1)\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;\x0djavascript:alert(1)\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;data:text/html,<script>\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;vbscript:x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;/relative\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///tmp/x\x07d"), "<a href=\"file:///tmp/x\" rel=\"noopener noreferrer\">d</a>");
        });

        it("should only emit the links to local files", () => {
            assert.equal(ansiToHtml("\x1b]8;;FILE:///C:/x\x07d"), "<a href=\"FILE:///C:/x\" rel=\"noopener noreferrer\">d</a>");
            assert.equal(ansiToHtml("\x1b]8;;file:///C:/My%20Files/a.b.txt?x=1#y\x07d"),
                "<a href=\"file:///C:/My%20Files/a.b.txt?x=1#y\" rel=\"noopener noreferrer\">d</a>");
            assert.equal(ansiToHtml("\x1b]8;;file:///home/x/.config/..a/a..\x07d"), "<a href=\"file:///home/x/.config/..a/a..\" rel=\"noopener noreferrer\">d</a>");

            // Only "file:///" followed by a path, as a browser reads the host of "file:/tmp/x" as "tmp"
            assert.equal(ansiToHtml("\x1b]8;;file:/tmp/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:/evil.test/share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;FILE://localhost/C:/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///\x07d"), "d");

            // Non-ASCII or invisible characters, which a browser may read as a slash or remove
            assert.equal(ansiToHtml("\x1b]8;;file:/\u2044\u2044evil.test\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///\u2044\u2044evil.test\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:/\u200bevil.test/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///\u200b/evil.test/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a\u00a0b\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a\u00adb\x07d"), "d");

            // The dot segments, "//" and encoded dots and slashes, which may be normalized to another host
            // (e.g. "file:///a/..//evil.test/x" is "file:////evil.test/x")
            assert.equal(ansiToHtml("\x1b]8;;file:///a/..//evil.test/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///../evil.test/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a/./b\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a/..\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a/.?x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a/b//c\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a/%2e%2E//evil.test/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a%2Fb\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///a%5cb\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///C:\\x\x07d"), "d");

            // A file on another host (e.g. a UNC share) would connect to it
            assert.equal(ansiToHtml("\x1b]8;;file://attacker.example/share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:////attacker.example/share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:\\\\attacker.example\\share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:/\\attacker.example\\share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:/\t/attacker.example/share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file:///\n/attacker.example/share\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file://localhost.attacker.example/x\x07d"), "d");
            assert.equal(ansiToHtml("\x1b]8;;file://localhost:445/x\x07d"), "d");
        });

        it("should only emit the links of up to 2083 characters when HTML-escaped", () => {
            let url = "https://x.test/" + strRepeat("a", 2083 - 15);
            assert.equal(ansiToHtml("\x1b]8;;" + url + "\x07d"), "<a href=\"" + url + "\" rel=\"noopener noreferrer\">d</a>");
            assert.equal(ansiToHtml("\x1b]8;;" + url + "a\x07d"), "d");

            // The escaped length, as an anchor may be emitted again by the HTML theme
            assert.equal(ansiToHtml("\x1b]8;;https://x.test/" + strRepeat("\"", 400) + "\x07d"), "d");
        });

        it("should remove the control characters of a link, like the text", () => {
            const LINK = (url: string) => "<a href=\"" + url + "\" rel=\"noopener noreferrer\">d</a>";
            arrForEach(["\x00", "\x01", "\x0b", "\x1f", "\x7f", "\x80", "\x85"], (ctl) => {
                assert.equal(ansiToHtml("\x1b]8;;https://x.test/a" + ctl + "b\x07d\x1b]8;;\x07"), LINK("https://x.test/ab"), "https");
                assert.equal(ansiToHtml("\x1b]8;;http://x.test/" + ctl + "\x07d"), LINK("http://x.test/"), "http");
                assert.equal(ansiToHtml("\x1b]8;;mailto:a" + ctl + "@b.test\x07d"), LINK("mailto:a@b.test"), "mailto");
                assert.equal(ansiToHtml("\x1b]8;;ftp://x" + ctl + ".test/\x07d"), LINK("ftp://x.test/"), "ftp");
                assert.equal(ansiToHtml("\x1b]8;;file:///a" + ctl + "b\x07d"), LINK("file:///ab"), "file");
                assert.equal(createAnsiToHtmlParser().push("\x1b]8;;https://x.test/a" + ctl + "b\x07d"), LINK("https://x.test/ab"), "parser");
            });

            // The ASCII whitespace is kept, like in the text
            assert.equal(ansiToHtml("\x1b]8;;https://x.test/a\tb\x07d"), LINK("https://x.test/a\tb"));
        });

        it("should check the link without its control characters, so that they can't hide or forge a scheme", () => {
            const LINK = (url: string) => "<a href=\"" + url + "\" rel=\"noopener noreferrer\">d</a>";
            arrForEach(["\x00", "\x01", "\x0b", "\x1f", "\x7f", "\x80", "\x85"], (ctl) => {
                // A scheme that is not safe is found when the controls are removed
                assert.equal(ansiToHtml("\x1b]8;;java" + ctl + "script:alert(1)\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;" + ctl + "javascript:alert(1)\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;javascript" + ctl + ":alert(1)\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;da" + ctl + "ta:text/html,x\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;vbscript" + ctl + ":x\x07d"), "d");

                // And a safe scheme only after they're removed is the link that is written
                assert.equal(ansiToHtml("\x1b]8;;ht" + ctl + "tps://x.test/a\x07d"), LINK("https://x.test/a"));
                assert.equal(ansiToHtml("\x1b]8;;" + ctl + "https://x.test/a\x07d"), LINK("https://x.test/a"));

                // The file links are checked in the same way, so a control doesn't make a link to another host
                assert.equal(ansiToHtml("\x1b]8;;file:/" + ctl + "/evil.test/share\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;file:///" + ctl + "/evil.test/x\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;file:///a/" + ctl + "./b\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;file:///a/." + ctl + "./b\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;file:///a/%2" + ctl + "e./b\x07d"), "d");
                assert.equal(ansiToHtml("\x1b]8;;file:///a/" + ctl + "/b\x07d"), "d");
            });

            // A link that only has controls isn't a link
            assert.equal(ansiToHtml("\x1b]8;;\x01\x7f\x07d\x1b]8;;\x07"), "d");

            // The limit is of the link that is written
            let url = "https://x.test/" + strRepeat("a", 2083 - 15);
            assert.equal(ansiToHtml("\x1b]8;;" + url + strRepeat("\x01", 100) + "\x07d"), LINK(url));
            assert.equal(ansiToHtml("\x1b]8;;" + url + "a\x01\x07d"), "d");

            // With the links option, and in the parser (with its check on each new link)
            assert.equal(ansiToHtml("\x1b]8;;https://x.test/\x01\x07d", { links: false }), "d");
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b]8;;java\x01script:alert(1)\x07d"), "d");
            assert.equal(parser.push("\x1b]8;;https://x.test/\x01\x07e"), "<a href=\"https://x.test/\" rel=\"noopener noreferrer\">e</a>");
        });

        it("should keep one anchor for the runs of a link with many style changes", () => {
            let url = "https://x.test/" + strRepeat("a", 2000);
            let html = ansiToHtml("\x1b]8;;" + url + "\x07" + strRepeat("\x1b[1mx\x1b[22my", 800) + "\x1b]8;;\x07");
            assert.equal(html, "<a href=\"" + url + "\" rel=\"noopener noreferrer\">" + strRepeat("<span class=\"nwchroma-bold\">x</span>y", 800) + "</a>");
        });

        it("should only convert a link once for its runs", () => {
            // The links option is read when a link is converted
            let count = 0;
            let options = {
                get links() {
                    count++;
                    return true;
                }
            };

            ansiToHtml("\x1b]8;;https://x.test/a\x07" + strRepeat("\x1b[1mx\x1b[22my", 100) + "\x1b]8;;\x07z\x1b]8;;https://x.test/b\x07" +
                strRepeat("\x1b[1mx\x1b[22my", 100), options);
            assert.equal(count, 2);
        });
    });

    describe("mapColor", () => {
        it("should only use the whole numbers 0-255 of the mapped colors", () => {
            let mapColor = (): AnsiColor => ({ type: "rgb", r: "0);background-image:url(https://evil.test/x);x:(" as any, g: 0, b: 0 });
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor }), "<span style=\"color:rgb(0, 0, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, mapColor }), "<span style=\"color:rgb(0, 0, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, mapColor }),
                "<span style=\"text-decoration:underline;text-decoration-color:rgb(0, 0, 0)\">x</span>");

            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "rgb", r: 300, g: -5, b: 1.7 }) }), "<span style=\"color:rgb(255, 0, 1)\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "ansi256", index: "1;x" as any }) }), "<span style=\"color:rgb(0, 0, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "basic", index: "constructor" as any }) }), "<span class=\"nwchroma-fg-0\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "x" as any, index: 208 }) }), "<span style=\"color:rgb(255, 135, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { mapColor: () => ({ type: "basic", index: 2 }) }), "<span class=\"nwchroma-fg-2\">x</span>");
        });

        it("should not render (or throw for) a mapped color that is null", () => {
            let mapColor = (): AnsiColor => null as any;
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { mapColor }), "<span class=\"nwchroma-underline\">x</span>");
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, mapColor }), "<span style=\"text-decoration:underline\">x</span>");
            assert.equal(ansiToHtml("\x1b[1;31;42mx", { mapColor }), "<span class=\"nwchroma-bold\">x</span>");
            assert.equal(ansiToHtml("\x1b[7;31mx", { inlineStyles: true, mapColor }), "x");
            assert.equal(ansiToHtml("\x1b[4;58;5;1mx", { inlineStyles: true, mapColor: () => undefined as any }), "<span style=\"text-decoration:underline\">x</span>");

            // Only the underline color
            let ulNull = (color: AnsiColor): AnsiColor => (color.type === "basic" && color.index === 3 ? null : color) as any;
            assert.equal(ansiToHtml("\x1b[4;31;58;5;3mx", { mapColor: ulNull }), "<span class=\"nwchroma-underline nwchroma-fg-1\">x</span>");
        });
    });

    describe("palette", () => {
        it("should use the colors of a palette object", () => {
            const palette = { colors: ["", "#ff5555"] };
            assert.equal(ansiToHtml("\x1b[31;42mx", { inlineStyles: true, palette }), "<span style=\"color:#ff5555;background-color:#00cd00\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: { colors: ["", "red;x"] } }), "<span style=\"color:#cd0000\">x</span>");
            assert.equal(ansiToHtml("\x1b[31mx", { inlineStyles: true, palette: { colors: null as any } }), "<span style=\"color:#cd0000\">x</span>");
        });
    });

    describe("inverse", () => {
        it("should show the same colors with classes and inline styles as the ANSI output", () => {
            assert.equal(ansiToHtml("\x1b[7m\x1b[38;5;208mx"), "<span class=\"nwchroma-inverse\" style=\"background-color:rgb(255, 135, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[7m\x1b[38;5;208mx", { inlineStyles: true }), "<span style=\"color:#000000;background-color:rgb(255, 135, 0)\">x</span>");
        });
    });

    describe("createAnsiToHtmlParser", () => {
        it("should carry the style from one chunk to the next", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b[31mred"), "<span class=\"nwchroma-fg-1\">red</span>");
            assert.equal(parser.push(" still <red>"), "<span class=\"nwchroma-fg-1\"> still &lt;red&gt;</span>");
            assert.deepEqual(parser.state(), { fg: { type: "basic", index: 1 } });
            assert.equal(parser.push("\x1b[0m plain"), " plain");
        });

        it("should match the documented example", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b[31mred\x1b"), "<span class=\"nwchroma-fg-1\">red</span>");
            assert.equal(parser.push("[1m bold"), "<span class=\"nwchroma-bold nwchroma-fg-1\"> bold</span>");
            assert.deepEqual(parser.state(), { fg: { type: "basic", index: 1 }, bold: true });
        });

        it("should hold back an escape sequence that is split across the chunks", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b"), "a");
            assert.equal(parser.push("[31mred"), "<span class=\"nwchroma-fg-1\">red</span>");

            // ansiToHtml would show the rest of the sequence
            assert.equal(ansiToHtml("a\x1b") + ansiToHtml("[31mred"), "a[31mred");
        });

        it("should hold back the first half of a surrogate pair (e.g. an emoji) that is split across the chunks", () => {
            let value = "\x1b[31m\ud83d\ude00";
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push(value.substring(0, 6)), "");
            assert.equal(parser.push(value.substring(6)), "<span class=\"nwchroma-fg-1\">\ud83d\ude00</span>");
            assert.equal(parser.end(), "");

            // A first half without the other one is not lost
            assert.equal(parser.push("a\ud83d"), "<span class=\"nwchroma-fg-1\">a</span>");
            assert.equal(parser.end(), "<span class=\"nwchroma-fg-1\">\ud83d</span>");
        });

        it("should complete the HTML of each chunk, and open a link again in the next chunk", () => {
            const LINK = "<a href=\"https://x.test/a\" rel=\"noopener noreferrer\">";
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("x\x1b]8;;https://x.te"), "x");
            assert.equal(parser.push("st/a\x07\x1b[1mli"), LINK + "<span class=\"nwchroma-bold\">li</span></a>");
            assert.equal(parser.push("nk\x1b[22m!"), LINK + "<span class=\"nwchroma-bold\">nk</span>!</a>");
            assert.equal(parser.push("\x1b]8;;\x07 after"), " after");
            assert.deepEqual(parser.state(), {});
        });

        it("should use the options", () => {
            let parser = createAnsiToHtmlParser({ inlineStyles: true, links: false });
            assert.equal(parser.push("\x1b]8;;https://x.test\x07\x1b[31m"), "");
            assert.equal(parser.push("d"), "<span style=\"color:#cd0000\">d</span>");
            assert.equal(createAnsiToHtmlParser({ palette: { colors: ["", "#ff5555"] }, inlineStyles: true }).push("\x1b[31mx"),
                "<span style=\"color:#ff5555\">x</span>");
        });

        it("should start with the state", () => {
            let parser = createAnsiToHtmlParser(undefined, { bold: true, link: "https://x.test" });
            assert.equal(parser.push("x"), "<a href=\"https://x.test\" rel=\"noopener noreferrer\"><span class=\"nwchroma-bold\">x</span></a>");
            assert.equal(parser.push(null as any), "");
        });
    });

    describe("createAnsiToHtmlParser end", () => {
        it("should return the HTML of a string that is never ended, like ansiToHtml", () => {
            // Without its introducer, like the HTML theme
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b[31mdone \x1b]0;never <ended>"), "<span class=\"nwchroma-fg-1\">done </span>");
            assert.equal(parser.end(), "<span class=\"nwchroma-fg-1\">0;never &lt;ended&gt;</span>");
            assert.equal(ansiToHtml("\x1b[31mdone \x1b]0;never <ended>"), "<span class=\"nwchroma-fg-1\">done 0;never &lt;ended&gt;</span>");
        });

        it("should match the documented examples", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b[31mdone \x1b]0;never ended"), "<span class=\"nwchroma-fg-1\">done </span>");
            assert.equal(parser.end(), "<span class=\"nwchroma-fg-1\">0;never ended</span>");

            parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b[31mred\x1b"), "<span class=\"nwchroma-fg-1\">red</span>");
            assert.equal(parser.push("[1m bold"), "<span class=\"nwchroma-bold nwchroma-fg-1\"> bold</span>");
            assert.equal(parser.end(), "");

            // The Themes.md example
            assert.equal(parser.push(" \x1b]0;never ended"), "<span class=\"nwchroma-bold nwchroma-fg-1\"> </span>");
            assert.equal(parser.end(), "<span class=\"nwchroma-bold nwchroma-fg-1\">0;never ended</span>");
        });

        it("should drop a string that is not ended and is longer than 4096 characters, unlike ansiToHtml", () => {
            let long = strRepeat("x", 4097);
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b]0;" + long), "a");
            assert.equal(parser.push(" the output after it"), "");
            assert.equal(parser.end(), "");
            assert.equal(ansiToHtml("a\x1b]0;" + long + " the output after it"), "a0;" + long + " the output after it");

            // A string of up to 4096 characters (with its introducer) is kept by end()
            let kept = strRepeat("x", 4092);
            parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b]0;" + kept), "a");
            assert.equal(parser.end(), "0;" + kept);

            // The output is only dropped until the next escape sequence ends the string
            parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b]0;" + long), "a");
            assert.equal(parser.push("b\x1b[1mc"), "<span class=\"nwchroma-bold\">c</span>");
            assert.equal(parser.end(), "");
        });

        it("should return an empty string when nothing is held back", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.end(), "");
            assert.equal(parser.push("a"), "a");
            assert.equal(parser.end(), "");
        });

        it("should drop an incomplete CSI, like ansiToHtml", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b[3"), "a");
            assert.equal(parser.end(), "");
            assert.equal(ansiToHtml("a\x1b[3"), "a");

            assert.equal(parser.push("b\x1b"), "b");
            assert.equal(parser.end(), "");
        });

        it("should keep the style and link for the next output", () => {
            const LINK = "<a href=\"https://x.test\" rel=\"noopener noreferrer\">";
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x1b]8;;https://x.test\x07\x1b[1ma\x1b]0;title"), LINK + "<span class=\"nwchroma-bold\">a</span></a>");
            assert.equal(parser.end(), LINK + "<span class=\"nwchroma-bold\">0;title</span></a>");
            assert.deepEqual(parser.state(), { bold: true, link: "https://x.test" });

            // The parser can be used again
            assert.equal(parser.push("b"), LINK + "<span class=\"nwchroma-bold\">b</span></a>");
            assert.equal(parser.end(), "");
        });

        it("should use the options", () => {
            let parser = createAnsiToHtmlParser({ inlineStyles: true, links: false });
            assert.equal(parser.push("\x1b]8;;https://x.test\x07\x1b[31ma\x1b]0;<b>"), "<span style=\"color:#cd0000\">a</span>");
            assert.equal(parser.end(), "<span style=\"color:#cd0000\">0;&lt;b&gt;</span>");
        });
    });

    describe("inverse with classes", () => {
        it("should swap the inline colors, as the stylesheet only swaps the classes", () => {
            assert.equal(ansiToHtml("\x1b[7;38;5;208mx"), "<span class=\"nwchroma-inverse\" style=\"background-color:rgb(255, 135, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[7;31;48;5;208mx"), "<span class=\"nwchroma-inverse nwchroma-fg-1\" style=\"color:rgb(255, 135, 0)\">x</span>");
            assert.equal(ansiToHtml("\x1b[7;31mx", { mapColor: (color) => ({ type: "rgb", r: 1, g: 2, b: 3 }) }),
                "<span class=\"nwchroma-inverse\" style=\"background-color:rgb(1, 2, 3)\">x</span>");
        });

        it("should dim the swapped text color", () => {
            assert.equal(ansiToHtml("\x1b[2;7;31;48;5;208mx"),
                "<span class=\"nwchroma-dim nwchroma-inverse nwchroma-fg-1\" style=\"color:rgb(255, 135, 0);color:color-mix(in srgb, rgb(255, 135, 0) 60%, transparent)\">x</span>");
        });
    });

    describe("escaping", () => {
        it("should escape the class prefix", () => {
            assert.equal(ansiToHtml("\x1b[1mx", { classPrefix: "a\"b<" }), "<span class=\"a&quot;b&lt;bold\">x</span>");
        });

        it("should ignore an incomplete escape sequence at the end", () => {
            assert.equal(ansiToHtml("a\x1b[3"), "a");
            assert.equal(ansiToHtml("a\x1b"), "a");
        });

        it("should keep an unended string at the end as text, like stripAnsi (without its introducer)", () => {
            assert.equal(ansiToHtml("\x1b[31ma\x1b]8;;https://x/<b>"), "<span class=\"nwchroma-fg-1\">a8;;https://x/&lt;b&gt;</span>");
            assert.equal(ansiToHtml("x \x1b]0;t"), "x 0;t");
            assert.equal(ansiToHtml("\x9d0;t"), "0;t");
            assert.equal(ansiToHtml("a\x1bPdcs"), "adcs");
        });

        it("should remove the whole introducer of a string that is not ended, like the plain theme", () => {
            arrForEach(["\x1b]", "\x1bP", "\x1bX", "\x1b^", "\x1b_", "\x9d", "\x90", "\x98", "\x9e", "\x9f"], (intro) => {
                assert.equal(ansiToHtml("a" + intro + "0;t"), "a0;t", JSON.stringify(intro));
                let parser = createAnsiToHtmlParser();
                assert.equal(parser.push("a" + intro + "0;t"), "a", JSON.stringify(intro));
                assert.equal(parser.end(), "0;t", JSON.stringify(intro));
            });

            // The plain theme example, also when it's split across chunks
            assert.equal(ansiToHtml("a\x1b]0;title"), "a0;title");
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x1b"), "a");
            assert.equal(parser.push("]0;title"), "");
            assert.equal(parser.end(), "0;title");

            // The characters of the introducer are only removed with its ESC
            assert.equal(ansiToHtml("a]P^_b"), "a]P^_b");
            assert.equal(ansiToHtml("\x1b]0;t\x1b]0;u"), "0;u");

            // Only the ESC of any other sequence that is not complete is removed
            assert.equal(ansiToHtml("\x1b[3\x7fm"), "[3m");
            assert.equal(ansiToHtml("a\x1b(\x1b[0mb"), "a(b");
        });
    });

    describe("control characters", () => {
        // eslint-disable-next-line no-control-regex
        const CONTROL = /[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/;

        it("should remove the control characters that HTML doesn't allow in the text, like the HTML theme", () => {
            // A BEL, NUL, VT, DEL or other C0 control that is not in a sequence
            assert.equal(ansiToHtml("a\x07b\x00c\x0bd"), "abcd");
            assert.equal(ansiToHtml("\x1b[31ma\x7fb\x01\x08\x0e\x1fc"), "<span class=\"nwchroma-fg-1\">abc</span>");

            // The ESC or C1 control of a sequence that is not complete, or has an invalid character
            assert.equal(ansiToHtml("\x1b[3\x7fm"), "[3m");
            assert.equal(ansiToHtml("a\x1b(\x1b[0mb"), "a(b");
            assert.equal(ansiToHtml("\x1b[31\x07mx"), "mx");

            // The ASCII whitespace is kept
            assert.equal(ansiToHtml("a\tb\nc\fd\re\r\n"), "a\tb\nc\fd\re\r\n");
        });

        it("should not write a run (or a link) that only has control characters", () => {
            assert.equal(ansiToHtml("\x1b[31m\x07\x1b[0mx"), "x");
            assert.equal(ansiToHtml("\x1b]8;;https://x.test\x07\x00\x1b]8;;\x07x"), "x");
            assert.equal(ansiToHtml("\x1b]8;;https://x.test\x07a\x1b[1m\x7f\x1b[22mb\x1b]8;;\x07"), "<a href=\"https://x.test\" rel=\"noopener noreferrer\">ab</a>");
        });

        it("should remove the control characters in the output of a parser", () => {
            let parser = createAnsiToHtmlParser();
            assert.equal(parser.push("a\x07b\x1b[31m\x00c"), "ab<span class=\"nwchroma-fg-1\">c</span>");
            assert.equal(parser.push(" \x1b]0;never"), "<span class=\"nwchroma-fg-1\"> </span>");
            assert.equal(parser.end(), "<span class=\"nwchroma-fg-1\">0;never</span>");

            parser = createAnsiToHtmlParser();
            assert.equal(parser.push("\x9d0;t"), "");
            assert.equal(parser.end(), "0;t");
            assert.equal(parser.push("\x1b[3\x7fm\x0b"), "[3m");
        });

        it("should never write a control character other than tab, LF, FF and CR", () => {
            const VALUES = [
                "a\x07b", "a\x00b", "a\x1bb", "a\x9bb", "a\x7fb", "a\x85b", "a\x0bb", "a\x01b", "\x1b]0;never", "\x1b[31\x07m", "\x1bP\x07x",
                "\x9d0;t", "a\x1b", "\x1b(", "\x1b[3\x7fm", "\x1b]8;;http://x\x07l\x1b]8;;\x07\x07", "\x1b[1m\x9f\x1b\\x", "\x90p", "\x98\x18x"
            ];

            arrForEach(VALUES, (value) => {
                let parser = createAnsiToHtmlParser({ inlineStyles: true });
                let html = ansiToHtml(value) + parser.push(value) + parser.push(value) + parser.end();
                assert.isFalse(CONTROL.test(html), JSON.stringify(value) + ": " + JSON.stringify(html));
            });
        });
    });
});
