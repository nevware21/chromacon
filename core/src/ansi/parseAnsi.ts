/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isNullOrUndefined, isUndefined, strSubstring } from "@nevware21/ts-utils";
import { STRIP_ANSI_REGEXP } from "./stripAnsi";

/**
 * @internal
 * Split the string into text and ANSI escape sequences, calling the callback for each part in order.
 * @param value - The string to split.
 * @param cb - Called with each part and whether it is an ANSI escape sequence.
 * @param end - The index to stop at (the start of an incomplete escape sequence, which ends any string or CSI
 * before it), defaults to the length of the value.
 */
export function _parseAnsi(value: string, cb: (part: string, isAnsi: boolean) => void, end?: number): void {
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    if (!isNullOrUndefined(value)) {
        let len = isUndefined(end) ? value.length : end;

        // Create a new regular expression so that the callback can't interfere with the shared lastIndex
        // eslint-disable-next-line security/detect-non-literal-regexp -- copy of the literal STRIP_ANSI_REGEXP
        let regExp = new RegExp(STRIP_ANSI_REGEXP);
        while ((match = regExp.exec(value)) !== null && match.index < len) {
            if (lastIndex !== match.index) {
                cb(strSubstring(value, lastIndex, match.index), false);
            }

            cb(match[0], true);
            lastIndex = match.index + match[0].length;
        }

        if (lastIndex < len) {
            cb(strSubstring(value, lastIndex, len), false);
        }
    }
}

/**
 * Parse ANSI escape codes in a string, returning both the escape codes and the string components.
 * @param value - The string to parse.
 * @returns The parsed ANSI escape codes and the string components.
 * @since 0.1.3
 * @example
 * ```ts
 * import { parseAnsi } from "@nevware21/chromacon";
 *
 * parseAnsi("\u001b[31municorn\u001b[39m");
 * //=> ["\u001b[31m", "unicorn", "\u001b[39m"]
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function parseAnsi(value: string): string[] {
    const result: string[] = [];
    _parseAnsi(value, (part) => {
        result.push(part);
    });

    return result;
}
