/*
 * @nevware21/chromacon-html
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// The tests of the package's ES module in node (its "node" "import" entry point), which only run in node (not
// included in the browser and worker tests), they use the built packages

import { assert } from "@nevware21/tripwire";
import * as childProcess from "child_process";
import * as path from "path";

// The package's folder, where its name refers to itself
const PACKAGE = path.resolve(__dirname, "../..");

// Run the ES module script in node (without the tracing of nyc) in the package's folder, and return its JSON result
function runModule(script: string) {
    let env: any = {};
    Object.keys(process.env).forEach((name) => {
        if (!/^(NODE_OPTIONS|NODE_V8_COVERAGE|NYC_.*)$/i.test(name)) {
            env[name] = process.env[name];
        }
    });

    let result = childProcess.spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: PACKAGE, env: env, encoding: "utf8" });
    assert.equal(result.stderr, "");
    assert.equal(result.status, 0);

    return JSON.parse(result.stdout);
}

describe("ES module in node", function () {
    // Each test starts a new node process
    this.timeout(20000);

    it("should export the same copy as require, with its theme registered in the same core", () => {
        let result = runModule([
            "import * as esm from \"@nevware21/chromacon-html\";",
            "import html from \"@nevware21/chromacon-html\";",
            "import { red, setColorLevel, setTheme } from \"@nevware21/chromacon\";",
            "import { createRequire } from \"module\";",
            "const require = createRequire(import.meta.url);",
            "const cjs = require(\"@nevware21/chromacon-html\");",
            "const core = require(\"@nevware21/chromacon\");",
            "setColorLevel(1);",
            "setTheme(esm.HTML_THEME);",
            "console.log(JSON.stringify({",
            "    names: Object.keys(esm).filter((name) => name !== \"default\").sort(),",
            "    cjsNames: Object.keys(cjs).sort(),",
            "    different: Object.keys(cjs).filter((name) => esm[name] !== cjs[name]),",
            "    isModule: html === cjs,",
            "    red: [red(\"x\"), core.red(\"x\")]",
            "}));"
        ].join("\n"));

        assert.deepEqual(result.names, ["HTML_THEME", "ansiToHtml", "createAnsiToHtmlParser", "createHtmlTheme"]);
        assert.deepEqual(result.names, result.cjsNames);
        assert.deepEqual(result.different, []);
        assert.isTrue(result.isModule, "The default export should be the module");

        // The theme that the ES module registered is used by the core that require loads
        assert.deepEqual(result.red, ["<span class=\"nwchroma-fg-1\">x</span>", "<span class=\"nwchroma-fg-1\">x</span>"]);
    });
});
