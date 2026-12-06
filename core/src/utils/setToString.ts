/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { getSymbol, objDefine, ObjDefinePropDescriptor } from "@nevware21/ts-utils";

/**
 * Sets the `toString` method (and the `Symbol.toStringTag`) of the target, for example so that a
 * theme formatter (an {@link IThemeFormatter}) returns its opening code when it's used as a string.
 * @param target - The target object to set the `toString` method (and `Symbol.toStringTag`) on.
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
    let formatDef: ObjDefinePropDescriptor = { v: toStringFn, e: false, w: false };
    let sym = getSymbol();
    if (sym) {
        objDefine(target, (sym as any)["toStringTag"] as any, formatDef);
    }

    objDefine(target as any, "toString", formatDef);

    return target;
}