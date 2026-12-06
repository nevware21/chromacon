/*
 * @nevware21/chromacon-markdown
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { registerTheme } from "@nevware21/chromacon";
import { MARKDOWN_THEME } from "./markdownTheme";

export {
    MARKDOWN_THEME, createMarkdownTheme, escapeMarkdown, getMarkdownHost, IMarkdownThemeOptions, MarkdownHost, setMarkdownHost,
    toMarkdownCell
} from "./markdownTheme";

// Register the "markdown" theme as soon as the package is loaded, so that it's available by name (e.g. setTheme("markdown"))
// and any pending requestTheme("markdown") is completed
registerTheme("markdown", MARKDOWN_THEME);
