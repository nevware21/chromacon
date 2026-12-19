/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { asString, isStrictNullOrUndefined } from "@nevware21/ts-utils";
import { ChromaColor } from "../interfaces/types";
import { DEFAULT_RESET, EMPTY_STRING } from "./consts";
import { IColorDef } from "../interfaces/IColorDef";
import { IThemeFormatter } from "../interfaces/IThemeFormatter";
import { _activeTheme } from "../theme/_activeTheme";
import { ColorLevel } from "../enums/ColorLevel";
import { setToString } from "./setToString";
import { _ISystemTheme } from "../interfaces/_ISystemTheme";
import { _IListener } from "../interfaces/_IListener";

function _getFormatter(theme: _ISystemTheme, color: IColorDef, reset: IColorDef): IThemeFormatter {
    return theme.f(theme.l, color, reset);
}

/**
 * Creates a CSI color code
 * @param color The color to create
 * @param reset The color to reset to
 * @returns The CSI color code
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createCsiColor(color: IColorDef, reset: IColorDef = DEFAULT_RESET): ChromaColor {
    let themeFormatter: IThemeFormatter | null = null;
    let formatterTheme: _ISystemTheme | null = null;
    let listener: _IListener | null = null;

    let _initFormatter = (theme: _ISystemTheme) => {
        if (theme !== formatterTheme) {
            // First use or the active theme has been replaced, create the formatter first so that it's
            // retried on the next use if the theme throws, then stop listening to the previous theme
            let formatter = _getFormatter(theme, color, reset);
            listener && listener.r();
            formatterTheme = theme;
            themeFormatter = formatter;
            // Add listener to recreate the cached formatter on its next use when the theme (color level) changes,
            // which is also retried if the theme throws
            listener = theme.w(() => {
                formatterTheme = null;
            });
        }
    };

    function format(value: string): string {
        // Format null and undefined as an empty string, so that they don't throw or show as "null" with any theme, and
        // any other value as its string (at every color level, and with every theme)
        let result = isStrictNullOrUndefined(value) ? EMPTY_STRING : asString(value);
        let currentTheme = _activeTheme.v;
        let colorLevel = currentTheme.l;
        if (colorLevel !== ColorLevel.None) {
            _initFormatter(currentTheme);

            result = themeFormatter ? themeFormatter.format(result) : result;
        } else if (currentTheme.t) {
            // Without colors or styles, the theme may still need to format (e.g. escape) the text
            result = currentTheme.t(result);
        }

        return result;
    }

    function _toString(): string {
        let result: string = EMPTY_STRING;
        let currentTheme = _activeTheme.v;
        let colorLevel = currentTheme.l;
        if (colorLevel !== ColorLevel.None) {
            _initFormatter(currentTheme);

            result = themeFormatter ? themeFormatter.toString() : EMPTY_STRING;
        }

        return result;
    }

    setToString(format, _toString);

    return format as ChromaColor;
}