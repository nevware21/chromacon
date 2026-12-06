# @nevware21/chromacon-phosphor

The green, amber and white monochrome screen themes for [@nevware21/chromacon](https://github.com/nevware21/chromacon), which show every color as a shade of the phosphor color, like a green screen or amber monitor.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-phosphor --save
```

## Usage

The package registers the `"green"`, `"amber"` and `"white"` themes when it's loaded, so they can be selected by name:

```typescript
import { setTheme, white, red, green } from "@nevware21/chromacon";
import { createPhosphorTheme } from "@nevware21/chromacon-phosphor";

setTheme("green");          // or "amber" or "white"
console.log(white("Tests: " + red("1 failed") + ", " + green("27 passed")));

// A custom phosphor (an orange gas plasma display), using red with only the basic colors
setTheme(createPhosphorTheme({ color: "#ff6a00", basic: 1 }));
```

With only the 16 basic colors the text on a lit background is shown dark when it's nested in the background (`bgGreen(black(" PASS "))`), or directly follows the background's string form, which also sets the dark text (`` `${bgGreen} PASS ${reset}` ``). The string form of a text color doesn't know the background, so after the background it replaces the dark text, e.g. in `` `${bgGreen}${black} PASS ${reset}` `` the text is the dim phosphor color on the lit background, 1.2:1 to 5.2:1 with the green theme depending on how the terminal shows the faint text: use the nested form (or wrap the whole output with `white()`). A dark color (such as `red`) uses the dim style, and the code that ends it also ends bold, so after `red("b")` in `` `${bold}a ${red("b")} c${reset}` `` the text isn't bold: use `bold("a " + red("b") + " c")` (it's the same for a dark background such as `bgRed` in `${inverse}`).

To convert ANSI output to a green, amber or white screen in HTML, use `createPhosphorColorMap()` as the `mapColor` option of `ansiToHtml()` or `createHtmlTheme()` from [@nevware21/chromacon-html](https://www.npmjs.com/package/@nevware21/chromacon-html).

The self-contained browser bundles (`bundle/es5/umd/chromacon-phosphor.min.js`, ...) also register the themes when the script is loaded, before or after the core's script.

See [Green, Amber and White Themes](https://nevware21.github.io/chromacon/Themes.html#green-amber-and-white-themes) for the color levels, the contrast and screenshots, and the [API Reference](https://nevware21.github.io/chromacon/typedoc/phosphor/index.html) for the details.

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
