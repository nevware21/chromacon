/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

/**
 * A color as its red, green and blue values, for example as returned by {@link ansi256ToRgb}.
 * @since 0.2.0
 */
export interface IRgb {
    /**
     * The red value (0-255).
     */
    r: number;

    /**
     * The green value (0-255).
     */
    g: number;

    /**
     * The blue value (0-255).
     */
    b: number;
}
