/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrEvery, arrForEach, asString, isStrictNullOrUndefined, objFreeze, strEndsWith, strReplace, strSlice, strSplit, strStartsWith,
    strSubstring
} from "@nevware21/ts-utils";
import {
    AnsiColor, AnsiPalette, applySgr, ColorLevel, createAnsiFormatter, createSgrColorMapper, CsiBaseColors, CSIColors, CsiOffsets,
    getAnsiCsi, IAnsiStyle, IColorDef, ISgrColorMapper, ITheme, IThemeFormatter, setToString
} from "@nevware21/chromacon";
import {
    _copyPalette, _createNearest256, _phosphorColor, _phosphorLevel, _phosphorRgb, _phosphorShade, AMBER_PHOSPHOR, GREEN_PHOSPHOR, IPhosphor,
    WHITE_PHOSPHOR
} from "./phosphor";

const EMPTY_STRING = "";
const CSI = "\x1b[";

// The SGR sequences (7-bit or 8-bit CSI) in the value, their CSI and their parameters, and the next SGR sequence (to
// find the text after a sequence), as the core's mapper and formatters read them: a sequence with a private marker or
// an intermediate (e.g. `\x1b[>4;2m` or `\x1b[1 m`) is not an SGR sequence, the terminal ignores it (or does something
// else), so it's kept as is, and it's not the next SGR sequence
// eslint-disable-next-line no-control-regex
const SGR_SEQUENCE_REGEXP = /(\x1b\[|\x9b)([\d;:]*)m/g;
// eslint-disable-next-line no-control-regex
const NEXT_SGR_REGEXP = /(?:\x1b\[|\x9b)[\d;:]*m/g;

// With only the basic colors, the colors at or above this brightness level (see _phosphorLevel) use the bright color
const BRIGHT_LEVEL = 0.6;

// With only the basic colors, the colors below this brightness level are dim (faint)
const DIM_LEVEL = 0.47;

const DIM: IColorDef = { s: CSIColors.Dim };
const NORMAL_INTENSITY: IColorDef = { s: CSIColors.NormalIntensity };

// The nested sequences that only change the text or background color, dim or reverse video, which have
// no effect on a dim (reverse video) background, and the normal intensity (22) when the text isn't bold, which then
// only ends the dim (e.g. of a nested dim background, which the dim background restores)
const OVERRIDDEN_REGEXP = /^(?:[34][0-79]|9[0-7]|10[0-7]|2|7|22|27)$/;

// Marks the colors (e.g. of a lit background), to find the (nested) sequences that change (or reset) them
const LIT_COLOR: AnsiColor = { type: "basic", index: 0 };

// The default text color (39) of a marked dark text (30) in the SGR parameters, and a 256 color or true color (38, 48
// or 58) with its arguments (`5;n`, `2;r;g;b`, or the one argument of another mode, as the mapper reads them), which
// are kept, as its arguments are not codes (e.g. the `39` of `48;5;39;30`), while a `39;30` after it is a marked dark text
const DARK_MARK_REGEXP = /(^|;)(?:39;(?=30\b)|(0*[345]8;(?:0*5;[^;]*|0*2;[^;]*;[^;]*;[^;]*|[^;]*)))/g;

function _sgr(code: number): string {
    return CSI + code + "m";
}

/**
 * Returns the SGR code of the basic color (0-15) as the text or background color, or of the default color when it's
 * undefined, e.g. 0 is `30` (or `40`), 10 is `92` (or `102`) and undefined is `39` (or `49`).
 */
function _code(index: number | undefined, isBg: number): string {
    let idx = index as number;
    return EMPTY_STRING + ((isBg ? CsiOffsets.Bg : CsiOffsets.Fg) + (idx >= 0 ? (idx & 7) + (idx > 7 ? CsiOffsets.BrightDelta : 0) : 9));
}

/**
 * Returns the basic color (0-15) of the text or background color of the style, undefined for the default color.
 */
function _index(style: IAnsiStyle, isBg: number): number | undefined {
    let color = isBg ? style.bg : style.fg;
    return color && (color as { index: number }).index;
}

/**
 * Returns true when each of the SGR parameters (e.g. `39;32`, a color mapped by the theme) is overridden: with a lit
 * background only the text and background colors are (see OVERRIDDEN_REGEXP), and the normal intensity (22) isn't
 * overridden when the text is bold, as it also ends the bold.
 */
function _isOverridden(params: string, isLit?: boolean, isBold?: boolean): boolean {
    return arrEvery(strSplit(params, ";"), (param) => OVERRIDDEN_REGEXP.test(param) && !(isLit && +param < CsiOffsets.Fg) && !(isBold && +param === CSIColors.NormalIntensity));
}


/**
 * Returns the phosphor's basic color (1-7), a value of 30 or more uses its last digit (e.g. the
 * bright colors and the SGR color codes, 62 or 32) and any value that is then not 1-7 (such as
 * 0, black) uses white, so that the text is always visible.
 */
function _phosphorBasic(phosphor: IPhosphor): number {
    let basic = (phosphor && phosphor.basic) | 0;
    if (basic >= CsiOffsets.Fg) {
        basic %= 10;
    }

    return basic > 0 && basic <= CsiBaseColors.White ? basic : CsiBaseColors.White;
}

/**
 * Returns the value as a string, with null and undefined as an empty string (as with the colors and styles).
 */
function _asText(value: string): string {
    return isStrictNullOrUndefined(value) ? EMPTY_STRING : asString(value);
}

/**
 * Returns a formatter that wraps the value with the enable and disable sequences, after calling
 * the init function and passing each nested SGR sequence to the replacer, which returns the
 * sequence and the codes to restore after it. The restore codes are not added at the end of the
 * value, as the disable sequences follow. The string form is the enable sequences, and the extra codes.
 */
function _formatter(enable: string, disable: string, init: (() => void) | null, replacer: (seq: string, params: string) => string[], extra?: string): IThemeFormatter {
    let strForm = enable + (extra || EMPTY_STRING);
    return setToString({
        format: (value: string) => {
            init && init();
            value = _asText(value);
            return enable + strReplace(value, SGR_SEQUENCE_REGEXP, (seq: string, csi: string, params: string, offset: number) => {
                let result = replacer(seq, params);
                return result[0] + (offset + seq.length < value.length ? result[1] : EMPTY_STRING);
            }) + disable;
        }
    }, () => strForm);
}

/**
 * Returns a formatter for a dim background, as there is no dim background color it's shown in
 * reverse video with the dim (faint) phosphor. In reverse video the text color is shown as the
 * background and the background color as the text, so the nested sequences that change the text
 * or background color, dim or reverse video are dropped (or restored after) and the nested text
 * is always shown dark on the background. Its string form also resets the background, which is shown as the text, so
 * that the text after it isn't the color of a lit background (e.g. after the string form of a lit background).
 * @param basic - The phosphor's basic color (1-7)
 */
function _dimBackgroundFormatter(basic: number): IThemeFormatter {
    let colorCode = _sgr(CsiOffsets.Fg + basic);
    let dimCode = _sgr(CSIColors.Dim);
    let state: IAnsiStyle;

    return _formatter(_sgr(CSIColors.Inverse) + dimCode + colorCode,
        _sgr(CSIColors.FgDefault) + _sgr(CSIColors.NormalIntensity) + _sgr(CSIColors.NotInverse),
        () => {
            state = { inverse: true };
        },
        (seq: string, params: string) => {
            let restore = EMPTY_STRING;
            if (_isOverridden(params, false, state.bold)) {
                // Has no effect in reverse video with the background's shade, so re-nesting the formatted value adds
                // nothing inside it
                return [EMPTY_STRING, EMPTY_STRING];
            }

            // Restore the reverse video, dim and the shade after the other nested sequences (e.g. a reset)
            state.fg = { type: "basic", index: basic };
            state.dim = true;
            applySgr(state, params);
            if (!state.inverse) {
                restore += _sgr(CSIColors.Inverse);
                state.inverse = true;
            }

            if (!state.dim) {
                restore += dimCode;
            }

            if (!state.fg || state.fg.index !== basic) {
                restore += colorCode;
            }

            let bgReset = EMPTY_STRING;
            if (state.bg) {
                // A nested (e.g. 256 or true color) background would be shown as the text color, it's reset with
                // the sequence as the disable sequences don't reset the background (when it ends the value)
                bgReset = _sgr(CSIColors.BgDefault);
                delete state.bg;
            }

            return [seq + bgReset, restore];
        }, _sgr(CSIColors.BgDefault));
}

/**
 * Returns a formatter for a normal or bright background, using the background color. None of
 * the text shades are readable on the lit phosphor (the dim text depends on how the terminal
 * shows faint text, which is often blended with the background), so the nested text colors are
 * dropped and the text is always shown dark (black). The nested background colors are also
 * dropped, so that the dark text is never shown on a black background.
 * @param bgCode - The SGR code of the background color
 */
function _litBackgroundFormatter(bgCode: number): IThemeFormatter {
    let background = _sgr(bgCode);
    let dark = _sgr(CsiOffsets.Fg + CsiBaseColors.Black);

    return _formatter(background + dark, _sgr(CSIColors.FgDefault) + _sgr(CSIColors.BgDefault), null,
        (seq: string, params: string) => {
            if (_isOverridden(params, true)) {
                // Not readable on the lit background, so the text is always dark on the background
                return [EMPTY_STRING, EMPTY_STRING];
            }

            // Restore the background and the dark text after the other nested sequences that change
            // them, e.g. a reset or a 256 or true color
            let state: IAnsiStyle = { fg: LIT_COLOR, bg: LIT_COLOR };
            applySgr(state, params);
            return [seq, (state.bg !== LIT_COLOR ? background : EMPTY_STRING) + (state.fg !== LIT_COLOR ? dark : EMPTY_STRING)];
        });
}

/**
 * Returns a function that marks the formatter's own color in the formatted value with the 256 colors and true color:
 * it's written after the code of the default color (e.g. `\x1b[39;38;2;36;178;36m`), as the mapper writes the colors
 * that it maps (and remembers as its own, which it never forgets, there are only a few hundred shades, so they don't
 * accumulate with the other color definitions), so that it's not mapped again when the formatted value is nested in
 * another color or style. The mark is removed again (`unmark`) before the value is formatted, so that the formatter
 * finds its own enable code and doesn't write it again.
 * @param mapper - The mapper of the colors in the formatted text at the color level.
 * @param colorLevel - The color level.
 * @param colorDef - The color definition of the formatter.
 * @param formatter - The formatter of the color definition.
 */
function _ownMark(mapper: ISgrColorMapper, colorLevel: ColorLevel, colorDef: IColorDef, formatter: IThemeFormatter): (value: string, unmark?: boolean) => string {
    let enable = formatter.toString();
    let params = getAnsiCsi(colorDef, ColorLevel.Rgb);
    let ownParams = colorLevel >= ColorLevel.Ansi256 && params ? mapper.own(params) : EMPTY_STRING;
    let marked = ownParams ? CSI + ownParams + "m" : enable;

    return (value: string, unmark?: boolean) => value && enable && marked !== enable ? strSplit(value, unmark ? marked : enable).join(unmark ? enable : marked) : value;
}

/**
 * Returns a formatter that also dims the text of the color formatter, using a separate dim
 * sequence so that the nesting with the other colors and styles is restored as expected. A value that was already
 * formatted by it has its own enable and disable codes removed first, as neither formatter would find its code at the
 * edges of the value (each one finds the other's), so nesting it again doesn't change the value.
 */
function _dimFormatter(colorLevel: ColorLevel, formatter: IThemeFormatter): IThemeFormatter {
    let dimFormatter = createAnsiFormatter(colorLevel, DIM, NORMAL_INTENSITY);
    let enable = dimFormatter.toString() + formatter.toString();
    let disable = _sgr(CSIColors.FgDefault) + _sgr(CSIColors.NormalIntensity);

    return setToString({
        format: (value: string) => {
            value = _asText(value);
            if (strStartsWith(value, enable) && strEndsWith(value, disable)) {
                value = strSlice(value, enable.length, -disable.length);
            }

            return dimFormatter.format(formatter.format(value));
        }
    }, () => enable);
}

/**
 * Create a monochrome ANSI theme that shows every color as a shade of the phosphor color,
 * like a green screen or amber monitor. Styles (bold, underline, ...) are unchanged and the
 * shades adapt to the color level:
 * - `Rgb` uses the exact shade (`39;38;2;r;g;b`, see below)
 * - `Ansi256` uses the nearest of the 256 colors (`39;38;5;n`, 16-255) with the phosphor's hue
 * - `Basic` uses the phosphor's basic color for the text and the backgrounds, dim (faint) for
 * the darker shades and the bright variant for the brighter shades. As none of these shades
 * are readable on a lit background, the text nested in a background (other than black) is always shown dark. There
 * is no dim background color, so the dim backgrounds are shown in reverse video with the dim (faint)
 * phosphor, which depends on the terminal also dimming the reverse video background. Black text that isn't nested
 * in a background (or is nested in the black background) uses the dim phosphor color, so that no text is hidden.
 * The string form of a lit background also sets the dark text (e.g. `bgGreen + " PASS " + reset` is dark), and
 * after it the string form of the black background sets the phosphor's text, and of a dim background resets the
 * background (which reverse video shows as the text), so that the text after them isn't hidden. The
 * string form of a text color is written without the text, so it doesn't know the background, e.g. in
 * `bgGreen + black + " PASS " + reset` (or a template string) the text is the dim phosphor on the lit background
 * (1.2:1 to 5.2:1 with the green theme and the xterm palette, depending on how the terminal shows the faint text),
 * use the nested form `bgGreen(black(" PASS "))` (or wrap the output with `white()`, which maps it as the text in a
 * background). The code that ends the dim style of a darker shade also ends bold (and the end of a dim background ends
 * the reverse video), which their string form can't turn on again, e.g. the text after `red("b")` in
 * `bold + "a " + red("b") + " c" + reset` isn't bold, use the nested form `bold("a " + red("b") + " c")`.
 *
 * The colors of the escape codes in the formatted text (e.g. the output of another program, including
 * the 256 colors and true colors) are also shown as shades of the phosphor, a 256 color with the same shade as the
 * same true color. With the 256 colors and true color the shades (the theme's own and the mapped colors) are written
 * after the code of the default color (e.g. `\x1b[39;38;2;36;178;36m`, which a terminal shows the same as
 * `\x1b[38;2;36;178;36m`), which marks them, so they're not mapped again when they're nested. The theme's own colors
 * are never mapped again, and the mapped shades are remembered by their value (there are only a few hundred shades),
 * so a marked shade in the text (e.g. the output of another program with a phosphor theme) is kept when it's the same
 * as a shade that the theme has written, and shaded again otherwise. A color in the text that isn't marked is always
 * shaded, even when it's the same as one of the theme's shades (e.g. a grey with the white phosphor). With only the
 * basic colors the text colors use the normal or bright phosphor color (by their shade, a color written with the
 * phosphor's own normal or bright code is kept, as the theme's own colors are), and the text on a lit
 * background is dark. A background with black text on it (e.g. a badge, `30;42`, or `42` and `30` in
 * separate sequences, in either order) uses the normal or bright phosphor background, so it's lit (as the phosphor's
 * own normal and bright backgrounds are), and the other backgrounds use the black background, so that the phosphor's
 * text on it is always visible. The text and the background are mapped together by the original colors after each
 * sequence, so when the background changes or is reset (`49` or `0`), or the black text changes, also in another
 * sequence, the text is shown with the phosphor again. The dark text is always shown by its background, also when it's
 * marked (`39;30`), so it's never kept dark on another background.
 * The underline colors are also shown as shades of the phosphor with the 256 colors and true color (e.g.
 * `\x1b[58;2;36;178;36m`), and are removed with only the basic colors. Only the text formatted by chromacon is changed,
 * so wrap the whole output with a light color (e.g. `white(output)`) to also show the unformatted text (and its colors)
 * in the phosphor color.
 * @param phosphor - The phosphor, e.g. {@link GREEN_PHOSPHOR}, {@link AMBER_PHOSPHOR} or {@link WHITE_PHOSPHOR},
 * which is read when the theme is created.
 * @param palette - Optional hex colors (`#rgb` or `#rrggbb`) of the basic colors 0-15, an array or an object with
 * the `colors` (e.g. `LOW_LIGHT_PALETTE`), used for the brightness of the basic colors, defaults to
 * `DEFAULT_ANSI_PALETTE`. It's copied when the theme is created.
 * @returns A new theme which can be passed to `setTheme`.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red } from "@nevware21/chromacon";
 * import { createPhosphorTheme } from "@nevware21/chromacon-phosphor";
 *
 * // An orange gas plasma display, using red with only the basic colors
 * setTheme(createPhosphorTheme({ color: "#ff6a00", basic: 1 }));
 * console.log(red("Error"));
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createPhosphorTheme(phosphor: IPhosphor, palette?: AnsiPalette): ITheme {
    let phosphorRgb = _phosphorColor(phosphor);
    let basic = _phosphorBasic(phosphor);

    // A copy, so that later changes to the palette don't change some of the (cached) formatters
    let colors = _copyPalette(palette);

    // The mappers of the colors in the formatted text (e.g. the output of another program), for each color level
    let mappers: { [colorLevel: number]: ISgrColorMapper } = {};

    // The nearest 256 color with the phosphor's hue
    let nearest256 = _createNearest256(phosphorRgb);

    // With only the basic colors (see _mapBasic): the basic colors (0-15, undefined for the default color) of the text
    // and the background for the original colors after the sequence being mapped, the style of the mapped text,
    // whether text follows the sequence, and the colors that the sequence sets or resets (which are not LIT_COLOR)
    let target: (number | undefined)[];
    let mapped: IAnsiStyle;
    let hasText: boolean;
    let touched: IAnsiStyle;

    // The definition of the phosphor's shade of the color with the 256 colors or true color
    function _shadeDef(color: AnsiColor, kind: CSIColors, colorLevel: ColorLevel): IColorDef {
        let rgb = _phosphorRgb(phosphorRgb, _phosphorShade(color, kind === CSIColors.SetBgColor, colors));
        return { c: colorLevel === ColorLevel.Rgb ? [rgb.r, rgb.g, rgb.b] : nearest256(rgb), s: kind };
    }

    // Returns true when the color is set and black (no shade)
    function _isBlack(color: AnsiColor | undefined): boolean {
        return !!color && !_phosphorLevel(color, colors);
    }

    // Returns true when the color is the phosphor's normal or bright color (e.g. 32, 92, 42 or 102 with the green theme)
    function _isOwn(color: AnsiColor): boolean {
        return color.type === "basic" && (color.index & 7) === basic;
    }

    // Returns the phosphor's normal or bright color (0-15) of the color with only the basic colors, by its level, or
    // the same one for the phosphor's own color
    function _shade(color: AnsiColor): number {
        return basic + ((_isOwn(color) ? (color as { index: number }).index > 7 : _phosphorLevel(color, colors) >= BRIGHT_LEVEL) ? 8 : 0);
    }

    // Maps the colors in the text with only the basic colors. None of the phosphor's text is readable on a lit
    // background, so the text and the background are mapped together, by the original colors after each sequence: the
    // background is lit when it's the phosphor's normal or bright background, or another (not black) background with
    // black text (e.g. a badge of another program, also when its colors are set by separate sequences), and then the
    // text is dark (also the default text color). The other text uses the normal or bright phosphor color, and the
    // other backgrounds the black background. When text follows a sequence, the text and background colors that are
    // not the mapped colors of the original colors (e.g. the dark text after a background reset, `49`, or a background
    // lit by black text in a separate sequence) are also set, so that no text is hidden, in any order of the sequences.
    function _mapBasic(mapper: ISgrColorMapper, value: string): string {
        let original: IAnsiStyle = {};
        mapped = {};
        return strReplace(value, SGR_SEQUENCE_REGEXP, (seq: string, csi: string, params: string, offset: number) => {
            let end = offset + seq.length;
            NEXT_SGR_REGEXP.lastIndex = end;
            let next = NEXT_SGR_REGEXP.exec(value);
            let codes: string[] = [];
            hasText = end < (next ? next.index : value.length);

            // The dark text is only dark on a lit background, so its mark is removed (`39;30` is `30`), as the mapper
            // would keep a marked color that it remembers (e.g. after a badge) on any background
            params = strReplace(params, DARK_MARK_REGEXP, "$1$2");
            applySgr(original, params);
            touched = { fg: LIT_COLOR, bg: LIT_COLOR };
            applySgr(touched, params);
            let fg = original.fg;
            let bg = original.bg;
            let isLit = !!bg && !_isBlack(bg) && (_isOwn(bg) || _isBlack(fg));
            // A text color that is followed by another sequence isn't shown, so it's not made dark (which would be
            // marked, `39;30`, and then change again when it's nested), the sequence after it maps the text
            target = [isLit && (hasText || !next || _isBlack(fg)) ? 0 : fg && _shade(fg), isLit ? _shade(bg as AnsiColor) : bg && 0];

            let result = mapper.map(csi + params + "m");
            if (result) {
                // Without the mark of the dark text (see above), as it would be removed when the value is nested again
                codes.push(params = strReplace(strSubstring(result, csi.length, result.length - 1), DARK_MARK_REGEXP, "$1$2"));
                applySgr(mapped, params);
            }

            if (hasText) {
                arrForEach(target, (index, isBg) => {
                    if (_index(mapped, isBg) !== index) {
                        // e.g. a kept (marked) color, or the dark text after a background reset
                        codes.push(params = _code(index, isBg));
                        applySgr(mapped, params);
                    }
                });
            }

            return codes.length ? csi + codes.join(";") + "m" : EMPTY_STRING;
        });
    }

    function _mapper(colorLevel: ColorLevel): ISgrColorMapper {
        let mapper = mappers[colorLevel];
        if (!mapper) {
            mapper = mappers[colorLevel] = _newMapper(colorLevel);
            if (colorLevel >= ColorLevel.Ansi256) {
                // All of the theme's own colors (the basic text and background colors 30-37, 40-47, 90-97 and 100-107 of
                // core's formatters) are the mapper's own before any text is formatted, so that they're never mapped
                // again, whichever colors were used before. With only the basic colors the theme's own colors are not
                // mapped again (the replacer keeps them), and none are owned, as the dark text depends on the background.
                for (let code = 30; code < 108; code++) {
                    if (code % 10 < 8 && (code < 48 || code >= 90)) {
                        mapper.own("" + code);
                    }
                }
            }
        }

        return mapper;
    }

    function _newMapper(colorLevel: ColorLevel): ISgrColorMapper {
        return (createSgrColorMapper((color: AnsiColor, kind: CSIColors) => {
            if (colorLevel >= ColorLevel.Ansi256) {
                return getAnsiCsi(_shadeDef(color, kind, colorLevel), colorLevel);
            }

            // With only the basic colors there are no underline colors, and each color is the mapped text or background
            // color at the end of the sequence (see _mapBasic). When text follows, the other color is also set (the
            // background first, once) when the sequence doesn't set or reset it (when it does, _mapBasic sets it after
            // the sequence's own code, if needed) and it's not yet the mapped color, e.g. a background in an earlier
            // sequence that is lit by the black text, or the text that is dark on it
            let isBg = kind === CSIColors.SetBgColor ? 1 : 0;
            let result = _code(target[isBg], isBg);
            if (kind === CSIColors.UlColor) {
                return EMPTY_STRING;
            }

            if (hasText && (isBg ? touched.fg : touched.bg) === LIT_COLOR && _index(mapped, 1 - isBg) !== target[1 - isBg]) {
                applySgr(mapped, result = _code(target[1], 1) + ";" + _code(target[0], 0));
            }

            return result;
        }));
    }

    function _getFormatter(colorLevel: ColorLevel, colorDef: IColorDef, reset: IColorDef): IThemeFormatter {
        let style: IAnsiStyle = {};
        let isDim = false;
        let isBlackBg = false;

        // Resolve the color at full fidelity, styles and the default (reset) colors have no color
        applySgr(style, getAnsiCsi(colorDef, ColorLevel.Rgb));

        let color = style.fg || style.bg || style.ul;
        if (color && colorLevel) {
            let isBg = !!style.bg;

            // The same (dim, normal or bright) level for the text and the backgrounds
            let level = _phosphorLevel(color, colors);
            if (colorLevel >= ColorLevel.Ansi256) {
                colorDef = _shadeDef(color, style.fg ? CSIColors.SetFgColor : (isBg ? CSIColors.SetBgColor : CSIColors.UlColor), colorLevel);
            } else if (isBg) {
                if (level) {
                    return level < DIM_LEVEL ? _dimBackgroundFormatter(basic) :
                        _litBackgroundFormatter(CsiOffsets.Bg + basic + (level >= BRIGHT_LEVEL ? CsiOffsets.BrightDelta : 0));
                }

                colorDef = { c: { b: CsiBaseColors.Black, o: CsiOffsets.Bg } };
                isBlackBg = true;
            } else if (style.fg) {
                // Never black, so that the text is always visible, the darker shades are dim
                isDim = level < DIM_LEVEL;
                colorDef = { c: { b: basic + (level >= BRIGHT_LEVEL ? CsiOffsets.BrightDelta : 0), o: CsiOffsets.Fg } };
            }
        }

        let formatter = createAnsiFormatter(colorLevel, colorDef, reset);
        if (isBlackBg) {
            // The string form of the black background also sets the phosphor's text, so that the text after it isn't
            // dark (e.g. after the string form of a lit background), the text nested in it is mapped as it's formatted
            let strForm = formatter.toString() + _sgr(CsiOffsets.Fg + basic);
            formatter = setToString({ format: formatter.format }, () => strForm);
        }

        return isDim ? _dimFormatter(colorLevel, formatter) : formatter;
    }

    return {
        getFormatter: (colorLevel: ColorLevel, colorDef: IColorDef, reset: IColorDef): IThemeFormatter => {
            let formatter = _getFormatter(colorLevel, colorDef, reset);
            if (!colorLevel) {
                return formatter;
            }

            // Also show the colors in the formatted text (e.g. the output of another program) with the phosphor, the
            // original colors are only those of the text being formatted
            let mapper = _mapper(colorLevel);
            let mark = _ownMark(mapper, colorLevel, colorDef, formatter);
            return setToString({
                format: (value: string) => {
                    value = _asText(value);
                    let result = formatter.format(colorLevel < ColorLevel.Ansi256 && value ? _mapBasic(mapper, value) : mark(mapper.map(value), true));

                    // Formatted twice (except a full reset, which would only write its code again, or an empty value), as
                    // the core's formatter settles on the second pass: it removes the enable code that it wrote in front of
                    // the same code at the start of the value, and tidies up what it wrote for a compound code (e.g.
                    // `39;49`), so that the formatted value doesn't change when it's nested again
                    return mark(reset.s && value ? formatter.format(result) : result);
                }
            }, () => mark(formatter.toString()));
        }
    };
}

/**
 * A monochrome green screen ANSI theme, see {@link createPhosphorTheme} for the details.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red } from "@nevware21/chromacon";
 * import { GREEN_THEME } from "@nevware21/chromacon-phosphor";
 *
 * setTheme(GREEN_THEME); // or setTheme("green")
 * console.log(red("Error"));
 * ```
 */
export const GREEN_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPhosphorTheme(GREEN_PHOSPHOR));

/**
 * A monochrome amber screen ANSI theme, see {@link createPhosphorTheme} for the details.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red } from "@nevware21/chromacon";
 * import { AMBER_THEME } from "@nevware21/chromacon-phosphor";
 *
 * setTheme(AMBER_THEME); // or setTheme("amber")
 * console.log(red("Error"));
 * ```
 */
export const AMBER_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPhosphorTheme(AMBER_PHOSPHOR));

/**
 * A monochrome black and white screen ANSI theme, showing every color as a shade of grey, see
 * {@link createPhosphorTheme} for the details.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red } from "@nevware21/chromacon";
 * import { WHITE_THEME } from "@nevware21/chromacon-phosphor";
 *
 * setTheme(WHITE_THEME); // or setTheme("white")
 * console.log(red("Error"));
 * ```
 */
export const WHITE_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createPhosphorTheme(WHITE_PHOSPHOR));
