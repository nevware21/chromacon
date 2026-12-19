/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// The tests of the Karma setup, which only run in node (not included in the browser and worker tests)

import { assert } from "@nevware21/tripwire";
import * as childProcess from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const NOT_FOUND = "throw new Error('Not found');";
const TOO_OLD = "throw Object.assign(new Error('require() of ES Module not supported'), { code: 'ERR_REQUIRE_ESM' });";

// A (fake) puppeteer whose executablePath returns a promise of ts-async, resolved with the path or rejected with the error
function puppeteerWith(chromePath: string | null, error?: string) {
    return "const tsAsync = require(" + JSON.stringify(require.resolve("@nevware21/ts-async")) + ");" +
        "exports.executablePath = () => " + (error ?
            "tsAsync.createRejectedPromise(new Error(" + JSON.stringify(error) + "));" :
            "tsAsync.createResolvedPromise(" + JSON.stringify(chromePath) + ");");
}

describe("Karma setup", function () {
    // Each test starts a new node process (which starts another)
    this.timeout(20000);

    let folder: string;

    beforeEach(() => {
        folder = fs.mkdtempSync(path.join(os.tmpdir(), "karma-chrome-test-"));
    });

    afterEach(() => {
        fs.rmSync(folder, { recursive: true, force: true });
    });

    // Run the setup as a Karma config does, in a package with a (fake) puppeteer and with the CHROME_BIN
    function runSetup(puppeteer: string, chromeBin?: string) {
        let puppeteerPath = path.join(folder, "node_modules", "puppeteer");
        fs.mkdirSync(puppeteerPath, { recursive: true });
        fs.writeFileSync(path.join(puppeteerPath, "index.js"), puppeteer);

        let env: any = {};
        Object.keys(process.env).forEach((name) => {
            // Without the tracing of nyc (NODE_OPTIONS)
            if (!/^(CHROME_BIN|CHROMIUM_BIN|NODE_OPTIONS|NODE_V8_COVERAGE|NYC_.*)$/i.test(name)) {
                env[name] = process.env[name];
            }
        });

        if (chromeBin) {
            env.CHROME_BIN = chromeBin;
        }

        let result = childProcess.spawnSync(process.execPath, [
            "-e",
            "let run = require(" + JSON.stringify(path.join(ROOT, "karma.chrome.js")) + ")();" +
            "console.log(JSON.stringify([run, process.env.CHROME_BIN || null, process.env.CHROMIUM_BIN || null]));"
        ], { cwd: folder, env: env, encoding: "utf8" });

        return {
            status: result.status,
            value: result.status === 0 ? JSON.parse(result.stdout.trim().split("\n").pop() as string) : null,
            stderr: result.stderr
        };
    }

    it("should use the Chrome of Puppeteer", () => {
        let chrome = path.join(folder, "chrome");
        fs.writeFileSync(chrome, "");

        let result = runSetup(puppeteerWith(chrome), "/mine/chrome");
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(result.value, [true, chrome, chrome]);
    });

    it("should use CHROME_BIN when Puppeteer's Chrome is not installed", () => {
        let chrome = path.join(folder, "missing", "chrome");
        let result = runSetup(puppeteerWith(chrome), "/mine/chrome");
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(result.value, [true, "/mine/chrome", null]);
        assert.isTrue(result.stderr.indexOf("using CHROME_BIN: /mine/chrome") !== -1, result.stderr);

        // Or Puppeteer doesn't return a path
        result = runSetup(puppeteerWith(""), "/mine/chrome");
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(result.value, [true, "/mine/chrome", null]);
    });

    it("should fail when Puppeteer's Chrome is not installed, without CHROME_BIN", () => {
        let chrome = path.join(folder, "missing", "chrome");
        let result = runSetup(puppeteerWith(chrome));
        assert.notEqual(result.status, 0);
        assert.isTrue(result.stderr.indexOf("Puppeteer could not find Chrome to run the tests") !== -1, result.stderr);
        assert.isTrue(result.stderr.indexOf("Chrome is not installed at \"" + chrome + "\"") !== -1, result.stderr);
    });

    it("should fail when Puppeteer can't be loaded", () => {
        let result = runSetup(NOT_FOUND);
        assert.notEqual(result.status, 0);
        assert.isTrue(result.stderr.indexOf("Puppeteer could not find Chrome to run the tests") !== -1, result.stderr);
    });

    it("should fail when Puppeteer can't find Chrome", () => {
        let result = runSetup(puppeteerWith(null, "Not found"));
        assert.notEqual(result.status, 0);
        assert.isTrue(result.stderr.indexOf("Puppeteer could not find Chrome to run the tests") !== -1, result.stderr);
    });

    it("should use CHROME_BIN when Puppeteer can't find Chrome", () => {
        let result = runSetup(NOT_FOUND, "/mine/chrome");
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(result.value, [true, "/mine/chrome", null]);
        assert.isTrue(result.stderr.indexOf("using CHROME_BIN: /mine/chrome") !== -1, result.stderr);
    });

    it("should skip the tests when node is too old to load Puppeteer", () => {
        let result = runSetup(TOO_OLD);
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(result.value, [false, null, null]);
        assert.isTrue(result.stderr.indexOf("Skipping the Chrome tests, Node " + process.version) !== -1, result.stderr);
    });

    it("should be used by the Karma configs of every package", () => {
        let packages = ["core"].concat(fs.readdirSync(path.join(ROOT, "themes")).map((name) => "themes/" + name));
        let configs = 0;
        packages.forEach((name) => {
            ["browser", "worker"].forEach((type) => {
                let config = path.join(ROOT, name, "karma." + type + ".conf.js");
                if (fs.existsSync(config)) {
                    let text = fs.readFileSync(config, "utf8");
                    assert.isTrue(/if \(!setChromePath\(\)\) \{/.test(text), config);
                    assert.equal(text.split("process.exit(").length, 2, config);
                    configs++;
                }
            });
        });

        assert.equal(configs, 14);
    });
});
