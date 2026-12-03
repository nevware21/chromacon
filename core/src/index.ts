/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

export { ColorLevel } from "./enums/ColorLevel";
export { CSIColors, CsiBaseColors, Csi256BaseColors, CsiOffsets } from "./enums/CsiColors";
export {
    CsiStyle, ChromaStyle,
    CsiColor, ChromaColor
} from "./interfaces/types";

export { stripAnsi, replaceAnsi, ReplacerFn } from "./ansi/stripAnsi";
export { matchAnsi } from "./ansi/matchAnsi";
export { parseAnsi } from "./ansi/parseAnsi";
export { escapeAnsi } from "./ansi/escapeAnsi";
export {
    parseAnsiStyles, createAnsiStyleParser, applySgr, isSgrOff, AnsiColor, AnsiColorMap, IAnsiStyle, IAnsiStyledRun,
    IAnsiStyleParser
} from "./ansi/parseAnsiStyles";
export { ansi256ToRgb, rgbToAnsi256, ansiColorToCss, hexToRgb, DEFAULT_ANSI_PALETTE, AnsiPalette } from "./ansi/ansiColors";
export { createSgrColorMapper, ISgrColorMapper, SgrColorReplacerFn } from "./ansi/sgrColorMapper";
export { IRgb } from "./interfaces/IRgb";
export { getSgrName } from "./ansi/sgrCodes";

export { setTheme, getTheme, registerTheme, requestTheme } from "./theme/themes";
export { ThemeNotAvailableFn, ThemeDoneFn } from "./theme/_requestTheme";
export { ANSI_THEME } from "./theme/ansiTheme";
export { getAnsiCsi, createAnsiFormatter } from "./utils/ansiFormatter";
export { setToString } from "./utils/setToString";
export { ITheme } from "./interfaces/ITheme";
export { IThemeFormatter } from "./interfaces/IThemeFormatter";
export { IColorDef, IBaseColor } from "./interfaces/IColorDef";

export {
    setColorDetector, setColorLevel, getColorLevel,
    isColorSupported, isRgb256ColorSupported, isTrueColorSupported
} from "./utils/supported";

export {
    // Basic colors
    black, red, green, yellow, blue, magenta, cyan, white,
    gray, grey, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan, brightWhite,
    // Basic background colors
    bgBlack, bgRed, bgGreen, bgYellow, bgBlue, bgMagenta, bgCyan, bgWhite,
    bgGray, bgGrey, bgBrightRed, bgBrightGreen, bgBrightYellow, bgBrightBlue, bgBrightMagenta, bgBrightCyan, bgBrightWhite,

    ulColor, ulDefaultColor
} from "./ansi/colors";

export {
    // Reset to default
    reset,
    
    // Styles
    bold, dim, normal, italic, underline, blink, inverse, hidden, strikethrough,
    disableProportionalSpacing, framed, encircled, overlined, notFramed, notOverlined
} from "./ansi/styles";