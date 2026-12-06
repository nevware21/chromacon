# @nevware21/chromacon-plain

The plain text theme for [@nevware21/chromacon](https://github.com/nevware21/chromacon), which removes all of the formatting, so the same code that writes colors and styles to a terminal can write plain text, for example to a log file.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-plain --save
```

## Usage

The package registers the `"plain"` theme when it's loaded, so it can be selected by name:

```typescript
import { setTheme, red, bold, reset } from "@nevware21/chromacon";
import "@nevware21/chromacon-plain";

setTheme("plain");
red("Error: " + bold("file"));      // Error: file
red("\x1b[32mpassed\x1b[39m");      // passed (the escape codes in the text are removed)
`${red}Error${reset}`;              // Error
```

Unlike `setColorLevel(ColorLevel.None)` with a theme that writes ANSI escape codes (such as the ANSI theme), which leaves the text as is, the ANSI escape codes already in the text (e.g. the output of another program) are also removed, including with `ColorLevel.None`, so the output never contains escape codes (of a string that is not ended, e.g. `"a\x1b]0;title"`, only the introducer is removed, keeping the rest of the text). The self-contained browser bundles (`bundle/es5/umd/chromacon-plain.min.js`, ...) also register the theme when the script is loaded, before or after the core's script.

See [Plain Theme](https://nevware21.github.io/chromacon/Themes.html#plain-theme) for the details, and the [API Reference](https://nevware21.github.io/chromacon/typedoc/plain/index.html).

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
