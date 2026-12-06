/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrForEach, arrSlice, getGlobal, objDefine, safe, strLower } from "@nevware21/ts-utils";
import { ITheme } from "../interfaces/ITheme";

/**
 * @internal
 * Uses (activates) the theme with the key as the active theme of a loaded copy of chromacon, or the default
 * theme when the key is null.
 * @returns True when the theme was used, false when it is not available.
 */
export type _ThemeActivator = (key: string | null) => boolean;

/**
 * @internal
 * A pending theme request, waiting for its theme to be registered (or for chromacon to be loaded).
 */
export interface _IThemeRequest {
    /**
     * The key of the requested theme.
     */
    k: string;

    /**
     * The activator of the copy of chromacon that made the request, or undefined for a request from the request
     * bundle, which uses the theme with every copy of chromacon.
     */
    a?: _ThemeActivator;

    /**
     * Called with the key when a theme is registered, or without a key when a copy of chromacon is loaded.
     */
    n: (key?: string) => void;

    /**
     * Fails the request, when another theme is set (or requested) before the requested theme is available.
     */
    c: () => void;
}

/**
 * @internal
 * The registry of the named themes, which is shared (via the global object) by every copy of
 * chromacon, the theme packages and the request bundle, so that the themes and the theme requests
 * work regardless of the order that the packages (or scripts) are loaded.
 */
export interface _IThemeRegistry {
    /**
     * The registered themes, by "$" + the lower case name so that any name (e.g. "__proto__") can be used.
     */
    t: { [key: string]: ITheme };

    /**
     * The pending theme requests.
     */
    l: _IThemeRequest[];

    /**
     * The key of the theme of the latest (completed) request from the request bundle, which is also used by
     * the copies of chromacon that are loaded (or first used) after the request was completed.
     */
    g: string | null;

    /**
     * The activators of the loaded copies of chromacon, used to complete the requests from the request
     * bundle (which doesn't include chromacon).
     */
    a: _ThemeActivator[];
}

// The name of the registry on the global object, the version changes when the registry (or ITheme) changes
const REGISTRY_NAME = "__nevware21$chromacon$themes$1";

/**
 * @internal
 * The key of the built-in default (ANSI) theme.
 */
export const ANSI_KEY = "$ansi";

let _registry: _IThemeRegistry;

/**
 * @internal
 * Returns the shared theme registry, creating it on the global object when it doesn't exist yet.
 */
export function _getThemeRegistry(): _IThemeRegistry {
    if (!_registry) {
        let globalObj: any = getGlobal() || {};
        _registry = globalObj[REGISTRY_NAME];
        if (!_registry) {
            _registry = { t: {}, l: [], g: null, a: [] };

            // When the global object can't be extended (e.g. it's frozen), the registry is only used by this copy
            safe(objDefine, [globalObj, REGISTRY_NAME, { v: _registry, e: false }]);
        }
    }

    return _registry;
}

/**
 * @internal
 * Returns the registry key of the theme name, which is not case sensitive.
 */
export function _themeKey(name: string): string {
    return "$" + strLower(name);
}

/**
 * @internal
 * Notify the listeners (the pending theme requests) that the theme with the key was registered, or without a
 * key that a copy of chromacon was loaded.
 */
export function _notifyThemeListeners(key?: string): void {
    // Using a copy as they remove themselves when they're done
    arrForEach(arrSlice(_getThemeRegistry().l), (request) => {
        safe(request.n, [key]);
    });
}

/**
 * @internal
 * Fail the pending theme requests that another theme replaces: the requests of the copy of chromacon with the
 * activator (that sets or requests a theme) and the requests from the request bundle, or without an activator
 * (a request from the request bundle, which changes the theme of every copy) all of the pending requests. The
 * requests for the same theme as a new request are not failed, they are all completed when it's registered.
 * @param activator - The activator of the copy of chromacon that sets (or requests) a theme.
 * @param key - The key of the newly requested theme, when the theme is requested (instead of set).
 */
export function _cancelThemeRequests(activator?: _ThemeActivator, key?: string): void {
    let registry = _getThemeRegistry();
    if (!activator) {
        // A new request from the request bundle replaces the theme of the earlier (completed) one, before the callbacks
        // of the failed requests as they may also request a theme
        registry.g = null;
    }

    arrForEach(arrSlice(registry.l), (request) => {
        if ((!activator || !request.a || request.a === activator) && request.k !== key) {
            safe(request.c);
        }
    });
}

/**
 * @internal
 * Register the activator of a loaded copy of chromacon, use the theme of the latest (completed) request from the
 * request bundle, and complete the pending theme requests that were waiting for chromacon to be loaded.
 */
export function _addThemeActivator(activator: _ThemeActivator): void {
    let registry = _getThemeRegistry();
    registry.a.push(activator);
    if (registry.g) {
        safe(activator, [registry.g]);
    }

    _notifyThemeListeners();
}
