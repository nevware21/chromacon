/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { getInst, ICachedValue, safe, strLower, strStartsWith, strSubstring, strTrim } from "@nevware21/ts-utils";
import { ColorLevel } from "../enums/ColorLevel";
import { _debugLog } from "./debug";
import { _lazyGetValue } from "../internal/lazyGetValue";

interface IModuleLoader {
    require?(id: string): any;
}

interface IRuntimeProc {
    env?: NodeJS.ProcessEnv;
    stdout?: NodeJS.WriteStream;

    // NodeJS specific
    argv?: string[];
    platform?: string;
    getBuiltinModule?(id: string): any;
    mainModule?: IModuleLoader | null;

    // Deno specific
    args?: string[];
    build?: { os: string };
    osRelease?(): string;           // Also reused for mock testing
}

export let runtimeProc:ICachedValue<IRuntimeProc> = (/*#__PURE__*/_lazyGetValue(getRuntimeProc, {} as IRuntimeProc));
export let runtimeArgs:ICachedValue<string[]> = (/*#__PURE__*/_lazyGetValue(getRuntimeArgv, []));

function getRuntimeProc(): IRuntimeProc {
    return getInst<IRuntimeProc>("Deno") as IRuntimeProc || process as IRuntimeProc;
}

function getRuntimeArgv(): string[] {
    return runtimeProc.v.argv || runtimeProc.v.args || [];
}

/**
 * Manually set the color detector function to use for detecting the color level.
 * If the function is not provided, the default automatic detection will be used.
 * @param detectFn - The function to use for detecting the color level
 */
export function _resetRuntime(): void {
    runtimeProc = _lazyGetValue(getRuntimeProc, {} as IRuntimeProc);
    runtimeArgs = _lazyGetValue(getRuntimeArgv, []);
}

/**
 * Returns the CommonJS module that includes this code (e.g. Node's build of the package), if there is one. The module
 * is returned so that its require() is not called directly, as a bundler (e.g. webpack, for a browser) would then
 * need to include what it loads.
 */
function _getCjsModule(): IModuleLoader | null {
    return typeof module !== "undefined" ? module as any : null;
}

export function getNodeOsVer(): string | undefined {
    let result:string | undefined;
    let proc = runtimeProc.v;
    let os: any;

    // getBuiltinModule() (Node 20.16 and 22.3 or later) also works in an ES module, where there is no require()
    if (proc.getBuiltinModule) {
        os = proc.getBuiltinModule("os");
    } else {
        // An earlier version uses the main module, which an app that is an ES module doesn't have, or otherwise the
        // CommonJS module that includes this code
        let loader = proc.mainModule;
        if (!loader || !loader.require) {
            loader = _getCjsModule();
        }

        os = loader && loader.require ? loader.require("os") : null;
    }

    if (os && os.release) {
        result = os.release() || "";
    }

    return result;
}

/*#__NO_SIDE_EFFECTS__*/
export function getWindowsOsVer(): string | undefined {
    let result:string | undefined;
    let r = runtimeProc.v;
    _debugLog("getWindowsOsVer: " + r.platform);

    safe(() => {
        if (r.platform === "win32" || r.build && r.build.os === "windows") {
            result = r.osRelease ? r.osRelease() : getNodeOsVer();
        }
    });

    return result;
}

/*#__NO_SIDE_EFFECTS__*/
function parseLevel(value: string, defValue: ColorLevel | undefined): ColorLevel | undefined {
    let result:ColorLevel | undefined = defValue;

    if (value) {
        value = strLower(strTrim(value));
        if (value === "false" || value === "never" || value === "none") {
            result = ColorLevel.None;
        } else if (value === "true" || value === "always") {
            // Turns the colors on, without a level
            result = defValue;
        } else if (value === "basic" || value === "ansi" || value === "ansi16") {
            result = ColorLevel.Basic;
        } else if (value === "16m" || value === "truecolor" || value === "full") {
            result = ColorLevel.Rgb;
        } else if (value === "8bit" || value === "ansi256") {
            result = ColorLevel.Ansi256;
        } else if (value && /^\d+$/.test(value)) {
            // Parsed as a number
            let num = parseInt(value, 10);
            result = ColorLevel.Basic;
            if (num === ColorLevel.Rgb || num === ColorLevel.Ansi256 || num === ColorLevel.Basic || num === ColorLevel.None) {
                result = num;
            } else if (num > 256) {
                result = ColorLevel.Rgb;
            } else if (num > 16) {
                result = ColorLevel.Ansi256;
            }
        }
    }

    return result;
}

/**
 * Returns the level of an argument, or undefined when it's not present.
 * @param flag - The name of the argument
 * @param defValue - The level of the argument without a value (e.g. `--color`)
 * @param onLevel - The level of a value that is not a level (e.g. `--color=true`), defaults to the basic level
 */
/*#__NO_SIDE_EFFECTS__*/
export function parseArgFlag(flag: string, defValue: ColorLevel, onLevel: ColorLevel = ColorLevel.Basic): ColorLevel | undefined {
    let result:ColorLevel | undefined;
    
    for (let lp = 0; lp < runtimeArgs.v.length; lp++) {
        let arg = runtimeArgs.v[lp];
        if (arg) {
            if (arg === "--") {
                break;
            }

            if (arg === "--" + flag) {
                result = defValue;
                break;
            } else if (strStartsWith(arg, "--" + flag + "=")) {
                result = parseLevel(strSubstring(arg, flag.length + 3), onLevel);
                break;
            }
        }
    }

    return result;
}

/*#__NO_SIDE_EFFECTS__*/
export function parseEnvFlag(flag: string, defValue: ColorLevel | undefined): ColorLevel | undefined {
    let result:ColorLevel | undefined;
    let r = runtimeProc.v;
    let env = r.env || {} as NodeJS.ProcessEnv;
    if (flag in env) {
        result = parseLevel(env[flag], defValue);
    }

    return result;
}

