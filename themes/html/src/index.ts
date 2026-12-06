/*
 * @nevware21/chromacon-html
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { registerTheme } from "@nevware21/chromacon";
import { HTML_THEME } from "./htmlTheme";

export { ansiToHtml, createAnsiToHtmlParser, IAnsiToHtmlOptions, IAnsiToHtmlParser, IHtmlStyleOptions } from "./ansiToHtml";
export { HTML_THEME, createHtmlTheme, IHtmlThemeOptions } from "./htmlTheme";

// Register the "html" theme as soon as the package is loaded, so that it's available by name (e.g. setTheme("html"))
// and any pending requestTheme("html") is completed
registerTheme("html", HTML_THEME);
