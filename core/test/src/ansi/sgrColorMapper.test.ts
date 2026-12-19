/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { createSgrColorMapper, ISgrColorMapper } from "../../../src/ansi/sgrColorMapper";
import { AnsiColor, IAnsiStyle } from "../../../src/ansi/parseAnsiStyles";
import { CSIColors } from "../../../src/enums/CsiColors";

describe("createSgrColorMapper", () => {
    it("should pass each color, its kind and its parameters to the replacer", () => {
        let calls: any[] = [];
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors, params: string) => {
            calls.push([color, kind, params]);
            return undefined;
        });

        let value = "\x1b[31ma\x1b[97mb\x1b[42mc\x1b[107md\x1b[38;5;208me\x1b[48;2;1;2;3mf\x1b[58;5;4mg\x1b[38:2::4:5:6mh\x1b[38;5;9mi";
        assert.equal(mapper.map(value), value);
        assert.deepEqual(calls, [
            [{ type: "basic", index: 1 }, CSIColors.SetFgColor, "31"],
            [{ type: "basic", index: 15 }, CSIColors.SetFgColor, "97"],
            [{ type: "basic", index: 2 }, CSIColors.SetBgColor, "42"],
            [{ type: "basic", index: 15 }, CSIColors.SetBgColor, "107"],
            [{ type: "ansi256", index: 208 }, CSIColors.SetFgColor, "38;5;208"],
            [{ type: "rgb", r: 1, g: 2, b: 3 }, CSIColors.SetBgColor, "48;2;1;2;3"],
            [{ type: "basic", index: 4 }, CSIColors.UlColor, "58;5;4"],
            [{ type: "rgb", r: 4, g: 5, b: 6 }, CSIColors.SetFgColor, "38:2::4:5:6"],
            [{ type: "basic", index: 9 }, CSIColors.SetFgColor, "38;5;9"]
        ]);
    });

    it("should pass the style before each color to the replacer", () => {
        let styles: IAnsiStyle[] = [];
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors, params: string, style: IAnsiStyle) => {
            styles.push(JSON.parse(JSON.stringify(style)));
            return undefined;
        });

        mapper.map("\x1b[1;42ma\x1b[30mb\x1b[0;31mc\x1b[49;32md");
        assert.deepEqual(styles, [
            { bold: true },
            { bold: true, bg: { type: "basic", index: 2 } },
            {},
            { fg: { type: "basic", index: 1 } }
        ]);
    });

    it("should reset the style after a full reset (RIS or DECSTR), and keep the reset", () => {
        let styles: IAnsiStyle[] = [];
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors, params: string, style: IAnsiStyle) => {
            styles.push(JSON.parse(JSON.stringify(style)));
            return undefined;
        });

        let value = "\x1b[1;42ma\x1bc\x1b[31mb\x1b[1;42mc\x1b[!p\x1b[32md\x1b[1;42me\x9b!p\x1b[33mf";
        assert.equal(mapper.map(value), value);
        assert.deepEqual(styles, [
            { bold: true },
            {},
            { bold: true, fg: { type: "basic", index: 1 } },
            {},
            { bold: true, fg: { type: "basic", index: 2 } },
            {}
        ]);
    });

    it("should replace and mark the colors, and keep the other parameters", () => {
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors) => kind === CSIColors.SetFgColor ? "32" : "44");

        // The replaced colors are written after the default color of their kind, which marks them as replaced
        assert.equal(mapper.map("\x1b[1;31;4ma\x1b[38;2;255;0;0;48;5;1mb\x1b[0;39;49mc"), "\x1b[1;39;32;4ma\x1b[39;32;49;44mb\x1b[0;39;49mc");

        // The 8-bit CSI
        assert.equal(mapper.map("\x9b31mx"), "\x9b39;32mx");
    });

    it("should not replace a color again when it's nested", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors) => {
            count++;
            return kind === CSIColors.SetFgColor ? "38;2;9;9;9" : "48;2;9;9;9";
        });

        let once = mapper.map("\x1b[31ma\x1b[42mb");
        assert.equal(once, "\x1b[39;38;2;9;9;9ma\x1b[49;48;2;9;9;9mb");
        assert.equal(count, 2);
        assert.equal(mapper.map(once), once);
        assert.equal(mapper.map(mapper.map(once)), once);
        assert.equal(count, 2);

        // The same input is always replaced in the same way (there is no history)
        assert.equal(mapper.map("\x1b[31ma"), "\x1b[39;38;2;9;9;9ma");
        assert.equal(count, 3);

        // A color that another mapper marked (written after its default color) is replaced, after the same default
        // color, and then it's not replaced again
        assert.equal(mapper.map("\x1b[39;31ma"), "\x1b[39;38;2;9;9;9ma");
        assert.equal(count, 4);
        assert.equal(mapper.map("\x1b[39;38;2;9;9;9ma"), "\x1b[39;38;2;9;9;9ma");
        assert.equal(count, 4);

        // A part of a color (the 49 of 38;5;49) is not the default background color
        assert.equal(mapper.map("\x1b[38;5;49;48;5;49ma"), "\x1b[39;38;2;9;9;9;49;48;2;9;9;9ma");
    });

    it("should mark each color of a replacement with more than one parameter", () => {
        let mapper = createSgrColorMapper((color: AnsiColor) => color.type === "basic" && color.index === 1 ? "1;91" : (color.type === "basic" ? "1;95" : undefined));
        let once = mapper.map("\x1b[31mA");
        assert.equal(once, "\x1b[1;39;91mA");
        assert.equal(mapper.map(once), once);
    });

    it("should keep a color when the replacer returns undefined, null or the same parameters", () => {
        let results: any[] = [undefined, null, "31"];
        let idx = 0;
        let mapper = createSgrColorMapper(() => results[idx++]);
        assert.equal(mapper.map("\x1b[31ma\x1b[31mb\x1b[31mc"), "\x1b[31ma\x1b[31mb\x1b[31mc");
    });

    it("should remove the colors when the replacer returns an empty string", () => {
        let mapper = createSgrColorMapper(() => "");
        assert.equal(mapper.map("a\x1b[1;31mb\x1b[38;2;1;2;3mc\x1b[4;58;5;1md"), "a\x1b[1mbc\x1b[4md");

        // A reset (an empty sequence, or an empty parameter) is kept
        assert.equal(mapper.map("a\x1b[mb\x1b[0mc\x1b[;31md"), "a\x1b[mb\x1b[0mc\x1b[md");
    });

    it("should keep the empty parameters, which are a reset", () => {
        let mapper = createSgrColorMapper(() => undefined);
        arrForEach(["\x1b[;31mx", "\x1b[31;mx", "\x1b[1;;31mx", "\x1b[;mx"], (value) => {
            assert.equal(mapper.map(value), value);
        });
    });

    it("should not replace the kept colors", () => {
        let count = 0;
        let mapper = createSgrColorMapper(() => {
            count++;
            return "38;2;9;9;9";
        });

        mapper.keep("38;2;1;2;3");
        mapper.keep("1;31;42");
        assert.equal(mapper.map("\x1b[38;2;1;2;3ma\x1b[31mb\x1b[1;42mc\x1b[33md"), "\x1b[38;2;1;2;3ma\x1b[31mb\x1b[1;42mc\x1b[39;38;2;9;9;9md");
        assert.equal(count, 1);
    });

    it("should not replace the invalid colors", () => {
        let count = 0;
        let mapper = createSgrColorMapper(() => {
            count++;
            return "32";
        });

        assert.equal(mapper.map("\x1b[38;5mx\x1b[38;5;300my\x1b[48;2;1;2mz\x1b[38;1m"), "\x1b[38;5mx\x1b[38;5;300my\x1b[48;2;1;2mz\x1b[38;1m");
        assert.equal(count, 0);
    });

    it("should not change the text without colors, or the other escape codes", () => {
        let mapper = createSgrColorMapper(() => "32");
        assert.equal(mapper.map("plain"), "plain");
        assert.equal(mapper.map("a\x1b[2Kb\x1b]8;;https://example.com\x07c\x1b]8;;\x07\x1b[1md"), "a\x1b[2Kb\x1b]8;;https://example.com\x07c\x1b]8;;\x07\x1b[1md");
        assert.equal(mapper.map(""), "");
        assert.equal(mapper.map(null as any), null);
        assert.equal(mapper.map(undefined as any), undefined);
        assert.equal(mapper.map("undefined"), "undefined");
    });

    it("should match the example", () => {
        const mapper = createSgrColorMapper((color, kind) => kind === CSIColors.SetFgColor ? "32" : undefined);
        assert.equal(mapper.map("\x1b[1;31mError\x1b[39m \x1b[38;2;255;0;0mfailed\x1b[0m"), "\x1b[1;39;32mError\x1b[39m \x1b[39;32mfailed\x1b[0m");
        assert.equal(mapper.map(mapper.map("\x1b[31mError")), "\x1b[39;32mError");
    });
});

describe("createSgrColorMapper marks", () => {
    it("should replace the colors that another mapper replaced (and marked)", () => {
        let toRed = createSgrColorMapper(() => "38;2;200;0;0");
        let toGreen = createSgrColorMapper(() => "38;2;0;200;0");
        let red = toRed.map("\x1b[34mx");
        assert.equal(red, "\x1b[39;38;2;200;0;0mx");
        assert.equal(toRed.map(red), red);

        // The default color code of the mark is used again
        assert.equal(toGreen.map(red), "\x1b[39;38;2;0;200;0mx");
        assert.equal(toGreen.map(toGreen.map(red)), "\x1b[39;38;2;0;200;0mx");
        assert.equal(toRed.map(toGreen.map(red)), red);
    });

    it("should only remember a bounded number of the replaced colors", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let first = mapper.map("\x1b[38;2;0;0;0mx");
        assert.equal(first, "\x1b[39;38;2;0;0;1mx");
        assert.equal(mapper.map(first), first);
        assert.equal(count, 1);

        // After more other colors than the mapper remembers, the first color is replaced again (to the same color)
        for (let lp = 1; lp <= 4096; lp++) {
            mapper.map("\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx");
        }

        count = 0;
        assert.equal(mapper.map(first), first);
        assert.equal(count, 1);
    });

    it("should forget the least recently used colors", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let first = mapper.map("\x1b[38;2;0;0;0mx");
        let second = mapper.map("\x1b[38;2;0;1;0mx");

        // The first color is used (found) again every 1000 colors, so that it's never forgotten, while the second is
        for (let lp = 2; lp <= 10000; lp++) {
            mapper.map("\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx");
            if (!(lp % 1000)) {
                assert.equal(mapper.map(first), first);
            }
        }

        count = 0;
        assert.equal(mapper.map(first), first);
        assert.equal(count, 0);
        assert.equal(mapper.map(second), second);
        assert.equal(count, 1);
    });

    it("should not replace the colors of a nested value again, with as many colors as the mapper remembers", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let image = "";
        for (let lp = 0; lp < 4096; lp++) {
            image += "\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx";
        }

        let mapped = mapper.map(image);
        assert.equal(count, 4096);

        // Nested again (twice), none of the colors are replaced again
        count = 0;
        assert.equal(mapper.map("\x1b[1m" + mapper.map(mapped)), "\x1b[1m" + mapped);
        assert.equal(count, 0);
    });

    it("should not replace the colors of a nested value again, with more colors than the mapper remembers", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let image = "";
        for (let lp = 0; lp < 4500; lp++) {
            image += "\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx";
        }

        let mapped = mapper.map(image);
        assert.equal(count, 4500);

        // The colors of the last call are remembered, so none of them are replaced again (a color forgotten while the
        // value is mapped would forget the next color, which would then be replaced again, and so on)
        count = 0;
        assert.equal(mapper.map("\x1b[1m" + mapped), "\x1b[1m" + mapped);
        assert.equal(count, 0);

        // After another call with a new color (e.g. a formatter's color that a theme maps just after the value), the
        // colors used since the call before it that replaced a new color are still remembered
        mapper.map("\x1b[38;2;0;255;0mx");
        count = 0;
        assert.equal(mapper.map(mapped), mapped);
        assert.equal(count, 0);

        // After two other calls with a new color, only the least recently used colors are forgotten (to keep 4096): the
        // first other color (used before the value was nested again), and then the first colors of the value
        mapper.map("\x1b[38;2;1;255;0mx");
        mapper.map("\x1b[38;2;2;255;0mx");
        count = 0;
        assert.equal(mapper.map(mapped), mapped);
        assert.equal(count, 4500 + 3 - 4096 - 1);
    });

    it("should not forget the colors of the last value after own() or a call without a new color", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : (color.type === "basic" ? "38;2;200;0;" + color.index : undefined);
        });

        let small = mapper.map("\x1b[38;2;9;9;9mx");
        let image = "";
        for (let lp = 0; lp < 9000; lp++) {
            image += "\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx";
        }

        let mapped = mapper.map(image);

        // A theme that creates a formatter (and replaces its own color) while the value is nested
        mapper.own("31");
        count = 0;
        assert.equal(mapper.map("\x1b[1m" + mapped), "\x1b[1m" + mapped);
        assert.equal(count, 0);

        // A call that only finds a color that the mapper remembers isn't one of the two later calls, so the colors of the
        // last value are still kept after a call that maps a new color
        assert.equal(mapper.map(small), small);
        assert.equal(mapper.own("32"), "39;38;2;200;0;2");
        assert.equal(mapper.map("\x1b[38;2;77;77;77mx"), "\x1b[39;38;2;77;77;1mx");
        count = 0;
        assert.equal(mapper.map(mapped), mapped);
        assert.equal(count, 0);
    });

    it("should remember the colors of a value and of a new color mapped after it, when they're nested again", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let image = "";
        for (let lp = 0; lp < 9000; lp++) {
            image += "\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx";
        }

        // Like a theme's formatter with a custom color: the value is mapped, then the formatter's (new) color, which
        // is written around the value, and then the result is nested in another formatter of the same kind. The
        // formatters' colors are replaced with colors that the image's colors are not (so they're new colors)
        let value = mapper.map(image);
        let inner = mapper.map("\x1b[38;2;250;250;7m") + value;
        count = 0;
        value = mapper.map(inner);
        assert.equal(value, inner);
        assert.equal(count, 0);

        let outer = mapper.map("\x1b[38;2;251;251;8m") + value;
        count = 0;
        assert.equal(mapper.map(outer), outer);
        assert.equal(count, 0);
    });

    it("should remember the colors of a nested call until the outer call is done", () => {
        let count = 0;
        let mapper: ISgrColorMapper;
        mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            if (color.type === "rgb" && color.b === 2) {
                // A replacer that maps many other colors (e.g. of another value), while the outer value is mapped
                for (let lp = 0; lp < 5000; lp++) {
                    mapper.map("\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";3mx");
                }
            }

            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : undefined;
        });

        let mapped = mapper.map("\x1b[38;2;1;1;0ma\x1b[38;2;2;2;2mb\x1b[38;2;3;3;0mc");
        count = 0;
        assert.equal(mapper.map(mapped), mapped);
        assert.equal(count, 0);
    });

    it("should pass a copy of the style to the replacer", () => {
        let styles: IAnsiStyle[] = [];
        let mapper = createSgrColorMapper((color: AnsiColor, kind: CSIColors, params: string, style: IAnsiStyle) => {
            styles.push(style);
            return undefined;
        });

        mapper.map("\x1b[31ma\x1b[1;32mb");
        assert.deepEqual(styles[0], {});
        assert.deepEqual(styles[1], { fg: { type: "basic", index: 1 }, bold: true });
    });
});

describe("createSgrColorMapper own colors", () => {
    it("should never forget the colors of the theme's own formatters", () => {
        let count = 0;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";1" : (color.type === "basic" && color.index === 1 ? "38;2;200;0;0" : undefined);
        });

        // The theme's own red, which is mapped (and marked) once
        assert.equal(mapper.own("31"), "39;38;2;200;0;0");
        let own = "\x1b[39;38;2;200;0;0mred";
        count = 0;
        assert.equal(mapper.map(own), own);
        assert.equal(count, 0);

        // After many more colors than the mapper remembers, it's still its own
        for (let lp = 1; lp <= 5000; lp++) {
            mapper.map("\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";0mx");
        }

        count = 0;
        assert.equal(mapper.map(own), own);
        assert.equal(count, 0);

        // A color that was all removed returns an empty string
        let removing = createSgrColorMapper(() => "");
        assert.equal(removing.own("31"), "");
    });
});

describe("createSgrColorMapper own colors and nesting", () => {
    it("should only remember the colors of own() as its own, also when the replacer maps a value", () => {
        let inner: ISgrColorMapper;
        let isInner = false;
        let mapper = createSgrColorMapper((color: AnsiColor) => {
            // A replacer that maps another value (once) while own() replaces the color
            if (!isInner) {
                isInner = true;
                inner.map("\x1b[38;2;1;2;3mx");
            }

            // The other colors keep their red and green with the next blue, so the colors below are 5000 new colors, and
            // a color that is mapped again (after it was forgotten) is changed
            let rgb = color as any;
            return color.type === "basic" ? "38;2;200;0;0" : "38;2;" + rgb.r + ";" + rgb.g + ";" + ((rgb.b + 1) & 255);
        });

        inner = mapper;
        assert.equal(mapper.own("31"), "39;38;2;200;0;0");

        // After many more colors than the mapper remembers, the color of own() is still its own, while the color
        // that the replacer mapped (1;2;3 as 1;2;4) is not, it's forgotten and mapped again
        for (let lp = 1; lp <= 5000; lp++) {
            mapper.map("\x1b[38;2;" + (lp % 256) + ";" + Math.floor(lp / 256) + ";9mx");
        }

        assert.equal(mapper.map("\x1b[39;38;2;200;0;0mx"), "\x1b[39;38;2;200;0;0mx");
        assert.equal(mapper.map("\x1b[39;38;2;1;2;4mx"), "\x1b[39;38;2;1;2;5mx");
    });

    it("should forget the colors that the replacer maps in own(), like the colors of the other calls", () => {
        let count = 0;
        let values: string[] = [];
        let isOwning = false;
        let mapper: ISgrColorMapper;
        mapper = createSgrColorMapper((color: AnsiColor) => {
            count++;
            if (isOwning) {
                // A replacer that maps a value with 1000 new colors while own() replaces a color
                isOwning = false;
                let value = "";
                for (let lp = 0; lp < 1000; lp++) {
                    value += "\x1b[38;2;" + values.length + ";" + (lp % 256) + ";" + Math.floor(lp / 256) + "mx";
                }

                values.push(mapper.map(value));
            }

            return color.type === "rgb" ? "38;2;" + color.r + ";" + color.g + ";" + (color.b + 10) : "38;2;200;0;1";
        });

        for (let lp = 0; lp < 8; lp++) {
            isOwning = true;
            mapper.own("38;5;" + (100 + lp));
        }

        // The colors of the last value are kept, while the colors of the first value (8000 colors before) were forgotten
        count = 0;
        assert.equal(mapper.map(values[7]), values[7]);
        assert.equal(count, 0);
        assert.notEqual(mapper.map(values[0]), values[0]);
        assert.equal(count, 1000);
    });

    it("should return an empty string for null or undefined, and the other parameters when a color is removed", () => {
        let mapper = createSgrColorMapper(() => "");
        assert.equal(mapper.own(null as any), "");
        assert.equal(mapper.own(undefined as any), "");
        assert.equal(mapper.own("1;31"), "1");

        // The string "undefined" is parameters (that are not a color), as any other string
        assert.equal(mapper.own("undefined"), "undefined");
        assert.equal(mapper.own("undefined;31"), "undefined");
    });
});
