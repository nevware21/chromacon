/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, isNode } from "@nevware21/ts-utils";
import { parseAnsi } from "../../../src/ansi/parseAnsi";

describe("parseAnsi", () => {
    it("should not share the position of a parse that stopped early with the next parse in the (minified) bundles", function () {
        if (!isNode()) {
            this.skip();
            return;
        }

        // eslint-disable-next-line @typescript-eslint/no-var-requires
        let path = require("path");
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        let fs = require("fs");
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        let vm = require("vm");

        arrForEach(["es5/umd", "es5/iife", "es6/umd", "es6/iife"], (folder) => {
            arrForEach(["chromacon.js", "chromacon.min.js"], (name) => {
                let context = vm.createContext({});
                // eslint-disable-next-line security/detect-non-literal-fs-filename -- the built bundles
                vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../../bundle/" + folder + "/" + name)).toString(), context);

                // A parser stops at the start of an incomplete escape sequence, which it holds back for its next chunk
                let results = JSON.parse(vm.runInContext([
                    "var c = nevware21.chromacon, parser = c.createAnsiStyleParser(), results = [];",
                    "results.push(parser.push('\\x1b[31mred\\x1b'), parser.push('[1m bold'));",
                    "c.createAnsiStyleParser().push('some text\\x1b[3');",
                    "results.push(c.parseAnsi('\\x1b[32mgreen'));",
                    "JSON.stringify(results);"
                ].join("\n"), context));

                assert.deepEqual(results, [
                    [{ text: "red", style: { fg: { type: "basic", index: 1 } } }],
                    [{ text: " bold", style: { fg: { type: "basic", index: 1 }, bold: true } }],
                    ["\x1b[32m", "green"]
                ], folder + "/" + name);
            });
        });
    });

    it("should return an empty array for a string without ANSI codes", () => {
        const result = parseAnsi("Hello Darkness, my old friend.");
        assert.isArray(result);
        assert.equal(result.length, 1);
        assert.equal(result[0], "Hello Darkness, my old friend.");
    });

    it("should return an array of ANSI codes for a string with ANSI codes", () => {
        const result = parseAnsi("\x1b[31mHello\x1b[0m");
        assert.isArray(result);
        assert.equal(result.length, 3);
        assert.equal(result[0], "\x1b[31m");
        assert.equal(result[1], "Hello");
        assert.equal(result[2], "\x1b[0m");
    });

    it("should return an empty array for an empty string", () => {
        const result = parseAnsi("");
        assert.isArray(result);
        assert.equal(result.length, 0);
    });

    it("should return an empty array for a null value", () => {
        const result = parseAnsi(null as any);
        assert.isArray(result);
        assert.equal(result.length, 0);
    });

    it("should return an empty array for an undefined value", () => {
        const result = parseAnsi(undefined as any);
        assert.isArray(result);
        assert.equal(result.length, 0);
    });

    it("should return the strings \"undefined\" and \"null\" as text", () => {
        assert.deepEqual(parseAnsi("undefined"), ["undefined"]);
        assert.deepEqual(parseAnsi("null"), ["null"]);
        assert.deepEqual(parseAnsi("\x1b[1mundefined"), ["\x1b[1m", "undefined"]);
    });

    it("should return an array of multiple ANSI codes in a string", () => {
        const result = parseAnsi("\x1b[31mHello\x1b[0m \x1b[32mDarkness\x1b[0m");
        assert.isArray(result);
        assert.equal(result.length, 7);
        assert.equal(result[0], "\x1b[31m");
        assert.equal(result[1], "Hello");
        assert.equal(result[2], "\x1b[0m");
        assert.equal(result[3], " ");
        assert.equal(result[4], "\x1b[32m");
        assert.equal(result[5], "Darkness");
        assert.equal(result[6], "\x1b[0m");
    });

    it("should return an array of ANSI codes for a string with ANSI codes and text", () => {
        const result = parseAnsi("Hello \x1b[31mDarkness\x1b[0m");
        assert.isArray(result);
        assert.equal(result.length, 4);
        assert.equal(result[0], "Hello ");
        assert.equal(result[1], "\x1b[31m");
        assert.equal(result[2], "Darkness");
        assert.equal(result[3], "\x1b[0m");
    });
});
