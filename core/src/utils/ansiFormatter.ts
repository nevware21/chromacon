/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrFilter, arrReverse, arrSlice, asString, isArray, isNumber, isStrictNullOrUndefined, strEndsWith, strIndexOf, strReplace,
    strSplit, strStartsWith, strSubstring
} from "@nevware21/ts-utils";
import { CSIColors } from "../enums/CsiColors";
import { CSI, EMPTY_STRING, PARSE_CSI_SGI_REGEXP } from "./consts";
import { IColorDef } from "../interfaces/IColorDef";
import { IThemeFormatter } from "../interfaces/IThemeFormatter";
import { ColorLevel } from "../enums/ColorLevel";
import { _isBaseColor } from "../internal/isColor";
import { setToString } from "./setToString";

// The SGR parameters of a full reset, only empty parameters and zeros (an empty parameter is a 0), which may have
// sub-parameters (e.g. `0:`), as applySgr() reads them
const FULL_RESET_REGEXP = /^0*(?::[\d:]*)?(?:;0*(?::[\d:]*)?)*$/;

// A value that starts with a full reset
// eslint-disable-next-line no-control-regex
const START_RESET_REGEXP = /^(?:\x1b\[|\x9b)0*(?::[\d:]*)?(?:;0*(?::[\d:]*)?)*m/;

// A parameter that is a code, which may have sub-parameters (e.g. `22:`), as applySgr() reads them
const CODE_REGEXP = /^(\d+)(?::[\d:]*)?$/;

// Underline off in the colon form, 4:0 (the style of the underline is 0 or empty)
const UNDERLINE_OFF_REGEXP = /^0*4:0*(?::|$)/;

/**
 * Returns true when the SGR parameters turn on bold (1) or dim (2), skipping the arguments of
 * the extended colors (e.g. the 2 in `38;2;r;g;b` or the color index in `38;5;n`).
 */
function _isIntensityOn(params: string): boolean {
    return INTENSITY_REGEXP.test(strReplace(params, EXTENDED_COLOR_REGEXP, EMPTY_STRING));
}

/**
 * Returns true when the default color code (39, 49 or 59) is followed by a color of its kind, which sets the color
 * again (and marks a color replaced by createSgrColorMapper, so the 2 codes are kept together).
 */
function _isColorSet(code: number, next: number): boolean {
    let base = code - 9;
    return (code === CSIColors.FgDefault || code === CSIColors.BgDefault || code === CSIColors.UlDefaultColor) &&
        (next === code - 1 || (code !== CSIColors.UlDefaultColor && ((next >= base && next < base + 8) || (next >= base + 60 && next < base + 68))));
}

/**
 * Returns true when the SGR parameter is the disable code, including with leading zeros (e.g. "022" for "22"), or the
 * colon form that turns off the underline (4:0).
 */
function _isDisable(param: string, disableArgs: string): boolean {
    return param === disableArgs || (!!disableArgs && ((CODE_REGEXP.test(param) && _code(param) === +disableArgs) ||
        (+disableArgs === CSIColors.NotUnderline && UNDERLINE_OFF_REGEXP.test(param))));
}

/**
 * Returns the code of the SGR parameter without its sub-parameters (e.g. 22 for "22:" or "022"), 0 for an empty
 * parameter (a reset), or NaN when it's not a code (or undefined).
 */
function _code(param: string): number {
    let match = CODE_REGEXP.exec(param);
    return param === EMPTY_STRING ? 0 : (match ? +match[1] : NaN);
}

/**
 * Returns the codes that are written together (with no text between them) with only the last of each code: the later
 * code sets everything that the earlier one did, so the earlier one isn't needed, and the codes don't grow when the
 * formatted text is nested again. It's called once for the codes, so that the time is linear.
 */
function _lastCodes(codes: string[]): string[] {
    let found: { [code: string]: boolean } = {};
    return arrReverse(arrFilter(arrReverse(codes), (code) => !found[code] && (found[code] = true)));
}

/**
 * Returns the index of the last SGR parameter that is a reset (0 or empty) or the disable code of the style (unless
 * the code is followed by a color of its kind, which sets it again), or the other code that turns off the style (e.g.
 * the 54 of encircled), skipping the arguments of the extended colors (e.g. the 0 of `38;5;0`), or -1 when there is none.
 */
function _lastOff(parts: string[], disableArgs: string, otherOff: string): number {
    let result = -1;
    for (let lp = 0; lp < parts.length; lp++) {
        let part = parts[lp];
        let code = _code(part);
        if (strIndexOf(part, ":") === -1 && (code === CSIColors.SetFgColor || code === CSIColors.SetBgColor || code === CSIColors.UlColor)) {
            // Skip the arguments of the color (38;5;n or 38;2;r;g;b), the colon form (38:5:n) has them in the parameter
            let mode = +parts[lp + 1];
            lp += mode === 5 ? 2 : (mode === 2 ? 4 : 1);
        } else if (code === 0 || ((_isDisable(part, disableArgs) || (otherOff && _isDisable(part, otherOff))) && !_isColorSet(code, _code(parts[lp + 1])))) {
            result = lp;
        }
    }

    return result;
}

// The SGR parameters that turn on bold (1) or dim (2), and the extended colors (38, 48 or 58)
const INTENSITY_REGEXP = /(?:^|;)0*[12](?:;|$)/;
const EXTENDED_COLOR_REGEXP = /(?:^|;)0*[345]8;0*(?:5;\d*|2;\d*;\d*;\d*)/g;

/**
 * Get the SGR parameters (e.g. `31` or `38;5;208`) of the color definition at the color level,
 * for example to create the formatters of a theme.
 * @param colorDef - The color definition.
 * @param level - The color level to use.
 * @returns The SGR parameters, or an empty string when the color has no code at the level.
 * @since 0.2.0
 * @example
 * ```ts
 * import { getAnsiCsi, ColorLevel, CSIColors, CsiBaseColors, CsiOffsets } from "@nevware21/chromacon";
 *
 * getAnsiCsi({ c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }, ColorLevel.Basic);  // "31"
 * getAnsiCsi({ s: CSIColors.Bold }, ColorLevel.Basic);                             // "1"
 * getAnsiCsi({ c: 208, s: CSIColors.SetFgColor }, ColorLevel.Ansi256);             // "38;5;208"
 * getAnsiCsi({ c: 208, s: CSIColors.SetFgColor }, ColorLevel.Basic);               // ""
 * ```
 */
export function getAnsiCsi(colorDef: IColorDef, level: ColorLevel): string {
    let color = colorDef.c;
    let colType: ColorLevel = ColorLevel.None;
    let strCol: string = EMPTY_STRING;
    let result: string = EMPTY_STRING;

    if (level) {
        if (_isBaseColor(color)) {
            // The ColorDef is a base color
            colType = ColorLevel.Basic;
            strCol = EMPTY_STRING + (color.b + color.o);
        } else if (isArray(color) && level === ColorLevel.Rgb) {
            // The ColorDef is an RGB color
            colType = ColorLevel.Rgb;
            strCol = "2";

            for (let lp = 0; lp < 3; lp++) {
                strCol += ";" + color[lp];
            }
        } else if (isNumber(color) && level >= ColorLevel.Ansi256) {
            // The ColorDef is a style code
            colType = ColorLevel.Ansi256;
            strCol = "5;" + color;
        }

        if (isNumber(colorDef.s)) {
            let style = colorDef.s;
            if (style === CSIColors.UlColor) {
                if (colType >= ColorLevel.Ansi256) {
                    // Underline color
                    result = "58;" + strCol;
                }
            } else if (style === CSIColors.SetFgColor) {
                // Set foreground color
                if (colType >= ColorLevel.Ansi256) {
                    result = "38;" + strCol;
                }
            } else if (style === CSIColors.SetBgColor) {
                // Set background color
                if (colType >= ColorLevel.Ansi256) {
                    result = "48;" + strCol;
                }
            } else {
                // Assume a style code
                result = EMPTY_STRING + style;
            }
        } else {
            result = strCol;
        }
    }

    return result;
}

/**
 * Create the ANSI formatter of a color or style, as used by the ANSI theme, for example for a
 * theme that writes ANSI escape codes. The formatter restores the color or style after any
 * nested formatting that turns it off, so nesting (e.g. `red("a " + blue("b") + " c")`) works.
 * Like the colors and styles, it formats null and undefined as an empty string, and any other
 * value that is not a string as its string.
 * @param colorLevel - The color level to format with.
 * @param enable - The color or style to turn on.
 * @param disable - The color or style that turns it off again.
 * @returns The formatter, its `toString()` returns the escape code that turns the color or style on.
 * @since 0.2.0
 * @example
 * ```ts
 * import { createAnsiFormatter, ColorLevel, CSIColors } from "@nevware21/chromacon";
 *
 * const bold = createAnsiFormatter(ColorLevel.Basic, { s: CSIColors.Bold }, { s: CSIColors.NormalIntensity });
 * bold.format("x");   // "\x1b[1mx\x1b[22m"
 * String(bold);       // "\x1b[1m"
 * ```
 */
export function createAnsiFormatter(colorLevel: ColorLevel, enable: IColorDef, disable: IColorDef): IThemeFormatter {
    let strDisable: string = getAnsiCsi(disable, colorLevel);

    let strEnable = getAnsiCsi(enable, colorLevel);
    let ansiEnable = strEnable ? CSI + strEnable + "m" : EMPTY_STRING;
    let ansiDisable = strDisable ? CSI + strDisable + "m" : EMPTY_STRING;
    let isReset = disable.s === CSIColors.Reset;

    // The encircled style (which has no off code of its own) is also turned off by the off code of framed (54)
    let otherOff = strEnable === EMPTY_STRING + CSIColors.Encircled ? EMPTY_STRING + CSIColors.NotFramed : EMPTY_STRING;

    return setToString({
        format: (value: string) => {
            // Null and undefined are an empty string (as with the colors and styles), any other value is its string
            let res = isStrictNullOrUndefined(value) ? EMPTY_STRING : asString(value);

            if (colorLevel && ansiEnable) {
                res =  _ansiFormatter(colorLevel, res, ansiEnable, ansiDisable, strDisable, isReset, otherOff);
            }

            return res;
        }
    }, () => {
        let result = EMPTY_STRING;

        if (colorLevel && ansiEnable) {
            result = ansiEnable;
        }

        return result;
    });
}

function _ansiFormatter(colorLevel: ColorLevel, value: string, ansiEnable: string, ansiDisable: string, disableArgs: string, isReset: boolean, otherOff: string): string {
    let result = value;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let csiCodes: string [] = [];
    // Normal intensity turns off both bold and dim, so track when the other one is turned on
    let isIntensity = disableArgs == EMPTY_STRING + CSIColors.NormalIntensity;
    let otherIntensity = false;
    let keptIntensity = false;

    if (colorLevel) {

        csiCodes = [];

        // The first 7-bit or 8-bit CSI
        let idx = strIndexOf(value, CSI);
        let idx8 = strIndexOf(value, "\x9b");
        if (idx8 !== -1 && (idx === -1 || idx8 < idx)) {
            idx = idx8;
        }

        if (idx !== -1) {
            // If the value already starts with the enable, immediately disables the color / style or starts with a full
            // reset (which re-enables it after the reset) then we can skip adding another enable code
            if (idx !== 0 || (!strStartsWith(value, ansiEnable) && (!ansiDisable || !strStartsWith(value, ansiDisable)) && !START_RESET_REGEXP.test(value))) {
                result = ansiEnable;
            } else {
                // Already starts with the enable code, so we can skip it
                result = EMPTY_STRING;
            }

            // The regex is shared (and global), so always start at the beginning of the value, even when an earlier
            // loop was ended part way (e.g. by an error)
            PARSE_CSI_SGI_REGEXP.lastIndex = 0;
            while ((match = PARSE_CSI_SGI_REGEXP.exec(value)) !== null) {
                if (lastIndex != match.index) {
                    if (csiCodes.length) {
                        result += _lastCodes(csiCodes).join(EMPTY_STRING);
                        csiCodes = [];
                    }

                    // String before the match
                    result += strSubstring(value, lastIndex, match.index);
                }

                let parts = strSplit(match[1], ";");
                let off = parts.length > 1 ? _lastOff(parts, disableArgs, otherOff) : -1;
                if (off !== -1) {
                    // A compound code that resets (or turns off) the style part way through (e.g. "0;32" or "22;31"), so
                    // re-enable the style after that part, before the rest of the parameters (which may change it again)
                    if (_code(parts[off]) === 0) {
                        // A reset, so the earlier codes are not needed
                        csiCodes = [];
                    }

                    csiCodes.push(CSI + arrSlice(parts, 0, off + 1).join(";") + "m", ansiEnable);
                    let rest = arrSlice(parts, off + 1).join(";");
                    otherIntensity = false;
                    if (rest) {
                        csiCodes.push(CSI + rest + "m");
                        otherIntensity = isIntensity && _isIntensityOn(rest);
                    }
                } else if (!isReset && _isDisable(match[1], disableArgs)) {
                    if (otherIntensity) {
                        // Keep the normal intensity to turn off the nested bold / dim before re-enabling
                        csiCodes.push(match[0]);
                        otherIntensity = false;
                        keptIntensity = true;
                    }

                    // Reset color found, so re-enable the requested style (without the duplicate enable codes)
                    csiCodes.push(ansiEnable);
                } else {
                    // Add the existing CSI code (without the duplicates)
                    csiCodes.push(match[0]);

                    if (FULL_RESET_REGEXP.test(match[1])) {
                        // Special case -- full reset found (e.g. "", "0" or ";", an empty parameter is a 0), so
                        // re-enable the requested style
                        csiCodes = [match[0], ansiEnable];
                        otherIntensity = false;
                    } else if (otherOff && _isDisable(match[1], otherOff)) {
                        // The other code that turns off the style (e.g. the 54 of a nested framed, which also turns off
                        // encircled), so re-enable it
                        csiCodes.push(ansiEnable);
                    } else if (isIntensity && match[0] != ansiEnable && _isIntensityOn(match[1])) {
                        otherIntensity = true;
                    }
                }

                lastIndex = match.index + match[0].length;
            }
    
            csiCodes = _lastCodes(csiCodes);
            if (lastIndex < value.length) {
                if (csiCodes.length) {
                    result += csiCodes.join(EMPTY_STRING);
                    csiCodes = [];
                }

                result += strSubstring(value, lastIndex);
            } else if (csiCodes.length) {
                // Another special case - if the disable code is "reset" then we don't need to append any "restore" codes
                if (!isReset) {
                    if (keptIntensity) {
                        // Nothing follows, so the kept normal intensity and the re-enabled bold / dim are not
                        // needed, as the normal intensity (disable) code is added at the end
                        csiCodes = arrFilter(csiCodes, (code: string) => code != ansiDisable && code != ansiEnable);
                    }

                    // Remove any duplicate trailing enable (or disable) color codes
                    while (csiCodes.length > 0 && (csiCodes[csiCodes.length - 1] == ansiEnable/* || csiCodes[csiCodes.length - 1] == disable*/)) {
                        // We are about to "disable" the color so don't bother trying to re-enable it
                        csiCodes.pop();
                    }
                } else {
                    // Special case -- full reset detected, so remove all color codes
                    csiCodes = [];
                }

                if (csiCodes.length) {
                    result += csiCodes.join(EMPTY_STRING);
                    csiCodes = [];
                }
            }

            // Don't need to add the disable code if it's already there
            if (!strEndsWith(result, ansiDisable)) {
                result += ansiDisable;
            }
        } else {
            result = ansiEnable + value + ansiDisable;
        }
    }

    return result;
}