/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrFindIndex, ICachedValue, isUndefined, objDefine, objHasOwnProperty } from "@nevware21/ts-utils";
import { ColorLevel } from "../enums/ColorLevel";
import { _ISystemTheme } from "../interfaces/_ISystemTheme";
import { ITheme } from "../interfaces/ITheme";
import { _createSysTheme } from "./sysTheme";
import { ANSI_THEME } from "./ansiTheme";
import { _lazyGetValue } from "../internal/lazyGetValue";
import { _addThemeActivator, _getThemeRegistry, ANSI_KEY } from "../internal/themeRegistry";

let _themeDef: ITheme | null = null;
let _sysTheme: _ISystemTheme | null = null;
let _hasActivator = false;

// The color level and detector set with setColorLevel() and setColorDetector(), which are kept when the theme changes
let _level: ColorLevel | undefined;
let _detector: (() => ColorLevel) | undefined;

/**
 * @internal
 * Returns the current active theme, use {@link _setActiveTheme} to change it.
 * @example
 * ```ts
 * import { _activeTheme } from "./_activeTheme";
 * console.log(`Current Color Level: ${_activeTheme.v.l}`);
 * ```
 */
export const _activeTheme: ICachedValue<_ISystemTheme> = (/*#__PURE__*/_lazyGetValue(_defaultTheme, null));

function _defaultTheme(): _ISystemTheme {
    _initActivator();

    // A pending theme request may have been completed (when the activator was added), which set the active theme
    // that is kept, as the request's callback may have changed it (or its color level)
    return _sysTheme || _newSysTheme(_getActiveThemeDef());
}

function _newSysTheme(themeDef: ITheme): _ISystemTheme {
    let sysTheme = _createSysTheme(themeDef);
    if (_detector) {
        sysTheme.d(_detector);
    }

    if (!isUndefined(_level)) {
        sysTheme.l = _level;
    }

    return sysTheme;
}

/**
 * @internal
 * Set the color level (or detect it with `ColorLevel.AutoDetect`), a valid level is kept when the theme changes.
 */
export function _setColorLevel(level: ColorLevel): void {
    // Before the level is kept, as the first use may complete a theme request whose callback sets the level
    let theme = _activeTheme.v;

    _level = level >= ColorLevel.None && level <= ColorLevel.Rgb ? level : undefined;
    theme.l = level;
}

/**
 * @internal
 * Set (or without a function, remove) the color detector, which is kept when the theme changes.
 */
export function _setColorDetector(detectFn?: () => ColorLevel): void {
    // Before the detector is kept, as the first use may complete a theme request whose callback sets the detector
    let theme = _activeTheme.v;

    _detector = detectFn;
    theme.d(detectFn);
}

/**
 * @internal
 * Add the activator of this copy of chromacon to the theme registry when it's first used (rather than when it's
 * loaded so that it doesn't prevent tree-shaking), which completes the pending theme requests (e.g. from the
 * request bundle) that were waiting for chromacon. The bundles add it when they are loaded.
 */
export function _initActivator(): void {
    if (!_hasActivator) {
        _hasActivator = true;
        _addThemeActivator(_activateTheme);
    }
}

/**
 * @internal
 * Returns the theme definition of the current active theme.
 */
export function _getActiveThemeDef(): ITheme {
    return _themeDef || ANSI_THEME;
}

/**
 * @internal
 * Replace the active theme, the color level and detector are those of the new theme (unless they were set with
 * setColorLevel or setColorDetector) and any existing colors and styles will use the new theme from their next use.
 * @param themeDef - The theme definition to use
 */
export function _setActiveTheme(themeDef: ITheme): void {
    _initActivator();

    // Before the theme is changed, so that the active theme is not changed when the theme throws
    let sysTheme = _newSysTheme(themeDef);
    _themeDef = themeDef;
    _sysTheme = sysTheme;
    objDefine(_activeTheme, "v", {
        v: _sysTheme
    });
}

/**
 * @internal
 * Reset the active theme to its state before this copy of chromacon is first used (the default theme, without the
 * activator in the theme registry), for the tests.
 */
export function _resetActiveTheme(): void {
    let activators = _getThemeRegistry().a;
    let idx = arrFindIndex(activators, (ref) => ref.deref() === _activateTheme);
    if (idx !== -1) {
        activators.splice(idx, 1);
    }

    _themeDef = null;
    _sysTheme = null;
    _hasActivator = false;
    _level = undefined;
    _detector = undefined;
    objDefine(_activeTheme, "v", {
        g: () => {
            let value = _defaultTheme();
            objDefine(_activeTheme, "v", {
                v: value
            });

            return value;
        }
    });
}

/**
 * @internal
 * Returns the registered theme with the key, or the built-in ANSI theme for "$ansi" (unless it's replaced).
 */
export function _findTheme(key: string): ITheme | null {
    let themes = _getThemeRegistry().t;
    return objHasOwnProperty(themes, key) ? themes[key] : (key === ANSI_KEY ? ANSI_THEME : null);
}

/**
 * @internal
 * The activator of this copy of chromacon, which uses the theme with the key (or the default theme without a
 * key) as the active theme, setting the active theme again keeps the current color level.
 * @returns True when the theme is used, false when it's not available.
 */
export function _activateTheme(key: string | null): boolean {
    let theme = key ? _findTheme(key) : ANSI_THEME;
    if (theme && theme !== _getActiveThemeDef()) {
        _setActiveTheme(theme);
    }

    return !!theme;
}
