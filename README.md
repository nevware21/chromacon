<h1 align="center">@nevware21/chromacon</h1>
<h2 align="center">Text formatting utilities to colorize your text output.</h2>

![GitHub Workflow Status (main)](https://img.shields.io/github/actions/workflow/status/nevware21/chromacon/ci.yml?branch=main)
[![codecov](https://codecov.io/gh/nevware21/chromacon/branch/main/graph/badge.svg?token=KA05820FMO)](https://codecov.io/gh/nevware21/chromacon)
[![npm version](https://badge.fury.io/js/%40nevware21%2Fchromacon.svg)](https://badge.fury.io/js/%40nevware21%2Fchromacon)
[![downloads](https://img.shields.io/npm/dt/%40nevware21/chromacon.svg)](https://www.npmjs.com/package/%40nevware21/chromacon)
[![downloads](https://img.shields.io/npm/dm/%40nevware21/chromacon.svg)](https://www.npmjs.com/package/%40nevware21/chromacon)
[![Sponsor](https://img.shields.io/badge/Sponsor-444444?logo=githubsponsors
)](https://github.com/sponsors/nevware21)

## Overview

Chromacon is a powerful, TypeScript/JavaScript library for adding colors and text formatting to your console and terminal output. Built with modern development practices, it provides a comprehensive API for creating rich, colorful text output across different environments and color support levels.

## Installation

```bash
npm install @nevware21/chromacon --save
```

**Recommended Version Specification:**
```json
"@nevware21/chromacon": ">= 0.1.4 < 2.x"
```

### Key Features

- **Rich Color Support** - Basic 16 colors, 256-color palette, and true color (24-bit RGB)
- **Text Styling** - Bold, italic, underline, strikethrough, and more
- **Smart Color Restoration** - Automatic color context restoration when nesting color functions
- **Output Optimization** - Intelligent removal of redundant ANSI escape sequences for cleaner output
- **Theming System** - The built-in ANSI theme, the HTML, Markdown, plain text, low-light, color blind, green screen, amber screen and white screen themes of the theme packages, plus custom themes
- **Automatic Detection** - Intelligent color support detection for different environments
- **Type Safety** - Full TypeScript support with comprehensive type definitions
- **Cross-Platform** - Works in Node.js, browsers, and web workers
- **Minimal Dependencies** - Lightweight with only essential utilities
- **Flexible API** - Both functional and string-based usage patterns

## Documentation and Details

See the [Documentation Home](https://nevware21.github.io/chromacon/) site which includes access to the [API Reference](https://nevware21.github.io/chromacon/#api-reference) generated from source code via TypeDoc for a full list and details of all available types, functions, and interfaces with included examples.

See [Browser Support](#browser-support) for details on the supported browser environments.


## Quick Start

```typescript
import { red, green, blue, bold, underline, bgYellow } from "@nevware21/chromacon";

// Basic colors - function usage (wraps text and auto-resets)
console.log(red("Error: Something went wrong"));
console.log(green("Success: Operation completed"));
console.log(blue("Info: Processing data..."));

// Text styling
console.log(bold("Important message"));
console.log(underline("Underlined text"));

// Combine colors and styles
console.log(bold(red("Critical Alert")));
console.log(bgYellow(blue("Blue text on yellow background")));

// Template string usage
const status = "running";
console.log(`Status: ${green(status)}`);
```

## API Overview

Chromacon provides a flexible API with two usage patterns and intelligent color restoration.

### Two Usage Patterns

**1. Function Usage (Recommended)**

Functions wrap your text and automatically handle color reset:

```typescript
import { red, bold } from "@nevware21/chromacon";

console.log(red("This is red text"));
console.log(bold("This is bold text"));
```

**2. String Usage (Advanced)**

Use color values directly as strings for manual control:

```typescript
import { red, reset } from "@nevware21/chromacon";

console.log(`${red}This is red text${reset}`);
console.log(red + "This is red text" + reset);
```

### Smart Color Restoration

When nesting color functions, Chromacon intelligently restores the previous color:

```typescript
import { red, blue } from "@nevware21/chromacon";

// Nested colors with automatic restoration
console.log(red("Error in " + blue("file.ts") + " at line 42"));
// Output: "Error in" and "at line 42" are red, "file.ts" is blue
```

**Note:** Color restoration only works within function call context, not in template literals where colors are used as string values.

See [API Reference](https://nevware21.github.io/chromacon/#api-reference) for full details.

### Colors


| Type | Colors |
|------|--------|
| Foreground Colors | <code>[black](https://nevware21.github.io/chromacon/typedoc/core/variables/black.html); [red](https://nevware21.github.io/chromacon/typedoc/core/variables/red.html); [green](https://nevware21.github.io/chromacon/typedoc/core/variables/green.html); [yellow](https://nevware21.github.io/chromacon/typedoc/core/variables/yellow.html); [blue](https://nevware21.github.io/chromacon/typedoc/core/variables/blue.html); [magenta](https://nevware21.github.io/chromacon/typedoc/core/variables/magenta.html); [cyan](https://nevware21.github.io/chromacon/typedoc/core/variables/cyan.html); [white](https://nevware21.github.io/chromacon/typedoc/core/variables/white.html); [gray](https://nevware21.github.io/chromacon/typedoc/core/variables/gray.html); [grey](https://nevware21.github.io/chromacon/typedoc/core/variables/grey.html)</code> |
| Bright Foreground Colors | <code>[brightRed](https://nevware21.github.io/chromacon/typedoc/core/variables/brightRed.html); [brightGreen](https://nevware21.github.io/chromacon/typedoc/core/variables/brightGreen.html); [brightYellow](https://nevware21.github.io/chromacon/typedoc/core/variables/brightYellow.html); [brightBlue](https://nevware21.github.io/chromacon/typedoc/core/variables/brightBlue.html); [brightMagenta](https://nevware21.github.io/chromacon/typedoc/core/variables/brightMagenta.html); [brightCyan](https://nevware21.github.io/chromacon/typedoc/core/variables/brightCyan.html); [brightWhite](https://nevware21.github.io/chromacon/typedoc/core/variables/brightWhite.html)</code> |
| Background Colors | <code>[bgBlack](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBlack.html); [bgRed](https://nevware21.github.io/chromacon/typedoc/core/variables/bgRed.html); [bgGreen](https://nevware21.github.io/chromacon/typedoc/core/variables/bgGreen.html); [bgYellow](https://nevware21.github.io/chromacon/typedoc/core/variables/bgYellow.html); [bgBlue](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBlue.html); [bgMagenta](https://nevware21.github.io/chromacon/typedoc/core/variables/bgMagenta.html); [bgCyan](https://nevware21.github.io/chromacon/typedoc/core/variables/bgCyan.html); [bgWhite](https://nevware21.github.io/chromacon/typedoc/core/variables/bgWhite.html); [bgGray](https://nevware21.github.io/chromacon/typedoc/core/variables/bgGray.html); [bgGrey](https://nevware21.github.io/chromacon/typedoc/core/variables/bgGrey.html)</code> |
| Bright Background Colors | <code>[bgBrightRed](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightRed.html); [bgBrightGreen](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightGreen.html); [bgBrightYellow](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightYellow.html); [bgBrightBlue](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightBlue.html); [bgBrightMagenta](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightMagenta.html); [bgBrightCyan](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightCyan.html); [bgBrightWhite](https://nevware21.github.io/chromacon/typedoc/core/variables/bgBrightWhite.html)</code> |

### Text Styles


| Type | Styles |
|------|--------|
| Font Styling | <code>[bold](https://nevware21.github.io/chromacon/typedoc/core/variables/bold.html); [dim](https://nevware21.github.io/chromacon/typedoc/core/variables/dim.html); [italic](https://nevware21.github.io/chromacon/typedoc/core/variables/italic.html); [normal](https://nevware21.github.io/chromacon/typedoc/core/variables/normal.html)</code> |
| Text Decoration | <code>[underline](https://nevware21.github.io/chromacon/typedoc/core/variables/underline.html); [strikethrough](https://nevware21.github.io/chromacon/typedoc/core/variables/strikethrough.html); [overlined](https://nevware21.github.io/chromacon/typedoc/core/variables/overlined.html)</code> |
| Visual Effects | <code>[blink](https://nevware21.github.io/chromacon/typedoc/core/variables/blink.html); [inverse](https://nevware21.github.io/chromacon/typedoc/core/variables/inverse.html); [hidden](https://nevware21.github.io/chromacon/typedoc/core/variables/hidden.html); [framed](https://nevware21.github.io/chromacon/typedoc/core/variables/framed.html); [encircled](https://nevware21.github.io/chromacon/typedoc/core/variables/encircled.html)</code> |
| Utility | <code>[reset](https://nevware21.github.io/chromacon/typedoc/core/variables/reset.html)</code> |

### Utility Functions

| Type | Functions |
|------|-----------|
| Color Support Detection | <code>[isColorSupported](https://nevware21.github.io/chromacon/typedoc/core/functions/isColorSupported.html)(); [isRgb256ColorSupported](https://nevware21.github.io/chromacon/typedoc/core/functions/isRgb256ColorSupported.html)(); [isTrueColorSupported](https://nevware21.github.io/chromacon/typedoc/core/functions/isTrueColorSupported.html)()</code> |
| Manual Configuration | <code>[setColorLevel](https://nevware21.github.io/chromacon/typedoc/core/functions/setColorLevel.html)(); [getColorLevel](https://nevware21.github.io/chromacon/typedoc/core/functions/getColorLevel.html)(); [setColorDetector](https://nevware21.github.io/chromacon/typedoc/core/functions/setColorDetector.html)()</code> |
| Text Processing | <code>[stripAnsi](https://nevware21.github.io/chromacon/typedoc/core/functions/stripAnsi.html)(); [matchAnsi](https://nevware21.github.io/chromacon/typedoc/core/functions/matchAnsi.html)(); [parseAnsi](https://nevware21.github.io/chromacon/typedoc/core/functions/parseAnsi.html)(); [replaceAnsi](https://nevware21.github.io/chromacon/typedoc/core/functions/replaceAnsi.html)(); [escapeAnsi](https://nevware21.github.io/chromacon/typedoc/core/functions/escapeAnsi.html)()</code> |
| Style Parsing | <code>[parseAnsiStyles](https://nevware21.github.io/chromacon/typedoc/core/functions/parseAnsiStyles.html)(); [createAnsiStyleParser](https://nevware21.github.io/chromacon/typedoc/core/functions/createAnsiStyleParser.html)(); [getSgrName](https://nevware21.github.io/chromacon/typedoc/core/functions/getSgrName.html)()</code> |
| HTML Output | <code>[ansiToHtml](https://nevware21.github.io/chromacon/typedoc/html/functions/ansiToHtml.html)(); [createAnsiToHtmlParser](https://nevware21.github.io/chromacon/typedoc/html/functions/createAnsiToHtmlParser.html)(); [ansiColorToCss](https://nevware21.github.io/chromacon/typedoc/core/functions/ansiColorToCss.html)(); [ansi256ToRgb](https://nevware21.github.io/chromacon/typedoc/core/functions/ansi256ToRgb.html)(); [rgbToAnsi256](https://nevware21.github.io/chromacon/typedoc/core/functions/rgbToAnsi256.html)(); [hexToRgb](https://nevware21.github.io/chromacon/typedoc/core/functions/hexToRgb.html)(); [createPhosphorColorMap](https://nevware21.github.io/chromacon/typedoc/phosphor/functions/createPhosphorColorMap.html)(); [createPaletteColorMap](https://nevware21.github.io/chromacon/typedoc/palette/functions/createPaletteColorMap.html)()</code> |
| Markdown Output | <code>[setMarkdownHost](https://nevware21.github.io/chromacon/typedoc/markdown/functions/setMarkdownHost.html)(); [getMarkdownHost](https://nevware21.github.io/chromacon/typedoc/markdown/functions/getMarkdownHost.html)(); [escapeMarkdown](https://nevware21.github.io/chromacon/typedoc/markdown/functions/escapeMarkdown.html)(); [toMarkdownCell](https://nevware21.github.io/chromacon/typedoc/markdown/functions/toMarkdownCell.html)()</code> |
| Themes | <code>[setTheme](https://nevware21.github.io/chromacon/typedoc/core/functions/setTheme.html)(); [getTheme](https://nevware21.github.io/chromacon/typedoc/core/functions/getTheme.html)(); [registerTheme](https://nevware21.github.io/chromacon/typedoc/core/functions/registerTheme.html)(); [requestTheme](https://nevware21.github.io/chromacon/typedoc/core/functions/requestTheme.html)(); [createHtmlTheme](https://nevware21.github.io/chromacon/typedoc/html/functions/createHtmlTheme.html)(); [createMarkdownTheme](https://nevware21.github.io/chromacon/typedoc/markdown/functions/createMarkdownTheme.html)(); [createPhosphorTheme](https://nevware21.github.io/chromacon/typedoc/phosphor/functions/createPhosphorTheme.html)(); [createPaletteTheme](https://nevware21.github.io/chromacon/typedoc/palette/functions/createPaletteTheme.html)()</code> |
| Theme Authoring | <code>[createAnsiFormatter](https://nevware21.github.io/chromacon/typedoc/core/functions/createAnsiFormatter.html)(); [getAnsiCsi](https://nevware21.github.io/chromacon/typedoc/core/functions/getAnsiCsi.html)(); [applySgr](https://nevware21.github.io/chromacon/typedoc/core/functions/applySgr.html)(); [isSgrOff](https://nevware21.github.io/chromacon/typedoc/core/functions/isSgrOff.html)(); [setToString](https://nevware21.github.io/chromacon/typedoc/core/functions/setToString.html)(); [createSgrColorMapper](https://nevware21.github.io/chromacon/typedoc/core/functions/createSgrColorMapper.html)()</code> |

### Constants

| Type | Constants |
|------|-----------|
| Themes | <code>[ANSI_THEME](https://nevware21.github.io/chromacon/typedoc/core/variables/ANSI_THEME.html); [HTML_THEME](https://nevware21.github.io/chromacon/typedoc/html/variables/HTML_THEME.html); [MARKDOWN_THEME](https://nevware21.github.io/chromacon/typedoc/markdown/variables/MARKDOWN_THEME.html); [PLAIN_THEME](https://nevware21.github.io/chromacon/typedoc/plain/variables/PLAIN_THEME.html); [LOW_LIGHT_THEME](https://nevware21.github.io/chromacon/typedoc/palette/variables/LOW_LIGHT_THEME.html); [COLOR_BLIND_THEME](https://nevware21.github.io/chromacon/typedoc/palette/variables/COLOR_BLIND_THEME.html); [GREEN_THEME](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/GREEN_THEME.html); [AMBER_THEME](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/AMBER_THEME.html); [WHITE_THEME](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/WHITE_THEME.html)</code> |
| Phosphors | <code>[GREEN_PHOSPHOR](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/GREEN_PHOSPHOR.html); [AMBER_PHOSPHOR](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/AMBER_PHOSPHOR.html); [WHITE_PHOSPHOR](https://nevware21.github.io/chromacon/typedoc/phosphor/variables/WHITE_PHOSPHOR.html)</code> |
| Palettes | <code>[DEFAULT_ANSI_PALETTE](https://nevware21.github.io/chromacon/typedoc/core/variables/DEFAULT_ANSI_PALETTE.html); [LOW_LIGHT_PALETTE](https://nevware21.github.io/chromacon/typedoc/palette/variables/LOW_LIGHT_PALETTE.html); [COLOR_BLIND_PALETTE](https://nevware21.github.io/chromacon/typedoc/palette/variables/COLOR_BLIND_PALETTE.html)</code> |

## Usage Examples

See [Usage Examples](https://nevware21.github.io/chromacon/UsageExamples.html) for comprehensive examples including:

- Function usage vs string usage patterns
- Smart color restoration
- Combining colors and styles
- Conditional formatting
- Color level configuration
- Text processing utilities

See [Themes and HTML Output](https://nevware21.github.io/chromacon/Themes.html) for the HTML, Markdown, plain text, low-light, color blind, green screen, amber screen and white screen themes, the stylesheet for the HTML classes, converting ANSI output to HTML, and screenshots of each theme.

## Color Support Levels

Chromacon automatically detects and adapts to different color support levels:

| Level | Description | Colors Available |
|-------|-------------|------------------|
| `None` | No color support | Text only |
| `Basic` | Standard 16 colors | 8 basic + 8 bright colors |
| `Ansi256` | 8-bit color palette | 256 colors |
| `Rgb` | True color support | 16.7 million colors |

In node, the color level is detected from (in order):
- the `FORCE_COLOR` environment variable (e.g. `FORCE_COLOR=1`, `FORCE_COLOR=256` or `FORCE_COLOR=16m`, or `FORCE_COLOR=0`, `false`, `never`, `none`, `no` or `off` to disable the colors), which is ignored when it's `auto` (or `tty` or `if-tty`);
- the `--no-color` (or `--no-colors`, or `--no-color=true`) argument, which disables the colors (`--no-color=false`, or `never`, `none`, `no`, `off`, `auto`, `tty` or `if-tty`, is ignored), and the `--color=<level>` (or `--colors=<level>`) argument, e.g. `--color=16`, `--color=256`, `--color=16m` or `--color=false` (or `never`, `none`, `no` or `off`), while `--color` (or `--color=true`) is the minimum level (the rest of the detection may find a higher level) and `--color=auto` (or `tty` or `if-tty`) is ignored;
- the `NO_COLOR` environment variable, which disables the colors when it's not empty (see [no-color.org](https://no-color.org)), unless `FORCE_COLOR` or an argument enables them;
- the CI service, the terminal (`TERM`, `COLORTERM`, `TERM_PROGRAM`) and the Windows version, where Windows has at least the basic colors (also when its version can't be read), except in a CI or TeamCity, whose service sets the level (TeamCity 9.1 or later has the basic colors, an earlier one none), and the terminal can raise the level of the Windows version but doesn't lower it (e.g. Git Bash's `TERM=xterm-256color`), while `TERM=dumb` still disables the colors, except in Azure DevOps (`TF_BUILD` and `AGENT_NAME`), which has the basic colors.

In Deno, each environment variable is only read when its `env` permission is granted (e.g. with `--allow-env`, or `--allow-env=TERM,COLORTERM` for only some of them), so that the detection doesn't make Deno ask for it, while `NO_COLOR` is also known without the permission (from `Deno.noColor`), and when `TERM` can't be read a terminal (from `Deno.stdout.isTerminal()`) has the basic colors. Likewise, the Windows version is only read when the `sys` permission is granted (e.g. with `--allow-sys`), otherwise Windows has the basic colors.

Use `setColorLevel()` (or `setColorDetector()`) to set the color level, which is kept when the theme is changed.

## TypeScript Support

Chromacon is built with TypeScript and provides comprehensive type definitions:

```typescript
import { ChromaColor, ChromaStyle, ColorLevel, red, bold } from "@nevware21/chromacon";

// Type-safe color functions
const errorColor: ChromaColor = red;
const titleStyle: ChromaStyle = bold;

// Enum support for color levels
const level: ColorLevel = ColorLevel.Ansi256;
```

The type definitions need TypeScript 4.5 or later (or 3.6 or later with `skipLibCheck`), as they use the types of `@nevware21/ts-async` for the `IPromise` returned by `requestTheme()`, which also add the ES2018 library types to the project.

## Theming System

Chromacon features a theming system that adapts output formatting based on the current theme. The default ANSI theme (in the core package) provides standard terminal color support, and the other themes are in their own packages, which register their themes when they're loaded:

```bash
npm install @nevware21/chromacon-html       # The "html" theme and ansiToHtml()
npm install @nevware21/chromacon-markdown   # The "markdown" theme, setMarkdownHost() and escapeMarkdown()
npm install @nevware21/chromacon-palette    # The "low-light" and "color-blind" themes
npm install @nevware21/chromacon-phosphor   # The "green", "amber" and "white" themes
npm install @nevware21/chromacon-plain      # The "plain" theme
npm install @nevware21/chromacon-themes     # All of the themes
```

### Themes

- **ANSI Theme** (`ANSI_THEME`, `"ansi"`, in `@nevware21/chromacon`) - The default, standard ANSI escape sequences with automatic color level detection and adaptation
- **HTML Theme** (`HTML_THEME`, `"html"`, in `@nevware21/chromacon-html`) - HTML `<span>` elements using classes (e.g. `<span class="nwchroma-fg-1">`), or inline styles with `createHtmlTheme({ inlineStyles: true })`
- **Markdown Theme** (`MARKDOWN_THEME`, `"markdown"`, in `@nevware21/chromacon-markdown`) - Escaped Markdown for the styles (`**bold**`, `*italic*`, `~~strikethrough~~` and `<ins>underline</ins>`), for example for a GitHub issue, comment or job summary, with the colors as `<span style="color:...">` for the hosts that allow them (detected from the CI service or set with `setMarkdownHost()`)
- **Plain Theme** (`PLAIN_THEME`, `"plain"`, in `@nevware21/chromacon-plain`) - Plain text without any formatting, which also removes any ANSI escape codes already in the text
- **Low-Light and Color Blind Themes** (`LOW_LIGHT_THEME`, `"low-light"`, `COLOR_BLIND_THEME`, `"color-blind"`, in `@nevware21/chromacon-palette`) - ANSI escape sequences with their own palette for the 16 colors: darker, less saturated colors for reading in a dark room, or colors based on the Okabe-Ito palette that stay distinct with protanopia, deuteranopia and tritanopia. The 256 colors and true colors (including the colors already in the text, e.g. the output of another program) are mapped to the palette too, and the palettes can also be used for HTML
- **Green, Amber and White Themes** (`GREEN_THEME`, `"green"`, `AMBER_THEME`, `"amber"`, `WHITE_THEME`, `"white"`, in `@nevware21/chromacon-phosphor`) - ANSI escape sequences showing every color as a shade of a green, amber or white phosphor, like a monochrome monitor, which can also be converted to HTML

![The 16 colors with the ANSI, green, amber and white themes](https://nevware21.github.io/chromacon/images/themes/palette.png)

See [Themes and HTML Output](https://nevware21.github.io/chromacon/Themes.html) for the details and screenshots of each theme.

### Selecting a Theme

```typescript
import { setTheme, registerTheme, red, blue } from "@nevware21/chromacon";
import { createHtmlTheme, HTML_THEME } from "@nevware21/chromacon-html";   // Registers the "html" theme

// Select by name or by theme object
setTheme("html");                     // or setTheme(HTML_THEME)
console.log(red("Error"));            // Output: <span class="nwchroma-fg-1">Error</span>

// The text is escaped and nesting works as expected
console.log(red("a < " + blue("b"))); // Output: <span class="nwchroma-fg-1">a &lt; <span class="nwchroma-fg-4">b</span></span>

// Register a named theme
registerTheme("html-inline", createHtmlTheme({ inlineStyles: true }));
setTheme("html-inline");
console.log(red("Error"));            // Output: <span style="color:#cd0000">Error</span>

// Restore the default ANSI theme
setTheme();
```

Changing to a different theme uses the color level and detector of the new theme (unless they were set with `setColorLevel()` or `setColorDetector()`, which are kept, although a theme with its own color level, e.g. the HTML theme, only uses a kept detector after `setColorLevel(ColorLevel.AutoDetect)` is called while it's the active theme), and a theme that is not available (e.g. its package isn't loaded) uses the default ANSI theme, so `setTheme()` returns `false`.

The theme, color level and detector belong to the copy of chromacon, so a library that uses the same copy as the app (e.g. when npm installs a single copy) also formats its colored output (e.g. its error messages) with the app's theme, while a library with its own copy keeps its own theme (unless the theme is requested with the [request bundle](#requesting-a-theme), which changes the theme of every copy).

### Requesting a Theme

To use a theme that is loaded on demand (or by a script that may load after the app), `requestTheme()` uses the theme as soon as it's registered, using the default ANSI theme until then:

```typescript
import { doAwait } from "@nevware21/ts-async";
import { requestTheme, red } from "@nevware21/chromacon";

doAwait(requestTheme("green", () => import("@nevware21/chromacon-phosphor"), null, 5000), () => {
    console.log(red("Error"));        // A shade of green
}, (reason) => {
    // The theme is not available, the default theme is used
});
```

A script can also request a theme before (or without) the core being loaded with the small request bundle (`bundle/es5/umd/chromacon-request.min.js`, as `nevware21["chromacon-request"].requestTheme()`), the request is completed once both the theme and the core are loaded. See [Requesting a Theme](https://nevware21.github.io/chromacon/Themes.html#requesting-a-theme) for the callbacks, the timeout, the load order and the [request bundle](https://nevware21.github.io/chromacon/Themes.html#requesting-a-theme-before-chromacon-is-loaded).

### Converting ANSI Output to HTML

Existing ANSI output (from chromacon or any other tool) can be converted to HTML, or parsed into styled runs to render it in your own format:

```typescript
import { parseAnsiStyles } from "@nevware21/chromacon";
import { ansiToHtml } from "@nevware21/chromacon-html";

ansiToHtml("\x1b[1;31mFAIL\x1b[0m done");
// Output: <span class="nwchroma-bold nwchroma-fg-1">FAIL</span> done

parseAnsiStyles("\x1b[1;31mFAIL\x1b[22m still red");
// Output: [{ text: "FAIL", style: { fg: { type: "basic", index: 1 }, bold: true } },
//          { text: " still red", style: { fg: { type: "basic", index: 1 } } }]
```

Custom themes can be created by implementing the `ITheme` interface and passing it to `setTheme` or `registerTheme`, see [Custom Themes](https://nevware21.github.io/chromacon/Themes.html#custom-themes).

### Theme Configuration

The active theme can be configured using the existing color level settings:

```typescript
import { setColorLevel, ColorLevel } from "@nevware21/chromacon";

setColorLevel(ColorLevel.Rgb);      // Enable full color support
setColorLevel(ColorLevel.None);     // Disable color formatting
```

`ColorLevel` (like `CSIColors` and the other `Csi*` enums) is a TypeScript `const enum`, which TypeScript replaces with its values, so it doesn't exist at runtime. In JavaScript, or in TypeScript with `isolatedModules` (e.g. with esbuild, Vite or swc), use the values: `AutoDetect` is -1, `None` 0, `Basic` 1, `Ansi256` 2 and `Rgb` 3.

```javascript
const { setColorLevel } = require("@nevware21/chromacon");

setColorLevel(1);   // ColorLevel.Basic
```

## Environment Support

### Test Environments 
- Node.js (18, 20, 22, 24)
- Browser (Chromium - headless)
- Web Worker (Chromium - headless)

### Platform Compatibility
- ✅ Node.js applications
- ✅ Browser environments
- ✅ Web Workers
- ✅ Terminal applications
- ✅ Console logging

## Performance

Chromacon is designed for minimal overhead:
- Minimal runtime dependencies (@nevware21/ts-utils for cross-platform compatibility and minification improvements, and @nevware21/ts-async for the promise returned by `requestTheme()`)
- Tree-shakable exports
- Lazy initialization
- Efficient string concatenation
- Optimized for frequent usage

## Browser Support

Chromacon provides comprehensive browser support with intelligent feature detection and graceful degradation across different environments.

### Supported Browsers

| Browser | Version | ANSI Support | Notes |
|---------|---------|--------------|--------|
| **Chrome** | 58+ | ✅ Full | Complete ANSI support in DevTools console |
| **Firefox** | 55+ | ✅ Full | Complete ANSI support in DevTools console |
| **Safari** | 11+ | ✅ Full | Complete ANSI support in DevTools console |
| **Edge** | 16+ | ✅ Full | Complete ANSI support in DevTools console |
| **Opera** | 45+ | ✅ Full | Complete ANSI support in DevTools console |

### Console Environment Detection

Chromacon automatically detects console capabilities and adjusts output accordingly:

```typescript
import { isColorSupported, red, green } from "@nevware21/chromacon";

// Automatic detection in different environments
if (isColorSupported()) {
    console.log(red("Colors are supported!"));
} else {
    console.log("Colors not supported - falling back to plain text");
}
```

### Browser-Specific Features

#### Developer Tools Console

Modern browser developer tools provide excellent ANSI escape sequence support:
- Full color palette (16.7M colors)
- Text styling (bold, italic, underline)
- Background colors
- Proper reset handling

#### Web Workers

Chromacon works seamlessly in web worker environments:
```typescript
// In a web worker
import { blue, bold } from "@nevware21/chromacon";

self.postMessage(blue("Worker message with color"));
console.log(bold("Bold text in worker console"));
```

#### Node.js Integration

When using Chromacon in Node.js applications that also run in browsers:
```typescript
import { setColorDetector, setColorLevel, ColorLevel, red } from "@nevware21/chromacon";

// Custom detection for hybrid environments
setColorDetector(() => {
    // Custom logic for your environment
    return typeof window !== "undefined" ? ColorLevel.Rgb : ColorLevel.Basic;
});

// Detect the color level again, with the new detector
setColorLevel();
```

### Fallback Behavior

When ANSI support is not available, Chromacon automatically returns plain text without color codes. You can also add custom fallback behavior for better user experience:

```typescript
import { isColorSupported, red, green, bold } from "@nevware21/chromacon";

function formatMessage(text: string, level: 'error' | 'success') {
    let formattedText = level === 'error' ? red(bold(text)) : green(bold(text));
    
    if (!isColorSupported()) {
        // Colors not supported - so add additional text indicators as fallback
        formattedText = `[${level.toUpperCase()}] ${formattedText}`;
    }

    // return formatted text
    return formattedText;
}

// Example usage:
console.log(formatMessage("Operation failed", "error"));
// With colors: displays red bold text
// Without colors: displays "[ERROR] Operation failed"
```

### Browser Console Examples

When viewed in browser developer tools, Chromacon output provides rich visual feedback:

```typescript
import { red, green, blue, bold } from "@nevware21/chromacon";

// This will render with actual colors in browser console
console.log(red("🔴 Error: Network timeout"));
console.log(green("🟢 Success: Data loaded"));
console.log(blue("🔵 Info: Cache updated"));
console.log(bold("📢 Important announcement"));
```

### Known Limitations

- **Email/Document Export**: Use `ansiToHtml()` to convert the ANSI output to HTML (or format it as HTML with the HTML theme), or `stripAnsi()` (or the plain theme) for plain text
- **Text Copy/Paste**: ANSI codes may appear as raw text when copied from console

## Contributing

We welcome contributions! Please read our [Contributing Guide](CONTRIBUTING.md) for details on our development process and how to submit pull requests.

## Support

- [Report Issues](https://github.com/nevware21/chromacon/issues)
- [Discussions](https://github.com/nevware21/chromacon/discussions)
- [Email Support](mailto:github+chromacon@nevware21.com)

## License

Licensed under the [MIT License](LICENSE).
