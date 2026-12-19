import nodeResolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import cleanup from 'rollup-plugin-cleanup';
import minify from "rollup-plugin-minify-es";
import sourcemaps from 'rollup-plugin-sourcemaps';
import { doAwait } from "@nevware21/ts-async";

const UglifyJs = require('uglify-js');

const version = require("./package.json").version;
const outputName = "chromacon-themes";
const banner = [
    "/*!",
    ` * NevWare21 Solutions LLC - chromacon-themes, ${version}`,
    " * https://github.com/nevware21/chromacon",
    " * Copyright (c) NevWare21 Solutions LLC and contributors. All rights reserved.",
    " * Licensed under the MIT license.",
    " */"
].join("\n");

function isSourceMapEnabled(options) {
    if (options) {
        return options.sourceMap !== false && options.sourcemap !== false;
    }

    return false;
}

function _doMinify(code, filename, options, chunkOptions) {
    var theCode = {};
    theCode[filename] = code;

    let theOptions = Object.assign({}, options);
    if (theOptions.hasOwnProperty("sourcemap")) {
        delete theOptions.sourcemap;
    }

    if (isSourceMapEnabled(options)) {
        theOptions.sourceMap = {
            filename: filename
        };
        if (filename) {
            theOptions.sourceMap.url = filename + ".map";
        }
    }

    var result = UglifyJs.minify(theCode, theOptions);

    if (result.error) {
        throw new Error(JSON.stringify(result.error));
    }

    var transform = {
        code: result.code
    };

    if (isSourceMapEnabled(options) && result.map) {
        transform.map = result.map;
    }

    return transform;
}

export function uglify3(options = {}) {

    return {
        name: "internal-rollup-uglify-js",
        renderChunk(code, chunk, chkOpt) {
            return _doMinify(code, chunk.filename, options, chkOpt);
        }
    }
}

// The "import" export of the chromacon packages is their ES6 module (and the node resolver uses the "exports" of a
// package rather than its mainFields), so resolve them to the module of the same ES version as the bundle
function chromaconResolve(srcPath) {
    const esVer = srcPath.indexOf("es6") !== -1 ? "es6" : "es5";

    return {
        name: "chromacon-resolve",
        resolveId(source, importer, options) {
            if (/^@nevware21\/chromacon(-[a-z]+)?$/.test(source)) {
                return doAwait(this.resolve(source, importer, Object.assign({}, options, { skipSelf: true })), (resolved) => {
                    if (resolved && !resolved.external) {
                        const id = resolved.id.replace(/([\\/])dist[\\/]es6[\\/]mod[\\/]([^\\/]+)\.mjs$/, "$1dist$1" + esVer + "$1mod$1$2.js");
                        if (id === resolved.id) {
                            this.error("Unexpected module for " + source + ": " + resolved.id);
                        }

                        return id;
                    }

                    return null;
                });
            }

            return null;
        }
    };
}

// Node's "import" of the package, a module that re-exports the CommonJS (es5 umd) module, so that the code that imports
// the package and the code that requires it share one copy (and so the same active theme and color level)
function nodeEsmModule() {
    return {
        name: "node-esm-module",
        generateBundle(options, bundle) {
            Object.keys(bundle).forEach((fileName) => {
                const chunk = bundle[fileName];
                if (chunk.type === "chunk" && chunk.isEntry) {
                    // The names, and the re-exported packages ("*" + the package name) of an "export *"
                    const names = chunk.exports.filter((name) => name[0] !== "*");
                    let source = banner + "\nimport cjs from \"./" + fileName + "\";\n";
                    chunk.exports.forEach((name) => {
                        if (name[0] === "*") {
                            source += "\nexport * from \"" + name.substring(1) + "\";";
                        }
                    });

                    if (names.length) {
                        source += "\n\nexport const {\n    " + names.join(",\n    ") + "\n} = cjs;";
                    }

                    // The CommonJS exports are also the default export (like Node's import of a CommonJS module), which
                    // TypeScript allows as the types are CommonJS
                    source += "\n\nexport default cjs;";

                    this.emitFile({
                        type: "asset",
                        fileName: fileName.replace(/\.js$/, ".mjs"),
                        source: source + "\n"
                    });
                }
            });
        }
    };
}

// The ES modules also have a default export, a plain object with the named exports (like Node's import of the CommonJS
// module, rather than the module's namespace which has no prototype), for the code that imports the default (which
// TypeScript allows, as the types are CommonJS), a bundler drops it when it's not used
function esmDefaultExport() {
    const ENTRY = "\0esm-default-entry";
    let entry;

    return {
        name: "esm-default-export",
        options(options) {
            entry = require("path").resolve(options.input).replace(/\\/g, "/");
            return Object.assign({}, options, { input: ENTRY });
        },
        resolveId(source) {
            return source === ENTRY ? ENTRY : null;
        },
        load(id) {
            if (id === ENTRY) {
                return "export * from " + JSON.stringify(entry) + ";\nimport * as ns from " + JSON.stringify(entry) + ";\n" +
                    "function _plainObject(values) {\n    var result = {};\n    for (var name in values) {\n        result[name] = values[name];\n    }\n\n    return result;\n}\n" +
                    "export default /*#__PURE__*/ _plainObject(ns);\n";
            }

            return null;
        }
    };
}

function sourcemapTransformer(options) {
    let githubRawUrl = "https://raw.githubusercontent.com/nevware21/chromacon/refs/tags/" + version + "/";

    return (relativePath, sourceMapPath) => {
        let normalizePath = relativePath.replace(/\\/g, "/");
        let httpIdx = normalizePath.indexOf("https:/");
        if (httpIdx != -1) {
            // Reuse existing URL
            let url = relativePath.substring(httpIdx + 7);
            if (url.startsWith("/")) {
                url = url.substring(1);
            }

            return "https://" + url;
        }

        let srcPath = normalizePath.replace(/^(?:\.\.\/)+/, "");
        if (srcPath.startsWith("src/")) {
            return githubRawUrl + "themes/all/" + srcPath;
        }

        return relativePath;
    };
}

const rollupConfigFactory = (srcPath, destPath, isMinified, path, format = "iife", postfix = "") => {
    let mainFields = [ "module", "main" ];
    if (srcPath.indexOf("es6") !== -1) {
        mainFields = [ "esnext", "module", "main" ];
    }

    const taskRollupConfig = {
        input: `./${srcPath}/index.js`,
        output: {
            file: `./${destPath}/${path}/${outputName}${postfix}.js`,
            banner: banner,
            format: format,
            name: "nevware21.chromacon-themes",
            freeze: false,
            sourcemap: true,
            sourcemapPathTransform: sourcemapTransformer(),
            exports: "named",
            globals: {
                "fs": "fs",
                "path": "path",
                "os": "os"
            }
        },
        external: [ "fs", "path", "process", "os" ],
        plugins: [
            sourcemaps(),
            chromaconResolve(srcPath),
            nodeResolve({
                module: true,
                browser: false,
                preferBuiltins: true,
                mainFields: mainFields,
                // The resolver uses the "exports" of a package (e.g. ts-utils) rather than its mainFields, so the es6
                // bundles select its ES2015 build with the "es2015" condition
                exportConditions: mainFields.indexOf("esnext") !== -1 ? [ "es2015" ] : []
            }),
            commonjs({
                ignore: [ "fs", "path", "process", "os"]
            }),
            cleanup({
                comments: [
                    /[#@]__/,
                    /^!/
                ]
            })
        ]
    };

    if (isMinified) {
        taskRollupConfig.output.file = `./${destPath}/${path}/${outputName}${postfix}.min.js`;
        if (format !== "esm") {
            taskRollupConfig.plugins.push(
                uglify3({
                    ie8: false,
                    // Not an ES module (uglify's default), so that the output keeps the ES version of the code and the
                    // iife / umd wrapper (rather than making every function a global)
                    module: false,
                    compress: {
                        passes:3,
                        unsafe: true
                    },
                    output: {
                        preamble: banner,
                        webkit:true,
                        // Escape the non-ASCII characters (e.g. U+2063), so that a page without a UTF-8 charset can
                        // load the bundle
                        ascii_only: true
                    }
                })
            );
        } else {
            taskRollupConfig.plugins.push(
                minify({
                    ie8: false,
                    toplevel: true,
                    compress: {
                        passes:3,
                        unsafe: true
                    },
                    output: {
                        preamble: banner,
                        webkit:true,
                        // Escape the non-ASCII characters (e.g. U+2063), so that a page without a UTF-8 charset can
                        // load the bundle
                        ascii_only: true
                    }
                })
            );
        }
    }

    return taskRollupConfig;
};

const rollupConfigMainEntry = (srcPath, destPath, path, format = "umd", ext = ".js") => {
    let mainFields = [ "module", "main" ];
    if (destPath === "es6") {
        mainFields = [ "esnext", "module", "main" ];
    }

    const taskRollupConfig = {
        input: `./${srcPath}/index.js`,
        output: {
            file: `./${destPath}/${path}/${outputName}${ext}`,
            banner: banner,
            format: format,
            name: "nevware21.chromacon-themes",
            freeze: false,
            sourcemap: true,
            sourcemapPathTransform: sourcemapTransformer(),
            exports: "named",
            globals: {
                "@nevware21/chromacon": "nevware21.chromacon",
                "@nevware21/chromacon-html": "nevware21.chromacon-html",
                "@nevware21/chromacon-markdown": "nevware21.chromacon-markdown",
                "@nevware21/chromacon-palette": "nevware21.chromacon-palette",
                "@nevware21/chromacon-phosphor": "nevware21.chromacon-phosphor",
                "@nevware21/chromacon-plain": "nevware21.chromacon-plain",
                "@nevware21/ts-async": "nevware21.ts-async",
                "@nevware21/ts-utils": "nevware21.ts-utils",
                "os": "os"
            }
        },
        external: [
            "fs", "path", "@nevware21/chromacon", "@nevware21/chromacon-html", "@nevware21/chromacon-markdown",
            "@nevware21/chromacon-palette", "@nevware21/chromacon-phosphor", "@nevware21/chromacon-plain", "@nevware21/ts-async",
            "@nevware21/ts-utils", "process", "os"
        ],
        plugins: [
            sourcemaps(),
            cleanup({
                comments: [
                    /[#@]__/,
                    /^!/,
                    "some",
                    "ts"
                ]
            })
        ]
    };

    if (format === "umd" && destPath === "dist/es5") {
        taskRollupConfig.plugins.push(nodeEsmModule());
    }

    if (format === "es") {
        taskRollupConfig.plugins.push(esmDefaultExport());
    }

    return taskRollupConfig;
};

export default [

    rollupConfigMainEntry("build/es5/mod", "dist/es5", "main", "umd"),
    rollupConfigMainEntry("build/es6/mod", "dist/es6", "main", "umd"),
    rollupConfigMainEntry("build/es5/mod", "dist/es5", "mod", "es"),
    rollupConfigMainEntry("build/es6/mod", "dist/es6", "mod", "es"),

    // The ES module for the bundlers (the "module" and "import" conditions), the .mjs extension marks it as a module
    // without changing the package type, while Node's "import" uses the module that wraps the CommonJS build
    rollupConfigMainEntry("build/es6/mod", "dist/es6", "mod", "es", ".mjs"),

    // Self contained bundles (Used for testing -- will be removed in a future release)
    rollupConfigFactory("build/es5/mod", "dist/es5", false, "umd", "umd"),

    // ES5 Bundles
    rollupConfigFactory("build/es5/mod", "bundle/es5", false, "iife", "iife"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", true, "iife", "iife"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", false, "umd", "umd"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", true, "umd", "umd"),

    // ES6 Bundles
    rollupConfigFactory("build/es6/mod", "bundle/es6", false, "iife", "iife"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", true, "iife", "iife"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", false, "umd", "umd"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", true, "umd", "umd")
];
