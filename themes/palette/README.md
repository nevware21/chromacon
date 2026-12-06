# @nevware21/chromacon-palette

The low-light and color blind themes for [@nevware21/chromacon](https://github.com/nevware21/chromacon), which show the 16 basic colors with another palette, so the same code that writes colors to a terminal can be read in a dark room or by color blind readers.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-palette --save
```

## Usage

The package registers the `"low-light"` and `"color-blind"` themes when it's loaded, so they can be selected by name:

```typescript
import { setTheme, red, green, white } from "@nevware21/chromacon";
import "@nevware21/chromacon-palette";

// Darker, less saturated colors and a warm grey white, for reading in a dark room
setTheme("low-light");
red("Error");                       // "\x1b[39;38;2;208;94;96mError\x1b[39m" with true color

// Colors that stay distinct with protanopia, deuteranopia and tritanopia
setTheme("color-blind");
console.log(red("1 failed") + ", " + green("27 passed"));

// Only the text formatted by chromacon is changed, so wrap the whole output with white()
// to also show the unformatted text with the palette's white
console.log(white("Tests: " + red("1 failed")));
```

| Theme | Name | Palette | With only the 16 basic colors |
|-------|------|---------|-------------------------------|
| `LOW_LIGHT_THEME` | `"low-light"` | `LOW_LIGHT_PALETTE`, darker and less saturated colors (4.5:1 to 11.25:1 on black), and a warm grey for the white and gray | The bright colors use the normal colors, so a bright color on the normal color of the same hue is the same color (e.g. `bgBlue(brightBlue("x"))` is blue on blue) |
| `COLOR_BLIND_THEME` | `"color-blind"` | `COLOR_BLIND_PALETTE`, based on the Okabe-Ito palette: a vermillion red, bluish green, sky blue cyan and reddish purple magenta, which keep the errors, warnings and successes distinct | The basic colors are unchanged, use a color blind palette in the terminal's settings |

The palette's colors are used with true color, and the nearest of the 256 colors with `Ansi256` (which don't depend on the terminal's palette). With only the 16 basic colors the terminal's own palette shows the colors, and a 256 color or true color text and background use the basic colors that best keep the text readable (e.g. a light text on a dark background with a hue is on the black, and a dark text on its hue, with the black text or the white background as a last resort). Each call decides against the colors it can see in its value, so a color formatter wrapped around another (e.g. `black(bgX(x))`, mostly with custom 256 color or true color definitions) is decided against the color that the inner call already wrote, and may not be as readable (e.g. a color that the inner call mapped can be the same as the outer formatter's color, as `bgCyan(bold("\x1b[38;5;24mx"))` is the cyan on the cyan, so put the background directly around the colored text: `bold(bgCyan("\x1b[38;5;24mx"))` is the gray on the cyan). The 256 colors and true colors are mapped to the palette too, including the colors of the escape codes already in the formatted text (e.g. the output of another program): a default color (e.g. `38;2;255;0;0`, the bright red) becomes exactly the palette's color, and the other colors move with the default colors nearest to them, keeping their hue order (e.g. an orange stays between the palette's red and yellow) and their lightness order (e.g. a darker color of the same hue stays darker). With the 256 colors and true color the theme's colors are written after the code of the default color (e.g. `\x1b[39;38;2;208;94;96m`, which a terminal shows the same), which marks them as the theme's own, so they're never mapped again when they're nested. The mapped colors are marked too, and (with the 256 colors and true color) the theme remembers the last 4096 of them by their value, so they're not mapped again when they're nested, until a color is forgotten after 4096 other colors were mapped since it was last used (in at least two later calls that mapped new colors).

```typescript
import { setTheme, setColorLevel, ColorLevel, white } from "@nevware21/chromacon";
import "@nevware21/chromacon-palette";

setTheme("color-blind");
setColorLevel(ColorLevel.Rgb);
white("Tests: \x1b[38;2;0;255;0m27 passed\x1b[39m");    // "27 passed" is the palette's bright green (63, 255, 188)
```

Use `createPaletteTheme(palette)` for your own palette (an `IPalette` with the `colors`, and the optional `basic` map, `minContrast` and `maxContrast`), and `createPaletteColorMap(palette)` with the `mapColor` option of `ansiToHtml()` and `createHtmlTheme()` from [@nevware21/chromacon-html](https://www.npmjs.com/package/@nevware21/chromacon-html) for HTML:

```typescript
import { ansiToHtml } from "@nevware21/chromacon-html";
import { createPaletteColorMap, COLOR_BLIND_PALETTE } from "@nevware21/chromacon-palette";

ansiToHtml("\x1b[32mpassed\x1b[39m \x1b[38;5;46mok\x1b[39m", { inlineStyles: true, mapColor: createPaletteColorMap(COLOR_BLIND_PALETTE) });
// <span style="color:rgb(0, 175, 113)">passed</span> <span style="color:rgb(63, 255, 188)">ok</span>
```

The self-contained browser bundles (`bundle/es5/umd/chromacon-palette.min.js`, ...) also register the themes when the script is loaded, before or after the core's script.

See [Low-Light and Color Blind Themes](https://nevware21.github.io/chromacon/Themes.html#low-light-and-color-blind-themes) for the details and screenshots, and the [API Reference](https://nevware21.github.io/chromacon/typedoc/palette/index.html).

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
