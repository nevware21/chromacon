# @nevware21/chromacon-themes

All of the themes for [@nevware21/chromacon](https://github.com/nevware21/chromacon) in one package, the current themes are from [@nevware21/chromacon-html](https://www.npmjs.com/package/@nevware21/chromacon-html) (`"html"`), [@nevware21/chromacon-markdown](https://www.npmjs.com/package/@nevware21/chromacon-markdown) (`"markdown"`), [@nevware21/chromacon-palette](https://www.npmjs.com/package/@nevware21/chromacon-palette) (`"low-light"` and `"color-blind"`), [@nevware21/chromacon-phosphor](https://www.npmjs.com/package/@nevware21/chromacon-phosphor) (`"green"`, `"amber"` and `"white"`) and [@nevware21/chromacon-plain](https://www.npmjs.com/package/@nevware21/chromacon-plain) (`"plain"`), and any future themes will be added here.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-themes --save
```

## Usage

The package registers every theme when it's loaded, so they can all be selected by name, and it exports everything from the theme packages:

```typescript
import { setTheme, red, bold } from "@nevware21/chromacon";
import { ansiToHtml, createPhosphorColorMap, GREEN_PHOSPHOR } from "@nevware21/chromacon-themes";

setTheme("html");
red("Error");               // <span class="nwchroma-fg-1">Error</span>

setTheme("green");
red("Error");               // Error as a shade of green, e.g. "\x1b[39;38;2;36;178;36mError\x1b[39m"

setTheme("markdown");
bold("Error");              // **Error** (with an invisible marker before and after it)

setTheme("plain");
red("Error");               // Error

setTheme("color-blind");
red("Error");               // Error as a vermillion (orange-red), e.g. "\x1b[39;38;2;248;78;4mError\x1b[39m"

// Existing ANSI output as a green screen in HTML
ansiToHtml("\x1b[31mError\x1b[39m", { inlineStyles: true, mapColor: createPhosphorColorMap(GREEN_PHOSPHOR) });
```

When an app only needs one theme, use its own package instead, so that the other themes are not included in the app's bundle.

See [Themes and HTML Output](https://nevware21.github.io/chromacon/Themes.html) for the details of each theme.

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
