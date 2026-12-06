/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrEvery, arrForEach, arrSlice, isObject, isStrictNullOrUndefined, strIndexOf, strSplit, strSubstring
} from "@nevware21/ts-utils";
import { CSIColors, CsiOffsets } from "../enums/CsiColors";
import { IRgb } from "../interfaces/IRgb";
import { EMPTY_STRING } from "../utils/consts";
import { _parseAnsi } from "./parseAnsi";

/**
 * A color resolved from an SGR sequence, one of:
 * - `{ type: "basic", index }` - one of the 16 basic colors (0-15), from the SGR codes 30-37,
 * 40-47, 90-97 and 100-107, or an extended `38;5;n` color with `n` below 16
 * - `{ type: "ansi256", index }` - one of the 256 colors (16-255), from `38;5;n` or `38:5:n`
 * - `{ type: "rgb", r, g, b }` - a true color (0-255 each), from `38;2;r;g;b` or `38:2::r:g:b`
 *
 * This is the value of a color, unlike the {@link ChromaColor} functions (e.g. `red`) that format
 * text with a color and the {@link IColorDef} definitions that are passed to a theme.
 * @since 0.2.0
 */
export type AnsiColor =
    | {
        /**
         * One of the 16 basic colors.
         */
        type: "basic";

        /**
         * The color index (0-15).
         */
        index: number;
    }
    | {
        /**
         * One of the 256 colors.
         */
        type: "ansi256";

        /**
         * The color index (16-255).
         */
        index: number;
    }
    | ({
        /**
         * A true color, with the red, green and blue values.
         */
        type: "rgb";
    } & IRgb);

/**
 * A function that maps a color to the color to render, for example the color map returned by
 * `createPhosphorColorMap` (from `@nevware21/chromacon-phosphor`).
 * @param color - The color to map.
 * @param isBg - True when the color is a background color.
 * @returns The color to render, or null (or undefined) to not render the color.
 * @since 0.2.0
 */
export type AnsiColorMap = (color: AnsiColor, isBg: boolean) => AnsiColor | null | undefined;

/**
 * The style resolved from SGR codes, only the attributes that are on are present.
 * @since 0.2.0
 */
export interface IAnsiStyle {
    /**
     * The text (foreground) color, SGR 30-37, 38, 90-97 (39 turns it off).
     */
    fg?: AnsiColor;

    /**
     * The background color, SGR 40-47, 48, 100-107 (49 turns it off).
     */
    bg?: AnsiColor;

    /**
     * The underline color, SGR 58 (59 turns it off).
     */
    ul?: AnsiColor;

    /**
     * Bold (increased intensity), SGR 1 (22 turns off both bold and dim).
     */
    bold?: boolean;

    /**
     * Dim (faint, decreased intensity), SGR 2 (22 turns off both bold and dim).
     */
    dim?: boolean;

    /**
     * Italic, SGR 3 (23 turns it off).
     */
    italic?: boolean;

    /**
     * Underline, `true` for a single underline (SGR 4 or the ITU `4:n` styles) or `"double"`
     * for a double underline (SGR 21 or `4:2`), 24 turns it off.
     */
    underline?: boolean | "double";

    /**
     * Blink, slow (SGR 5) or rapid (SGR 6), 25 turns it off.
     */
    blink?: boolean;

    /**
     * Inverse (reverse video), SGR 7 (27 turns it off).
     */
    inverse?: boolean;

    /**
     * Hidden (concealed), SGR 8 (28 turns it off).
     */
    hidden?: boolean;

    /**
     * Strikethrough (crossed out), SGR 9 (29 turns it off).
     */
    strikethrough?: boolean;

    /**
     * Overlined, SGR 53 (55 turns it off).
     */
    overlined?: boolean;

    /**
     * Framed, SGR 51 (54 turns off framed and encircled).
     */
    framed?: boolean;

    /**
     * Encircled, SGR 52 (54 turns off framed and encircled).
     */
    encircled?: boolean;

    /**
     * The target URI of the enclosing OSC 8 hyperlink, which is not changed by an SGR reset.
     */
    link?: string;
}

/**
 * A run of text with the style that applies to it.
 * @since 0.2.0
 */
export interface IAnsiStyledRun {
    /**
     * The text, without the (complete) escape sequences, in the same way as {@link stripAnsi}.
     */
    text: string;

    /**
     * The style of the text, with only the attributes that are on.
     */
    style: IAnsiStyle;
}

/**
 * A stateful parser returned by {@link createAnsiStyleParser}, which carries the style from one chunk to the next.
 * @since 0.2.0
 */
export interface IAnsiStyleParser {
    /**
     * Parse the next chunk, starting with the style left by the previous chunk. An incomplete
     * escape sequence (or the first half of a surrogate pair, e.g. of an emoji) at the end of the
     * chunk (e.g. when a stream splits a sequence) is held back and completed by the next chunk,
     * while the rest of an incomplete string (OSC, DCS, SOS, PM or APC) or CSI that is longer than
     * 4096 characters (e.g. an inline image) is dropped until its end.
     * @param chunk - The string to parse.
     * @returns The styled runs for this chunk.
     */
    push(chunk: string): IAnsiStyledRun[];

    /**
     * Returns a copy of the style left by the last chunk.
     * @returns The style, with only the attributes that are on.
     */
    state(): IAnsiStyle;

    /**
     * End the output, returning the runs of the rest of the output that is still held back (e.g. a string that is
     * never ended, after a stray introducer), in the same way as {@link parseAnsiStyles}, so that the rest of the
     * output is not lost, unless it was longer than 4096 characters (as it was dropped). The parser can then be used
     * for new output, starting with the current style.
     * @returns The styled runs of the rest of the output.
     */
    end(): IAnsiStyledRun[];
}

// The style keys in a fixed order, so that copies of equal styles serialize the same
const STYLE_KEYS = [
    "fg", "bg", "ul", "bold", "dim", "italic", "underline", "blink", "inverse", "hidden",
    "strikethrough", "overlined", "framed", "encircled", "link"
];

// The CSIColors codes that turn an attribute on
const SGR_ON: { [code: number]: string } = {
    1: "bold", 2: "dim", 3: "italic", 5: "blink", 6: "blink", 7: "inverse", 8: "hidden",
    9: "strikethrough", 21: "underline", 51: "framed", 52: "encircled", 53: "overlined"
};

// The CSIColors codes that turn one or more attributes off
const SGR_OFF: { [code: number]: string } = {
    22: "bold,dim", 23: "italic", 24: "underline", 25: "blink", 27: "inverse", 28: "hidden",
    29: "strikethrough", 39: "fg", 49: "bg", 54: "framed,encircled", 55: "overlined", 59: "ul"
};

// eslint-disable-next-line no-control-regex
const SGR_REGEXP = /^(?:\x1b\[|\x9b)([\d;:]*)m$/;
//                  <= CSI     =><= params =>

// A (terminated) OSC 8 hyperlink, an interrupted one is ignored (like a terminal)
// eslint-disable-next-line no-control-regex
const OSC_LINK_REGEXP = /^(?:\x1b\]|\x9d)8;[^;]*;([^\x07\x1b\x90\x98\x9b-\x9f]*)(?:\x07|\x9c|\x1b\\)$/;
//                       <= OSC     =><= 8;params;uri                       =><= terminator   =>

// The escape sequence (from its last introducer) at the end of a chunk that's not complete yet, it may be completed
// by the next chunk
// eslint-disable-next-line no-control-regex
const PARTIAL_CSI_REGEXP = /^(?:\x1b\[|\x9b)[\x20-\x3f]*$|^\x1b[\x20-\x2f]*$/;
//                          <= CSI                    =><= ESC or nF     =>

// A string (OSC, DCS, SOS, PM or APC) introducer, and an OSC introducer (an OSC is also ended by a BEL)
// eslint-disable-next-line no-control-regex
const STRING_START_REGEXP = /^(?:\x1b[\]PX^_]|[\x90\x98\x9d-\x9f])/;
// eslint-disable-next-line no-control-regex
const OSC_START_REGEXP = /^(?:\x1b\]|\x9d)/;

// An OSC 8 hyperlink introducer, a hyperlink that is dropped (as it's too long) ends the current link
// eslint-disable-next-line no-control-regex
const OSC_LINK_START_REGEXP = /^(?:\x1b\]|\x9d)8;/;

// A reset of all of the attributes, a full reset (RIS) or a soft reset (DECSTR)
const RIS = "\x1bc";
// eslint-disable-next-line no-control-regex
const DECSTR_REGEXP = /^(?:\x1b\[|\x9b)!p$/;

// An SGR parameter (or sub-parameter) code, which may be empty (0)
const SGR_PARAM_REGEXP = /^\d*$/;

// The longest incomplete sequence that is held back for the next chunk, the payload of a longer string (e.g. an
// image) is dropped until the end of the string
const MAX_PARTIAL = 4096;

// Skipping the rest of a string (DCS, SOS, PM or APC), a CSI or an OSC that is too long to hold back
const SKIP_STRING = 1;
const SKIP_CSI = 2;
const SKIP_OSC = 3;

const ESC = "\x1b";

// The end of a string (ST, CAN, SUB or an interrupting introducer, or a BEL for an OSC), or of a CSI (a final byte,
// CAN, SUB, or an interrupting introducer or control character)
// eslint-disable-next-line no-control-regex
const STRING_END_REGEXP = /[\x18\x1a\x9c]|\x1b\\|[\x1b\x90\x98\x9b\x9d-\x9f]/;
// eslint-disable-next-line no-control-regex
const OSC_END_REGEXP = /[\x07\x18\x1a\x9c]|\x1b\\|[\x1b\x90\x98\x9b\x9d-\x9f]/;
// eslint-disable-next-line no-control-regex
const CSI_END_REGEXP = /[\x00-\x1f\x40-\x7e\x90\x98\x9b\x9d-\x9f]/;

// The terminators that are a part of the string or CSI (the other ends start the next escape sequence, or are text)
// eslint-disable-next-line no-control-regex
const STRING_TERMINATOR_REGEXP = /^(?:[\x07\x18\x1a\x9c]|\x1b\\)$/;
// eslint-disable-next-line no-control-regex
const CSI_TERMINATOR_REGEXP = /^[\x18\x1a\x40-\x7e]$/;

// The codes (other than those of SGR_OFF) that only turn an attribute off, which a style doesn't include: the
// primary font, no proportional spacing, no ideogram attributes and neither superscript nor subscript
const SGR_OFF_ONLY: { [code: number]: number } = {
    10: 1, 50: 1, 65: 1, 75: 1
};

/**
 * @internal
 * Returns a copy of the style, with copies of its colors.
 */
export function _cloneStyle(style: IAnsiStyle): IAnsiStyle {
    let result: any = {};
    arrForEach(STYLE_KEYS, (key) => {
        let value = (style as any)[key];
        if (value) {
            // Rebuild the colors with a fixed key order, so that copies of equal styles serialize the same
            result[key] = !isObject(value) ? value : ((value as any).type === "rgb" ?
                { type: "rgb", r: (value as any).r, g: (value as any).g, b: (value as any).b } :
                { type: (value as any).type, index: (value as any).index });
        }
    });

    return result;
}

function _off(style: IAnsiStyle, key: string) {
    delete (style as any)[key];
}

/**
 * Returns true when the styles (copies from _cloneStyle) have the same attributes and colors, the hyperlinks are
 * compared as strings (which are usually the same string, so the comparison doesn't depend on their length).
 */
function _isSameStyle(style: IAnsiStyle, other: IAnsiStyle): boolean {
    return arrEvery(STYLE_KEYS, (key) => {
        let value = (style as any)[key];
        let otherValue = (other as any)[key];
        return value === otherValue || (isObject(value) && isObject(otherValue) && (value as any).type === (otherValue as any).type &&
            (value as any).index === (otherValue as any).index && (value as any).r === (otherValue as any).r &&
            (value as any).g === (otherValue as any).g && (value as any).b === (otherValue as any).b);
    });
}

function _isByte(value: string): boolean {
    return /^\d+$/.test(value) && +value < 256;
}

/**
 * @internal
 * Returns the color of the arguments of an SGR color code (38, 48 or 58), e.g. `["5", "208"]`, `["2", "1", "2", "3"]`
 * or the ITU form with a colorspace id `["2", "", "1", "2", "3"]`, or undefined when they're not a valid color.
 * @param args - The arguments that follow the color code.
 */
export function _makeColor(args: string[]): AnsiColor | undefined {
    let mode = +args[0];
    if (mode === 5 && _isByte(args[1])) {
        let index = +args[1];
        return { type: index < 16 ? "basic" : "ansi256", index };
    }

    // The ITU form may include a colorspace id before the r:g:b values
    let ofs = args.length > 4 ? 2 : 1;
    if (mode === 2 && _isByte(args[ofs]) && _isByte(args[ofs + 1]) && _isByte(args[ofs + 2])) {
        return { type: "rgb", r: +args[ofs], g: +args[ofs + 1], b: +args[ofs + 2] };
    }
}

/**
 * Returns true when the SGR code only turns attributes off, such as the reset (0), normal
 * intensity (22) or the default text color (39), for example when a theme maps the codes of
 * the colors and styles to its own output.
 * @param code - The SGR code.
 * @returns True when the code only turns attributes off.
 * @since 0.2.0
 * @example
 * ```ts
 * import { isSgrOff } from "@nevware21/chromacon";
 *
 * isSgrOff(39);   // true
 * isSgrOff(31);   // false
 * ```
 */
export function isSgrOff(code: number): boolean {
    return code === CSIColors.Reset || !!SGR_OFF[code] || !!SGR_OFF_ONLY[code];
}

/**
 * Apply the SGR parameters of an escape sequence to the style, in the same way as
 * {@link parseAnsiStyles}, for example to resolve the colors and styles of a theme's codes.
 * @param style - The style to update.
 * @param params - The SGR parameters, e.g. `1;31` or `38:5:208`, an empty string is a reset and a parameter that is
 * not a number (only digits) is ignored.
 * @since 0.2.0
 * @example
 * ```ts
 * import { applySgr, IAnsiStyle } from "@nevware21/chromacon";
 *
 * const style: IAnsiStyle = {};
 * applySgr(style, "1;31");
 * //=> style is { bold: true, fg: { type: "basic", index: 1 } }
 *
 * applySgr(style, "22");
 * //=> style is { fg: { type: "basic", index: 1 } }
 * ```
 */
export function applySgr(style: IAnsiStyle, params: string): void {
    let values = strSplit(params || "0", ";");
    for (let lp = 0; lp < values.length; lp++) {
        let sub = strSplit(values[lp], ":");
        let code = +sub[0];

        if (!SGR_PARAM_REGEXP.test(sub[0])) {
            // Not a number (e.g. "31.5" or " 31")
            continue;
        }

        if (code === CSIColors.SetFgColor || code === CSIColors.SetBgColor || code === CSIColors.UlColor) {
            let args: string[];
            if (sub.length > 1) {
                // 38:5:n or 38:2:[colorspace]:r:g:b
                args = arrSlice(sub, 1);
            } else {
                // 38;5;n or 38;2;r;g;b
                let mode = +values[lp + 1];
                args = arrSlice(values, lp + 1, lp + (mode === 5 ? 3 : (mode === 2 ? 5 : 2)));
                lp += args.length;
            }

            let color = _makeColor(args);
            if (color) {
                (style as any)[code === CSIColors.SetFgColor ? "fg" : (code === CSIColors.SetBgColor ? "bg" : "ul")] = color;
            }
        } else if (code === CSIColors.Reset) {
            // The hyperlink is not an SGR attribute
            arrForEach(STYLE_KEYS, (key) => {
                if (key !== "link") {
                    _off(style, key);
                }
            });
        } else if (code === CSIColors.Underline) {
            // 4:0 is off, 4:2 is double and any other style (curly, dotted, ...) is shown as single
            let ulStyle = sub.length > 1 ? +sub[1] : 1;
            if (ulStyle) {
                style.underline = ulStyle === 2 ? "double" : true;
            } else {
                _off(style, "underline");
            }
        } else if (SGR_ON[code]) {
            (style as any)[SGR_ON[code]] = code === CSIColors.DoubleUnderline ? "double" : true;
        } else if (SGR_OFF[code]) {
            arrForEach(strSplit(SGR_OFF[code], ","), (key) => {
                _off(style, key);
            });
        } else {
            // 30-37 / 40-47 (basic) and 90-97 / 100-107 (bright)
            let index = code % 10;
            let base = (code % CsiOffsets.BrightDelta) - index;
            if (index < 8 && code < 108 && (base === CsiOffsets.Fg || base === CsiOffsets.Bg)) {
                (style as any)[base === CsiOffsets.Fg ? "fg" : "bg"] = { type: "basic", index: index + (code > CsiOffsets.BrightDelta ? 8 : 0) };
            }
        }
    }
}

/**
 * Returns the index of the last character (before the end) that starts or ends an escape sequence, or -1.
 */
function _lastIntroducer(value: string, end: number): number {
    for (let idx = end - 1; idx >= 0; idx--) {
        let code = value.charCodeAt(idx);
        if (code === 0x18 || code === 0x1a || code === 0x1b || code === 0x90 || code === 0x98 || (code >= 0x9b && code <= 0x9f)) {
            return idx;
        }
    }

    return -1;
}

/**
 * Returns the kind of string (SKIP_OSC or SKIP_STRING) when the value starts with a string that is not ended, as
 * there is no later introducer (or ender, other than the BEL that ends an OSC), or 0.
 */
function _openString(value: string): number {
    let kind = STRING_START_REGEXP.test(value) ? (OSC_START_REGEXP.test(value) ? SKIP_OSC : SKIP_STRING) : 0;
    return kind === SKIP_OSC && strIndexOf(value, "\x07") !== -1 ? 0 : kind;
}

/**
 * Split the value into the complete part and an incomplete escape sequence at the end, which starts at the last
 * introducer (as any earlier sequence ends at an introducer), or the earlier string that an ESC at the end may
 * terminate (the ESC of an ST). An incomplete sequence that is longer than `MAX_PARTIAL` is dropped, and the rest of
 * it is skipped in the next chunks (the third value). The first half of a surrogate pair (e.g. of an emoji) at the end
 * is also incomplete.
 */
function _splitPartial(value: string): [string, string, number] {
    let pos = value ? _lastIntroducer(value, value.length) : -1;
    if (pos !== -1) {
        let tail = strSubstring(value, pos);
        if (tail === ESC) {
            let prev = _lastIntroducer(value, pos);
            if (prev !== -1 && _openString(strSubstring(value, prev, pos))) {
                pos = prev;
                tail = strSubstring(value, pos);
            }
        }

        // A string (which has no terminator, as there is no later introducer) or a CSI that's not complete
        let stringKind = _openString(tail);
        if (stringKind || PARTIAL_CSI_REGEXP.test(tail)) {
            if (tail.length <= MAX_PARTIAL) {
                return [strSubstring(value, 0, pos), tail, 0];
            }

            // Too long, so the rest of it is skipped, keeping an ESC at the end (which may be the start of the ST)
            return [strSubstring(value, 0, pos), stringKind && tail !== ESC && strSubstring(tail, tail.length - 1) === ESC ? ESC : EMPTY_STRING,
                stringKind || SKIP_CSI];
        }
    }

    pos = value.length;
    if (/[\ud800-\udbff]$/.test(value)) {
        pos--;
    }

    return [strSubstring(value, 0, pos), strSubstring(value, pos), 0];
}

/**
 * Returns the value after the end of the (too long) string or CSI that is being skipped, or null when the value is
 * still inside it. The terminator (BEL, ST, CAN, SUB or a final byte) is dropped, an interrupting introducer (or
 * control character) is kept.
 */
function _skipTo(value: string, skip: number): string | null {
    let isString = skip !== SKIP_CSI;
    let match = (isString ? (skip === SKIP_OSC ? OSC_END_REGEXP : STRING_END_REGEXP) : CSI_END_REGEXP).exec(value);
    if (match) {
        // A terminator is dropped, while an interrupting introducer starts the next escape sequence
        let end = match[0];
        let isEnd = (isString ? STRING_TERMINATOR_REGEXP : CSI_TERMINATOR_REGEXP).test(end);
        return strSubstring(value, match.index + (isEnd ? end.length : 0));
    }

    return null;
}

/**
 * Returns the runs of the value up to the end (the start of the incomplete escape sequence at the end of it), or all
 * of the value.
 */
function _parse(value: string, style: IAnsiStyle, end?: number): IAnsiStyledRun[] {
    let runs: IAnsiStyledRun[] = [];

    _parseAnsi(value, (part, isAnsi) => {
        let match: RegExpExecArray | null;
        if (!isAnsi) {
            let runStyle = _cloneStyle(style);
            let last = runs[runs.length - 1];
            if (last && _isSameStyle(runStyle, last.style)) {
                last.text += part;
            } else {
                runs.push({ text: part, style: runStyle });
            }
        } else if ((match = SGR_REGEXP.exec(part))) {
            applySgr(style, match[1]);
        } else if (part === RIS || DECSTR_REGEXP.test(part)) {
            // A full reset also ends the hyperlink
            applySgr(style, "0");
            if (part === RIS) {
                _off(style, "link");
            }
        } else if ((match = OSC_LINK_REGEXP.exec(part))) {
            if (match[1]) {
                style.link = match[1];
            } else {
                _off(style, "link");
            }
        }
    }, end);

    return runs;
}

/**
 * Parse a string containing ANSI SGR escape sequences into runs of text, each with the style
 * resolved from the sequences preceding it. Non-SGR sequences are dropped (a full reset, RIS or
 * DECSTR, also resets the style), OSC 8 hyperlinks are reported via the `link` style, and the
 * text is the same as {@link stripAnsi} returns, so an incomplete CSI at the end of the value is
 * dropped while a string (e.g. an OSC) that is not ended is kept as text, so that the rest of
 * the value is not lost (use {@link createAnsiStyleParser} for output that's received in chunks).
 * @param value - The string to parse.
 * @param state - Optional style to start with (it's not changed), e.g. the `state()` of an
 * {@link IAnsiStyleParser}, use {@link createAnsiStyleParser} to carry the style from one call to the next.
 * @returns The styled runs; adjacent runs with the same style are merged and empty runs omitted.
 * @since 0.2.0
 * @example
 * ```ts
 * import { parseAnsiStyles } from "@nevware21/chromacon";
 *
 * parseAnsiStyles("\u001b[31mred\u001b[0m plain");
 * //=> [{ text: "red", style: { fg: { type: "basic", index: 1 } } }, { text: " plain", style: {} }]
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function parseAnsiStyles(value: string, state?: IAnsiStyle): IAnsiStyledRun[] {
    return _parse(value, _cloneStyle(state || {}));
}

/**
 * Create a stateful parser that carries the style from one chunk to the next, for example
 * when output is received a line at a time or from a stream. An incomplete escape sequence (or
 * the first half of a surrogate pair, e.g. of an emoji) at the end of a chunk is held back and
 * completed by the next chunk, and the rest of an incomplete string or CSI that is longer than
 * 4096 characters (e.g. an inline image) is dropped until its end.
 * @param state - Optional style to start with.
 * @returns A parser ({@link IAnsiStyleParser}) with a `push` method that returns the runs for each chunk, a `state`
 * method, and an `end` method that returns the runs of the rest of the output (that is held back).
 * @since 0.2.0
 * @example
 * ```ts
 * import { createAnsiStyleParser } from "@nevware21/chromacon";
 *
 * const parser = createAnsiStyleParser();
 * parser.push("\u001b[31mred");
 * parser.push("still red");
 * //=> [{ text: "still red", style: { fg: { type: "basic", index: 1 } } }]
 *
 * // A string that is never ended (e.g. a stray introducer) is held back until the end
 * parser.push(" \u001b]0; the rest");
 * //=> [{ text: " ", style: { fg: { type: "basic", index: 1 } } }]
 * parser.end();
 * //=> [{ text: "\u001b]0; the rest", style: { fg: { type: "basic", index: 1 } } }]
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createAnsiStyleParser(state?: IAnsiStyle): IAnsiStyleParser {
    let current = _cloneStyle(state || {});
    let pending = EMPTY_STRING;
    let skip = 0;

    // The kind of string that's held back (unless it ends with an ESC, which may be the start of its ST)
    let pendingKind = 0;

    return {
        push: (chunk: string) => {
            chunk = isStrictNullOrUndefined(chunk) ? EMPTY_STRING : chunk;
            if (pendingKind && !(pendingKind === SKIP_OSC ? OSC_END_REGEXP : STRING_END_REGEXP).test(chunk)) {
                // Still within the string, so it's only added to (rather than parsed again)
                pending += chunk;
                if (pending.length > MAX_PARTIAL) {
                    if (OSC_LINK_START_REGEXP.test(pending)) {
                        _off(current, "link");
                    }

                    skip = pendingKind;
                    pending = EMPTY_STRING;
                    pendingKind = 0;
                }

                return [];
            }

            let value: string | null = pending + chunk;
            if (skip) {
                // The rest of a string (e.g. the payload of an image) or a CSI that was too long to hold back
                value = _skipTo(value, skip);
                if (value === null) {
                    pending = EMPTY_STRING;
                    return [];
                }

                skip = 0;
            }

            let parts = _splitPartial(value);
            pending = parts[1];
            skip = parts[2];
            pendingKind = strSubstring(pending, pending.length - 1) !== ESC ? _openString(pending) : 0;

            let runs = _parse(value, current, parts[0].length);
            if (skip === SKIP_OSC && OSC_LINK_START_REGEXP.test(strSubstring(value, parts[0].length))) {
                // The hyperlink that is dropped ends the current one, rather than linking the text to it
                _off(current, "link");
            }

            return runs;
        },
        state: () => _cloneStyle(current),
        end: () => {
            // The rest of the output that is held back, as it's not completed, in the same way as parseAnsiStyles
            let value = pending;
            pending = EMPTY_STRING;
            skip = 0;
            pendingKind = 0;

            return value ? _parse(value, current) : [];
        }
    };
}
