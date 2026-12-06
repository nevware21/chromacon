/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

const childProcess = require("child_process");
const fs = require("fs");

// Puppeteer v25+ resolves executablePath asynchronously, so resolve it in a subprocess (of the package that is
// being tested) to keep the Karma configs synchronous, with the copy of ts-async of the repo's root.
function _resolvePuppeteerExecutablePathSync() {
    return childProcess.execFileSync(process.execPath, [
        "-e",
        "require(" + JSON.stringify(require.resolve("@nevware21/ts-async")) + ").doAwait(" +
            "require('puppeteer').executablePath(), (path) => process.stdout.write(path || ''))"
    ], {
        encoding: "utf8"
    }).trim();
}

/**
 * Set the Chrome that Karma runs the tests with (CHROME_BIN) to the one that Puppeteer installed, for the Karma configs
 * of every package. When it can't be found the CHROME_BIN that is already set is used, and without one this throws so
 * that the tests fail, rather than pass without running.
 * @returns False when the tests should be skipped, as this version of Node can't load Puppeteer.
 */
module.exports = function setChromePath() {
    try {
        const chromePath = _resolvePuppeteerExecutablePathSync();

        // Puppeteer returns the path of its Chrome even when it wasn't downloaded (e.g. PUPPETEER_SKIP_DOWNLOAD)
        if (!chromePath || !fs.existsSync(chromePath)) {
            throw new Error("Chrome is not installed at \"" + chromePath + "\"");
        }

        process.env.CHROME_BIN = chromePath;
        process.env.CHROMIUM_BIN = chromePath;
    } catch (error) {
        // Puppeteer is an ES module, which require() can't load before Node 20.19 and 22.12
        if (/ERR_REQUIRE_ESM/.test(error.stderr || "")) {
            console.warn("Skipping the Chrome tests, Node " + process.version + " can't load Puppeteer (use Node 22.12 or later).");
            return false;
        }

        if (!process.env.CHROME_BIN) {
            throw new Error("Puppeteer could not find Chrome to run the tests (set CHROME_BIN to use another Chrome): " + error.message);
        }

        console.warn("Puppeteer could not find Chrome, using CHROME_BIN: " + process.env.CHROME_BIN);
    }

    return true;
};
