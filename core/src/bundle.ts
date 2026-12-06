/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// The entry of the chromacon bundles (chromacon.js), which include everything so that adding the theme activator
// when the bundle is loaded doesn't affect tree-shaking (the npm modules add it when chromacon is first used)

import { safe, scheduleTimeout } from "@nevware21/ts-utils";
import { _initActivator } from "./theme/_activeTheme";

export * from "./index";

// Complete the theme requests (e.g. from the request bundle) that are waiting for chromacon to be loaded, once the
// bundle has finished loading so that their callbacks can use it (e.g. its global), using chromacon before then
// (e.g. formatting some text) completes them when it's first used, or right away without timers
if (safe(scheduleTimeout, [_initActivator, 0]).e) {
    _initActivator();
}
