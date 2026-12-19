/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { parseAnsiStyles, createAnsiStyleParser, AnsiColor } from "../../../src/ansi/parseAnsiStyles";
import { red, bold, blue, underline, framed, encircled } from "../../../src/index";
import { setColorLevel } from "../../../src/utils/supported";
import { stripAnsi } from "../../../src/ansi/stripAnsi";
import { ColorLevel } from "../../../src/enums/ColorLevel";

function basic(index: number): AnsiColor {
    return { type: "basic", index };
}

describe("parseAnsiStyles", () => {
    describe("plain text and resets", () => {
        it("should return a single unstyled run for plain text", () => {
            assert.deepEqual(parseAnsiStyles("plain"), [{ text: "plain", style: {} }]);
        });

        it("should return no runs for an empty, null or undefined value", () => {
            assert.deepEqual(parseAnsiStyles(""), []);
            assert.deepEqual(parseAnsiStyles(null as any), []);
            assert.deepEqual(parseAnsiStyles(undefined as any), []);
            assert.deepEqual(parseAnsiStyles("\x1b[31m\x1b[0m"), []);
        });

        it("should parse the string \"undefined\" as text", () => {
            assert.deepEqual(parseAnsiStyles("undefined"), [{ text: "undefined", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[1mundefined"), [{ text: "undefined", style: { bold: true } }]);
            assert.deepEqual(createAnsiStyleParser().push("undefined"), [{ text: "undefined", style: {} }]);
        });

        it("should apply resets as terminals do", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[1;31mFAIL\x1b[22m still red\x1b[0m plain"), [
                { text: "FAIL", style: { fg: basic(1), bold: true } },
                { text: " still red", style: { fg: basic(1) } },
                { text: " plain", style: {} }
            ]);
        });

        it("should drop the escape sequences that are interrupted by another one, as a terminal does", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[31\x1b[32mx"), [{ text: "x", style: { fg: basic(2) } }]);
            assert.deepEqual(parseAnsiStyles("\x1b]0;title\x1b[1mbold"), [{ text: "bold", style: { bold: true } }]);
            assert.deepEqual(parseAnsiStyles("\x1b]0;ti\x7ftle\x07after"), [{ text: "after", style: {} }]);

            // An interrupted link is ignored
            assert.deepEqual(parseAnsiStyles("\x1b]8;;https://example.com\x1b[1mx"), [{ text: "x", style: { bold: true } }]);
        });

        it("should cancel a sequence with CAN or SUB, as a terminal does", () => {
            assert.deepEqual(parseAnsiStyles("a\x1b]0;t\x18visible"), [{ text: "avisible", style: {} }]);
            assert.deepEqual(parseAnsiStyles("a\x1b[31\x1ab"), [{ text: "ab", style: {} }]);

            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("a\x1b]0;t"), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("itle\x18visible"), [{ text: "visible", style: {} }]);
        });

        it("should not include an ESC of an incomplete sequence in the text", () => {
            assert.deepEqual(parseAnsiStyles("a\x1b\x1b[31mb"), [{ text: "a", style: {} }, { text: "b", style: { fg: basic(1) } }]);
            assert.deepEqual(parseAnsiStyles("a\x1b[31\nB"), [{ text: "a\nB", style: {} }]);
            assert.deepEqual(parseAnsiStyles("a\x1b[31\x18b"), [{ text: "ab", style: {} }]);
            assert.deepEqual(parseAnsiStyles("a\x1b[1 2mb"), [{ text: "ab", style: {} }]);

            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("a\x1b[1 2"), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("mb"), [{ text: "b", style: {} }]);
        });

        it("should parse the SOS payload in the same way when the value is split", () => {
            let value = "\x98abc\x9b31mdef\x9cX";
            let expected = parseAnsiStyles(value);
            assert.deepEqual(expected, [{ text: "defX", style: { fg: basic(1) } }]);
            for (let lp = 1; lp < value.length; lp++) {
                let parser = createAnsiStyleParser();
                let runs = parser.push(value.substring(0, lp)).concat(parser.push(value.substring(lp)));

                // The same text with the same style for each character
                let styles: string[] = [];
                let expectedStyles: string[] = [];
                arrForEach(runs, (run) => {
                    arrForEach(run.text.split(""), (char) => {
                        styles.push(char + JSON.stringify(run.style));
                    });
                });
                arrForEach(expected, (run) => {
                    arrForEach(run.text.split(""), (char) => {
                        expectedStyles.push(char + JSON.stringify(run.style));
                    });
                });

                assert.deepEqual(styles, expectedStyles, "Split at " + lp);
                assert.deepEqual(parser.state(), { fg: basic(1) }, "Split at " + lp);
            }
        });

        it("should treat an empty parameter list and empty parameters as reset", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[1ma\x1b[mb"), [
                { text: "a", style: { bold: true } },
                { text: "b", style: {} }
            ]);
            assert.deepEqual(parseAnsiStyles("\x1b[1;;31mx"), [{ text: "x", style: { fg: basic(1) } }]);
        });

        it("should reset bold and dim with 22", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[1;2ma\x1b[22mb"), [
                { text: "a", style: { bold: true, dim: true } },
                { text: "b", style: {} }
            ]);
        });

        it("should turn each attribute on and off", () => {
            let on = parseAnsiStyles("\x1b[3;5;7;8;9;53;51;52mx")[0].style;
            assert.deepEqual(on, {
                italic: true, blink: true, inverse: true, hidden: true, strikethrough: true,
                overlined: true, framed: true, encircled: true
            });

            assert.deepEqual(parseAnsiStyles("\x1b[3;5;7;8;9;53;51;52m\x1b[23;25;27;28;29;55;54mx"), [{ text: "x", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[6mx")[0].style, { blink: true });
        });
    });

    describe("underline", () => {
        it("should handle single, double and the ITU underline styles", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[4mx")[0].style, { underline: true });
            assert.deepEqual(parseAnsiStyles("\x1b[21mx")[0].style, { underline: "double" });
            assert.deepEqual(parseAnsiStyles("\x1b[4:2mx")[0].style, { underline: "double" });
            assert.deepEqual(parseAnsiStyles("\x1b[4:3mx")[0].style, { underline: true });
            assert.deepEqual(parseAnsiStyles("\x1b[4m\x1b[4:0mx")[0].style, {});
            assert.deepEqual(parseAnsiStyles("\x1b[21m\x1b[24mx")[0].style, {});
        });
    });

    describe("colors", () => {
        it("should resolve the basic and bright colors", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[30;47mx")[0].style, { fg: basic(0), bg: basic(7) });
            assert.deepEqual(parseAnsiStyles("\x1b[91;107mx")[0].style, { fg: basic(9), bg: basic(15) });
            assert.deepEqual(parseAnsiStyles("\x1b[31;41m\x1b[39;49mx")[0].style, {});
        });

        it("should ignore unknown codes", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[38m\x1b[98;108;150;10;73mx")[0].style, {});
        });

        it("should resolve the extended colors in the semicolon form", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[38;5;9mx"), [{ text: "x", style: { fg: basic(9) } }]);
            assert.deepEqual(parseAnsiStyles("\x1b[38;5;208mx\x1b[48;5;244my"), [
                { text: "x", style: { fg: { type: "ansi256", index: 208 } } },
                { text: "y", style: { fg: { type: "ansi256", index: 208 }, bg: { type: "ansi256", index: 244 } } }
            ]);
            assert.deepEqual(parseAnsiStyles("\x1b[38;2;10;20;30mx")[0].style, { fg: { type: "rgb", r: 10, g: 20, b: 30 } });
            assert.deepEqual(parseAnsiStyles("\x1b[58;5;1;4mx")[0].style, { ul: basic(1), underline: true });
            assert.deepEqual(parseAnsiStyles("\x1b[58;5;1m\x1b[59mx")[0].style, {});
        });

        it("should resolve the extended colors in the ITU colon form", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[38:5:208mx")[0].style, { fg: { type: "ansi256", index: 208 } });
            assert.deepEqual(parseAnsiStyles("\x1b[38:2::10:20:30mx"), [{ text: "x", style: { fg: { type: "rgb", r: 10, g: 20, b: 30 } } }]);
            assert.deepEqual(parseAnsiStyles("\x1b[48:2:10:20:30mx")[0].style, { bg: { type: "rgb", r: 10, g: 20, b: 30 } });
        });

        it("should ignore malformed or out of range extended colors", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[32m\x1b[38;5mx"), [{ text: "x", style: { fg: basic(2) } }]);
            assert.deepEqual(parseAnsiStyles("\x1b[38;2;300;0;0mx"), [{ text: "x", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[38;5;256mx"), [{ text: "x", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[38:2:1:2mx"), [{ text: "x", style: {} }]);
        });

        it("should continue with the parameters after an extended color", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[38;5;208;1mx")[0].style, { fg: { type: "ansi256", index: 208 }, bold: true });
            assert.deepEqual(parseAnsiStyles("\x1b[38;2;1;2;3;4mx")[0].style, { fg: { type: "rgb", r: 1, g: 2, b: 3 }, underline: true });
            assert.deepEqual(parseAnsiStyles("\x1b[38;9;1mx")[0].style, { bold: true });
        });
    });

    describe("other sequences", () => {
        it("should drop non-SGR sequences without changing the style", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[2K\x1b[1G\x1b[?25lline"), [{ text: "line", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[31m\x1b[2 q\x1b(Bx"), [{ text: "x", style: { fg: basic(1) } }]);
        });

        it("should drop string sequences, as stripAnsi does", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[31m\x1bPq#0\x1b\\x\x1b]0;title\x07y"), [{ text: "xy", style: { fg: basic(1) } }]);
        });

        it("should not apply SGR codes with private parameters", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[?1mx"), [{ text: "x", style: {} }]);
        });

        it("should treat the 8-bit CSI as ESC [", () => {
            assert.deepEqual(parseAnsiStyles("\x9b31mx"), [{ text: "x", style: { fg: basic(1) } }]);
        });
    });

    describe("hyperlinks", () => {
        it("should report OSC 8 links via the link style", () => {
            assert.deepEqual(parseAnsiStyles("see \x1b]8;;https://x.test\x07docs\x1b]8;;\x07 now"), [
                { text: "see ", style: {} },
                { text: "docs", style: { link: "https://x.test" } },
                { text: " now", style: {} }
            ]);
        });

        it("should support the ST terminators, 8-bit OSC and link params", () => {
            assert.deepEqual(parseAnsiStyles("\x1b]8;id=1;https://x.test\x1b\\a\x9d8;;\x9cb"), [
                { text: "a", style: { link: "https://x.test" } },
                { text: "b", style: {} }
            ]);
        });

        it("should keep the link on an SGR reset", () => {
            assert.deepEqual(parseAnsiStyles("\x1b]8;;https://x.test\x07\x1b[1ma\x1b[0mb"), [
                { text: "a", style: { bold: true, link: "https://x.test" } },
                { text: "b", style: { link: "https://x.test" } }
            ]);
        });
    });

    describe("merging and state", () => {
        it("should merge neighbouring runs with the same style", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[31mone \x1b[31mtwo"), [{ text: "one two", style: { fg: basic(1) } }]);
            assert.deepEqual(parseAnsiStyles("\x1b[1;31ma\x1b[0;31;1mb"), [{ text: "ab", style: { fg: basic(1), bold: true } }]);
        });

        it("should start with the passed style without changing it", () => {
            let state = { fg: basic(1) };
            assert.deepEqual(parseAnsiStyles("b", state), [{ text: "b", style: { fg: basic(1) } }]);
            parseAnsiStyles("\x1b[32mb", state);
            assert.deepEqual(state, { fg: basic(1) });
        });

        it("should carry the style between chunks with createAnsiStyleParser", () => {
            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("\x1b[31ma"), [{ text: "a", style: { fg: basic(1) } }]);
            assert.deepEqual(parser.push("b"), [{ text: "b", style: { fg: basic(1) } }]);
            assert.deepEqual(parser.push("\x1b[1m"), []);
            assert.deepEqual(parser.state(), { fg: basic(1), bold: true });
            assert.deepEqual(parser.push("\x1b[0mc"), [{ text: "c", style: {} }]);
        });

        it("should start createAnsiStyleParser with the passed style", () => {
            let parser = createAnsiStyleParser({ bold: true });
            assert.deepEqual(parser.push("a"), [{ text: "a", style: { bold: true } }]);
        });

        it("should not let the returned styles change the parser state", () => {
            let parser = createAnsiStyleParser();
            let runs = parser.push("\x1b[31ma");
            (runs[0].style.fg as any).index = 4;
            runs[0].style.bold = true;
            assert.deepEqual(parser.state(), { fg: basic(1) });
        });
    });

    describe("chromacon output", () => {
        beforeEach(() => {
            setColorLevel(ColorLevel.Basic);
        });

        afterEach(() => {
            setColorLevel(ColorLevel.AutoDetect);
        });

        it("should resolve the styles of nested chromacon colors and styles", () => {
            assert.deepEqual(parseAnsiStyles(red("Red " + bold(blue("blue")) + " " + underline("red"))), [
                { text: "Red ", style: { fg: basic(1) } },
                { text: "blue", style: { fg: basic(4), bold: true } },
                { text: " ", style: { fg: basic(1) } },
                { text: "red", style: { fg: basic(1), underline: true } }
            ]);
        });

        it("should resolve framed and encircled", () => {
            assert.deepEqual(parseAnsiStyles(framed("a") + encircled("b")), [
                { text: "a", style: { framed: true } },
                { text: "b", style: { encircled: true } }
            ]);
        });
    });

    describe("leading zeros", () => {
        it("should accept leading zeros in the extended color mode", () => {
            assert.deepEqual(parseAnsiStyles("\x1b[38;05;208mx")[0].style, { fg: { type: "ansi256", index: 208 } });
            assert.deepEqual(parseAnsiStyles("\x1b[38;02;1;2;3mx")[0].style, { fg: { type: "rgb", r: 1, g: 2, b: 3 } });
            assert.deepEqual(parseAnsiStyles("\x1b[38:05:208mx")[0].style, { fg: { type: "ansi256", index: 208 } });
            assert.deepEqual(parseAnsiStyles("\x1b[0031;38;5;0208mx")[0].style, { fg: { type: "ansi256", index: 208 } });
        });
    });

    describe("incomplete sequences", () => {
        it("should drop an incomplete CSI at the end, and keep a string that is not ended (like stripAnsi)", () => {
            assert.deepEqual(parseAnsiStyles("a\x1b[3"), [{ text: "a", style: {} }]);
            assert.deepEqual(parseAnsiStyles("a\x1b"), [{ text: "a", style: {} }]);
            assert.deepEqual(parseAnsiStyles("a\x1b]8;;https://x"), [{ text: "a\x1b]8;;https://x", style: {} }]);
            assert.deepEqual(parseAnsiStyles("\x1b[31ma\x1b[0m"), [{ text: "a", style: { fg: basic(1) } }]);
        });

        it("should keep the text after a stray string introducer, which is the same text as stripAnsi", () => {
            // e.g. a misdecoded character, as there is no next chunk the rest of the value is not lost
            assert.deepEqual(parseAnsiStyles("abc\x90def ghi"), [{ text: "abc\x90def ghi", style: {} }]);
            // While an introducer that is followed by another escape sequence starts a string that it interrupts
            assert.deepEqual(parseAnsiStyles("Total: 5\x9d and \x1b[1mthe rest"), [
                { text: "Total: 5", style: {} },
                { text: "the rest", style: { bold: true } }
            ]);

            arrForEach(["abc\x90def ghi", "a\x1b]0;t\x1b[31mb", "x\x9f y\x1b\\z", "\x1bPq\x07rest\x1b\\X"], (value) => {
                let text = "";
                arrForEach(parseAnsiStyles(value), (run) => {
                    text += run.text;
                });
                assert.equal(text, stripAnsi(value), JSON.stringify(value));
            });
        });

        it("should complete the sequences split across chunks with createAnsiStyleParser", () => {
            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("a\x1b[3"), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("1mz"), [{ text: "z", style: { fg: basic(1) } }]);

            parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("\x1b]8;;https://x"), []);
            assert.deepEqual(parser.push("\x07link\x1b]8;;\x07 after"), [
                { text: "link", style: { link: "https://x" } },
                { text: " after", style: {} }
            ]);

            parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("a\x1b"), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("[1mb"), [{ text: "b", style: { bold: true } }]);

            parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("\x1b]8;;https://x\x1b"), []);
            assert.deepEqual(parser.push("\\link"), [{ text: "link", style: { link: "https://x" } }]);
            assert.deepEqual(parser.push(null as any), []);
        });

        it("should hold back the first half of a surrogate pair that is split across chunks", () => {
            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("\x1b[31ma\ud83d"), [{ text: "a", style: { fg: basic(1) } }]);
            assert.deepEqual(parser.push(""), []);
            assert.deepEqual(parser.push("\ude00b"), [{ text: "\ud83d\ude00b", style: { fg: basic(1) } }]);
            assert.deepEqual(parser.end(), []);

            // Only the first half
            parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("\ud83d"), []);
            assert.deepEqual(parser.state(), {});
            assert.deepEqual(parser.push("\ude00"), [{ text: "\ud83d\ude00", style: {} }]);

            // Not followed by the other half, which is the same as without the chunks
            parser = createAnsiStyleParser();
            assert.deepEqual(parser.push("a\ud83d"), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("b"), [{ text: "\ud83db", style: {} }]);
            assert.deepEqual(parser.push("\ud83d"), []);
            assert.deepEqual(parser.push("\x1b[1mc"), [{ text: "\ud83d", style: {} }, { text: "c", style: { bold: true } }]);
            assert.deepEqual(parser.push("\ud83d"), []);
            assert.deepEqual(parser.end(), [{ text: "\ud83d", style: { bold: true } }]);
            assert.deepEqual(parser.end(), []);

            // The second half, or a whole pair, is not held back
            assert.deepEqual(parser.push("\ude00"), [{ text: "\ude00", style: { bold: true } }]);
            assert.deepEqual(parser.push("\ud83d\ude00"), [{ text: "\ud83d\ude00", style: { bold: true } }]);
        });

        it("should return the same text for a value with surrogate pairs that is split anywhere", () => {
            let value = "\x1b[31m\ud83d\ude00\x1b]8;;https://x.test/\ud83d\ude00\x07\ud83d\ude00 a\x1b[0m\ud83d\ude00\x1b]0;\ud83d\ude00\x1b\\\ud83d\ude00";
            let expected = JSON.stringify(parseAnsiStyles(value));
            for (let lp = 0; lp <= value.length; lp++) {
                for (let next = lp; next <= value.length; next++) {
                    let parser = createAnsiStyleParser();
                    let runs = parser.push(value.substring(0, lp)).concat(parser.push(value.substring(lp, next)), parser.push(value.substring(next)), parser.end());
                    let merged: any[] = [];
                    arrForEach(runs, (run) => {
                        assert.isFalse(/[\ud800-\udbff]$|^[\udc00-\udfff]/.test(run.text), lp + ", " + next + ": " + JSON.stringify(run.text));
                        let last = merged[merged.length - 1];
                        if (last && JSON.stringify(last.style) === JSON.stringify(run.style)) {
                            last.text += run.text;
                        } else {
                            merged.push(run);
                        }
                    });

                    assert.equal(JSON.stringify(merged), expected, lp + ", " + next);
                }
            }
        });

        it("should drop the rest of a long unterminated string until its end", () => {
            let parser = createAnsiStyleParser();
            let payload = new Array(5000).join("x");
            assert.deepEqual(parser.push("before\x1b]1337;File=inline=1:" + payload), [{ text: "before", style: {} }]);
            assert.deepEqual(parser.push(payload), []);
            assert.deepEqual(parser.push(payload + "\x07after"), [{ text: "after", style: {} }]);

            // Ended by an ST split between the chunks, and by an interrupting escape sequence
            assert.deepEqual(parser.push("\x1b_Gf=100,m=1;" + payload + "\x1b"), []);
            assert.deepEqual(parser.push("\\done"), [{ text: "done", style: {} }]);
            assert.deepEqual(parser.push("\x1bP" + payload), []);
            assert.deepEqual(parser.push("more\x1b[31mred"), [{ text: "red", style: { fg: basic(1) } }]);
        });

        it("should drop the rest of a long unterminated CSI until its end", () => {
            let parser = createAnsiStyleParser();
            let params = new Array(5000).join("1;");
            assert.deepEqual(parser.push("a\x1b[" + params), [{ text: "a", style: {} }]);
            assert.deepEqual(parser.push("1mb"), [{ text: "b", style: {} }]);
        });

        it("should find the incomplete sequence at the end of a long value", () => {
            let text = new Array(100001).join("x");
            assert.deepEqual(parseAnsiStyles(text + "\x1b[3"), [{ text: text, style: {} }]);

            let parser = createAnsiStyleParser();
            assert.deepEqual(parser.push(text + "\x1b[3"), [{ text: text, style: {} }]);
            assert.deepEqual(parser.push("1my"), [{ text: "y", style: { fg: basic(1) } }]);
        });

        it("should not take quadratic time for a long run of 8-bit introducers", () => {
            let run = new Array(100001).join("\x9d");
            let start = Date.now();

            // Each one starts an OSC that the next one interrupts (as in a terminal), and the last one is not ended, so
            // it's kept as text (like stripAnsi)
            assert.deepEqual(parseAnsiStyles(run + "a"), [{ text: "\x9da", style: {} }]);
            assert.deepEqual(createAnsiStyleParser().push(run + "\x07b"), [{ text: "b", style: {} }]);
            let parser = createAnsiStyleParser();
            for (let lp = 0; lp < 100; lp++) {
                parser.push(new Array(4096).join("\x9d") + "\x07");
            }
            assert.isTrue(Date.now() - start < 2000, "Took " + (Date.now() - start) + "ms");
        });
    });

    describe("state", () => {
        it("should only copy the attributes that are on from the passed state", () => {
            assert.deepEqual(parseAnsiStyles("a\x1b[22mb", { bold: false }), [{ text: "ab", style: {} }]);
        });

        it("should merge the runs when the passed colors use a different key order", () => {
            assert.deepEqual(parseAnsiStyles("a\x1b[31mb", { fg: { index: 1, type: "basic" } as AnsiColor }), [{ text: "ab", style: { fg: basic(1) } }]);
        });
    });
});

describe("parseAnsiStyles resets and strings", () => {
    function basicColor(index: number): AnsiColor {
        return { type: "basic", index };
    }

    it("should reset the style with RIS (which also ends the link) and DECSTR", () => {
        assert.deepEqual(parseAnsiStyles("\x1b[31mred\x1bcplain"), [
            { text: "red", style: { fg: basicColor(1) } },
            { text: "plain", style: {} }
        ]);
        assert.deepEqual(parseAnsiStyles("\x1b]8;;https://x\x07\x1b[1;31ma\x1b[!pb\x9b!pc\x1bcd"), [
            { text: "a", style: { fg: basicColor(1), bold: true, link: "https://x" } },
            { text: "bc", style: { link: "https://x" } },
            { text: "d", style: {} }
        ]);
    });

    it("should not end a DCS, SOS, PM or APC with a BEL, also when the value is split", () => {
        assert.deepEqual(parseAnsiStyles("a\x1bPq\x07rest\x1b\\b"), [{ text: "ab", style: {} }]);

        let parser = createAnsiStyleParser();
        assert.deepEqual(parser.push("a\x1bPq\x07re"), [{ text: "a", style: {} }]);
        assert.deepEqual(parser.push("st\x1b"), []);
        assert.deepEqual(parser.push("\\b"), [{ text: "b", style: {} }]);

        // While a BEL ends an OSC, including one that's split
        parser = createAnsiStyleParser();
        assert.deepEqual(parser.push("\x1b]8;;https://x"), []);
        assert.deepEqual(parser.push("\x07link"), [{ text: "link", style: { link: "https://x" } }]);
    });

    it("should complete a string that is pushed a character at a time, without parsing it again each time", () => {
        let parser = createAnsiStyleParser();
        let url = "https://x/" + new Array(4000).join("y");
        let value = "\x1b]8;;" + url + "\x07link\x1b]8;;\x07 after";
        let runs: any[] = [];
        let start = Date.now();
        for (let lp = 0; lp < value.length; lp++) {
            arrForEach(parser.push(value.charAt(lp)), (run) => {
                runs.push(run);
            });
        }

        let text = "";
        arrForEach(runs, (run) => {
            text += run.text;
        });
        assert.equal(text, "link after");
        assert.equal(runs[0].style.link, url);
        assert.isTrue(Date.now() - start < 1000, "Took " + (Date.now() - start) + "ms");

        // A longer string is still dropped (until its end)
        parser = createAnsiStyleParser();
        let payload = new Array(5000).join("x");
        for (let lp = 0; lp < payload.length; lp++) {
            parser.push(lp ? payload.charAt(lp) : "\x1b_" + payload.charAt(lp));
        }

        assert.deepEqual(parser.push("\x1b\\done"), [{ text: "done", style: {} }]);
    });

    it("should merge the runs with the same (long) link", () => {
        let url = "https://x/" + new Array(100000).join("y");
        let value = "\x1b]8;;" + url + "\x07" + new Array(2000).join("\x1b[1ma\x1b[22mb");
        let start = Date.now();
        let runs = parseAnsiStyles(value);
        assert.equal(runs.length, 2 * 1999);
        assert.equal(runs[0].style.link, url);
        assert.deepEqual(parseAnsiStyles("\x1b]8;;u\x07a\x1b[39mb\x1b]8;;u\x07c"), [{ text: "abc", style: { link: "u" } }]);
        assert.isTrue(Date.now() - start < 1000, "Took " + (Date.now() - start) + "ms");
    });
});

describe("createAnsiStyleParser end", () => {
    it("should return the rest of the output that is held back, in the same way as parseAnsiStyles", () => {
        let parser = createAnsiStyleParser();
        assert.deepEqual(parser.push("\x1b[31ma\x1b]0;never ended"), [{ text: "a", style: { fg: { type: "basic", index: 1 } } }]);
        assert.deepEqual(parser.push(" more text"), []);
        assert.deepEqual(parser.end(), parseAnsiStyles("\x1b]0;never ended more text", { fg: { type: "basic", index: 1 } }));
        assert.deepEqual(parser.end(), []);

        // And can be used again, with the current style
        assert.deepEqual(parser.push("b"), [{ text: "b", style: { fg: { type: "basic", index: 1 } } }]);

        // An incomplete CSI is dropped, as parseAnsiStyles does
        parser = createAnsiStyleParser();
        assert.deepEqual(parser.push("a\x1b[3"), [{ text: "a", style: {} }]);
        assert.deepEqual(parser.end(), []);
    });
});

describe("createAnsiStyleParser long links", () => {
    it("should end the current link when a hyperlink is too long to hold back", () => {
        let url = "https://b/" + new Array(5000).join("y");

        // In one chunk
        let parser = createAnsiStyleParser();
        assert.deepEqual(parser.push("\x1b]8;;https://a\x07a"), [{ text: "a", style: { link: "https://a" } }]);
        assert.deepEqual(parser.push("\x1b]8;;" + url), []);
        assert.deepEqual(parser.push("\x07after"), [{ text: "after", style: {} }]);

        // Or in small chunks
        parser = createAnsiStyleParser();
        parser.push("\x1b]8;;https://a\x07a\x1b]8;;");
        for (let lp = 0; lp < url.length; lp += 100) {
            parser.push(url.substring(lp, lp + 100));
        }

        assert.deepEqual(parser.push("\x07after"), [{ text: "after", style: {} }]);
    });
});
