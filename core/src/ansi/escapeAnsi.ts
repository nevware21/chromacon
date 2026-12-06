/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isString, strPadStart, strReplace } from "@nevware21/ts-utils";
import { replaceAnsi } from "./stripAnsi";

// An ESC or 8-bit introducer (C1 control) that is not a part of a complete escape sequence, e.g. the introducer of a
// string that's not ended or of a sequence with an invalid character, which a terminal would still start a sequence with
// eslint-disable-next-line no-control-regex
const INTRODUCER_REGEXP = /[\x1b\x80-\x9f]/g;

function _escapeChar(char: string): string {
    return "\\x" + strPadStart(char.charCodeAt(0).toString(16), 2, "0");
}

/**
 * Escape ANSI escape codes in a string by converting non-printable characters within ANSI sequences to their hex representation.
 * This is useful for displaying ANSI escape codes as visible text in logs or documentation. Any other ESC or 8-bit
 * introducer (C1 control) is also escaped, e.g. the start of a sequence that is not complete or has an invalid
 * character (which {@link stripAnsi} leaves), as a terminal would still start an escape sequence with it.
 * @param value - The string to escape.
 * @returns The string with ANSI escape codes escaped (non-printable characters converted to \\xNN format).
 * @since 0.1.3
 * @example
 * ```ts
 * import { escapeAnsi, red } from "@nevware21/chromacon";
 *
 * // Escape ANSI codes in colored text
 * const coloredText = red("Hello World");
 * console.log(escapeAnsi(coloredText));
 * //=> "\\x1b[31mHello World\\x1b[39m" (when colors are supported, red ends with the default text color)
 *
 * // Escape ANSI codes in raw escape sequences
 * escapeAnsi("\u001b[31mError\u001b[0m");
 * //=> "\\x1b[31mError\\x1b[0m"
 *
 * // Useful for logging ANSI sequences as visible text
 * const debugLog = escapeAnsi("\u001b]8;;https://github.com\u0007Click\u001b]8;;\u0007");
 * console.log(debugLog);
 * //=> "\\x1b]8;;https://github.com\\x07Click\\x1b]8;;\\x07"
 *
 * // Regular text remains unchanged
 * escapeAnsi("Hello World");
 * //=> "Hello World"
 *
 * // The start of a sequence that is not ended is also escaped
 * escapeAnsi("Title\u001b]0;never ended");
 * //=> "Title\\x1b]0;never ended"
 * ```
 */

/*#__NO_SIDE_EFFECTS__*/
export function escapeAnsi(value: string): string {
    let result = replaceAnsi(value, (match) => {
        // Escape the ANSI escape codes by replacing the escape characters with their string representations
        // eslint-disable-next-line no-control-regex
        return strReplace(match, /[\x00-\x1f\x7f-\x9f]/g, _escapeChar);
    });

    // Then any other introducer, which is not a part of a complete escape sequence
    return isString(result) ? strReplace(result, INTRODUCER_REGEXP, _escapeChar) : result;
}
