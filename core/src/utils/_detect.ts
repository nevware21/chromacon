/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrSome, getInst, getIntValue, isStrictUndefined, isString, isUndefined, objForEachKey, strSplit } from "@nevware21/ts-utils";
import { ColorLevel } from "../enums/ColorLevel";
import { getRuntimeEnv, getWindowsOsVer, isDenoTerminal, parseArgFlag, parseEnvFlag } from "./runtime";
import { _debugLog } from "./debug";

const CI_COLORS = {
    [ColorLevel.Rgb]: [ "GITHUB_ACTIONS", "GITEA_ACTIONS"],
    [ColorLevel.Ansi256]: [ "TRAVIS", "CIRCLECI", "APPVEYOR", "GITLAB_CI", "BUILDKITE", "DRONE" ]
};

/**
 * Returns the level of the argument (e.g. `--color` or `--color=256`), or of its plural form (`--colors`).
 */
function _argLevel(flag: string, defValue: ColorLevel, onLevel?: ColorLevel): ColorLevel | undefined {
    let level = parseArgFlag(flag, defValue, onLevel);
    return isUndefined(level) ? parseArgFlag(flag + "s", defValue, onLevel) : level;
}

/**
 * Returns whether the environment variable is set (also when it's empty).
 */
function _isSet(name: string): boolean {
    return isString(getRuntimeEnv(name));
}

/**
 * Returns the level of the terminal (from `COLORTERM`, `TERM` and `TERM_PROGRAM`), or `ColorLevel.None` when they don't
 * set one.
 */
function _termLevel(term: string): ColorLevel {
    let colorTerm = getRuntimeEnv("COLORTERM");
    if (colorTerm === "truecolor" || colorTerm === "24bit") {
        return ColorLevel.Rgb;
    }

    if (term === "xterm-kitty") {
        return ColorLevel.Rgb;
    }

    let termProgram = getRuntimeEnv("TERM_PROGRAM") || "";
    if (termProgram === "Apple_Terminal") {
        return ColorLevel.Basic;
    } else if (termProgram === "iTerm.app") {
        const termVer = getIntValue(strSplit(getRuntimeEnv("TERM_PROGRAM_VERSION") || "", ".")[0]);
        if (termVer >= 3) {
            return ColorLevel.Rgb;
        }

        return ColorLevel.Ansi256;
    }

    if (/-256(color)?$/i.test(term)) {
        return ColorLevel.Ansi256;
    }

    if (/^screen|^xterm|^vt100|^rxvt|color|ansi|cygwin|linux/i.test(term) || colorTerm) {
        return ColorLevel.Basic;
    }

    return ColorLevel.None;
}

/**
 * @internal
 * @returns
 */
/*#__NO_SIDE_EFFECTS__*/
export function _detectColorSupport(): ColorLevel {
    _debugLog("detectColorSupport");
    let colorLevel: ColorLevel | undefined;

    try {
        let nav = getInst<any>("navigator");
        if (nav) {
            _debugLog("detectColorSupport: navigator");
            let ua = nav.userAgent || "";
            if (ua) {
                _debugLog(" -- ua:" + ua);
                if (/\b(Chrome|Chromium)\//.test(ua)) {
                    // Chrome browser
                    colorLevel = ColorLevel.Basic;
                }
    
                if (nav.userAgentData) {
                    let brands = nav.userAgentData.brands;
                    if (brands && arrSome(brands, (brand: any) => brand.brand === "Chromium" && brand.version > 93)) {
                        // Chromium based browser
                        colorLevel = ColorLevel.Rgb;
                    }
                }
    
                if (colorLevel) {
                    return colorLevel;
                }
            }
        }
    
        // Force Color overrides all other settings
        colorLevel = parseEnvFlag("FORCE_COLOR", ColorLevel.Basic);
    
        // Check if forced
        if (!isStrictUndefined(colorLevel)) {
            // Forced
            return colorLevel;
        }
    
        // The arguments override the environment: --no-color (or --no-color=true or --color=false, no or off) disables the
        // colors, a level (e.g. --color=16, --color=256 or --color=16m) is used as is, and --color (or --color=true) is the
        // minimum level, while --no-color=false and --color=auto are ignored
        let argLevel = _argLevel("color", ColorLevel.AutoDetect, ColorLevel.AutoDetect);
        if (argLevel === ColorLevel.None || _argLevel("no-color", ColorLevel.Basic)) {
            // Explicitly Disabled
            return ColorLevel.None;
        }

        let minLevel = ColorLevel.None;
        if (argLevel === ColorLevel.AutoDetect) {
            colorLevel = minLevel = ColorLevel.Basic;
        } else if (!isUndefined(argLevel)) {
            return argLevel;
        }

        // NO_COLOR (when it's not empty) disables the colors, unless an argument enables them (https://no-color.org)
        if (!colorLevel && getRuntimeEnv("NO_COLOR")) {
            return ColorLevel.None;
        }
    
        // No Arguments or Environment variables set the level
        if (_isSet("TF_BUILD") && _isSet("AGENT_NAME")) {
            // DevOps Environment
            return ColorLevel.Basic;
        }
    
        let term = getRuntimeEnv("TERM") || "";
        if (term === "dumb") {
            // Dumb Terminal
            return colorLevel || ColorLevel.None;
        }
    
        if (_isSet("CI")) {
            // CI Environment
            objForEachKey(CI_COLORS, (color, values) => {
                if (arrSome(values, _isSet)) {
                    colorLevel = +color;
                }
            });

            if (getRuntimeEnv("CI_NAME") === "codeship") {
                colorLevel = ColorLevel.Basic;
            }
   
            return colorLevel || ColorLevel.None;
        }

        let winOsVersion = getWindowsOsVer();
        if (winOsVersion) {
            // Windows has at least the basic colors, also when its version is unknown ("0", e.g. without Deno's sys
            // permission)
            colorLevel = ColorLevel.Basic;

            // Windows 10 build 10586 is the first Windows release that supports 256 colors.
            // Windows 10 build 14931 is the first release that supports 16m/TrueColor.
            const osVer = strSplit(winOsVersion, ".");
            if (osVer.length >= 2 && getIntValue(osVer[0]) >= 10) {
                let build = getIntValue(osVer[2]);
                if (build >= 14931) {
                    colorLevel =  ColorLevel.Rgb;
                } else if (build >= 10586) {
                    colorLevel =  ColorLevel.Ansi256;
                }
            }
        }
    
        let teamCity = getRuntimeEnv("TEAMCITY_VERSION") || "";
        if (teamCity) {
            // An earlier version doesn't support the colors (whichever Windows version it's running on)
            return /^(9\.(0*[1-9]\d*)\.|\d{2,}\.)/.test(teamCity) ? ColorLevel.Basic : minLevel;
        }

        // The terminal can raise the level (e.g. the minimum level of --color, or of the Windows version) but doesn't
        // lower it, as on Windows the level of the console is kept with a TERM (e.g. Git Bash's xterm-256color)
        let termLevel = _termLevel(term);
        if (termLevel > (colorLevel || ColorLevel.None)) {
            colorLevel = termLevel;
        }

        // Deno can't read the terminal's TERM without its env permission, so a terminal has the basic colors
        if (!colorLevel && isDenoTerminal()) {
            colorLevel = ColorLevel.Basic;
        }
    } catch (e) {
        //#if DEBUG
        _debugLog("detectColorSupport failed: " + e);
        //#endif
    }
    
    return colorLevel || ColorLevel.None;
}
