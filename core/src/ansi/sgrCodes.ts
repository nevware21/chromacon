/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { mathFloor, objHasOwnProperty } from "@nevware21/ts-utils";
import { CsiOffsets } from "../enums/CsiColors";

// The CSIColors member names for the codes that are not generated below
const SGR_NAMES: { [code: number]: string } = {
    0: "Reset", 1: "Bold", 2: "Dim", 3: "Italic", 4: "Underline", 5: "Blink", 6: "RapidBlink", 7: "Inverse",
    8: "Hidden", 9: "Strikethrough", 10: "PrimaryFont", 20: "Fraktur", 21: "DoubleUnderline", 22: "NormalIntensity",
    23: "NotItalic", 24: "NotUnderline", 25: "NotBlink", 26: "ProportionalSpacing", 27: "NotInverse", 28: "NotHidden",
    29: "NotStrikethrough", 38: "SetFgColor", 39: "FgDefault", 48: "SetBgColor", 49: "BgDefault",
    50: "DisableProportionalSpacing", 51: "Framed", 52: "Encircled", 53: "Overlined", 54: "NotFramed",
    55: "NotOverlined", 58: "UlColor", 59: "UlDefaultColor", 73: "Superscript", 74: "Subscript", 75: "NotSuperSubScript"
};

const BASE_COLORS = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"];

/**
 * Get the {@link CSIColors} name of an SGR code at runtime, as `CSIColors` is a `const enum`
 * and is not available at runtime.
 * @param code - The SGR code.
 * @returns The name or undefined if the code is not known.
 * @since 0.2.0
 * @example
 * ```ts
 * import { getSgrName } from "@nevware21/chromacon";
 *
 * getSgrName(1);   // "Bold"
 * getSgrName(31);  // "FgRed"
 * getSgrName(90);  // "FgGray"
 * getSgrName(101); // "BgBrightRed"
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function getSgrName(code: number): string | undefined {
    let result: string | undefined;
    if (objHasOwnProperty(SGR_NAMES, code)) {
        result = SGR_NAMES[code];
    } else if (code > 10 && code < 20 && mathFloor(code) === code) {
        result = "AltFont" + (code - 10);
    } else {
        let index = code % 10;
        let base = code - index;
        let name = BASE_COLORS[index];
        if (name && (base % CsiOffsets.BrightDelta === CsiOffsets.Fg || base % CsiOffsets.BrightDelta === CsiOffsets.Bg) && base < 110) {
            // 30-37 / 40-47 and 90-97 / 100-107, where 90 and 100 are FgGray and BgGray
            result = (base % CsiOffsets.BrightDelta === CsiOffsets.Fg ? "Fg" : "Bg") +
                (base > CsiOffsets.BrightDelta ? (index ? "Bright" + name : "Gray") : name);
        }
    }

    return result;
}
