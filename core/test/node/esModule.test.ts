/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// The tests of the package's ES module in node (its "node" "import" entry point), which only run in node (not
// included in the browser and worker tests), they use the built package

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

    it("should export the same copy as require, so they share their themes and settings", () => {
        let result = runModule([
            "import * as esm from \"@nevware21/chromacon\";",
            "import { createRequire } from \"module\";",
            "const cjs = createRequire(import.meta.url)(\"@nevware21/chromacon\");",
            "esm.setColorLevel(esm.getColorLevel() === 3 ? 1 : 3);",
            "console.log(JSON.stringify({",
            "    names: Object.keys(esm).filter((name) => name !== \"default\").sort(),",
            "    cjsNames: Object.keys(cjs).sort(),",
            "    different: Object.keys(cjs).filter((name) => esm[name] !== cjs[name]),",
            "    level: [esm.getColorLevel(), cjs.getColorLevel()],",
            "    red: [esm.red(\"x\"), cjs.red(\"x\")]",
            "}));"
        ].join("\n"));

        // Each export of the module (which the ES module lists) is the one of require
        assert.isTrue(result.cjsNames.length > 50, "The module should have its exports: " + result.cjsNames.length);
        assert.deepEqual(result.names, result.cjsNames);
        assert.deepEqual(result.different, []);
        assert.equal(result.level[0], result.level[1]);
        assert.equal(result.red[0], result.red[1]);
    });

    it("should have the module as its default export", () => {
        let result = runModule([
            "import chromacon, { red } from \"@nevware21/chromacon\";",
            "import { createRequire } from \"module\";",
            "const cjs = createRequire(import.meta.url)(\"@nevware21/chromacon\");",
            "console.log(JSON.stringify({ isModule: chromacon === cjs, red: chromacon.red === red }));"
        ].join("\n"));

        assert.deepEqual(result, { isModule: true, red: true });
    });
});
