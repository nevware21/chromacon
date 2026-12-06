/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrSlice, asString, isStrictNullOrUndefined, strReplace, strSplit } from "@nevware21/ts-utils";
import { CSIColors, CsiOffsets } from "../enums/CsiColors";
import { EMPTY_STRING } from "../utils/consts";
import { _cloneStyle, _makeColor, AnsiColor, applySgr, IAnsiStyle } from "./parseAnsiStyles";

// The SGR sequences (7-bit or 8-bit CSI) and their parameters, and the full resets (RIS or DECSTR) that reset the style
// eslint-disable-next-line no-control-regex
const SGR_SEQUENCE_REGEXP = /(\x1b\[|\x9b)(?:([\d;:]*)m|!p)|\x1bc/g;

// The default color code of each kind of color, which marks a replaced color when it's written just before it
const DEFAULT_CODES: { [kind: number]: string } = {
    38: "39",
    48: "49",
    58: "59"
};

// The number of replaced colors that a mapper remembers (the most recently replaced or found), as its own marked colors
const MAX_MARKED = 4096;

/**
 * Returns the SGR parameters to use instead of a color of an escape sequence, see {@link createSgrColorMapper}.
 * @param color - The color, the codes 30-37, 90-97, 40-47 and 100-107 (and `38;5;n` with n < 16) are a `basic` color.
 * @param kind - The kind of color, `CSIColors.SetFgColor` (38) for the text, `CSIColors.SetBgColor` (48) for the
 * background or `CSIColors.UlColor` (58) for the underline.
 * @param params - The SGR parameters of the color, e.g. `"31"`, `"38;5;208"` or `"48;2;255;0;0"`.
 * @param style - A copy of the style (colors and attributes) of the text before the color, from the escape codes
 * before it in the value as they're written, so with the colors that were replaced before it (a full reset, RIS
 * or DECSTR, also resets it), e.g. to know the background of a text color.
 * @param end - The style after all of the parameters of the color's escape sequence (before any of its colors are
 * replaced), e.g. to know the background of a text color when the background comes after it (`30;42`).
 * @returns The SGR parameters to use instead (e.g. `"38;2;248;78;4"`), an empty string to remove the color, or
 * undefined (or null) to keep it.
 * @since 0.2.0
 */
export type SgrColorReplacerFn = (color: AnsiColor, kind: CSIColors, params: string, style: IAnsiStyle, end: IAnsiStyle) => string | undefined | null;

/**
 * Replaces the colors of the SGR escape sequences in a value, see {@link createSgrColorMapper}.
 * @since 0.2.0
 */
export interface ISgrColorMapper {
    /**
     * Replace the colors of the SGR escape sequences in the value, the other SGR parameters (including the empty
     * parameters, which are a reset) are unchanged, and a sequence that only had removed colors is removed (an
     * empty SGR sequence would be a reset). As with `stripAnsi()`, removing a sequence can join an escape sequence
     * that is not ended before it with the text after it, e.g. `"\x1b[\x1b[31mtext"` becomes `"\x1b[text"`.
     * @param value - The value, which may include escape sequences.
     * @returns The value with the colors replaced, a null, undefined or empty value is returned as is.
     * @since 0.2.0
     */
    map(value: string): string;

    /**
     * Keep the colors, so that they're never replaced, wherever they are in the values (use `own()` for the colors
     * of a theme's own formatters, which are only kept when they're marked). The colors are matched by their SGR
     * parameters as they're written, e.g. keeping `"38;2;1;2;3"` doesn't keep `"38:2::1:2:3"` or `"38;2;01;2;3"`.
     * @param params - The SGR parameters of one or more colors, e.g. `"38;2;248;78;4"` or `"31;42"`.
     * @since 0.2.0
     */
    keep(params: string): void;

    /**
     * Replace the colors of the SGR parameters in the same way as `map()`, for the (fixed set of) colors that a
     * theme's own formatters write, and remember the replaced (marked) colors as the mapper's own, which it never
     * forgets (unlike the other colors it replaces), so that they're never replaced again when the formatted text is
     * nested. Use it for all of the theme's own colors before formatting any text, so that the output doesn't depend
     * on the colors that were used before.
     * @param params - The SGR parameters, e.g. `"31"` or `"38;2;248;78;4"`.
     * @returns The SGR parameters with the replaced (marked) colors, e.g. `"39;38;2;248;78;4"`, or an empty string
     * when all of them were removed.
     * @since 0.2.0
     */
    own(params: string): string;
}

/**
 * @internal
 * The color (and its kind and parameters) at an index of the SGR parameters, and the index of its last parameter.
 */
interface _ISgrColor {
    c?: AnsiColor;
    k: CSIColors;
    p: string;
    e: number;
}

/**
 * @internal
 * A replaced (marked) color that a mapper remembers, in a list of the colors in the order of their use.
 */
interface _IMarked {
    /**
     * The SGR parameters of the color.
     */
    p: string;

    /**
     * The next (less recently used) color.
     */
    n: _IMarked;

    /**
     * The previous (more recently used) color.
     */
    v: _IMarked;

    /**
     * The call of `map()` that last used the color (see _call), `own()` doesn't count as a call, as the colors that it
     * owns are never forgotten.
     */
    c: number;
}

/**
 * Returns the color at the index of the SGR parameters (in the same way as applySgr()).
 */
function _readColor(values: string[], idx: number): _ISgrColor {
    let sub = strSplit(values[idx], ":");
    let code = +sub[0];
    let result: _ISgrColor = { k: CSIColors.SetFgColor, p: values[idx], e: idx };

    if (code === CSIColors.SetFgColor || code === CSIColors.SetBgColor || code === CSIColors.UlColor) {
        let args: string[];
        result.k = code;
        if (sub.length > 1) {
            // 38:5:n or 38:2:[colorspace]:r:g:b
            args = arrSlice(sub, 1);
        } else {
            // 38;5;n or 38;2;r;g;b
            let mode = +values[idx + 1];
            let end = idx + (mode === 5 ? 3 : (mode === 2 ? 5 : 2));
            args = arrSlice(values, idx + 1, end);
            result.p = arrSlice(values, idx, end).join(";");
            result.e = idx + args.length;
        }

        result.c = _makeColor(args);
    } else if ((code >= CsiOffsets.Fg && code < CsiOffsets.Fg + 8) || (code >= 90 && code < 98)) {
        result.c = { type: "basic", index: code % 10 + (code >= 90 ? 8 : 0) };
    } else if ((code >= CsiOffsets.Bg && code < CsiOffsets.Bg + 8) || (code >= 100 && code < 108)) {
        result.k = CSIColors.SetBgColor;
        result.c = { type: "basic", index: code % 10 + (code >= 100 ? 8 : 0) };
    }

    return result;
}

/**
 * Calls the callback with each color (or other parameter) of the SGR parameters, and whether the color is marked as
 * replaced (written just after the default color code of its kind).
 */
function _forEachColor(params: string, cb: (color: _ISgrColor, isMarked: boolean) => void): void {
    let values = strSplit(params, ";");
    let previous: string | undefined;
    for (let lp = 0; lp < values.length; lp++) {
        let color = _readColor(values, lp);

        // Marked when the previous parameter (not a part of a previous color, e.g. the 49 of 38;5;49) is the default
        cb(color, !!color.c && previous === DEFAULT_CODES[color.k]);
        previous = color.p;
        lp = color.e;
    }
}

/**
 * Create a mapper that replaces the colors of the SGR escape sequences in a value, so that a theme can show the
 * colors already in the text (e.g. the output of another program, nested in the formatted text) with its own
 * colors.
 *
 * A replaced color is written just after the default color code of its kind (e.g. `39;38;2;248;78;4` for a text
 * color), which looks the same but marks the color as replaced, so that this mapper doesn't replace it again when
 * the formatted text is nested in another color or style. A marked color that this mapper didn't replace (e.g.
 * the output of another theme, or of the same theme at another color level, which uses another mapper), or that it
 * no longer remembers, is replaced again. The mapper remembers the 4096 colors that it most recently replaced or found
 * (marked) in a value, and all of the colors used in or since the previous call of `map()` that remembered a new
 * color (whatever their number), so a color is only forgotten once 4096 other colors were used since it was last used,
 * and two later calls remembered new colors. It only forgets colors after a call of `map()` that remembered a new color
 * (not after `own()`, or a call that only found the colors it remembers), e.g. the colors of a value (and the color of
 * a formatter that a theme maps just after it) are not replaced again when the value is nested, whatever their number.
 * A replacer that maps a value is a part of the call of `map()` that it's in (and in `own()` it's a call of its own).
 * As the colors are remembered by their value, a marked color that another mapper wrote (e.g. in the output of another
 * program) is kept when it's the same as a color that this mapper replaced (and still remembers). The colors of a
 * theme's own formatters, replaced with `own()`, are never forgotten, and the colors kept with `keep()` are never
 * replaced.
 * @param replacer - Called with each color that is not marked (or kept), returns the SGR parameters to use instead.
 * @returns The new mapper.
 * @since 0.2.0
 * @example
 * ```ts
 * import { createSgrColorMapper, CSIColors } from "@nevware21/chromacon";
 *
 * // Show every text color as green
 * const mapper = createSgrColorMapper((color, kind) => kind === CSIColors.SetFgColor ? "32" : undefined);
 * mapper.map("\x1b[1;31mError\x1b[39m \x1b[38;2;255;0;0mfailed\x1b[0m");
 * //=> "\x1b[1;39;32mError\x1b[39m \x1b[39;32mfailed\x1b[0m"
 *
 * // The replaced colors are not replaced again
 * mapper.map(mapper.map("\x1b[31mError"));
 * //=> "\x1b[39;32mError"
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createSgrColorMapper(replacer: SgrColorReplacerFn): ISgrColorMapper {
    let kept: { [params: string]: boolean } = {};

    // The colors that this mapper replaced (and marked), in a list from the most recently used (replaced or found), so
    // that the memory is bounded and the least recently used color is forgotten, and the colors of the theme's own
    // formatters (see own()), which are never forgotten
    let marked: { [params: string]: _IMarked } = {};
    let recent = {} as _IMarked;
    let markedCount = 0;
    let owned: { [params: string]: number } = {};
    let isOwning = false;

    // The current call (of map()), the last call that remembered a new color, whether the current call remembered a new
    // color, and whether a call is running (a replacer that maps a value is a part of it)
    let callId = 0;
    let lastAdded = 0;
    let isAdded = false;
    let inCall = false;

    recent.n = recent.v = recent;

    // Remember the color, as the most recently used
    function _addMarked(params: string) {
        if (isOwning) {
            owned[params] = 1;
        } else if (!owned[params]) {
            let entry = marked[params];
            if (entry) {
                // Remove it from its place in the list
                entry.v.n = entry.n;
                entry.n.v = entry.v;
            } else {
                entry = marked[params] = { p: params } as _IMarked;
                markedCount++;
                isAdded = true;
            }

            entry.c = callId;
            entry.n = recent.n;
            entry.v = recent;
            recent.n.v = entry;
            recent.n = entry;
        }
    }

    // Forget the least recently used colors, after a call that remembered a new color, other than the colors used in
    // or since the previous call that remembered a new color (the list is in the order of the calls): a value with more
    // colors than the mapper remembers would otherwise forget each of its colors just before it's found again when the
    // value is nested, and a theme maps its formatter's color (e.g. a new color) just after the value
    function _forget() {
        let last = recent.v;
        while (markedCount > MAX_MARKED && last !== recent && last.c < lastAdded) {
            recent.v = last.v;
            last.v.n = recent;
            delete marked[last.p];
            markedCount--;
            last = recent.v;
        }
    }

    // Run map() or own(). A call of map() that remembered a new color forgets the least recently used colors when it's
    // done, and own() doesn't (so a theme that creates a formatter doesn't forget the colors of the last value). A
    // replacer that maps a value is a part of the call of map() that it's in, while in own() it makes a call of its
    // own, so the colors it remembers are also forgotten (keeping the memory bounded), and when it remembers new colors
    // it's one of the two later calls after which the colors of the last value can be forgotten
    function _call<T>(owning: boolean, fn: () => T): T {
        let wasOwning = isOwning;
        let isCall = !inCall && !owning;
        isOwning = owning;
        if (isCall) {
            inCall = true;
            callId++;
            isAdded = false;
        }

        try {
            return fn();
        } finally {
            isOwning = wasOwning;
            if (isCall) {
                inCall = false;
                if (isAdded) {
                    _forget();
                    lastAdded = callId;
                }
            }
        }
    }

    function _isOwnMark(params: string): boolean {
        let isOwn = !!(owned[params] || marked[params]);
        if (isOwn) {
            _addMarked(params);
        }

        return isOwn;
    }

    // Returns the mapped parameters, or null when all of them were removed (an empty string is a reset)
    function _mapParams(params: string, style: IAnsiStyle): string | null {
        let result: string[] = [];
        let hasParams = false;
        let end = _cloneStyle(style);
        applySgr(end, params);

        _forEachColor(params, (color, isMarked) => {
            let colorParams = color.p;
            if (color.c && !(isMarked && _isOwnMark(colorParams)) && !kept[colorParams]) {
                let value = replacer(color.c, color.k, colorParams, _cloneStyle(style), end);
                if (!isStrictNullOrUndefined(value) && value !== colorParams) {
                    colorParams = EMPTY_STRING;
                    // Mark (and remember) each replaced color, by writing it after the default color code of its kind,
                    // unless the replacer marked it, or it replaces a color marked by another mapper (which is already
                    // written after the default color code)
                    let hasMark = isMarked;
                    _forEachColor(asString(value), (replaced, isReplacedMarked) => {
                        let defaultCode = replaced.c && DEFAULT_CODES[replaced.k];
                        if (defaultCode) {
                            _addMarked(replaced.p);
                            if (isReplacedMarked || (hasMark && !colorParams && replaced.k === color.k)) {
                                defaultCode = EMPTY_STRING;
                            }
                        }

                        hasMark = false;
                        colorParams += (colorParams ? ";" : EMPTY_STRING) + (defaultCode ? defaultCode + ";" : EMPTY_STRING) + replaced.p;
                    });

                    if (!colorParams) {
                        // The color is removed
                        return;
                    }
                }
            }

            // The empty parameters are a reset, so they're kept
            result.push(colorParams);
            hasParams = true;
            applySgr(style, colorParams);
        });

        return hasParams ? result.join(";") : null;
    }

    return {
        map: (value: string) => {
            if (!value) {
                // Null, undefined or empty, which the formatters handle
                return value;
            }

            // The colors are not the mapper's own, even when the replacer maps a value while own() replaces a color
            let style: IAnsiStyle = {};
            return _call(false, () => strReplace(asString(value), SGR_SEQUENCE_REGEXP, (seq: string, csi: string, params: string) => {
                if (!params) {
                    // A reset, or a full reset (RIS or DECSTR) without parameters
                    style = {};
                    return seq;
                }

                let mapped = _mapParams(params, style);

                // Remove the sequence when all of its parameters were removed, as an empty sequence is a reset
                return mapped === null ? EMPTY_STRING : csi + mapped + "m";
            }));
        },
        keep: (params: string) => {
            _forEachColor(asString(params), (color) => {
                if (color.c) {
                    kept[color.p] = true;
                }
            });
        },
        own: (params: string) => {
            return isStrictNullOrUndefined(params) ? EMPTY_STRING : _call(true, () => _mapParams(asString(params), {}) || EMPTY_STRING);
        }
    };
}
