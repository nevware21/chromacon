/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    getInst, getIntValue, ICachedValue, isFunction, isString, safe, strLower, strStartsWith, strSubstring, strTrim
} from "@nevware21/ts-utils";
import { ColorLevel } from "../enums/ColorLevel";
import { _debugLog } from "./debug";
import { _lazyGetValue } from "../internal/lazyGetValue";

interface IModuleLoader {
    require?(id: string): any;
}

interface IDenoPermissionDescriptor {
    name: string;
    kind?: string;
    variable?: string;
}

interface IDenoPermissions {
    querySync(desc: IDenoPermissionDescriptor): { state: string };
}

interface IRuntimeProc {
    env?: NodeJS.ProcessEnv;        // Deno's env is an object with methods, read with getRuntimeEnv()
    stdout?: NodeJS.WriteStream;    // Deno's has isTerminal()

    // NodeJS specific
    argv?: string[];
    platform?: string;
    getBuiltinModule?(id: string): any;
    mainModule?: IModuleLoader | null;

    // Deno specific
    args?: string[];
    build?: { os: string };
    noColor?: boolean;
    permissions?: IDenoPermissions;
    osRelease?(): string;           // Also reused for mock testing
}

export let runtimeProc:ICachedValue<IRuntimeProc> = (/*#__PURE__*/_lazyGetValue(getRuntimeProc, {} as IRuntimeProc));
export let runtimeArgs:ICachedValue<string[]> = (/*#__PURE__*/_lazyGetValue(getRuntimeArgv, []));

function getRuntimeProc(): IRuntimeProc {
    return getInst<IRuntimeProc>("Deno") || getInst<IRuntimeProc>("process") || {} as IRuntimeProc;
}

function getRuntimeArgv(): string[] {
    return runtimeProc.v.argv || runtimeProc.v.args || [];
}

/**
 * Returns whether Deno's permission is granted, without asking the user for it (as Deno does in a terminal, when the
 * code reads e.g. an environment variable without the permission), false for a version of Deno without
 * `Deno.permissions.querySync()`.
 */
function _isGranted(r: IRuntimeProc, desc: IDenoPermissionDescriptor): boolean {
    return !!safe(() => (r.permissions as IDenoPermissions).querySync(desc).state === "granted").v;
}

/**
 * Returns the value of the environment variable of the runtime, or undefined when it's not set (or can't be read). In
 * Deno, a variable is only read when its env permission is granted (e.g. with `--allow-env`, or `--allow-env=TERM` for
 * only some of them, while `--deny-env` denies some), with `Deno.env.get()`, which (like Node's `process.env`) ignores
 * the case of the name on Windows, and its NO_COLOR is also known from `Deno.noColor` (which doesn't need a permission).
 */
/*#__NO_SIDE_EFFECTS__*/
export function getRuntimeEnv(name: string): string | undefined {
    let r = runtimeProc.v;
    let env: any = r.env;
    if (env && isFunction(env.get)) {
        // Deno, whose env is an object with methods
        if (name === "NO_COLOR" && r.noColor) {
            return "1";
        }

        return _isGranted(r, { name: "env", variable: name }) ? safe(() => env.get(name)).v : undefined;
    }

    return env ? env[name] : undefined;
}

/**
 * Returns whether it's Deno writing to a terminal, from `Deno.stdout.isTerminal()` (Deno 1.40 or later), which doesn't
 * need a permission, when it can't read the terminal's `TERM` without its env permission (e.g. without `--allow-env`, or
 * with `--allow-env=FORCE_COLOR` or `--deny-env=TERM`).
 */
/*#__NO_SIDE_EFFECTS__*/
export function isDenoTerminal(): boolean {
    let r = runtimeProc.v;

    // Only Deno has permissions (Node's process has permission)
    return !!r.permissions && !_isGranted(r, { name: "env", variable: "TERM" }) && !!safe(() => (r.stdout as any).isTerminal()).v;
}

/**
 * @internal
 * Resets the cached runtime (the Deno or the process global) and its arguments, so that they're read again by the next
 * detection (e.g. after a test replaces them).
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

/**
 * Returns the version of Windows (e.g. `"10.0.22631"`), `"0"` when it's Windows but its version can't be read (e.g.
 * without Deno's sys permission, or when Node's `os` can't be loaded), or undefined when it's not Windows.
 */
/*#__NO_SIDE_EFFECTS__*/
export function getWindowsOsVer(): string | undefined {
    let result:string | undefined;
    let r = runtimeProc.v;
    _debugLog("getWindowsOsVer: " + r.platform);

    safe(() => {
        if (r.platform === "win32" || r.build && r.build.os === "windows") {
            // An unknown version, unless it's read
            result = "0";

            // Deno's osRelease() needs the sys permission, so it's only read when that's granted (e.g. with --allow-sys)
            if (!r.permissions || _isGranted(r, { name: "sys", kind: "osRelease" })) {
                result = (r.osRelease ? r.osRelease() : getNodeOsVer()) || result;
            }
        }
    });

    return result;
}

/**
 * Returns the level of a value (of an argument or an environment variable), the `defValue` for a value that only turns
 * the colors on (e.g. `true`), or undefined for a value that asks for the detection (`auto`, `tty` or `if-tty`), as if
 * it wasn't set.
 */
/*#__NO_SIDE_EFFECTS__*/
function parseLevel(value: string, defValue: ColorLevel | undefined): ColorLevel | undefined {
    let result:ColorLevel | undefined = defValue;

    if (value) {
        value = strLower(strTrim(value));
        if (value === "false" || value === "never" || value === "none" || value === "no" || value === "off") {
            result = ColorLevel.None;
        } else if (value === "auto" || value === "tty" || value === "if-tty") {
            // Detect the level, as if the value wasn't set
            result = undefined;
        } else if (value === "true" || value === "always" || value === "yes" || value === "on") {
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
            let num = getIntValue(value);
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
 * Returns the level of an argument, or undefined when it's not present (or its value asks for the detection, e.g.
 * `--color=auto`).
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
    let value = getRuntimeEnv(flag);
    return isString(value) ? parseLevel(value, defValue) : undefined;
}

