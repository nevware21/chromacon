/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isArray, isFunction, isObject, isStrictNullOrUndefined, isString } from "@nevware21/ts-utils";
import { IPromise } from "@nevware21/ts-async";
import { ITheme } from "../interfaces/ITheme";
import { _cancelThemeRequests, _getThemeRegistry, _notifyThemeListeners, _themeKey } from "../internal/themeRegistry";
import { ANSI_THEME } from "./ansiTheme";
import { _activateTheme, _findTheme, _getActiveThemeDef, _initActivator, _setActiveTheme } from "./_activeTheme";
import { _requestTheme, ThemeDoneFn, ThemeNotAvailableFn } from "./_requestTheme";

function _isOptionalFn(value: any): boolean {
    return isStrictNullOrUndefined(value) || isFunction(value);
}

function _isTheme(value: any): value is ITheme {
    // A theme doesn't need any of the functions, but those it has must be functions
    return isObject(value) && !isArray(value) && _isOptionalFn((value as ITheme).getFormatter) &&
        _isOptionalFn((value as ITheme).detector) && _isOptionalFn((value as ITheme).formatText);
}

/**
 * Register (or remove) a named theme so that it can be selected by name with {@link setTheme} or
 * {@link requestTheme}, the names are not case sensitive and the built-in `ansi` theme may be replaced.
 * The theme packages (e.g. `@nevware21/chromacon-html`) register their themes when they are loaded.
 *
 * The registered themes are shared by every copy of chromacon (via the global object), so a theme can be
 * registered before or after the core is loaded, and any pending {@link requestTheme} for the name is
 * completed when the theme is registered. Registering the same theme again with the same name does nothing.
 * @param name - The name of the theme, a name that is not a string is ignored.
 * @param theme - The theme to register, or null to remove the named theme, any other value that is
 * not a theme (including undefined, or an object with a `getFormatter`, `detector` or `formatText`
 * that is not a function) is ignored.
 * @since 0.2.0
 * @example
 * ```ts
 * import { registerTheme, setTheme } from "@nevware21/chromacon";
 * import { createHtmlTheme } from "@nevware21/chromacon-html";
 *
 * registerTheme("html-inline", createHtmlTheme({ inlineStyles: true }));
 * setTheme("html-inline");
 * ```
 */
export function registerTheme(name: string, theme: ITheme | null): void {
    if (isString(name)) {
        let registry = _getThemeRegistry();
        let key = _themeKey(name);
        if (_isTheme(theme)) {
            // Registering the same theme again does nothing, so that the theme's own code (e.g. a colorLevel getter
            // that registers it again) doesn't use it for the other pending requests while a request is using it
            if (registry.t[key] !== theme) {
                registry.t[key] = theme;

                // Complete the pending theme requests
                _notifyThemeListeners(key);
            }
        } else if (theme === null) {
            delete registry.t[key];
        }
    }
}

/**
 * Set the active theme that all colors and styles use to format text, either by passing the
 * theme or the name of the built-in `ansi` theme or a registered theme (e.g. `html` when the
 * `@nevware21/chromacon-html` package is loaded). When the named theme is not available (registered)
 * the default ANSI theme is used, use {@link requestTheme} to wait for a theme that is loaded later.
 *
 * Changing to a different theme uses the color level and detector of the new theme, unless they were
 * set with {@link setColorLevel} or {@link setColorDetector}, which are kept (up to the theme's own color
 * level) until they're reset, and setting the active theme again keeps the current color level. Setting
 * a theme (even the current one)
 * fails the pending {@link requestTheme} requests of this copy of chromacon and of the request bundle.
 * @param theme - The theme or the theme name, null / undefined restores the default ANSI theme.
 * @returns True if the theme was set, false when the named theme is not available (and the default
 * ANSI theme is used instead) or the value is not a theme or a name (and the theme is not changed), a
 * theme's `getFormatter`, `detector` and `formatText` must be functions (when it has them).
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red } from "@nevware21/chromacon";
 * import "@nevware21/chromacon-html";   // Registers the "html" theme
 *
 * setTheme("html");       // or setTheme(HTML_THEME) from "@nevware21/chromacon-html"
 * red("Error");           // '<span class="nwchroma-fg-1">Error</span>'
 *
 * setTheme();             // Restore the default ANSI theme
 * red("Error");           // "\x1b[31mError\x1b[39m" (when colors are supported)
 * ```
 */
export function setTheme(theme?: ITheme | string | null): boolean {
    // Before the theme is set, as the theme of a completed request from the request bundle is used when the activator
    // is added (when this copy of chromacon is first used)
    _initActivator();

    let themeDef: ITheme | null = isStrictNullOrUndefined(theme) ? ANSI_THEME : (_isTheme(theme) ? theme : null);
    let newTheme = themeDef;
    if (isString(theme)) {
        // Use the default theme when the named theme is not available
        themeDef = _findTheme(_themeKey(theme));
        newTheme = themeDef || ANSI_THEME;
    }

    if (newTheme) {
        if (newTheme !== _getActiveThemeDef()) {
            _setActiveTheme(newTheme);
        }

        // Fail the pending theme requests of this copy of chromacon (and of the request bundle), so they don't
        // replace this theme when their theme is registered later, after the theme is set so that a theme that their
        // callbacks set (or request) replaces it
        _cancelThemeRequests(_activateTheme);
    }

    return !!themeDef;
}

/**
 * Returns the active theme, which is readonly as the registered themes are shared (and the exported themes, e.g.
 * {@link ANSI_THEME}, are frozen).
 * @returns The active theme, {@link ANSI_THEME} unless changed with {@link setTheme} or {@link requestTheme}.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, getTheme } from "@nevware21/chromacon";
 * import { HTML_THEME } from "@nevware21/chromacon-html";
 *
 * setTheme("html");
 * getTheme() === HTML_THEME; // true
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function getTheme(): Readonly<ITheme> {
    _initActivator();
    return _getActiveThemeDef();
}

/**
 * Request that the named theme is used, waiting for it to be registered when it's not available yet,
 * for example when the theme's package or script is loaded later (or on demand). When the theme is
 * already available it is used immediately and the `doneCb` is called (or the promise is resolved)
 * synchronously, before this function returns.
 *
 * When the theme is not available, the default ANSI theme is used until it is, and the `notAvailableCb`
 * is called so that the app can load the theme (e.g. by loading the theme's script). The theme is used
 * as soon as it is registered. The request fails (with the reason) when a theme is set (or another theme
 * is requested) by this copy of chromacon first, which fails it immediately and uses that theme, when the
 * timeout expires, or when the `notAvailableCb` throws (or returns a rejected promise), which keep the
 * default theme. A theme that throws when it's set (e.g. a `colorLevel` getter that throws), whether it's already
 * available or registered later, also fails the request with the error (rather than throwing), and doesn't change
 * the theme, while an error that its `getFormatter()` throws when a color or style is formatted (after the request
 * is done) is thrown by that color or style.
 * In node, a request with a `doneCb` doesn't keep the process running while it waits.
 *
 * Any colors and styles that are used before the theme is available use the default theme, so when
 * only the requested theme should be used, wait for it to be available (with a timeout that suits the
 * app) before formatting any text, or ensure that the theme is loaded first.
 *
 * The registered themes and the pending requests are shared (via the global object) by every copy of
 * chromacon, so they work regardless of the order that the packages or scripts are loaded. The theme is
 * used by this copy of chromacon, like {@link setTheme}, and only this copy (or the request bundle) can fail
 * the request. A script can also request a theme before (or without) chromacon with the request bundle
 * (`chromacon-request.min.js`), which has the same `requestTheme` and uses the theme with every copy of
 * chromacon that is (or will be) loaded.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * available yet, for example to load it.
 * @param doneCb - Function that is called when the theme is used, or when the request fails (with the reason).
 * @param timeout - Optional time (in milliseconds) to wait for the theme to be registered, defaults to
 * 30 seconds (to allow a script to load over a slow connection), 0 (or less, or `Infinity`) waits without a
 * timeout, and a longer timeout than the longest timer delay (about 24.8 days) waits for the longest delay. A value
 * that is not a number (or is `NaN`) uses the default, and in a runtime without timers there is no timeout.
 * @since 0.2.0
 * @example
 * ```ts
 * import { requestTheme, red } from "@nevware21/chromacon";
 *
 * requestTheme("html", (name) => {
 *     // Load the theme's script, which registers the "html" theme when it's loaded
 *     let script = document.createElement("script");
 *     script.src = "https://cdn.jsdelivr.net/npm/@nevware21/chromacon-html@0.2/bundle/es5/umd/chromacon-html.min.js";
 *     document.head.appendChild(script);
 * }, (isAvailable, reason) => {
 *     // The "html" theme is used, or it failed (and the default theme is still used)
 *     console.log(isAvailable ? red("Error") : "Failed: " + reason);
 * }, 10000);
 * ```
 */
export function requestTheme(name: string, notAvailableCb: ThemeNotAvailableFn | null | undefined, doneCb: ThemeDoneFn, timeout?: number): void;

/**
 * Request that the named theme is used, returning a promise that is resolved when the theme is used
 * or rejected (with the reason) when the theme fails to become available, see the other signature for
 * the details. When the theme is already available it is used immediately, and the promise is
 * resolved before this function returns.
 *
 * The promise is created with the `createPromise` of `@nevware21/ts-async`, so it uses ts-async's default
 * implementation, or the implementation that the app selects with the `setCreatePromiseImpl` of ts-async when
 * chromacon uses the same copy of ts-async as the app (e.g. from npm, when one copy of ts-async is installed). The
 * bundles include their own copy of ts-async, which always uses the default. In a runtime without timers it's
 * created with the `createSyncPromise` of ts-async, which calls its callbacks synchronously. A rejected promise that is
 * not waited for (or caught) is not reported as an unhandled rejection. In node, the timeout keeps the process
 * running until the promise is settled, so that code that waits for it always continues, use a shorter timeout
 * (or a `doneCb`) for a request that may never complete.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * available yet, for example to load it.
 * @param doneCb - Not used with this signature, pass null or undefined to return a promise.
 * @param timeout - Optional time (in milliseconds) to wait for the theme to be registered, defaults to
 * 30 seconds (to allow a script to load over a slow connection), 0 (or less, or `Infinity`) waits without a
 * timeout, and a longer timeout than the longest timer delay (about 24.8 days) waits for the longest delay. A value
 * that is not a number (or is `NaN`) uses the default, and in a runtime without timers there is no timeout.
 * @returns A promise that is resolved when the theme is used, or rejected when it fails.
 * @since 0.2.0
 * @example
 * ```ts
 * import { doAwait } from "@nevware21/ts-async";
 * import { requestTheme, red } from "@nevware21/chromacon";
 *
 * // Load the theme package on demand, and wait (up to 5 seconds) for it to be used
 * doAwait(requestTheme("green", () => import("@nevware21/chromacon-phosphor"), null, 5000), () => {
 *     console.log(red("Error"));  // A shade of green
 * }, (reason) => {
 *     // The theme is not available, the default theme is used
 * });
 * ```
 */
export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: null, timeout?: number): IPromise<void>;

/**
 * Request that the named theme is used, calling the `doneCb` when one is passed or returning a promise
 * when it's not (e.g. from a function that passes on its own optional callback), see the other signatures
 * for the details.
 * @param name - The name of the theme, e.g. `html` or `green`.
 * @param notAvailableCb - Optional function that is called (with the name) when the theme is not
 * available yet, for example to load it.
 * @param doneCb - Optional function that is called when the theme is used, or when the request fails.
 * @param timeout - Optional time (in milliseconds) to wait for the theme to be registered, see the other signatures.
 * @returns Without a `doneCb` the promise, otherwise undefined.
 * @since 0.2.0
 * @example
 * ```ts
 * import { requestTheme, ThemeDoneFn } from "@nevware21/chromacon";
 *
 * function useTheme(name: string, doneCb?: ThemeDoneFn) {
 *     return requestTheme(name, null, doneCb);
 * }
 * ```
 */
export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: ThemeDoneFn | null, timeout?: number): IPromise<void> | undefined;

export function requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: ThemeDoneFn | null, timeout?: number): IPromise<void> | undefined {
    // Use the requested theme with this copy of chromacon, after the activator is added (which may complete pending
    // requests)
    _initActivator();
    return _requestTheme(name, notAvailableCb, doneCb, timeout, _activateTheme);
}
