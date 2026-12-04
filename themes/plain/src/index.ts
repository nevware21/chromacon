/*
 * @nevware21/chromacon-plain
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { registerTheme } from "@nevware21/chromacon";
import { PLAIN_THEME } from "./plainTheme";

export { PLAIN_THEME } from "./plainTheme";

// Register the "plain" theme as soon as the package is loaded, so that it's available by name (e.g. setTheme("plain"))
// and any pending requestTheme("plain") is completed
registerTheme("plain", PLAIN_THEME);
