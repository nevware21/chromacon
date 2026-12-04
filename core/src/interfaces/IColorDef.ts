/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { Csi256BaseColors, CsiBaseColors, CSIColors, CsiOffsets } from "../enums/CsiColors";

/**
 * One of the basic colors, as the base color and the offset of the foreground or background
 * color codes, e.g. `{ b: CsiBaseColors.Red, o: CsiOffsets.Fg }` is the SGR code 31.
 * @since 0.2.0
 */
export interface IBaseColor {
    /**
     * The base color, 0-7 for the normal colors or 60-67 for the bright colors.
     */
    b: CsiBaseColors;

    /**
     * The offset of the color codes, {@link CsiOffsets.Fg} (30) or {@link CsiOffsets.Bg} (40).
     */
    o: CsiOffsets;
}

/**
 * The definition of a color or style, which is passed to {@link ITheme.getFormatter} to create
 * the formatter of a color or style. For example `{ c: { b: CsiBaseColors.Red, o: CsiOffsets.Fg } }`
 * is red text, `{ s: CSIColors.Bold }` is bold, `{ c: 208, s: CSIColors.SetFgColor }` is the 256
 * color 208 and `{ c: [255, 135, 0], s: CSIColors.SetFgColor }` is a true color. Use
 * {@link getAnsiCsi} to get its SGR parameters (e.g. `getAnsiCsi(colorDef, ColorLevel.Rgb)`), and
 * {@link applySgr} to resolve them to the {@link AnsiColor} of an {@link IAnsiStyle}.
 * @since 0.2.0
 */
export interface IColorDef {
    /**
     * The color to apply, may be a base color ({@link IBaseColor}), 256 (8-bit) color ({@link Csi256BaseColors} or number), or 24-bit RGB color (number[]).
     */
    c?: IBaseColor | Csi256BaseColors | number | number[];

    /**
     * The SGR code of a style (e.g. {@link CSIColors.Bold}), or for a 256 color (number) or an RGB
     * color (number[]) the kind of color, which is required: {@link CSIColors.SetFgColor} (38),
     * {@link CSIColors.SetBgColor} (48) or {@link CSIColors.UlColor} (58). Leave it unset for a base
     * color ({@link IBaseColor}), as a style code replaces the color and the extended color codes
     * don't apply to the base colors. The 256 and RGB colors have no code below their color level.
     */
    s?: CSIColors;
}