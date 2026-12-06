/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { ColorLevel } from "../enums/ColorLevel";
import { IColorDef } from "./IColorDef";
import { IThemeFormatter } from "./IThemeFormatter";

/**
 * A theme, which creates the formatters that all of the colors and styles (`red`, `bold`, ...)
 * use to format the text, see {@link setTheme}, {@link registerTheme} and {@link requestTheme}. The
 * built-in theme is {@link ANSI_THEME}, and the HTML, Markdown, low-light, color blind, green, amber, white and plain
 * themes are in the `@nevware21/chromacon-html`, `@nevware21/chromacon-markdown`, `@nevware21/chromacon-palette`,
 * `@nevware21/chromacon-phosphor` and `@nevware21/chromacon-plain` packages (or `@nevware21/chromacon-themes` for all
 * of them).
 * @since 0.2.0
 * @example
 * ```ts
 * import { ITheme, ColorLevel, setTheme, red } from "@nevware21/chromacon";
 *
 * const BRACKETS_THEME: ITheme = {
 *     colorLevel: ColorLevel.Basic,
 *     getFormatter: (colorLevel, color, reset) => ({
 *         format: (value: string) => "[" + value + "]",
 *         toString: () => ""
 *     })
 * };
 *
 * setTheme(BRACKETS_THEME);
 * red("Error");    // "[Error]"
 * ```
 */
export interface ITheme {
    /**
     * The color level the theme starts at, which is also its maximum color level. When set, the
     * environment (or the {@link ITheme.detector}) is only used after `setColorLevel(ColorLevel.AutoDetect)`,
     * when not set the color level of the environment is detected.
     */
    readonly colorLevel?: ColorLevel;

    /**
     * A function that detects the color level to use, when not set (or it returns an invalid level)
     * the color level supported by the environment (e.g. the terminal) is detected.
     * @returns The color level to use.
     */
    detector?: () => ColorLevel;

    /**
     * Get the formatter for the color or style, which is called once for each color and style
     * (and again when the color level changes). When not set, the text is not formatted.
     * @param colorLevel - The color level to format with.
     * @param color - The definition of the color or style to turn on.
     * @param reset - The definition of the color or style that turns it off again.
     * @returns The formatter used to format the text with the color or style.
     */
    getFormatter?(colorLevel: ColorLevel, color: IColorDef, reset: IColorDef): IThemeFormatter;

    /**
     * Formats the text when the color level is `ColorLevel.None`, which doesn't use any colors or styles (so the
     * formatters are not used), for example to escape the text of an HTML theme, or to remove the escape codes of a plain
     * text theme. When not set, the text is not changed. The text may include the output of an earlier call (e.g.
     * `bold(red(text))`), which must not be changed again (e.g. escaped twice).
     * @param value - The text.
     * @returns The formatted text.
     */
    formatText?(value: string): string;
}
