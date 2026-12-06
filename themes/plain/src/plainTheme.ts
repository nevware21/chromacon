/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { asString, isStrictNullOrUndefined, objFreeze, strReplace } from "@nevware21/ts-utils";
import { ColorLevel, ITheme, IThemeFormatter, setToString, stripAnsi } from "@nevware21/chromacon";

// The introducers that are left after stripAnsi(): an ESC (with the character of a string, OSC, DCS, SOS, PM or APC,
// that is not ended) and the 8-bit (C1) control characters, which are never a part of the text
// eslint-disable-next-line no-control-regex
const INTRODUCER_REGEXP = /\x1b[\]PX^_]?|[\x80-\x9f]/g;

/**
 * Returns the text without any ANSI escape codes, the escape sequences are removed with stripAnsi(), which leaves
 * a string that is not ended (so that the rest of the text is not lost), so only its introducer is then removed.
 * Null and undefined are an empty string (as with the colors and styles), any other value is its string.
 */
function _plainText(value: string): string {
    return strReplace(stripAnsi(isStrictNullOrUndefined(value) ? "" : asString(value)), INTRODUCER_REGEXP, "");
}

/*#__NO_SIDE_EFFECTS__*/
function createPlainTheme(): ITheme {
    // Every color and style uses the same formatter, which removes any formatting from the text
    let formatter: IThemeFormatter = setToString({
        format: _plainText
    }, () => "");

    return {
        colorLevel: ColorLevel.Rgb,
        detector: () => ColorLevel.Rgb,
        getFormatter: () => formatter,
        formatText: _plainText
    };
}

/**
 * A predefined theme that outputs plain text, so the colors and styles don't add any formatting and
 * any ANSI escape codes already in the text (e.g. the output of another program) are removed with
 * `stripAnsi()`. The introducer of a string (e.g. an OSC) that is not ended, which `stripAnsi()`
 * leaves so that the rest of the text is not lost, and any other ESC or 8-bit (C1) control character
 * are also removed (keeping the rest of the text), so the output never contains escape codes, also
 * with `ColorLevel.None` (a theme that writes ANSI escape codes, such as the ANSI theme, leaves the
 * text as is with `ColorLevel.None`). As the theme accepts every color, its color level is
 * `ColorLevel.Rgb` (so `isColorSupported()` returns `true`).
 *
 * When used as a string (e.g. `${red}text${reset}`) the colors and styles return an empty string.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, bold, reset } from "@nevware21/chromacon";
 * import { PLAIN_THEME } from "@nevware21/chromacon-plain";
 *
 * setTheme(PLAIN_THEME); // or setTheme("plain")
 * red("Error: " + bold("file"));       // "Error: file"
 * red("\x1b[32mpassed\x1b[39m");       // "passed"
 * red("a\x1b]0;title");                // "a0;title", the OSC is not ended
 * `${red}Error${reset}`;               // "Error"
 * ```
 */
export const PLAIN_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPlainTheme());
