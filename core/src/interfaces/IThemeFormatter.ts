/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

/**
 * A theme specific formatter for a color or style, which is returned by {@link ITheme.getFormatter}.
 * It provides a method to format a string with the color or style (e.g. with ANSI escape codes or
 * HTML), and a toString method that returns the code to turn it on when the color or style is used
 * as a string.
 * @since 0.2.0
 */
export interface IThemeFormatter {
    /**
     * Formats the string with the color or style, turning it off again afterwards. The colors and styles always
     * pass a string (null and undefined are an empty string, any other value is its string), and the formatters of
     * the predefined themes (and of {@link createAnsiFormatter}) format any other value in the same way.
     * @param value - The string to format.
     * @returns The formatted string.
     */
    format: (value: string) => string;

    /**
     * Returns the code that turns on the color or style, used when the color or style is used
     * as a string (e.g. `${red}`).
     * @returns The code, e.g. the ANSI escape code.
     */
    toString: () => string;
}