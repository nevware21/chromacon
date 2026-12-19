/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { objDefine } from "@nevware21/ts-utils";

/**
 * Sets the `toString` method of the target, for example so that a theme formatter (an {@link IThemeFormatter}) returns
 * its opening code when it's used as a string.
 * @param target - The target object to set the `toString` method on.
 * @param toStringFn - The `toString` function that returns the string, which is not enumerable or writable.
 * @returns The target.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setToString } from "@nevware21/chromacon";
 *
 * const formatter = setToString({ format: (value: string) => "[" + value + "]" }, () => "[");
 * String(formatter);  // "["
 * ```
 */
export function setToString<T>(target: T, toStringFn: () => string): T {
    // Only the toString, the Symbol.toStringTag (which must be a string) would show the opening code (e.g. an escape
    // code) when the target is inspected (e.g. by node's console.log())
    objDefine(target as any, "toString", { v: toStringFn, e: false, w: false });

    return target;
}
