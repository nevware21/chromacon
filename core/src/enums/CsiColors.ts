/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

/**
 * The offsets of the SGR color codes, used by {@link IBaseColor} to form the code of a basic
 * color, e.g. `CsiOffsets.Fg + CsiBaseColors.Red` is the SGR code 31.
 * This is a `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime: use the
 * values in JavaScript (or in TypeScript with `isolatedModules`, e.g. with esbuild, Vite or swc).
 * @since 0.2.0
 * @example
 * ```ts
 * import { CsiOffsets, CsiBaseColors, getSgrName } from "@nevware21/chromacon";
 *
 * CsiOffsets.Fg + CsiBaseColors.Red;                // 31
 * getSgrName(CsiOffsets.Bg + CsiBaseColors.Red);    // "BgRed"
 * ```
 */
export const enum CsiOffsets {
    /**
     * No offset.
     */
    None = 0,

    /**
     * The foreground (text) colors 30-37 (and the bright colors 90-97).
     */
    Fg = 30,

    /**
     * The background colors 40-47 (and the bright colors 100-107).
     */
    Bg = 40,

    /**
     * The difference between the codes of a normal and a bright color (e.g. 31 and 91).
     */
    BrightDelta = 60
    // FgBright = 90,
    // BgBright = 100
}

/**
 * The basic colors, as the value added to {@link CsiOffsets.Fg} or {@link CsiOffsets.Bg} to form
 * the SGR color code, 0-7 for the normal colors and 60-67 for the bright colors (with
 * {@link CsiOffsets.BrightDelta}), e.g. `CsiBaseColors.BrightRed + CsiOffsets.Fg` is 91.
 * This is a `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime: use the
 * values in JavaScript (or in TypeScript with `isolatedModules`, e.g. with esbuild, Vite or swc).
 * @since 0.2.0
 * @example
 * ```ts
 * import { CsiBaseColors, CsiOffsets, getSgrName } from "@nevware21/chromacon";
 *
 * CsiBaseColors.BrightRed + CsiOffsets.Fg;              // 91
 * getSgrName(CsiOffsets.Fg + CsiBaseColors.BrightRed);  // "FgBrightRed"
 * ```
 */
export const enum CsiBaseColors {
    /**
     * Black, SGR 30 (text) or 40 (background).
     */
    Black = 0,

    /**
     * Red, SGR 31 (text) or 41 (background).
     */
    Red = 1,

    /**
     * Green, SGR 32 (text) or 42 (background).
     */
    Green = 2,

    /**
     * Yellow, SGR 33 (text) or 43 (background).
     */
    Yellow = 3,

    /**
     * Blue, SGR 34 (text) or 44 (background).
     */
    Blue = 4,

    /**
     * Magenta, SGR 35 (text) or 45 (background).
     */
    Magenta = 5,

    /**
     * Cyan, SGR 36 (text) or 46 (background).
     */
    Cyan = 6,

    /**
     * White, SGR 37 (text) or 47 (background).
     */
    White = 7,

    /**
     * Grey (bright black), SGR 90 (text) or 100 (background).
     */
    // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
    Grey = CsiOffsets.BrightDelta + CsiBaseColors.Black,

    /**
     * Gray (bright black), SGR 90 (text) or 100 (background).
     */
    // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
    Gray = CsiOffsets.BrightDelta + CsiBaseColors.Black,

    /**
     * Bright red, SGR 91 (text) or 101 (background).
     */
    BrightRed = CsiOffsets.BrightDelta + CsiBaseColors.Red,

    /**
     * Bright green, SGR 92 (text) or 102 (background).
     */
    BrightGreen = CsiOffsets.BrightDelta + CsiBaseColors.Green,

    /**
     * Bright yellow, SGR 93 (text) or 103 (background).
     */
    BrightYellow = CsiOffsets.BrightDelta + CsiBaseColors.Yellow,

    /**
     * Bright blue, SGR 94 (text) or 104 (background).
     */
    BrightBlue = CsiOffsets.BrightDelta + CsiBaseColors.Blue,

    /**
     * Bright magenta, SGR 95 (text) or 105 (background).
     */
    BrightMagenta = CsiOffsets.BrightDelta + CsiBaseColors.Magenta,

    /**
     * Bright cyan, SGR 96 (text) or 106 (background).
     */
    BrightCyan = CsiOffsets.BrightDelta + CsiBaseColors.Cyan,

    /**
     * Bright white, SGR 97 (text) or 107 (background).
     */
    BrightWhite = CsiOffsets.BrightDelta + CsiBaseColors.White
}

/**
 * The 16 basic colors as the indexes (0-15) of the 256 color palette, as used by the extended
 * color codes (`38;5;n` and `48;5;n`).
 * This is a `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime: use the
 * values in JavaScript (or in TypeScript with `isolatedModules`, e.g. with esbuild, Vite or swc).
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansi256ToRgb, Csi256BaseColors } from "@nevware21/chromacon";
 *
 * ansi256ToRgb(Csi256BaseColors.BrightRed);
 * //=> { r: 255, g: 0, b: 0 }
 * ```
 */
export const enum Csi256BaseColors {
    /**
     * Black, the same as SGR 30 (text) or 40 (background).
     */
    Black = 0,

    /**
     * Red, the same as SGR 31 (text) or 41 (background).
     */
    Red = 1,

    /**
     * Green, the same as SGR 32 (text) or 42 (background).
     */
    Green = 2,

    /**
     * Yellow, the same as SGR 33 (text) or 43 (background).
     */
    Yellow = 3,

    /**
     * Blue, the same as SGR 34 (text) or 44 (background).
     */
    Blue = 4,

    /**
     * Magenta, the same as SGR 35 (text) or 45 (background).
     */
    Magenta = 5,

    /**
     * Cyan, the same as SGR 36 (text) or 46 (background).
     */
    Cyan = 6,

    /**
     * White, the same as SGR 37 (text) or 47 (background).
     */
    White = 7,

    /**
     * Grey (bright black), the same as SGR 90 (text) or 100 (background).
     */
    // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
    Grey = 8,

    /**
     * Gray (bright black), the same as SGR 90 (text) or 100 (background).
     */
    // eslint-disable-next-line @typescript-eslint/no-duplicate-enum-values
    Gray = 8,

    /**
     * Bright red, the same as SGR 91 (text) or 101 (background).
     */
    BrightRed = 9,

    /**
     * Bright green, the same as SGR 92 (text) or 102 (background).
     */
    BrightGreen = 10,

    /**
     * Bright yellow, the same as SGR 93 (text) or 103 (background).
     */
    BrightYellow = 11,

    /**
     * Bright blue, the same as SGR 94 (text) or 104 (background).
     */
    BrightBlue = 12,

    /**
     * Bright magenta, the same as SGR 95 (text) or 105 (background).
     */
    BrightMagenta = 13,

    /**
     * Bright cyan, the same as SGR 96 (text) or 106 (background).
     */
    BrightCyan = 14,

    /**
     * Bright white, the same as SGR 97 (text) or 107 (background).
     */
    BrightWhite = 15
}

/**
 * The SGR (Select Graphic Rendition) codes of the colors and styles, use {@link getSgrName} to
 * get the name of a code at runtime.
 * This is a `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime: use the
 * values in JavaScript (or in TypeScript with `isolatedModules`, e.g. with esbuild, Vite or swc).
 * @since 0.1.0
 */
export const enum CSIColors {
    Reset = 0,              // Reset / Normal all attributes off

    // Attributes
    Bold = 1,               // As with the dim attribute the color change is a PC (SCP / CGA) invention. It is widely supported, but the intensity of the color is not. It is best used with the primary font.
    Dim = 2,                // May be implemented as a light font weight in some cases
    Italic = 3,             // Not widely supported. Sometimes treated as inverse.
    Underline = 4,          // Single Underline
    Blink = 5,              // Slow Blink less than 150 per minute
    RapidBlink = 6,         // MS-Dos Ansi.sys 150+ per minute, Not widely supported
    Inverse = 7,            // Swap foreground and background colors (not widely supported)
    Hidden = 8,             // Hidden (Concealed) Not widely supported
    Strikethrough = 9,      // Strikethrough or crossed-out

    // Fonts
    PrimaryFont = 10,
    AltFont1 = 11,
    AltFont2 = 12,
    AltFont3 = 13,
    AltFont4 = 14,
    AltFont5 = 15,
    AltFont6 = 16,
    AltFont7 = 17,
    AltFont8 = 18,
    AltFont9 = 19,
    Fraktur = 20,           // Rarely supported


    DoubleUnderline = 21,   // Double Underline (ECMA-48), but instead disables bold intensity on several terminals (including linux kernals console before 4.1.7)
    NormalIntensity = 22,   // Neither bold not dim; color changes where intensity is implemented as such
    NotItalic = 23,         // Not italic, not Fraktur
    NotUnderline = 24,      // Not singly or doubly underlined
    NotBlink = 25,          // Steady (not blinking)
    ProportionalSpacing = 26,   // Select Proportional Spacing (not known to be used on terminals)
    NotInverse = 27,        // Disable inverse (reverse) video
    NotHidden = 28,         // Reveal (hidden / conceal off)
    NotStrikethrough = 29,  // Disable strikethrough / crossed-out

    // Foreground Colors
    FgBlack = CsiOffsets.Fg + CsiBaseColors.Black,
    FgRed = CsiOffsets.Fg + CsiBaseColors.Red,
    FgGreen = CsiOffsets.Fg + CsiBaseColors.Green,
    FgYellow = CsiOffsets.Fg + CsiBaseColors.Yellow,
    FgBlue = CsiOffsets.Fg + CsiBaseColors.Blue,
    FgMagenta = CsiOffsets.Fg + CsiBaseColors.Magenta,
    FgCyan = CsiOffsets.Fg + CsiBaseColors.Cyan,
    FgWhite = CsiOffsets.Fg + CsiBaseColors.White,

    SetFgColor = 38,        // 8 or 24-bit color mode foreground
    FgDefault = 39,         // Default text color (implementation defined)
    
    FgGray = CsiOffsets.Fg + CsiBaseColors.Gray,
    FgGrey = CsiOffsets.Fg + CsiBaseColors.Gray,
    FgBrightRed = CsiOffsets.Fg + CsiBaseColors.BrightRed,
    FgBrightGreen = CsiOffsets.Fg + CsiBaseColors.BrightGreen,
    FgBrightYellow = CsiOffsets.Fg + CsiBaseColors.BrightYellow,
    FgBrightBlue = CsiOffsets.Fg + CsiBaseColors.BrightBlue,
    FgBrightMagenta = CsiOffsets.Fg + CsiBaseColors.BrightMagenta,
    FgBrightCyan = CsiOffsets.Fg + CsiBaseColors.BrightCyan,
    FgBrightWhite = CsiOffsets.Fg + CsiBaseColors.BrightWhite,
    
    // Background Colors
    BgBlack = CsiOffsets.Bg + CsiBaseColors.Black,
    BgRed = CsiOffsets.Bg + CsiBaseColors.Red,
    BgGreen = CsiOffsets.Bg + CsiBaseColors.Green,
    BgYellow = CsiOffsets.Bg + CsiBaseColors.Yellow,
    BgBlue = CsiOffsets.Bg + CsiBaseColors.Blue,
    BgMagenta = CsiOffsets.Bg + CsiBaseColors.Magenta,
    BgCyan = CsiOffsets.Bg + CsiBaseColors.Cyan,
    BgWhite = CsiOffsets.Bg + CsiBaseColors.White,

    SetBgColor = 48,       // 8/24-bit color mode background
    BgDefault = 49,        // Default background color  (implementation specific)
    
    BgGray = CsiOffsets.Bg + CsiBaseColors.Gray,
    BgGrey = CsiOffsets.Bg + CsiBaseColors.Gray,
    BgBrightRed = CsiOffsets.Bg + CsiBaseColors.BrightRed,
    BgBrightGreen = CsiOffsets.Bg + CsiBaseColors.BrightGreen,
    BgBrightYellow = CsiOffsets.Bg + CsiBaseColors.BrightYellow,
    BgBrightBlue = CsiOffsets.Bg + CsiBaseColors.BrightBlue,
    BgBrightMagenta = CsiOffsets.Bg + CsiBaseColors.BrightMagenta,
    BgBrightCyan = CsiOffsets.Bg + CsiBaseColors.BrightCyan,
    BgBrightWhite = CsiOffsets.Bg + CsiBaseColors.BrightWhite,

    DisableProportionalSpacing = 50,    // Not supported by most terminals
    Framed = 51,                        // Implemented as "emoji variation selector" in mintty
    Encircled = 52,                     // Implemented as "emoji variation selector" in mintty
    Overlined = 53,                     // Not supported in terminal.app
    NotFramed = 54,
    NotOverlined = 55,
    
    UlColor = 58,                       // Not standardized
    UlDefaultColor = 59,                // Not standardized

    Superscript = 73,                   // Only supported in mintty
    Subscript = 74,                     // Only supported in mintty
    NotSuperSubScript = 75,             // Only supported in mintty
}

