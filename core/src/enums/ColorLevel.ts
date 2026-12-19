/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

/**
 * The color levels, from no colors (`None`, 0) to true color (`Rgb`, 3), or `AutoDetect` (-1) to detect the level.
 * This is a `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime: use the
 * values in JavaScript (or in TypeScript with `isolatedModules`, e.g. with esbuild, Vite or swc).
 */
export const enum ColorLevel {

    /**
     * Automatically detect the color level
     */
    AutoDetect = -1,

    /**
     * Color is not supported or specifically disabled
     */
    None = 0,

    /**
     * Basic 16 colors are supported / enabled
     */
    Basic = 1,

    /**
     * Standard 256 (8-bit) colors is supported / enabled
     */
    Ansi256 = 2,

    /**
     * True color (24-bit) is supported / enabled
     */
    Rgb = 3
}