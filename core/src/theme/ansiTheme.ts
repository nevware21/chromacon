/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { objFreeze } from "@nevware21/ts-utils";
import { ITheme } from "../interfaces/ITheme";
import { createAnsiFormatter } from "../utils/ansiFormatter";

/*#__NO_SIDE_EFFECTS__*/
function createAnsiTheme(): ITheme {
    return {
        getFormatter: createAnsiFormatter
    };
}

/**
 * The default theme, which formats the colors and styles with ANSI escape codes at the detected
 * (or configured) color level, see {@link setColorLevel}.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, ANSI_THEME, red } from "@nevware21/chromacon";
 *
 * setTheme(ANSI_THEME); // or setTheme("ansi") or setTheme()
 * red("Error");         // "\x1b[31mError\x1b[39m" (when colors are supported)
 * ```
 */
export const ANSI_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createAnsiTheme());