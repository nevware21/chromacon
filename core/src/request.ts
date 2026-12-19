/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// The entry of the request bundle (chromacon-request.js), which only includes requestTheme so that a script
// can request a theme before (or without) chromacon being loaded, the requested theme is used by the copies
// of chromacon that are (or will be) loaded, via the shared theme registry on the global object

import { IPromise } from "@nevware21/ts-async";
import { _requestTheme, ThemeDoneFn, ThemeNotAvailableFn } from "./theme/_requestTheme";

export { ThemeNotAvailableFn, ThemeDoneFn } from "./theme/_requestTheme";

/**
 * Request that the named theme is used by chromacon, which may not be loaded yet, see the `requestTheme` of
 * `@nevware21/chromacon` for the details. The request is done when the theme is registered and a copy of
 * chromacon is loaded (and uses the theme), so the timeout also covers chromacon not being loaded. The theme
 * is then also used by the copies of chromacon that are loaded (or first used) later, until another theme is
 * requested with the request bundle. Any copy of chromacon setting a theme (or requesting another theme) first,
 * or a request for another theme with the request bundle, fails the request. When the theme throws as a copy of
 * chromacon uses it, the other copies still use it, and the request fails with the (first) error, so the copies
 * that are loaded later don't use it.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * registered yet, for example to load it.
 * @param doneCb - Function that is called when the theme is used, or when the request fails (with the reason).
 * @param timeout - Optional time (in milliseconds) to wait, defaults to 30 seconds, 0 (or less, or `Infinity`) waits without
 * a timeout, a longer timeout than the longest timer delay (about 24.8 days) waits for the longest delay, a value that
 * is not a number (or is `NaN`) uses the default, and in a runtime without timers there is no timeout.
 * @since 0.2.0
 */
export function requestTheme(name: string, notAvailableCb: ThemeNotAvailableFn | null | undefined, doneCb: ThemeDoneFn, timeout?: number): void;

/**
 * Request that the named theme is used by chromacon, which may not be loaded yet, returning a promise that is
 * resolved when the theme is used or rejected (with the reason) when it fails. The promise is created with the
 * `createPromise` of `@nevware21/ts-async`, the copy that the bundle includes, so it uses ts-async's default
 * implementation, or in a runtime without timers with its `createSyncPromise`, which calls its callbacks synchronously.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * registered yet, for example to load it.
 * @param doneCb - Not used with this signature, pass null or undefined to return a promise.
 * @param timeout - Optional time (in milliseconds) to wait, defaults to 30 seconds, 0 (or less, or `Infinity`) waits without
 * a timeout, a longer timeout than the longest timer delay (about 24.8 days) waits for the longest delay, a value that
 * is not a number (or is `NaN`) uses the default, and in a runtime without timers there is no timeout.
 * @returns A promise that is resolved when the theme is used, or rejected when it fails.
 * @since 0.2.0
 */
export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: null, timeout?: number): IPromise<void>;

/**
 * Request that the named theme is used by chromacon, which may not be loaded yet, calling the `doneCb` when one
 * is passed or returning a promise when it's not, see the other signatures.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * registered yet, for example to load it.
 * @param doneCb - Optional function that is called when the theme is used, or when the request fails.
 * @param timeout - Optional time (in milliseconds) to wait, see the other signatures.
 * @returns Without a `doneCb` the promise, otherwise undefined.
 * @since 0.2.0
 */
export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: ThemeDoneFn | null, timeout?: number): IPromise<void> | undefined;

export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: ThemeDoneFn | null, timeout?: number): IPromise<void> | undefined {
    // Use the requested theme with every copy of chromacon that is (or will be) loaded
    return _requestTheme(name, notAvailableCb, doneCb, timeout);
}
