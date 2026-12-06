/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { getColorLevel, isColorSupported, isRgb256ColorSupported, isTrueColorSupported, setColorLevel } from "../../../src/utils/supported";
import { _detectColorSupport } from "../../../src/utils/_detect";
import { ColorLevel } from "../../../src/enums/ColorLevel";
import { arrSome, getGlobal, isNode, isString, objDefine, objForEachKey, setBypassLazyCache, strUpper } from "@nevware21/ts-utils";
import { _resetRuntime } from "../../../src/utils/runtime";

describe("isColorSupported", () => {
    beforeEach(() => {
        setBypassLazyCache(true);
        // Reset automatic detection
        setColorLevel();
        _resetRuntime();
    });

    afterEach(() => {
        setBypassLazyCache(false);
        _resetRuntime();
    });

    describe("setColorLevel: None", () => {
        beforeEach(() => {
            // Reset automatic detection
            setColorLevel(ColorLevel.None);
        });

        it("should return true when the environment supports true color", () => {
            assert.equals(getColorLevel(), ColorLevel.None);
            assert.isFalse(isColorSupported());
        });
    
        it("should return true when the environment supports 256 colors", () => {
            assert.equals(getColorLevel(), ColorLevel.None);
            assert.isFalse(isRgb256ColorSupported());
        });
    
        it("should return true when the environment supports true (16m) colors", () => {
            assert.equals(getColorLevel(), ColorLevel.None);
            assert.isFalse(isTrueColorSupported());
        });
    });

    describe("setColorLevel: Basic", () => {
        beforeEach(() => {
            // Reset automatic detection
            setColorLevel(ColorLevel.Basic);
        });

        it("should return true when the environment supports true color", () => {
            assert.equals(getColorLevel(), ColorLevel.Basic);
            assert.isTrue(isColorSupported());
        });
    
        it("should return true when the environment supports 256 colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Basic);
            assert.isFalse(isRgb256ColorSupported());
        });
    
        it("should return true when the environment supports true (16m) colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Basic);
            assert.isFalse(isTrueColorSupported());
        });
    });

    describe("setColorLevel: Rgb256", () => {
        beforeEach(() => {
            // Reset automatic detection
            setColorLevel(ColorLevel.Ansi256);
        });

        it("should return true when the environment supports true color", () => {
            assert.equals(getColorLevel(), ColorLevel.Ansi256);
            assert.isTrue(isColorSupported());
        });
    
        it("should return true when the environment supports 256 colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Ansi256);
            assert.isTrue(isRgb256ColorSupported());
        });
    
        it("should return true when the environment supports true (16m) colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Ansi256);
            assert.isFalse(isTrueColorSupported());
        });
    });

    describe("setColorLevel: TrueColor", () => {
        beforeEach(() => {
            // Reset automatic detection
            setColorLevel(ColorLevel.Rgb);
        });

        it("should return true when the environment supports true color", () => {
            assert.equals(getColorLevel(), ColorLevel.Rgb);
            assert.isTrue(isColorSupported());
        });
    
        it("should return true when the environment supports 256 colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Rgb);
            assert.isTrue(isRgb256ColorSupported());
        });
    
        it("should return true when the environment supports true (16m) colors", () => {
            assert.equals(getColorLevel(), ColorLevel.Rgb);
            assert.isTrue(isTrueColorSupported());
        });
    });
});

describe("detectColorSupport", () => {
    beforeEach(() => {
        setBypassLazyCache(true);
        _resetRuntime();

        // Reset automatic detection
        setColorLevel();
    });

    afterEach(() => {
        setBypassLazyCache(false);
        _resetRuntime();
    });

    describe("navigator", () => {
        var global = getGlobal() as any;
        var orgProcess: any;
        var orgNavigator: any;
        var theNavigator: any = null;

        beforeEach(() => {
            orgNavigator = global.navigator;
            orgProcess = global.process;
            global.process = null;
            objDefine(global, "navigator", {
                g: () => theNavigator
            });
        });

        afterEach(() => {
            global.process = orgProcess;
            objDefine(global, "navigator", {
                v: orgNavigator
            });
        });

        it("should detect true color support in a Chromium-based browser", () => {
            const originalNavigator = global.navigator;
            theNavigator = {
                userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.81 Safari/537.36",
                userAgentData: {
                    brands: [{ brand: "Chromium", version: "94" }]
                }
            } as any;

            assert.equals(_detectColorSupport(), ColorLevel.Rgb);

            theNavigator = originalNavigator;
        });

        it("should detect no color support in a non-Chromium browser", () => {
            const originalNavigator = global.navigator;
            try {
                theNavigator = {
                    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36"
                } as any;
                _resetRuntime();
        
                assert.equals(_detectColorSupport(), ColorLevel.None);
        
            } finally {
                theNavigator = originalNavigator;
            }
        });

        it("should detect basic color support in a Chromium 93 browser", () => {
            const originalNavigator = global.navigator;
            try {
                theNavigator = {
                    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/93.0.4606.81 Safari/537.36"
                } as any;
        
                assert.equals(_detectColorSupport(), ColorLevel.Basic);
        
            } finally {
                theNavigator = originalNavigator;
            }
        });
    });

    if (isNode()) {
        it("should detect the level of the Node process", function () {
            let env = process.env || {} as NodeJS.ProcessEnv;
            let isDevOps = isString(env.TF_BUILD) && isString(env.AGENT_NAME);
            let isCi = isString(env.CI);

            // Azure DevOps has the basic colors, and GitHub Actions true color (on every OS)
            let expected = isDevOps ? ColorLevel.Basic : ColorLevel.Rgb;
            if (!isDevOps && !isCi && process.platform === "win32") {
                // The level of the Windows version
                // eslint-disable-next-line @typescript-eslint/no-var-requires
                let ver = (require("os").release() || "").split(".");
                if (ver[0] >= 10 && ver[2] >= 14931) {
                    expected = ColorLevel.Rgb;
                } else if (ver[0] >= 10 && ver[2] >= 10586) {
                    expected = ColorLevel.Ansi256;
                } else {
                    expected = ColorLevel.Basic;
                }
            }

            // Only the levels of Azure DevOps, GitHub Actions and the Windows version are checked, so it's skipped when
            // the environment or an argument sets another level (e.g. the developer's NO_COLOR, or a terminal that
            // raises the level of an earlier Windows version)
            if (isString(env.FORCE_COLOR) || env.NO_COLOR || arrSome(process.argv, (arg) => /^--(no-)?colors?(=|$)/.test(arg)) ||
                    (!isDevOps && (env.TERM === "dumb" || isString(env.TEAMCITY_VERSION) || (isCi ? !isString(env.GITHUB_ACTIONS) :
                        process.platform !== "win32" || (expected < ColorLevel.Rgb && !!(env.TERM || env.COLORTERM || env.TERM_PROGRAM)))))) {
                this.skip();
            }

            assert.equals(_detectColorSupport(), expected);
        });
    }

    describe("node:win32", () => {
        var global = getGlobal() as any;
        var orgProcess: any;
        var orgNavigator: any;
        var theNavigator: any = null;
        var theProcess: any = {
            platform: "win32",
            env: {},
            argv: [],
            osRelease: () => "10.0.14931"
        };

        beforeEach(() => {
            orgNavigator = global.navigator;
            orgProcess = global.process;
            objDefine(global, "navigator", {
                g: () => theNavigator
            });
            objDefine(global, "process", {
                g: () => theProcess
            });
            _resetRuntime();
        });

        afterEach(() => {
            objDefine(global, "navigator", {
                v: orgNavigator
            });
            objDefine(global, "process", {
                g: () => orgProcess
            });
            _resetRuntime();
        });

        it("should detect color support based on FORCE_COLOR environment variable", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, FORCE_COLOR: "true" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "basic" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi16" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "always" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "truecolor" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "16m" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "full" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "256" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi256" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "8bit" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "15" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "16" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "17" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "255" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "256" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "257" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "65535" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "0" };
                assert.equals(_detectColorSupport(), ColorLevel.None);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "1" };
                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "2" };
                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "3" };
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect no color support when TERM is set to dumb", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM: "dumb" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect true color support on Windows 10 build 14931", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "10.0.14931" });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });
    
        it("should detect 256 color support on Windows 10 build 10586", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "10.0.10586" });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should detect 256 color support on Windows 7 build 10586", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "7.0.10586" });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should read the Windows version with getBuiltinModule, which also works in an ES module", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            const originalGetBuiltinModule = theProcess.getBuiltinModule;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: undefined });
                objDefine(theProcess, "getBuiltinModule", { v: (id: string) => id === "os" ? { release: () => "10.0.14931" } : undefined });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                objDefine(theProcess, "getBuiltinModule", { v: (id: string) => id === "os" ? { release: () => "10.0.10586" } : undefined });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
                objDefine(theProcess, "getBuiltinModule", { v: originalGetBuiltinModule });
            }
        });

        it("should detect basic color support in CI environment", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, CI: "true", TRAVIS: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
    
                theProcess.env = { ...originalEnv, CI: "true", GITHUB_ACTIONS: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, CI: "true", UNKNOWN_HOST: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);

                theProcess.env = { ...originalEnv, CI: "true", CI_NAME: "codeship" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });

        it("should detect basic color for DevOps environment", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TF_BUILD: "true", AGENT_NAME: "AgentName" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect TeamCity color support", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TEAMCITY_VERSION: "2021.1.1" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });

        it("should detect true color support when COLORTERM is set to truecolor", () => {
            const originalEnv = theProcess.env;
            const originalRelease = theProcess.osRelease;
            try {
                // Windows 7, whose basic level the terminal can raise
                objDefine(theProcess, "osRelease", { v: () => "6.1.7601" });
                theProcess.env = { ...originalEnv, COLORTERM: "truecolor" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, COLORTERM: "24bit" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                // The terminal (basic) doesn't lower the level of Windows 10 build 14931
                objDefine(theProcess, "osRelease", { v: () => "10.0.14931" });
                theProcess.env = { ...originalEnv, COLORTERM: "basic" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should keep the true color of Windows 10 build 14931 when TERM_PROGRAM is Apple_Terminal", () => {
            const originalEnv = theProcess.env;
            const originalRelease = theProcess.osRelease;
            try {
                // The terminal (basic) doesn't lower the level of Windows 10 build 14931
                objDefine(theProcess, "osRelease", { v: () => "10.0.14931" });
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "Apple_Terminal" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should detect true color support when TERM_PROGRAM is iTerm.app version 3 or higher", () => {
            const originalEnv = theProcess.env;
            const originalRelease = theProcess.osRelease;
            try {
                // Windows 7, whose basic level the terminal can raise
                objDefine(theProcess, "osRelease", { v: () => "6.1.7601" });
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "3.3.0" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should detect 256 color support when TERM_PROGRAM is iTerm.app version less than 3", () => {
            const originalEnv = theProcess.env;
            const originalRelease = theProcess.osRelease;
            try {
                // Windows 7, whose basic level the terminal can raise
                objDefine(theProcess, "osRelease", { v: () => "6.1.7601" });
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "2.9.0" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                // The terminal doesn't lower the level of Windows 10 build 14931
                objDefine(theProcess, "osRelease", { v: () => "10.0.14931" });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });
    });

    describe("node:linux", () => {
        var global = getGlobal() as any;
        var orgProcess: any;
        var orgNavigator: any;
        var theNavigator: any = null;
        var theProcess: any = {
            platform: "linux",
            env: {},
            argv: [],
            osRelease: () => "11.0.19999"
        };

        beforeEach(() => {
            orgNavigator = global.navigator;
            orgProcess = global.process;
            objDefine(global, "navigator", {
                g: () => theNavigator
            });
            objDefine(global, "process", {
                g: () => theProcess
            });
            _resetRuntime();
        });

        afterEach(() => {
            objDefine(global, "navigator", {
                v: orgNavigator
            });
            objDefine(global, "process", {
                g: () => orgProcess
            });
            _resetRuntime();
        });

        it("should detect color support based on FORCE_COLOR environment variable", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, FORCE_COLOR: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "basic" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi16" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "always" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "truecolor" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "16m" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "full" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "256" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "ansi256" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "8bit" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "false" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "never" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);

                theProcess.env = { ...originalEnv, FORCE_COLOR: "none" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect no color support when TERM is set to dumb", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM: "dumb" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);
            } finally {
                theProcess.env = originalEnv;
            }
        });

        it("should detect xterm-256color support when TERM is set to xterm-256color", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM: "xterm-256color" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
            } finally {
                theProcess.env = originalEnv;
            }
        });

        it("should detect xterm-kitty support when TERM is set to xterm-kitty", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM: "xterm-kitty" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect true color support on Windows 10 build 14931", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "10.0.14931" });
                _resetRuntime();
        
                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
    
        });
    
        it("should detect 256 color support on Windows 10 build 10586", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "10.0.10586" });
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should detect 256 color support on Windows 7 build 10586", () => {
            const originalPlatform = theProcess.platform;
            const originalRelease = theProcess.osRelease;
            try {
                objDefine(theProcess, "platform", { v: "win32" });
                objDefine(theProcess, "osRelease", { v: () => "7.0.10586" });
                _resetRuntime();
        
                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                objDefine(theProcess, "platform", { v: originalPlatform });
                objDefine(theProcess, "osRelease", { v: originalRelease });
            }
        });

        it("should detect basic color support in CI environment", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, CI: "true", TRAVIS: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
    
                theProcess.env = { ...originalEnv, CI: "true", GITHUB_ACTIONS: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, CI: "true", UNKNOWN_HOST: "true" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.None);

                theProcess.env = { ...originalEnv, CI: "true", CI_NAME: "codeship" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect true color support when COLORTERM is set to truecolor", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, COLORTERM: "truecolor" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, COLORTERM: "24bit" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                theProcess.env = { ...originalEnv, COLORTERM: "basic" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect basic color support when TERM_PROGRAM is Apple_Terminal", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "Apple_Terminal" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect true color support when TERM_PROGRAM is iTerm.app version 3 or higher", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "3.3.0" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Rgb);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    
        it("should detect 256 color support when TERM_PROGRAM is iTerm.app version less than 3", () => {
            const originalEnv = theProcess.env;
            try {
                theProcess.env = { ...originalEnv, TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "2.9.0" };
                _resetRuntime();

                assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
            } finally {
                theProcess.env = originalEnv;
            }
        });
    });
});


describe("detectColorSupport arguments and NO_COLOR", () => {
    var global = getGlobal() as any;
    var orgProcess: any;
    var orgNavigator: any;
    var theProcess: any;

    // Before the process is replaced
    var isNodeRuntime = isNode();

    function _detect(env: any, argv: string[], winVer?: string): ColorLevel {
        theProcess = { platform: winVer ? "win32" : "linux", osRelease: () => winVer, env: env, argv: ["node", "app.js"].concat(argv) };
        _resetRuntime();
        return _detectColorSupport();
    }

    beforeEach(() => {
        orgNavigator = global.navigator;
        orgProcess = global.process;
        objDefine(global, "navigator", {
            g: () => null
        });
        objDefine(global, "process", {
            g: () => theProcess
        });
    });

    afterEach(() => {
        objDefine(global, "navigator", {
            v: orgNavigator
        });
        objDefine(global, "process", {
            g: () => orgProcess
        });
        _resetRuntime();
    });

    it("should not use colors when NO_COLOR is set (and not empty)", () => {
        assert.equals(_detect({ NO_COLOR: "1", COLORTERM: "truecolor" }, []), ColorLevel.None);
        assert.equals(_detect({ NO_COLOR: "", COLORTERM: "truecolor" }, []), ColorLevel.Rgb);

        // FORCE_COLOR and the arguments override NO_COLOR
        assert.equals(_detect({ NO_COLOR: "1", FORCE_COLOR: "1" }, []), ColorLevel.Basic);
        assert.equals(_detect({ NO_COLOR: "1", COLORTERM: "truecolor" }, ["--color"]), ColorLevel.Rgb);
        assert.equals(_detect({ NO_COLOR: "1" }, ["--color"]), ColorLevel.Basic);
        assert.equals(_detect({ NO_COLOR: "1" }, ["--color=256"]), ColorLevel.Ansi256);
    });

    it("should not use colors with --no-color, --no-colors, --color=false or --color=0", () => {
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--no-color"]), ColorLevel.None);
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--no-colors"]), ColorLevel.None);
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color=false"]), ColorLevel.None);
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color=0"]), ColorLevel.None);
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--colors=never"]), ColorLevel.None);

        // The arguments after "--" are not chromacon's
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--", "--no-color"]), ColorLevel.Rgb);
    });

    it("should not use colors with --no-color=true, and ignore --no-color=false", () => {
        ["--no-color=true", "--no-color=1", "--no-color=always", "--no-color=", "--no-color=TRUE", "--no-colors=true", "--no-colors=1"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.None, arg);
            assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color=256", arg]), ColorLevel.None, arg + " with --color");
        });

        ["--no-color=false", "--no-color=0", "--no-color=never", "--no-color=none", "--no-color=False", "--no-colors=false", "--no-colors=0"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Rgb, arg);
            assert.equals(_detect({ TERM: "xterm-256color" }, [arg]), ColorLevel.Ansi256, arg + " with TERM");
            assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color=256", arg]), ColorLevel.Ansi256, arg + " with --color");

            // It doesn't enable the colors
            assert.equals(_detect({}, [arg]), ColorLevel.None, arg + " without colors");
            assert.equals(_detect({ NO_COLOR: "1", COLORTERM: "truecolor" }, [arg]), ColorLevel.None, arg + " with NO_COLOR");
        });
    });

    it("should not use the colors of the Windows version with a TeamCity that doesn't support them", () => {
        const WIN11 = "10.0.22631";
        ["8.0.1", "9.0.5"].forEach((version) => {
            assert.equals(_detect({ TEAMCITY_VERSION: version }, [], WIN11), ColorLevel.None, version);
            assert.equals(_detect({ TEAMCITY_VERSION: version }, [], "10.0.10586"), ColorLevel.None, version + " on Windows 10");
            assert.equals(_detect({ TEAMCITY_VERSION: version }, []), ColorLevel.None, version + " on Linux");

            // The minimum level of --color
            assert.equals(_detect({ TEAMCITY_VERSION: version }, ["--color"], WIN11), ColorLevel.Basic, version + " with --color");
            assert.equals(_detect({ TEAMCITY_VERSION: version }, ["--color"]), ColorLevel.Basic, version + " with --color on Linux");
            assert.equals(_detect({ TEAMCITY_VERSION: version }, ["--color=256"], WIN11), ColorLevel.Ansi256, version + " with --color=256");
        });

        ["9.1.0", "2021.1.1"].forEach((version) => {
            assert.equals(_detect({ TEAMCITY_VERSION: version }, [], WIN11), ColorLevel.Basic, version);
            assert.equals(_detect({ TEAMCITY_VERSION: version }, ["--color"], WIN11), ColorLevel.Basic, version + " with --color");
        });

        // Without TeamCity
        assert.equals(_detect({}, [], WIN11), ColorLevel.Rgb);
    });

    it("should keep the level of the Windows version with a terminal of a lower level, which can raise it", () => {
        const WIN11 = "10.0.22631";

        // E.g. Git Bash sets TERM=xterm-256color
        ["xterm", "xterm-256color", "screen", "vt100", "cygwin", "ansi"].forEach((term) => {
            assert.equals(_detect({ TERM: term }, [], WIN11), ColorLevel.Rgb, term);
        });
        assert.equals(_detect({ COLORTERM: "1" }, [], WIN11), ColorLevel.Rgb, "COLORTERM");
        assert.equals(_detect({ TERM_PROGRAM: "Apple_Terminal" }, [], WIN11), ColorLevel.Rgb, "TERM_PROGRAM");
        assert.equals(_detect({ TERM: "xterm" }, [], "10.0.10586"), ColorLevel.Ansi256, "xterm on Windows 10 build 10586");

        // A terminal of a higher level raises it
        assert.equals(_detect({ TERM: "xterm-256color" }, [], "10.0.10240"), ColorLevel.Ansi256, "xterm-256color on Windows 10 build 10240");
        assert.equals(_detect({ TERM: "xterm-256color" }, [], "6.1.7601"), ColorLevel.Ansi256, "xterm-256color on Windows 7");
        assert.equals(_detect({ COLORTERM: "truecolor" }, [], "10.0.10586"), ColorLevel.Rgb, "COLORTERM=truecolor on Windows 10 build 10586");
        assert.equals(_detect({ TERM: "xterm-kitty" }, [], "6.1.7601"), ColorLevel.Rgb, "xterm-kitty on Windows 7");

        // The level of a terminal without the Windows version
        assert.equals(_detect({ TERM: "xterm" }, []), ColorLevel.Basic, "xterm on Linux");
        assert.equals(_detect({ TERM: "xterm-256color" }, []), ColorLevel.Ansi256, "xterm-256color on Linux");
        assert.equals(_detect({ TERM: "unknown" }, []), ColorLevel.None, "unknown on Linux");
        assert.equals(_detect({ TERM: "unknown" }, ["--color"]), ColorLevel.Basic, "unknown on Linux with --color");

        // A dumb terminal has no colors
        assert.equals(_detect({ TERM: "dumb" }, [], WIN11), ColorLevel.None, "dumb");
    });

    it("should use the level of --color=<level>, and --color as the minimum level", () => {
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color=256"]), ColorLevel.Ansi256);
        assert.equals(_detect({ TERM: "dumb" }, ["--color=16m"]), ColorLevel.Rgb);
        assert.equals(_detect({ CI: "true" }, ["--colors=256"]), ColorLevel.Ansi256);
        assert.equals(_detect({ TERM: "dumb" }, ["--color"]), ColorLevel.Basic);
        assert.equals(_detect({}, ["--color=true"]), ColorLevel.Basic);
        assert.equals(_detect({ COLORTERM: "truecolor" }, ["--color"]), ColorLevel.Rgb);
        assert.equals(_detect({ TEAMCITY_VERSION: "8.0.1" }, ["--color"]), ColorLevel.Basic);
    });

    it("should use the basic level of --color=<level>, rather than a higher detected level", () => {
        ["--color=16", "--color=1", "--color=basic", "--color=ansi", "--color=ansi16", "--color=BASIC", "--colors=16", "--colors=basic"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Basic, arg + " with COLORTERM");
            assert.equals(_detect({ TERM: "xterm-256color" }, [arg]), ColorLevel.Basic, arg + " with TERM");
            assert.equals(_detect({ CI: "true", GITHUB_ACTIONS: "true" }, [arg]), ColorLevel.Basic, arg + " with CI");
            assert.equals(_detect({ TERM: "dumb" }, [arg]), ColorLevel.Basic, arg + " with a dumb terminal");
            assert.equals(_detect({ NO_COLOR: "1" }, [arg]), ColorLevel.Basic, arg + " with NO_COLOR");
            assert.equals(_detect({}, [arg]), ColorLevel.Basic, arg);

            // Still overridden by FORCE_COLOR and --no-color
            assert.equals(_detect({ FORCE_COLOR: "3" }, [arg]), ColorLevel.Rgb, arg + " with FORCE_COLOR");
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg, "--no-color"]), ColorLevel.None, arg + " with --no-color");
        });
    });

    it("should use a --color value that is not a level as the minimum level", () => {
        ["--color", "--color=true", "--color=always", "--color=", "--color=unknown", "--colors", "--colors=true"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Rgb, arg + " with COLORTERM");
            assert.equals(_detect({ TERM: "xterm-256color" }, [arg]), ColorLevel.Ansi256, arg + " with TERM");
            assert.equals(_detect({ TERM: "dumb" }, [arg]), ColorLevel.Basic, arg + " with a dumb terminal");
            assert.equals(_detect({ NO_COLOR: "1" }, [arg]), ColorLevel.Basic, arg + " with NO_COLOR");
            assert.equals(_detect({}, [arg]), ColorLevel.Basic, arg);
        });
    });

    it("should not use colors with --color=no or off, and ignore --color=auto", () => {
        ["--color=no", "--color=off", "--color=OFF", "--colors=no", "--colors=off"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.None, arg + " with COLORTERM");
            assert.equals(_detect({ NO_COLOR: "1" }, [arg]), ColorLevel.None, arg + " with NO_COLOR");
            assert.equals(_detect({ TERM: "dumb" }, [arg]), ColorLevel.None, arg + " with a dumb terminal");
            assert.equals(_detect({}, [arg]), ColorLevel.None, arg);
        });

        // Like --color=true
        ["--color=yes", "--color=on"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Rgb, arg + " with COLORTERM");
            assert.equals(_detect({ NO_COLOR: "1" }, [arg]), ColorLevel.Basic, arg + " with NO_COLOR");
        });

        // The level is detected, as without the argument
        ["--color=auto", "--color=tty", "--color=if-tty", "--color=AUTO", "--colors=auto"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Rgb, arg + " with COLORTERM");
            assert.equals(_detect({ TERM: "xterm-256color" }, [arg]), ColorLevel.Ansi256, arg + " with TERM");
            assert.equals(_detect({ NO_COLOR: "1", COLORTERM: "truecolor" }, [arg]), ColorLevel.None, arg + " with NO_COLOR");
            assert.equals(_detect({ TERM: "dumb" }, [arg]), ColorLevel.None, arg + " with a dumb terminal");
            assert.equals(_detect({}, [arg]), ColorLevel.None, arg);
        });

        // --no-color=no (or off) doesn't disable the colors, like --no-color=false, and --no-color=auto is ignored
        ["--no-color=no", "--no-color=off", "--no-color=auto", "--no-colors=no"].forEach((arg) => {
            assert.equals(_detect({ COLORTERM: "truecolor" }, [arg]), ColorLevel.Rgb, arg);
            assert.equals(_detect({}, [arg]), ColorLevel.None, arg + " without colors");
        });
    });

    it("should not use colors with FORCE_COLOR=no or off, and ignore FORCE_COLOR=auto", () => {
        ["no", "off", "false", "0"].forEach((value) => {
            assert.equals(_detect({ FORCE_COLOR: value, COLORTERM: "truecolor" }, []), ColorLevel.None, "FORCE_COLOR=" + value);
        });

        assert.equals(_detect({ FORCE_COLOR: "auto", COLORTERM: "truecolor" }, []), ColorLevel.Rgb);
        assert.equals(_detect({ FORCE_COLOR: "auto", NO_COLOR: "1", COLORTERM: "truecolor" }, []), ColorLevel.None);
    });

    it("should use the basic level when FORCE_COLOR only turns the colors on", () => {
        ["", "true", "always", "unknown", "1", "16", "basic"].forEach((value) => {
            assert.equals(_detect({ FORCE_COLOR: value, COLORTERM: "truecolor" }, []), ColorLevel.Basic, "FORCE_COLOR=" + value);
        });
    });

    it("should use the CI and Azure DevOps variables that are set, also when they're empty", () => {
        // An empty CI is still a CI, whose service sets the level
        assert.equals(_detect({ CI: "", TERM: "xterm-256color" }, []), ColorLevel.None);
        assert.equals(_detect({ CI: "", TERM: "xterm-256color" }, [], "10.0.22631"), ColorLevel.None, "on Windows");
        assert.equals(_detect({ CI: "true", TRAVIS: "" }, []), ColorLevel.Ansi256);
        assert.equals(_detect({ CI: "", GITHUB_ACTIONS: "" }, []), ColorLevel.Rgb);
        assert.equals(_detect({ TF_BUILD: "", AGENT_NAME: "", TERM: "xterm-256color" }, []), ColorLevel.Basic);

        // Without them
        assert.equals(_detect({ TERM: "xterm-256color" }, []), ColorLevel.Ansi256);
        assert.equals(_detect({ TF_BUILD: "", TERM: "xterm-256color" }, []), ColorLevel.Ansi256, "TF_BUILD without AGENT_NAME");
    });

    it("should not use the basic level of a Deno terminal in Node, whose process has no permissions", () => {
        // Node's process has permission (its permission model) rather than Deno's permissions
        theProcess = { platform: "linux", env: {}, argv: [], permission: { has: () => true }, stdout: { isTerminal: () => true } };
        _resetRuntime();
        assert.equals(_detectColorSupport(), ColorLevel.None);
    });

    it("should read the Windows version with the require() of the main module, without getBuiltinModule", () => {
        theProcess = {
            platform: "win32",
            env: {},
            argv: [],
            mainModule: { require: (id: string) => id === "os" ? { release: () => "10.0.14931" } : undefined }
        };
        _resetRuntime();
        assert.equals(_detectColorSupport(), ColorLevel.Rgb);
    });

    it("should read the Windows version with the CommonJS module, without getBuiltinModule or the main module's require()", () => {
        // Like Node's import of the package (which loads its CommonJS module) in an app that is an ES module with Node 18
        // (or Node 20 before 20.16), which has neither of them. The ES module build (e.g. bundled into an app's ES module)
        // has no CommonJS module, so it can only read the Windows version with getBuiltinModule (Node 20.16 or 22.3)
        let procs: any[] = [
            { platform: "win32", env: {}, argv: [] },
            { platform: "win32", env: {}, argv: [], mainModule: null },
            { platform: "win32", env: {}, argv: [], mainModule: {} }
        ];

        if (isNodeRuntime) {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let os = require("os");
            let orgRelease = os.release;
            try {
                procs.forEach((proc) => {
                    theProcess = proc;

                    os.release = () => "10.0.14931";
                    _resetRuntime();
                    assert.equals(_detectColorSupport(), ColorLevel.Rgb);

                    os.release = () => "10.0.10586";
                    _resetRuntime();
                    assert.equals(_detectColorSupport(), ColorLevel.Ansi256);
                });
            } finally {
                os.release = orgRelease;
            }
        } else {
            // Without a CommonJS module that can load "os" (e.g. a browser) the version is not known, so it's the basic
            // level of Windows
            procs.forEach((proc) => {
                theProcess = proc;
                _resetRuntime();
                assert.equals(_detectColorSupport(), ColorLevel.Basic);
            });
        }
    });

    it("should use the basic level on Windows when its version can't be read, which the terminal can raise", () => {
        let procs: any[] = [
            { platform: "win32", argv: [], getBuiltinModule: (): any => undefined },
            { platform: "win32", argv: [], getBuiltinModule: () => ({}) },
            { platform: "win32", argv: [], getBuiltinModule: () => ({ release: () => "" }) },
            { platform: "win32", argv: [], osRelease: () => "" },
            { platform: "win32", argv: [], osRelease: () => {
                throw new Error("Not supported");
            } }
        ];

        procs.forEach((proc, idx) => {
            theProcess = proc;
            proc.env = {};
            _resetRuntime();
            assert.equals(_detectColorSupport(), ColorLevel.Basic, "" + idx);

            proc.env = { TERM: "xterm-256color" };
            _resetRuntime();
            assert.equals(_detectColorSupport(), ColorLevel.Ansi256, idx + " with TERM");

            proc.env = { TERM: "dumb" };
            _resetRuntime();
            assert.equals(_detectColorSupport(), ColorLevel.None, idx + " with a dumb TERM");

            proc.env = { NO_COLOR: "1" };
            _resetRuntime();
            assert.equals(_detectColorSupport(), ColorLevel.None, idx + " with NO_COLOR");
        });

        // Not on Windows
        theProcess = { platform: "linux", env: {}, argv: [], osRelease: () => "" };
        _resetRuntime();
        assert.equals(_detectColorSupport(), ColorLevel.None);
    });
});

describe("detectColorSupport in Deno", () => {
    var global = getGlobal() as any;
    var orgNavigator: any;
    var orgDeno: any;
    var theDeno: any;
    var reads: number;
    var releases: number;

    // Like the Deno global, whose env is read with methods (e.g. Deno.env.get("TERM"), which ignores the case of the name on
    // Windows) and needs the env permission of each variable (with the state of all of them, e.g. "granted" for
    // --allow-env, or the states of some, e.g. { TERM: "granted" } for --allow-env=TERM, or { "*": "granted", TERM:
    // "denied" } for --allow-env --deny-env=TERM, where the others are "prompt"), and osRelease() the sys permission (with
    // the sysState, granted by default), without a state it's like a version of Deno without
    // Deno.permissions.querySync(), and without terminal it's like a version without Deno.stdout.isTerminal()
    function _detect(vars: { [name: string]: string }, state?: string | { [variable: string]: string }, noColor?: boolean, winVer?: string, sysState = "granted", terminal?: boolean | string): ColorLevel {
        reads = 0;
        releases = 0;
        theDeno = {
            args: [],
            build: { os: winVer ? "windows" : "linux" },
            stdout: terminal === undefined ? {} : {
                isTerminal: () => {
                    if (terminal === "throw") {
                        throw new Error("Not supported");
                    }

                    return terminal;
                }
            },
            osRelease: () => {
                releases++;
                return winVer;
            },
            noColor: !!noColor,
            env: {
                get: (name: string) => {
                    let value: string | undefined;
                    reads++;
                    objForEachKey(vars, (key, keyValue) => {
                        if (key === name || (winVer && strUpper(key) === strUpper(name))) {
                            value = keyValue;
                        }
                    });

                    return value;
                },
                toObject: () => {
                    reads++;
                    return { ...vars };
                }
            },
            permissions: !state ? {} : {
                querySync: (desc: { name: string, kind?: string, variable?: string }) => {
                    if (state === "throw") {
                        throw new Error("Not supported");
                    }

                    if (desc.name === "env") {
                        return { state: isString(state) ? state : (state[desc.variable || ""] || state["*"] || "prompt") };
                    }

                    return { state: desc.name === "sys" && desc.kind === "osRelease" ? sysState : "prompt" };
                }
            }
        };
        _resetRuntime();
        return _detectColorSupport();
    }

    beforeEach(() => {
        orgNavigator = global.navigator;
        orgDeno = global.Deno;
        objDefine(global, "navigator", {
            g: () => null
        });
        objDefine(global, "Deno", {
            g: () => theDeno
        });
    });

    afterEach(() => {
        objDefine(global, "navigator", {
            v: orgNavigator
        });
        if (orgDeno) {
            objDefine(global, "Deno", {
                v: orgDeno
            });
        } else {
            delete global.Deno;
        }
        _resetRuntime();
    });

    it("should read the environment variables with the env permission", () => {
        assert.equals(_detect({ FORCE_COLOR: "3" }, "granted"), ColorLevel.Rgb);
        assert.equals(_detect({ FORCE_COLOR: "0", COLORTERM: "truecolor" }, "granted"), ColorLevel.None);
        assert.equals(_detect({ TERM: "xterm-256color" }, "granted"), ColorLevel.Ansi256);
        assert.equals(_detect({ CI: "true", GITHUB_ACTIONS: "true" }, "granted"), ColorLevel.Rgb);
        assert.equals(_detect({ NO_COLOR: "1", COLORTERM: "truecolor" }, "granted"), ColorLevel.None);
        assert.equals(_detect({ TERM: "xterm" }, "granted", false, "10.0.14931"), ColorLevel.Rgb);
        assert.equals(_detect({}, "granted"), ColorLevel.None);
    });

    it("should not read the environment variables without the env permission, so that Deno doesn't ask for it", () => {
        ["prompt", "denied"].forEach((state) => {
            assert.equals(_detect({ FORCE_COLOR: "3", COLORTERM: "truecolor" }, state), ColorLevel.None, state);
            assert.equals(reads, 0, state + " reads");

            // The Windows version is still used, with the sys permission
            assert.equals(_detect({ FORCE_COLOR: "0", TERM: "dumb" }, state, false, "10.0.14931"), ColorLevel.Rgb, state + " on Windows");
            assert.equals(reads, 0, state + " reads on Windows");
        });
    });

    it("should only read the Windows version with the sys permission, so that Deno doesn't ask for it", () => {
        assert.equals(_detect({}, "granted", false, "10.0.14931"), ColorLevel.Rgb);
        assert.equals(releases, 1);

        ["prompt", "denied"].forEach((sysState) => {
            // Without it, it's the basic level of Windows, which the terminal can raise
            assert.equals(_detect({}, "granted", false, "10.0.14931", sysState), ColorLevel.Basic, sysState);
            assert.equals(releases, 0, sysState + " releases");
            assert.equals(_detect({ TERM: "xterm-256color" }, "granted", false, "10.0.14931", sysState), ColorLevel.Ansi256, sysState + " with TERM");
            assert.equals(releases, 0, sysState + " releases with TERM");
            assert.equals(_detect({ TERM: "dumb" }, "granted", false, "10.0.14931", sysState), ColorLevel.None, sysState + " with a dumb TERM");
            assert.equals(_detect({}, "prompt", false, "10.0.14931", sysState), ColorLevel.Basic, sysState + " without the env permission");
            assert.equals(reads, 0, sysState + " reads");
        });
    });

    it("should not read the environment variables or the Windows version without Deno.permissions.querySync()", () => {
        [undefined, "throw"].forEach((state) => {
            // The basic level of Windows, as its version is unknown
            assert.equals(_detect({ FORCE_COLOR: "3", COLORTERM: "truecolor" }, state, false, "10.0.14931"), ColorLevel.Basic, "" + state);
            assert.equals(reads, 0, state + " reads");
            assert.equals(releases, 0, state + " releases");

            assert.equals(_detect({ FORCE_COLOR: "3", COLORTERM: "truecolor" }, state), ColorLevel.None, state + " not on Windows");
            assert.equals(reads, 0, state + " reads not on Windows");
        });
    });

    it("should use Deno.noColor (NO_COLOR) without the env permission", () => {
        assert.equals(_detect({}, "prompt", true, "10.0.14931"), ColorLevel.None);
        assert.equals(_detect({}, "prompt", false, "10.0.14931"), ColorLevel.Rgb);
        assert.equals(reads, 0);
    });

    it("should also use Deno.noColor with the env permission", () => {
        assert.equals(_detect({ TERM: "xterm-256color" }, "granted", true), ColorLevel.None);
        assert.equals(_detect({ TERM: "xterm-256color" }, "granted", true, "10.0.14931"), ColorLevel.None);
        assert.isTrue(reads > 0, "reads");

        // Unless FORCE_COLOR or an argument enables the colors, as with NO_COLOR
        assert.equals(_detect({ FORCE_COLOR: "2" }, "granted", true), ColorLevel.Ansi256);
        assert.equals(_detect({ TERM: "xterm-256color" }, "granted", false), ColorLevel.Ansi256);
    });

    it("should read the environment variables whose env permission is granted, when it's only granted for some of them", () => {
        // --allow-env=TERM
        assert.equals(_detect({ FORCE_COLOR: "0", TERM: "xterm-256color" }, { TERM: "granted" }), ColorLevel.Ansi256);
        assert.equals(reads, 1);

        // --allow-env=FORCE_COLOR,NO_COLOR
        assert.equals(_detect({ FORCE_COLOR: "3", TERM: "xterm" }, { FORCE_COLOR: "granted", NO_COLOR: "granted" }), ColorLevel.Rgb);
        assert.equals(_detect({ NO_COLOR: "1", TERM: "xterm" }, { FORCE_COLOR: "granted", NO_COLOR: "granted" }), ColorLevel.None);

        // --allow-env --deny-env=SECRET, as Deno.env.toObject() can't read the variables when one is denied
        assert.equals(_detect({ TERM: "xterm-256color", SECRET: "x" }, { "*": "granted", SECRET: "denied" }), ColorLevel.Ansi256);

        // --allow-env --deny-env=FORCE_COLOR
        assert.equals(_detect({ FORCE_COLOR: "0", TERM: "xterm-256color" }, { "*": "granted", FORCE_COLOR: "denied" }), ColorLevel.Ansi256);

        // The CI service is only known with the permission of its variable
        assert.equals(_detect({ CI: "true", GITHUB_ACTIONS: "true" }, { CI: "granted", GITHUB_ACTIONS: "granted" }), ColorLevel.Rgb);
        assert.equals(_detect({ CI: "true", GITHUB_ACTIONS: "true" }, { CI: "granted" }), ColorLevel.None);
    });

    it("should read the environment variables whatever the case of their names on Windows, as Deno.env.get() ignores it there (as Node's process.env does)", () => {
        assert.equals(_detect({ force_color: "3" }, "granted", false, "6.1.7601"), ColorLevel.Rgb);
        assert.equals(_detect({ Term: "xterm-256color" }, "granted", false, "6.1.7601"), ColorLevel.Ansi256);
        assert.equals(_detect({ no_color: "1" }, "granted", false, "10.0.14931"), ColorLevel.None);
        assert.equals(_detect({ ci: "true", github_actions: "true" }, "granted", false, "6.1.7601"), ColorLevel.Rgb);

        // But not on other platforms, where the names are case sensitive
        assert.equals(_detect({ force_color: "3", TERM: "xterm" }, "granted"), ColorLevel.Basic);
        assert.equals(_detect({ no_color: "1", TERM: "xterm" }, "granted"), ColorLevel.Basic);
        assert.equals(_detect({ term: "xterm-256color", TERM: "xterm" }, "granted"), ColorLevel.Basic);
    });

    it("should use the basic level for a terminal without the env permission, as the terminal (e.g. TERM) can't be read", () => {
        ["prompt", "denied", undefined, "throw"].forEach((state) => {
            assert.equals(_detect({ TERM: "xterm-256color" }, state, false, undefined, "granted", true), ColorLevel.Basic, state + " terminal");
            assert.equals(reads, 0, state + " reads");
            assert.equals(_detect({}, state, false, undefined, "granted", false), ColorLevel.None, state + " not a terminal");
            assert.equals(_detect({}, state, true, undefined, "granted", true), ColorLevel.None, state + " with NO_COLOR");
        });

        // A version of Deno without Deno.stdout.isTerminal() (before 1.40), or where it throws
        assert.equals(_detect({}, "prompt"), ColorLevel.None);
        assert.equals(_detect({}, "prompt", false, undefined, "granted", "throw"), ColorLevel.None);

        // On Windows, the basic level of an unknown version, or the level of the version with the sys permission
        assert.equals(_detect({}, "prompt", false, "10.0.14931", "prompt", true), ColorLevel.Basic);
        assert.equals(_detect({}, "prompt", false, "10.0.14931", "granted", true), ColorLevel.Rgb);

        // Without the permission of TERM (e.g. --allow-env=FORCE_COLOR, or --allow-env --deny-env=TERM), whose terminal
        // can still be raised by the other variables
        assert.equals(_detect({ TERM: "xterm-256color" }, { FORCE_COLOR: "granted" }, false, undefined, "granted", true), ColorLevel.Basic);
        assert.equals(_detect({ TERM: "xterm-256color" }, { "*": "granted", TERM: "denied" }, false, undefined, "granted", true), ColorLevel.Basic);
        assert.equals(_detect({ TERM: "xterm-256color", COLORTERM: "truecolor" }, { "*": "granted", TERM: "denied" }, false, undefined, "granted", true), ColorLevel.Rgb);

        // With the permission of TERM it's read, as in Node (also when another variable is denied)
        assert.equals(_detect({}, "granted", false, undefined, "granted", true), ColorLevel.None);
        assert.equals(_detect({ TERM: "dumb" }, "granted", false, undefined, "granted", true), ColorLevel.None);
        assert.equals(_detect({ TERM: "xterm-256color" }, "granted", false, undefined, "granted", true), ColorLevel.Ansi256);
        assert.equals(_detect({ TERM: "xterm-256color" }, { "*": "granted", SECRET: "denied" }, false, undefined, "granted", true), ColorLevel.Ansi256);
        assert.equals(_detect({}, { "*": "granted", SECRET: "denied" }, false, undefined, "granted", true), ColorLevel.None);
    });
});
