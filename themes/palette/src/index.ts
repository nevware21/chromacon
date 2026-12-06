/*
 * @nevware21/chromacon-palette
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { registerTheme } from "@nevware21/chromacon";
import { COLOR_BLIND_THEME, LOW_LIGHT_THEME } from "./paletteTheme";

export {
    IPalette, LOW_LIGHT_PALETTE, COLOR_BLIND_PALETTE, LOW_LIGHT_THEME, COLOR_BLIND_THEME, createPaletteTheme, createPaletteColorMap
} from "./paletteTheme";

// Register the themes as soon as the package is loaded, so that they're available by name (e.g. setTheme("low-light"))
// and any pending requestTheme() for them is completed
registerTheme("low-light", LOW_LIGHT_THEME);
registerTheme("color-blind", COLOR_BLIND_THEME);
