/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrForEach, arrIndexOf, isFunction, isNumber, isString, ITimerHandler, mathMin, objHasOwnProperty, safe, scheduleTimeout
} from "@nevware21/ts-utils";
import { createPromise, createSyncPromise, doAwait, IPromise } from "@nevware21/ts-async";
import {
    _cancelThemeRequests, _getThemeActivators, _getThemeRegistry, _IThemeRequest, _ThemeActivator, _themeKey, ANSI_KEY
} from "../internal/themeRegistry";

// The time to wait for a requested theme (e.g. a script loaded over a slow connection) before giving up
const DEFAULT_THEME_TIMEOUT = 30000;

// The longest timer delay, a longer delay (which would be used as 1ms) waits for the longest delay
const MAX_THEME_TIMEOUT = 2147483647;

// The callback of the timer that checks for timers (which is cancelled), and handles the rejection of a request's
// promise that the caller doesn't handle
function _ignore() {
    // Nothing to do
}

/**
 * Called by {@link requestTheme} when the requested theme is not available (registered) yet, so that the app
 * can load it, for example by loading the theme's script or with a dynamic `import()`. When it returns a
 * promise (e.g. from `import()`) that is rejected, the request fails with the reason.
 * @param name - The name of the requested theme.
 * @since 0.2.0
 */
export type ThemeNotAvailableFn = (name: string) => void | PromiseLike<any>;

/**
 * Called by {@link requestTheme} when the requested theme is being used, or when it failed to become available.
 * @param isAvailable - True when the requested theme is now the active theme, false when it failed.
 * @param reason - The reason it failed: an `Error` for the timeout, an invalid name, or another theme that was set
 * while waiting, otherwise what the `notAvailableCb` (or the theme when it's used) threw, or the reason that the
 * promise of the `notAvailableCb` was rejected with, which can be any value (so it's `unknown`, check it before it's
 * used, e.g. `reason instanceof Error`).
 * An error thrown by the callback doesn't stop the code that completed the request (e.g. the registration of the
 * theme), it's reported as an uncaught error (which, like any uncaught error, ends a node process), or in a runtime
 * without timers it's thrown to the caller of `requestTheme` when `requestTheme` itself fails or completes the
 * request (the theme is available, the name is invalid or the `notAvailableCb` throws), and is otherwise ignored.
 * A theme that the callback sets (or requests) is the latest one, so it replaces the theme that failed the request. Don't
 * always request the same theme again when it fails, as two requests that do this would keep failing each other.
 * @since 0.2.0
 */
export type ThemeDoneFn = (isAvailable: boolean, reason?: unknown) => void;

/**
 * @internal
 * The implementation of {@link requestTheme}, which only uses the shared theme registry so that it can be
 * used without (or before) chromacon, the requested theme is used by the activator or, without one, by
 * the activators of every loaded copy of chromacon (once one is loaded).
 * @param name - The name of the theme
 * @param notAvailableCb - Optional function that is called when the theme is not registered yet
 * @param doneCb - Optional function that is called when the request is done, without one a promise is returned
 * @param timeout - Optional time (in milliseconds) to wait, defaults to 30 seconds, 0 (or less, or Infinity) waits forever
 * @param activator - The activator of the copy of chromacon that made the request
 */
export function _requestTheme(name: string, notAvailableCb?: ThemeNotAvailableFn | null, doneCb?: ThemeDoneFn | null, timeout?: number, activator?: _ThemeActivator): IPromise<void> | undefined {
    let key = isString(name) ? _themeKey(name) : null;
    let registry = _getThemeRegistry();

    // A value that is not a function is the same as no callback
    notAvailableCb = isFunction(notAvailableCb) ? notAvailableCb : null;
    doneCb = isFunction(doneCb) ? doneCb : null;

    let isDone = false;
    let timer: ITimerHandler | undefined;
    let resolveFn: (value?: any) => void;
    let rejectFn: (reason?: any) => void;
    let promise: IPromise<void> | undefined;

    // Only return a promise when there is no doneCb, created with ts-async's default implementation, or the one that
    // the app selected with setCreatePromiseImpl (when it uses the same copy of ts-async)
    if (!doneCb) {
        // When ts-utils can't schedule a timeout (e.g. a runtime without timers) the callbacks of ts-async's default
        // implementation may never be called, so they're called synchronously when the request is done, as the doneCb is
        let timeoutCheck = safe(scheduleTimeout, [_ignore, 0]).v;
        timeoutCheck && timeoutCheck.cancel();
        let creator: typeof createSyncPromise = timeoutCheck ? createPromise : createSyncPromise;

        promise = creator<void>((resolve, reject) => {
            resolveFn = resolve;
            rejectFn = reject;
        });

        // A failed request that isn't waited for (or caught) is not an unhandled rejection (which ends a node process),
        // the returned promise is still rejected for the code that waits for it
        doAwait(promise, null, _ignore);
    }

    let request: _IThemeRequest = {
        k: key as string,
        a: activator,
        n: (registeredKey?: string) => {
            // A theme was registered, or without a key a copy of chromacon was loaded, which a request that is already
            // done (e.g. cancelled while the listeners are notified) ignores
            if (!isDone && (!registeredKey || registeredKey === key)) {
                // A theme that throws when it's used fails the request, rather than leaving it pending, and (as
                // when the theme is requested) it's not pending while the theme is used, so that the theme's own
                // code (e.g. a colorLevel getter that registers it again) doesn't use it again
                _removeRequest();
                _use();
                !isDone && registry.l.push(request);
            }
        },
        c: () => {
            _done(false, new Error("Another theme was used before the \"" + name + "\" theme was used"));
        }
    };

    function _removeRequest() {
        let idx = arrIndexOf(registry.l, request);
        if (idx !== -1) {
            registry.l.splice(idx, 1);
        }
    }

    function _done(isAvailable: boolean, reason?: any) {
        if (!isDone) {
            isDone = true;
            timer && timer.cancel();
            _removeRequest();

            if (doneCb) {
                let result = safe(doneCb, [isAvailable, reason]);

                // Report the error (any thrown value) as an uncaught error, without stopping the caller (e.g. the theme's
                // registration), or without timers throw it right away (to the caller of requestTheme, as a registration
                // or another request ignores it)
                if (objHasOwnProperty(result, "e") && safe(scheduleTimeout, [() => {
                    throw result.e;
                }, 0]).e) {
                    throw result.e;
                }
            } else if (promise) {
                // The request is already done, so an implementation that throws (e.g. as it can't schedule the
                // callbacks) doesn't stop the caller (e.g. the theme's registration)
                safe(isAvailable ? resolveFn : rejectFn, [reason]);
            }
        }
    }

    // Use the requested theme (or the default theme without a key) with the activator, or every loaded copy of
    // chromacon, returns false when it's not available or chromacon is not loaded yet. When the theme throws (e.g. a
    // getter of its colorLevel) the other copies still use it, and the first error is thrown after they have used it
    function _activate(themeKey: string | null): boolean {
        let used = false;
        let failed: { e?: any } | undefined;
        arrForEach(activator ? [activator] : _getThemeActivators(), (activate) => {
            let result = safe(activate, [themeKey]);
            if (objHasOwnProperty(result, "e")) {
                failed = failed || result;
            } else {
                used = result.v || used;
            }
        });

        if (failed) {
            throw failed.e;
        }

        return used;
    }

    // Use the requested theme, which completes the request, or fails it when the theme throws, the request is not done
    // when the theme is not available or chromacon is not loaded yet
    function _use() {
        let result = safe(_activate, [key]);
        if (objHasOwnProperty(result, "e")) {
            _done(false, result.e);
        } else if (result.v) {
            if (!activator) {
                // The copies of chromacon that are loaded (or first used) later also use the theme
                registry.g = key;
            }

            _done(true);
        }
    }

    if (!key) {
        _done(false, new Error("Invalid theme name"));
    } else {
        // The new request replaces the pending requests (for other themes) of this copy of chromacon and of the
        // request bundle, without an activator (from the request bundle) it replaces all of them. It's already pending
        // when their callbacks are called, so that a theme that they set (or request) replaces this request
        registry.l.push(request);
        _cancelThemeRequests(activator, key);

        // Not pending while the theme is used, so that its own code (e.g. a colorLevel getter) doesn't use it again
        _removeRequest();
        !isDone && _use();
        if (!isDone) {
            // Use the default theme until the requested theme is available, a copy of chromacon that throws (e.g. of
            // another version) doesn't stop the request from waiting for the theme
            safe(_activate, [null]);
            registry.l.push(request);

            // Not a number (or NaN) uses the default
            let waitTime = isNumber(timeout) && !isNaN(timeout) ? timeout : DEFAULT_THEME_TIMEOUT;
            if (waitTime > 0 && waitTime < Infinity) {
                // A longer delay than a timer allows waits for the longest delay
                waitTime = mathMin(waitTime, MAX_THEME_TIMEOUT);

                // Without timers (e.g. a runtime that doesn't have them) it waits without a timeout
                timer = safe(scheduleTimeout, [() => {
                    // The theme may be registered (or be the built-in ansi theme), while no copy of chromacon has used
                    // it (e.g. when an app's copy isn't used yet)
                    _done(false, new Error(key === ANSI_KEY || objHasOwnProperty(registry.t, key as string) ?
                        "The \"" + name + "\" theme was not used by chromacon (which was not loaded, or used) within " + waitTime + "ms" :
                        "The \"" + name + "\" theme was not available within " + waitTime + "ms"));
                }, waitTime]).v;

                if (timer && doneCb) {
                    // A request with a callback doesn't keep a (node) process running while waiting, while a promise
                    // (which may be waited for) is always settled
                    timer.unref();
                }
            }

            // The theme may be registered and waiting for chromacon to be loaded
            if (notAvailableCb && key !== ANSI_KEY && !objHasOwnProperty(registry.t, key)) {
                let result: { v?: any, e?: any } = safe(notAvailableCb, [name]);
                if (!objHasOwnProperty(result, "e")) {
                    // When it returns a promise (e.g. a dynamic import()) that is rejected, or a promise like value that
                    // throws, any other value is ignored
                    result = safe(doAwait, [result.v, null, (reason: any) => {
                        // An error from the doneCb (without timers) is not an error of the promise
                        safe(_done, [false, reason]);
                    }]);
                }

                // Any thrown value fails the request
                if (objHasOwnProperty(result, "e")) {
                    _done(false, result.e);
                }
            }
        }
    }

    return promise;
}
