/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isFunction, strReplace } from "@nevware21/ts-utils";

// https://en.wikipedia.org/wiki/ANSI_escape_code
// ANSI Escape Sequences: https://gist.github.com/ConnerWill/d4b6c776b509add763e17f9f113fd25b#file-ansi-escape-sequences-md
// VT100 escape codes: https://gist.github.com/delameter/b9772a0bf19032f977b985091f0eb5c1

// May be terminated by: BEL (0x07), ST (0x9C), or ESC \ (0x1B 0x5C)
// XTerm End of command sequences
// BEL: 0x07
// ESC \: 0x1B 0x5C
// ST: 0x9C

// SS2 - Single Shift Two Sequence: ESC N ... or \x8e ...
//   - terminated by a character in the range 0x20–0x7F (7-bit) or 0xA0–0xFF (8-bit)
//   /\x1bN[\x20-\x7f]/
//   /\x8e[\x20-\x7f]/
// SS3 - Single Shift Three Sequence: ESC O ... or \x8f ...
//   - terminated by a character in the range 0x20–0x7F (7-bit) or 0xA0–0xFF (8-bit)
//   /\x1bO[\x20-\x7f]/
//   /\x8f[\x20-\x7f]/
// DCS - Device Control String Sequence: ESC P ... ST or \x90 ... ST
//   - terminated by ST (0x9C), or ESC \ (0x1B 0x5C), a BEL is a part of the payload (it only ends an OSC)
//   /\x1bP[\x08-\x0d\x20-\x7e]*(?:[\x07\x9c]|\x1b\\)
// CSI - Control Sequence Introducer ESC [ ... or \x9b ...
// - terminated by a character in the range 0x40–0x7E
// /\x1b\[[\x30-\x3f]*[\x40-\x7e]/
// OSC - Operating System Command Sequence: ESC ] ... or \x9d ...
//   - terminated by a BEL (0x07), ST (0x9C), or ESC \ (0x1B 0x5C)
//   /\x1b\][x08-\x0d\x20-\x7e]*(?:[\x07\x9c]|\x1b\\)
// SOS - Start of String Sequence: ESC X ... or \x98 ...
//   - terminated by ST (0x9C), or ESC \ (0x1B 0x5C)
//   /\x1bX[^\x9c\x07\x1b]*(?:[\x07\x9c]|\x1b\\)
// PM - Privacy Message Sequence: ESC ^ ... or \x9e ...
//   - terminated by ST (0x9C), or ESC \ (0x1B 0x5C)
//   /\x1b\^[x08-\x0d\x20-\x7e]*(?:[\x07\x9c]|\x1b\\)
// APC - Application Program Command Sequence: ESC _ ... or \x9f ...
//   - terminated by ST (0x9C), or ESC \ (0x1B 0x5C)
//   /\x1b_[x08-\x0d\x20-\x7e]*(?:[\x07\x9c]|\x1b\\)
// SCI - Single Character Introducer: ESC Z ... or \x9a ...
//   - single character in the range 0x20–0x7e or 0x08–0x0d
//   /\x1bZ[\x20-\x7e\x08-\x0d]/

// Simple Charcter escape sequences
// --------------------------------
// SPA - Start of Protected Area Sequence: ESC V or \x96
//   /\x1bV/
// EPA - End of Protected Area Sequence: ESC W or \x97
//   /\x1bW/

// Fe Sequence: ESC 0x40—0x5F  (@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_)
// ISO/IEC 6429 and RFC 1345 C1 control codes
//
// | ESC+ | C1   | Abbr   | Name                                     | Terminated | Description
// |------|------|--------|------------------------------------------|------------|-------------------------------------------------------------
// | @    | 0x80 | PAD    | Padding Character                        | No         | Reserved for padding, for example, on a synchronous transmission medium.
// | A    | 0x81 | HOP    | High Octet Preset                        | No         | Reserved for the use of the higher layers. It must not be used for the definition of new control functions.
// | B    | 0x82 | BPH    | Break Permitted Here                     | No         | Soft-hyphen. Indicates a position at which a line break may occur.
// | C    | 0x83 | NBH    | No Break Here                            | No         | Following character that is not to be broken
// | D    | 0x84 | IND    | Index                                    | No         | Moves the active position one line down, without changing the column.
// | E    | 0x85 | NEL    | Next Line                                | No         | Moves the active position to the first character of the next line. (CR+LF)
// | F    | 0x86 | SSA    | Start of Selected Area                   | No         | Starts the definition of a character selection area. (XTERM moves the cursor to the lower-left corner of the screen.)
// | G    | 0x87 | ESA    | End of Selected Area                     | No         | Ends the definition of a character selection area.
// | H    | 0x88 | HTS    | Horizontal Tabulation Set                | No         | Sets a tab stop at the active position.
// | I    | 0x89 | HTJ    | Horizontal Tabulation with Justification | No         | Right-justify the text against the next tab stop.
// | J    | 0x8A | VTS    | Vertical Tabulation Set                  | No         | Sets a vertical tab stop at the active position.
// | K    | 0x8B | PLD    | Partial Line Down                        | No         | Subscript (decreases font size) PLD text PLU
// | L    | 0x8C | PLU    | Partial Line Up                          | No         | Superscript (increases font size) PLU text PLD
// | M    | 0x8D | RI     | Reverse Line Feed                        | No         | Moves the active position one line up, without changing the column.
// | N    | 0x8E | SS2    | Single Shift Two                         | Character  | Next character is from G2 character set as GL. ( 0x20–0x7F (7-bit) or 0xA0–0xFF (8-bit) )
// | O    | 0x8F | SS3    | Single Shift Three                       | Character  | Next character is from G3 character set as GL. ( 0x20–0x7F (7-bit) or 0xA0–0xFF (8-bit) )
// | P    | 0x90 | DCS    | Device Control String                    | ST (0x9c)  | Introduces a device control string, terminated by ST (ESC \ | 0x9c).
// | Q    | 0x91 | PU1    | Private Use One                          | No         | Reserved for the use of a single control function.
// | R    | 0x92 | PU2    | Private Use Two                          | No         | Reserved for the use of a single control function.
// | S    | 0x93 | STS    | Set Transmit State                       | No         | Transmits the communication line status.
// | T    | 0x94 | CCH    | Cancel Character                         | No         | Descructive backspace, to elmiminate the previous character and remove ambiguity meaning of BS.
// | U    | 0x95 | MW     | Message Waiting                          | No         | Reserved for indicating a message waiting.
// | V    | 0x96 | SPA    | Start of Protected Area                  | No         | Starts the protected area.
// | W    | 0x97 | EPA    | End of Protected Area                    | No         | Ends the protected area.
// | X    | 0x98 | SOS    | Start of String                          | ST (0x9c)  | Introduces a control string, terminated by ST (ESC \ | 0x9c).
// | Y    | 0x99 | SGCI   | Single Graphic Character Introducer      | No         | Introduces a single graphic character from the G1 set.
// | Z    | 0x9A | SCI    | Single Character Introducer              | No         | Introduces a single character from the G0 set.
// | [    | 0x9B | CSI    | Control Sequence Introducer              | 0x40–0x7E  | Introduce control sequences that take parameters.
// | \    | 0x9C | ST     | String Terminator                        | No         | Terminates a control string initiated by DCS, SOS, OSC, PM or APC.
// | ]    | 0x9D | OSC    | Operating System Command                 | ST (0x9c)  | Introduces an operating system command, terminated by ST (ESC \ | 0x9c).
// | ^    | 0x9E | PM     | Privacy Message                          | ST (0x9c)  | Introduces a privacy message, terminated by ST (ESC \ | 0x9c).
// | _    | 0x9F | APC    | Application Program Command              | ST (0x9c)  | Introduces an application program command, terminated by ST (ESC \ | 0x9c).

// ST: ESC \ or ESC 0x9C
// Fp Sequence: ESC 0x30—0x3F  (0123456789:;<=>?) - Private Use VT100 codes
// Fs sequence: ESC 0x60—0x7E  (`a-z{|}~)
// nF Sequence: ESC 0x20—0x2F ... ( !"#$%&'()*+,-./)+  0x30-0x7E (0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_`a-z{|}~)

/**
 * @internal
 * Matches the ANSI escape sequences, shared by stripAnsi, replaceAnsi, matchAnsi and parseAnsi. Like a terminal:
 * - a CSI or a string (OSC, DCS, SOS, PM or APC) that is interrupted by another escape sequence (an ESC, other than
 *   the ESC \ of an ST, or an 8-bit introducer) ends there, and a CAN or SUB cancels it (and is a part of it);
 * - a CSI also ends at a control character, or at the end of the value (a terminal runs a control character within
 *   a CSI and continues the CSI, as a CSI with a control character is malformed the rest of it is kept as text);
 * - a parameter byte after an intermediate byte of a CSI is a part of it (up to its final byte);
 * - an ESC that is followed by another ESC (or is at the end of the value) is dropped, and ESC CAN or ESC SUB is
 *   cancelled;
 * - the string payloads may contain any other character, and only an OSC is also ended by a BEL (like xterm);
 * - an Fp, Fe or Fs sequence is the ESC and one character (e.g. ESC 5, which is followed by text, rather than the
 *   DSR of CSI 5 n).
 * A string that is not ended (by its terminator, an interrupting escape sequence, CAN or SUB) is not matched, so
 * the rest of the value is not lost when the value only has an unrelated introducer (e.g. a misdecoded character).
 */
// eslint-disable-next-line no-control-regex
export const STRIP_ANSI_REGEXP = /(?:(?:\x1b\[|\x9b)[\x20-\x3f]*(?:[\x18\x1a\x40-\x7e]|(?=[\x00-\x17\x19\x1b-\x1f\x90\x98\x9b\x9d-\x9f]|$))|(?:\x1b\]|\x9d)[^\x07\x18\x1a\x1b\x90\x98\x9b-\x9f]*(?:[\x07\x18\x1a\x9c]|\x1b\\|(?=[\x1b\x90\x98\x9b\x9d-\x9f]))|(?:\x1b[PX^_]|[\x90\x98\x9e\x9f])[^\x18\x1a\x1b\x90\x98\x9b-\x9f]*(?:[\x18\x1a\x9c]|\x1b\\|(?=[\x1b\x90\x98\x9b\x9d-\x9f]))|\x1b[\x20-\x2f]+[\x30-\x7e]|\x1b(?:[\x18\x1a]|(?=[\x1b\x90\x98\x9b\x9d-\x9f]|$))|(?:\x1b[\x30-\x4fQ-WYZ\\\x60-\x7e]|[\x80-\x8f\x91-\x9a\x9c]))/g;
//                                   <= CSI (params)          =><=-- final byte, cancelled, interrupted, control character or the end  --=>|<= OSC                                            =><=-- BEL, ST, cancelled or interrupted                   --=>|<= DCS/SOS/PM/APC                                               =><=-- ST, cancelled or interrupted                    --=>|<= nF                    =>|<= ESC (cancelled, interrupted or at the end)     =>|<= Fp/Fe/Fs                                               =>

/**
 * @internal
 * Returns a copy of {@link STRIP_ANSI_REGEXP}, with its own lastIndex. It's created from the source, as a minifier (with
 * its unsafe optimizations) changes `new RegExp(regexp)` to `RegExp(regexp)`, which returns the same regular expression.
 */
export function _createAnsiRegExp(): RegExp {
    // eslint-disable-next-line security/detect-non-literal-regexp -- the source of the literal STRIP_ANSI_REGEXP
    return new RegExp(STRIP_ANSI_REGEXP.source, "g");
}

/**
 * Strip ANSI escape codes from a string. Like a terminal, an escape sequence that is interrupted by another one
 * ends there (so the rest of it is stripped too), and a CAN (`\x18`) or SUB (`\x1a`) cancels it. A string (OSC,
 * DCS, SOS, PM or APC) that is not ended at all is left as is, so the rest of the value is never lost.
 *
 * Only the complete (valid) escape sequences are removed, so a malformed sequence may leave an ESC (or an 8-bit
 * introducer) in the result, e.g. a CSI with an invalid or control character within it (`"\x1b[31\x7fm"`), or an
 * nF sequence (an ESC and its intermediate bytes, e.g. `ESC (`, which selects a character set) that is interrupted
 * by another escape sequence (or cancelled by a CAN or SUB, which are only removed from a CSI or a string), and
 * removing an escape sequence (or a control) from within a sequence may leave the parts before and after it as a
 * new sequence (`"\x1b[\x9c31m"` becomes `"\x1b[31m"`, and `"\x1b(\x1b[0m0"` becomes `"\x1b(0"`), so stripping the
 * result again (one or more times) may remove more. When the value may contain such sequences (e.g.
 * untrusted input) and the result is shown in a terminal, also use {@link escapeAnsi} on the result, so that any
 * remaining escape codes are displayed (encoded) rather than run.
 * @param value - The string to strip.
 * @returns The string without ANSI escape codes.
 * @example
 * ```ts
 * import { stripAnsi } from "@nevware21/chromacon";
 *
 * stripAnsi("\u001b[31municorn\u001b[39m");
 * //=> 'unicorn'
 *
 * stripAnsi("\u001b]8;;https://github.com\u0007Click\u001b]8;;\u0007");
 * //=> 'Click'
 *
 * stripAnsi("\u001b[38;2;255;0;0mHello \u001b[0mDarkness \u001B[00;38;5;244m\u001B[m\u001B[00;38;5;33mmy \u001B[0mold");
 * //=> "Hello Darkness my old"
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function stripAnsi(value: string): string {
    return replaceAnsi(value, "");
}

/**
 * A function that can be used to replace ANSI escape sequences in a string.
 * @param match - The matched ANSI escape sequence.
 * @param args - Additional arguments passed by the `String.prototype.replace` method.
 * @returns The replacement string.
 * @since 0.1.3
 * @example
 * ```ts
 * import { ReplacerFn, replaceAnsi } from "@nevware21/chromacon";
 *
 * const replacer: ReplacerFn = (match) => match === "\u001b[31m" ? "" : match;
 * replaceAnsi("\u001b[31mHello\u001b[39m", replacer);
 * ```
 */
export type ReplacerFn = (match: string, ...args: any[]) => string;

/**
 * Replaces ANSI escape sequences in a string with a specified replacement,
 * either by using a replacement string or a replacement function.
 * @param value - The string containing ANSI escape sequences to be replaced.
 * @param replacer - A function or string used to replace the ANSI escape sequences.
 * @returns The string with ANSI escape sequences replaced.
 * @since 0.1.3
 * @example
 * ```ts
 * import { replaceAnsi } from "@nevware21/chromacon";
 *
 * replaceAnsi("\u001b[31mHello\u001b[39m", (substring) => substring === "\u001b[31m" ? "" : substring);
 * replaceAnsi("\u001b[31mHello\u001b[39m", "");
 * replaceAnsi("\u001b[31mHello\u001b[39m", (substring, offset, string) => {
 *     console.log(substring, offset, string);
 *     return "";
 * });
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function replaceAnsi(value: string, replacer: ReplacerFn | string): string {
    let result = value;
    if (value && isFunction(value.replace)) {
        if (isFunction(replacer)) {
            // Create a new regular expression to ensure that any recursive calls to
            // replaceAnsi do not interfere with the original regular expression
            result = strReplace(value, _createAnsiRegExp(), replacer);
        } else {
            result = strReplace(value, STRIP_ANSI_REGEXP, replacer as string);
        }
    }

    return result;
}
