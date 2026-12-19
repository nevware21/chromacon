/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

/**
 * Generates the theme screenshots used by docs/Themes.md from the built packages (the core,
 * html, markdown, palette, phosphor and plain packages).
 *
 * The output of each theme is converted to HTML with ansiToHtml() (showing it as an xterm
 * would) and rendered with puppeteer. The HTML is shown with the stylesheet from
 * docs/Themes.md so the screenshot always matches the documented CSS, and the Markdown is
 * shown as text and rendered with markdown-it (which typedoc uses). The simulated color
 * blindness is an SVG feColorMatrix filter (which works in linear RGB). The pages are set
 * from these strings, and any request they make (e.g. to another site) is blocked.
 *
 * Usage:   npm run build && npm run docs-images
 *          npm run docs-images -- low-light.png rgb-colors.png    (only the named images)
 *
 * Set PUPPETEER_EXECUTABLE_PATH to use an installed Chrome / Chromium.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer");
const markdownIt = require("markdown-it");
const { arrForEachAsync, createTimeoutPromise, doAwait, doFinally } = require("@nevware21/ts-async");

// The core and the theme packages (which register their themes when loaded, and use the same core module)
const c = Object.assign({},
    require("../../core/dist/es5/main/chromacon.js"),
    require("../../themes/html/dist/es5/main/chromacon-html.js"),
    require("../../themes/markdown/dist/es5/main/chromacon-markdown.js"),
    require("../../themes/palette/dist/es5/main/chromacon-palette.js"),
    require("../../themes/phosphor/dist/es5/main/chromacon-phosphor.js"),
    require("../../themes/plain/dist/es5/main/chromacon-plain.js"));

// ColorLevel is a const enum, so the values are not available at runtime
const BASIC = 1;
const ANSI256 = 2;
const RGB = 3;

// The simulated color blindness (Machado, Oliveira and Fernandes 2009, severity 1.0), as the rows of a linear RGB matrix
const CVD = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
};

// The SVG filters of the simulated color blindness, the filters use linear RGB by default
const CVD_FILTERS = "<svg width=\"0\" height=\"0\" style=\"position:absolute\">" + Object.keys(CVD).map((type) =>
    "<filter id=\"" + type + "\"><feColorMatrix type=\"matrix\" values=\"" +
    CVD[type].map((row) => row.join(" ") + " 0 0").join(" ") + " 0 0 0 1 0\"/></filter>").join("") + "</svg>";

const CVD_CSS = `
    #shot.grid { display: grid; grid-template-columns: repeat(3, max-content); }
    .protanopia pre { filter: url(#protanopia); }
    .deuteranopia pre { filter: url(#deuteranopia); }
    .tritanopia pre { filter: url(#tritanopia); }
`;

const DOCS_DIR = path.resolve(__dirname, "..");
const OUT_DIR = path.join(DOCS_DIR, "images", "themes");
const THEMES_DOC = path.join(DOCS_DIR, "Themes.md");

const FG = [
    c.black, c.red, c.green, c.yellow, c.blue, c.magenta, c.cyan, c.white,
    c.gray, c.brightRed, c.brightGreen, c.brightYellow, c.brightBlue, c.brightMagenta, c.brightCyan, c.brightWhite
];

const BG = [
    c.bgBlack, c.bgRed, c.bgGreen, c.bgYellow, c.bgBlue, c.bgMagenta, c.bgCyan, c.bgWhite,
    c.bgGray, c.bgBrightRed, c.bgBrightGreen, c.bgBrightYellow, c.bgBrightBlue, c.bgBrightMagenta, c.bgBrightCyan, c.bgBrightWhite
];

const PAGE_CSS = `
    body { margin: 0; padding: 12px; background: transparent; display: inline-block; }
    #shot { display: flex; gap: 16px; align-items: flex-start; padding: 4px; }
    .screen { margin: 0; border-radius: 8px; overflow: hidden; background-color: #000000; color: #e5e5e5; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); }
    .screen figcaption { background: #3c3c3c; color: #d0d0d0; font: 12px "Segoe UI", Arial, sans-serif; padding: 6px 12px; }
    .screen pre { margin: 0; padding: 12px 16px; font: 14px/1.45 "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace; }
    .screen.light figcaption { background: #e8e8e8; color: #333333; }
`;

// The rendered Markdown, styled like GitHub
const MARKDOWN_CSS = `
    .markdown-body { background: #ffffff; color: #1f2328; font: 14px/1.5 "Segoe UI", Arial, sans-serif; padding: 12px 20px; }
    .markdown-body > :first-child { margin-top: 0; }
    .markdown-body > :last-child { margin-bottom: 0; }
    .markdown-body p, .markdown-body ul { margin: 0 0 12px; }
    .markdown-body ul { padding-left: 2em; }
    .markdown-body ul ul { margin: 0; }
    .markdown-body code { font: 12px "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace; background: rgba(175, 184, 193, 0.2); padding: 0.2em 0.4em; border-radius: 6px; }
    .markdown-body a { color: #0969da; text-decoration: none; }
    .screen.wrap pre { white-space: pre-wrap; word-break: break-all; max-width: 900px; }
`;

/**
 * Run the callback with the theme and color level active, then restore the defaults.
 */
function _withTheme(theme, level, cb) {
    if (!c.setTheme(theme)) {
        // e.g. a package that didn't register its themes, which would show the ANSI theme as the theme
        throw new Error("The " + theme + " theme was not found");
    }

    c.setColorLevel(level);
    try {
        return cb();
    } finally {
        c.setTheme();
        c.setColorLevel();
    }
}

/**
 * The sample output shown in the screenshots, using the active theme.
 */
function _sample() {
    return [
        c.bold("chromacon") + c.dim(" theme preview"),
        "",
        c.bgGreen(c.black(c.bold(" PASS "))) + " test/src/ansi/parseAnsiStyles.test.ts " + c.dim("(28 ms)"),
        c.bgRed(c.white(c.bold(" FAIL "))) + " test/src/ansi/ansiToHtml.test.ts",
        "  " + c.green("✓") + " should escape the text " + c.dim("(2 ms)"),
        "  " + c.red("✗") + " should emit inline styles",
        "      expected " + c.red("\"#cd0000\"") + " to equal " + c.green("\"red\""),
        "  " + c.yellow("○") + " skipped " + c.italic("should blink"),
        "",
        c.bold("Tests:  ") + c.red(c.bold("1 failed")) + ", " + c.yellow("1 skipped") + ", " + c.green("27 passed") + ", 29 total",
        c.bold("Styles: ") + [
            c.bold("bold"), c.dim("dim"), c.italic("italic"), c.underline("underline"),
            c.strikethrough("strikethrough"), c.inverse(" inverse ")
        ].join(" "),
        c.bold("Colors: ") + FG.map((fn) => fn("■")).join(" "),
        c.bold("Docs:   ") + c.cyan(c.underline("https://nevware21.github.io/chromacon/"))
    ].join("\n");
}

/**
 * The sample output for the Markdown theme, using the same colors and styles as the sample output,
 * with the tests as a list and each summary line as a paragraph (so that each line is shown on its own).
 * A formatted value escapes all of its text, so the list and the link are added outside of the formatted
 * values, and the text of each line is combined with its formatted values with reset() (which doesn't add
 * any formatting), so that it's also escaped.
 */
function _markdownSample() {
    let r = c.reset;
    return [
        r(c.bold("chromacon") + c.dim(" theme preview")),
        "",
        "- " + r(c.bgGreen(c.black(c.bold("PASS"))) + " test/src/ansi/parseAnsiStyles.test.ts " + c.dim("(28 ms)")),
        "- " + r(c.bgRed(c.white(c.bold("FAIL"))) + " test/src/ansi/ansiToHtml.test.ts"),
        "  - " + r(c.green("✓") + " should escape the text " + c.dim("(2 ms)")),
        "  - " + r(c.red("✗") + " should emit inline styles"),
        "    - " + r("expected " + c.red("\"#cd0000\"") + " to equal " + c.green("\"red\"")),
        "  - " + r(c.yellow("○") + " skipped " + c.italic("should blink")),
        "",
        r(c.bold("Tests:") + " " + c.red(c.bold("1 failed")) + ", " + c.yellow("1 skipped") + ", " + c.green("27 passed") + ", 29 total"),
        "",
        r(c.bold("Styles:") + " " + [
            c.bold("bold"), c.dim("dim"), c.italic("italic"), c.underline("underline"),
            c.strikethrough("strikethrough"), c.inverse("inverse"), c.bold("bold " + c.italic("and italic"))
        ].join(" ")),
        "",
        r(c.bold("Colors:") + " " + FG.map((fn) => fn("■")).join(" ")),
        "",
        r(c.bold("Escaped:") + " " + c.red("Cannot find " + c.bold("src/*/test/*.ts") + " in my_file [1/2] <dir>")),
        "",
        r(c.bold("Docs:")) + " [" + r(c.cyan(c.underline("nevware21.github.io/chromacon"))) + "](https://nevware21.github.io/chromacon/)"
    ].join("\n");
}

function _screen(title, html, className) {
    return `<figure class="screen ${className || ""}"><figcaption>${title}</figcaption><pre>${html}</pre></figure>`;
}

function _terminal(title, ansi) {
    return _screen(title, c.ansiToHtml(ansi, { inlineStyles: true }));
}

function _rendered(title, html) {
    return `<figure class="screen light"><figcaption>${title}</figcaption><div class="markdown-body">${html}</div></figure>`;
}

/**
 * The Markdown theme output for the host, and the same output rendered as Markdown
 */
function _markdownScreens(host) {
    c.setMarkdownHost(host);
    try {
        let markdown = _withTheme("markdown", RGB, _markdownSample);
        // The raw Markdown is wrapped, as the lines with the colors are long
        return _screen("MARKDOWN_THEME output (\"" + host + "\" host)", c.ansiToHtml(markdown, { inlineStyles: true }), "wrap") +
            _rendered("The output rendered as Markdown", markdownIt({ html: true }).render(markdown));
    } finally {
        c.setMarkdownHost();
    }
}

function _palette(title, rows) {
    // A single block of text, so that the color index header lines up with the colors
    const LABEL_WIDTH = Math.max(26, ...rows.map((row) => row.label.length + 2));
    let lines = [
        " ".repeat(LABEL_WIDTH) + FG.map((fn, idx) => (" " + idx + "   ").substring(0, 4)).join("")
    ];

    rows.forEach((row) => {
        _withTheme(row.theme, row.level, () => {
            // The phosphor themes are wrapped with white, as recommended, so the reverse video
            // backgrounds (with only the basic colors) use the phosphor color
            let wrap = row.theme === "ansi" ? (value) => value : c.white;
            lines.push("");
            lines.push(c.dim(row.label.padEnd(LABEL_WIDTH)) + FG.map((fn) => fn(" Aa ")).join(""));
            lines.push(" ".repeat(LABEL_WIDTH) + wrap(BG.map((fn) => fn("    ")).join("")));
        });
    });

    return _screen(title, c.ansiToHtml(lines.join("\n"), { inlineStyles: true }));
}

/**
 * Every text color (the columns) on the default background and every background color (the rows)
 */
function _combinations(title, theme, level) {
    const LABEL_WIDTH = 6;
    let ansi = _withTheme(theme, level, () => {
        let cells = () => FG.map((fg) => fg(" Aa ")).join("");
        let lines = [
            c.dim("bg/fg".padEnd(LABEL_WIDTH)) + FG.map((fn, idx) => (" " + idx + "   ").substring(0, 4)).join(""),
            c.dim("def".padEnd(LABEL_WIDTH)) + cells()
        ];

        BG.forEach((bg, idx) => {
            lines.push(c.dim(String(idx).padEnd(LABEL_WIDTH)) + bg(cells()));
        });

        // The phosphor themes are wrapped with white, as recommended for the unformatted text
        let text = lines.join("\n");
        return theme === "ansi" ? text : c.white(text);
    });

    return _terminal(title, ansi);
}

/**
 * Returns the css code block that follows the marker in docs/Themes.md
 */
function _docsCss(marker) {
    let doc = fs.readFileSync(THEMES_DOC, "utf8").replace(/\r\n/g, "\n");
    let start = doc.indexOf("<!-- " + marker + " -->");
    let match = start !== -1 ? /```css\n([\s\S]*?)```/.exec(doc.substring(start)) : null;
    if (!match) {
        throw new Error("The css code block after the <!-- " + marker + " --> marker was not found in " + THEMES_DOC);
    }

    return match[1];
}

/**
 * The ANSI theme output converted to HTML with each phosphor, in a container using the docs css
 */
function _htmlPhosphor(ansiSample, name, phosphor) {
    let html = c.ansiToHtml(ansiSample, { inlineStyles: true, mapColor: c.createPhosphorColorMap(phosphor) });
    return _screen("ansiToHtml() with " + name.toUpperCase() + "_PHOSPHOR", html, "nwchroma-" + name + "-screen");
}

/**
 * The 256 colors (the 6x6x6 color cube and the grey ramp) and a true color hue gradient as the backgrounds of the
 * escape codes in the text (like the output of another program), wrapped with white() so the theme maps them
 */
function _rgbColors(title, theme) {
    let cell = (params) => "\x1b[" + params + "m  \x1b[49m";
    let lines = [];
    for (let r = 0; r < 6; r++) {
        let line = "";
        for (let g = 0; g < 6; g++) {
            for (let b = 0; b < 6; b++) {
                line += cell("48;5;" + (16 + 36 * r + 6 * g + b));
            }
        }
        lines.push(line);
    }

    let greys = "";
    for (let n = 232; n < 256; n++) {
        greys += cell("48;5;" + n);
    }
    lines.push(greys);

    let hues = "";
    for (let h = 0; h < 360; h += 10) {
        // The fully saturated hue (HSV with a value of 1)
        let rgb = [5, 3, 1].map((n) => {
            let k = (n + h / 60) % 6;
            return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1))));
        });
        hues += cell("48;2;" + rgb.join(";"));
    }
    lines.push(hues);

    return _terminal(title, _withTheme(theme, RGB, () => c.white(lines.join("\n"))));
}

/**
 * The output of the theme with each type of simulated color blindness
 */
function _simulated(label, theme) {
    let html = c.ansiToHtml(_withTheme(theme, RGB, () => c.white(_sample())), { inlineStyles: true });
    return Object.keys(CVD).map((type) => _screen(label + " (" + type + ")", html, type)).join("");
}

function _images() {
    let htmlSample = _withTheme("html", RGB, _sample);
    let ansiSample = _withTheme("ansi", RGB, _sample);

    return [
        {
            name: "ansi.png",
            body: _terminal("ANSI_THEME (default)", _withTheme("ansi", RGB, _sample))
        },
        {
            name: "html.png",
            css: _docsCss("theme-css"),
            body: _screen("HTML_THEME with the stylesheet", htmlSample, "nwchroma-log") +
                _screen("HTML_THEME with the light overrides", htmlSample, "nwchroma-log nwchroma-light light")
        },
        {
            name: "markdown.png",
            css: MARKDOWN_CSS,
            body: _markdownScreens("generic")
        },
        {
            name: "markdown-github.png",
            css: MARKDOWN_CSS,
            body: _markdownScreens("github")
        },
        {
            name: "plain.png",
            body: _terminal("ANSI_THEME (default)", ansiSample) +
                _terminal("PLAIN_THEME", _withTheme("plain", RGB, _sample))
        },
        {
            name: "low-light.png",
            css: _docsCss("theme-css") + _docsCss("palette-css"),
            body: _terminal("ANSI_THEME (default)", ansiSample) +
                _terminal("LOW_LIGHT_THEME (true color)", _withTheme("low-light", RGB, () => c.white(_sample()))) +
                _screen("HTML_THEME with the low-light palette", htmlSample, "nwchroma-log nwchroma-low-light")
        },
        {
            name: "color-blind.png",
            body: _terminal("COLOR_BLIND_THEME (true color)", _withTheme("color-blind", RGB, () => c.white(_sample()))) +
                _terminal("COLOR_BLIND_THEME (256 colors)", _withTheme("color-blind", ANSI256, () => c.white(_sample())))
        },
        {
            name: "color-blind-simulated.png",
            css: CVD_CSS,
            shotClass: "grid",
            body: CVD_FILTERS + _simulated("ANSI_THEME", "ansi") + _simulated("COLOR_BLIND_THEME", "color-blind")
        },
        {
            name: "palette-low-light-color-blind.png",
            body: _palette("The 16 colors as foreground and background colors", [
                { label: "ANSI_THEME", theme: "ansi", level: RGB },
                { label: "LOW_LIGHT_THEME", theme: "low-light", level: RGB },
                { label: "LOW_LIGHT_THEME (256 colors)", theme: "low-light", level: ANSI256 },
                { label: "COLOR_BLIND_THEME", theme: "color-blind", level: RGB },
                { label: "COLOR_BLIND_THEME (256 colors)", theme: "color-blind", level: ANSI256 }
            ])
        },
        {
            name: "combinations-low-light.png",
            body: _combinations("LOW_LIGHT_THEME (true color)", "low-light", RGB) +
                _combinations("LOW_LIGHT_THEME (256 colors)", "low-light", ANSI256)
        },
        {
            name: "combinations-color-blind.png",
            body: _combinations("COLOR_BLIND_THEME (true color)", "color-blind", RGB) +
                _combinations("COLOR_BLIND_THEME (256 colors)", "color-blind", ANSI256)
        },
        {
            name: "rgb-colors.png",
            css: "#shot.grid2 { display: grid; grid-template-columns: repeat(2, max-content); }",
            shotClass: "grid2",
            body: _rgbColors("ANSI_THEME (unchanged)", "ansi") + _rgbColors("LOW_LIGHT_THEME (true color)", "low-light") +
                _rgbColors("COLOR_BLIND_THEME (true color)", "color-blind") + _rgbColors("GREEN_THEME (true color)", "green") +
                _rgbColors("AMBER_THEME (true color)", "amber") + _rgbColors("WHITE_THEME (true color)", "white")
        },
        {
            name: "green.png",
            body: _terminal("GREEN_THEME (true color)", _withTheme("green", RGB, () => c.white(_sample())))
        },
        {
            name: "amber.png",
            body: _terminal("AMBER_THEME (true color)", _withTheme("amber", RGB, () => c.white(_sample())))
        },
        {
            name: "white.png",
            body: _terminal("WHITE_THEME (true color)", _withTheme("white", RGB, () => c.white(_sample())))
        },
        {
            name: "phosphor-basic.png",
            body: _terminal("GREEN_THEME (16 colors)", _withTheme("green", BASIC, () => c.white(_sample()))) +
                _terminal("AMBER_THEME (16 colors)", _withTheme("amber", BASIC, () => c.white(_sample()))) +
                _terminal("WHITE_THEME (16 colors)", _withTheme("white", BASIC, () => c.white(_sample())))
        },
        {
            name: "html-phosphor.png",
            css: _docsCss("phosphor-css"),
            body: _htmlPhosphor(ansiSample, "green", c.GREEN_PHOSPHOR) +
                _htmlPhosphor(ansiSample, "amber", c.AMBER_PHOSPHOR) +
                _htmlPhosphor(ansiSample, "white", c.WHITE_PHOSPHOR)
        },
        {
            name: "palette.png",
            body: _palette("The 16 colors as foreground and background colors", [
                { label: "ANSI_THEME", theme: "ansi", level: RGB },
                { label: "GREEN_THEME", theme: "green", level: RGB },
                { label: "GREEN_THEME (16 colors)", theme: "green", level: BASIC },
                { label: "AMBER_THEME", theme: "amber", level: RGB },
                { label: "AMBER_THEME (16 colors)", theme: "amber", level: BASIC },
                { label: "WHITE_THEME", theme: "white", level: RGB },
                { label: "WHITE_THEME (16 colors)", theme: "white", level: BASIC }
            ])
        },
        {
            name: "combinations-ansi.png",
            body: _combinations("ANSI_THEME", "ansi", RGB)
        },
        {
            name: "combinations-green.png",
            body: _combinations("GREEN_THEME (true color)", "green", RGB) +
                _combinations("GREEN_THEME (16 colors)", "green", BASIC)
        },
        {
            name: "combinations-amber.png",
            body: _combinations("AMBER_THEME (true color)", "amber", RGB) +
                _combinations("AMBER_THEME (16 colors)", "amber", BASIC)
        },
        {
            name: "combinations-white.png",
            body: _combinations("WHITE_THEME (true color)", "white", RGB) +
                _combinations("WHITE_THEME (16 colors)", "white", BASIC)
        }
    ];
}

/**
 * Write the file, retrying when it's briefly locked (e.g. by an image preview on Windows)
 */
function _writeFile(outFile, content, attempt) {
    attempt = attempt || 1;
    try {
        fs.writeFileSync(outFile, content);
    } catch (err) {
        if (attempt >= 10) {
            throw err;
        }

        return doAwait(createTimeoutPromise(250, true), () => _writeFile(outFile, content, attempt + 1));
    }
}

function _setupPage(page) {
    return doAwait(doAwait(page.setViewport({ width: 2400, height: 800, deviceScaleFactor: 2 }), () => {
        // The pages are set from strings and only use local fonts, so block any request (e.g. to another site)
        return page.setRequestInterception(true);
    }), () => {
        page.on("request", (request) => {
            let url = request.url();
            if (/^(data|about):/i.test(url)) {
                request.continue();
            } else {
                console.warn("Blocked a request to " + url);
                request.abort();
            }
        });
    });
}

function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    // The named images (all of them by default)
    let names = process.argv.slice(2);
    let images = _images().filter((image) => !names.length || names.indexOf(image.name) !== -1);

    return doAwait(puppeteer.launch({ headless: true, args: ["--no-sandbox"] }), (browser) => {
        return doFinally(doAwait(browser.newPage(), (page) => {
            return doAwait(_setupPage(page), () => {
                return arrForEachAsync(images, (image) => {
                    let outFile = path.join(OUT_DIR, image.name);
                    let html = "<!doctype html><html><head><meta charset=\"utf-8\"><style>" + PAGE_CSS + (image.css || "") +
                        "</style></head><body><div id=\"shot\" class=\"" + (image.shotClass || "") + "\">" + image.body + "</div></body></html>";

                    return doAwait(doAwait(doAwait(page.setContent(html), () => page.$("#shot")), (shot) => {
                        return shot.screenshot({ omitBackground: true });
                    }), (png) => {
                        return doAwait(_writeFile(outFile, png), () => {
                            console.log("Generated " + path.relative(DOCS_DIR, outFile).replace(/\\/g, "/"));
                        });
                    });
                });
            });
        }), () => browser.close());
    });
}

doAwait(main(), null, (err) => {
    console.error(err);
    process.exit(1);
});
