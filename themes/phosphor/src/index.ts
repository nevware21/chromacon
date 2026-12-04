/*
 * @nevware21/chromacon-phosphor
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { registerTheme } from "@nevware21/chromacon";
import { AMBER_THEME, GREEN_THEME, WHITE_THEME } from "./phosphorTheme";

export { IPhosphor, GREEN_PHOSPHOR, AMBER_PHOSPHOR, WHITE_PHOSPHOR, createPhosphorColorMap } from "./phosphor";
export { GREEN_THEME, AMBER_THEME, WHITE_THEME, createPhosphorTheme } from "./phosphorTheme";

// Register the themes as soon as the package is loaded, so that they're available by name (e.g. setTheme("green"))
// and any pending requestTheme() for them is completed
registerTheme("green", GREEN_THEME);
registerTheme("amber", AMBER_THEME);
registerTheme("white", WHITE_THEME);
