# Unreleased (v0.2.0)

## Enhancements

### Themes

- **Theme System**: `setTheme()`, `getTheme()`, `registerTheme()` and `requestTheme()` (with the `ThemeNotAvailableFn` and `ThemeDoneFn` callbacks) select the theme that formats the colors and styles, by name or by theme object
  - The registered themes and the pending requests are shared (via the global object) by every copy of chromacon, so the theme packages and scripts can be loaded in any order, and the exported themes (`ANSI_THEME`, `HTML_THEME`, ...) are frozen (use the `create...Theme()` functions, or a spread copy such as `{ ...ANSI_THEME }`, for a theme with other options), so `getTheme()` returns a `Readonly<ITheme>`
  - The request bundle (`bundle/es5/umd/chromacon-request.min.js`) can request a theme before (or without) the core being loaded, and the core's bundles complete the waiting requests once they have finished loading (so that the callbacks can use them)
  - A theme's `formatText()` formats the text at `ColorLevel.None`, so the HTML and Markdown themes still escape the text, and the plain theme still removes the escape codes, without the colors and styles
  - A color level or detector set with `setColorLevel()` or `setColorDetector()` is kept when the theme changes (a theme with its own color level, e.g. the HTML theme, only uses a kept detector after `setColorLevel(ColorLevel.AutoDetect)` is called while it's the active theme), and `setColorDetector()` without a detector removes a custom detector (so the theme's own detector, or the default detection, is used)
  - `ANSI_THEME`, `ITheme`, `IThemeFormatter`, `IColorDef`, `IBaseColor`, and the helpers for custom themes: `createAnsiFormatter()`, `getAnsiCsi()`, `applySgr()`, `isSgrOff()`, `setToString()` and `createSgrColorMapper()` (`ISgrColorMapper` and `SgrColorReplacerFn`, which remembers the 4096 colors that it most recently replaced (or found), and all of the colors used in or since the previous call that remembered a new color, and with `own()` a theme's own colors, which it never forgets)
- **Theme Packages**: each registers its themes when it's loaded, and has the core as a peer dependency
  - `@nevware21/chromacon-html`: the `html` theme (`HTML_THEME`) and `createHtmlTheme()` (`IHtmlThemeOptions`, `IHtmlStyleOptions`), and `ansiToHtml()` (`IAnsiToHtmlOptions`) and the streaming `createAnsiToHtmlParser()` (`IAnsiToHtmlParser`), which convert ANSI output to HTML and make its OSC 8 links into anchors for the safe schemes and local `file:///` paths (or none with their `links: false` option), and a link longer than 2083 characters (once it's HTML-escaped) keeps only its text
  - `@nevware21/chromacon-markdown`: the `markdown` theme (`MARKDOWN_THEME`), `createMarkdownTheme()` (`IMarkdownThemeOptions`), `setMarkdownHost()` and `getMarkdownHost()` (`MarkdownHost`), `escapeMarkdown()` and `toMarkdownCell()` (for a table cell)
  - The HTML and Markdown themes write the whole value when formatted colors and styles are nested, without any memory of their output: the HTML theme recognises its own `<span>` elements, and each Markdown value is wrapped in 2 invisible characters (U+2063 and U+2064) that mark it as the theme's own, and text can only add the theme's own formatting (never any other markup)
  - Used as strings, the HTML theme's colors and styles are their opening `<span>` (and the off codes, e.g. `reset`, close it), while the Markdown theme's are empty, as the Markdown must be balanced
  - The HTML and Markdown themes don't convert the escape codes in the text, they're removed (or shown as text with the `escapeCodes: "keep"` option)
  - `@nevware21/chromacon-palette`: the `low-light` and `color-blind` themes (`LOW_LIGHT_THEME`, `COLOR_BLIND_THEME`), their palettes (`LOW_LIGHT_PALETTE`, `COLOR_BLIND_PALETTE`), `createPaletteTheme()` and `createPaletteColorMap()` (`IPalette`)
  - `@nevware21/chromacon-phosphor`: the `green`, `amber` and `white` themes (`GREEN_THEME`, `AMBER_THEME`, `WHITE_THEME`), their phosphors (`GREEN_PHOSPHOR`, `AMBER_PHOSPHOR`, `WHITE_PHOSPHOR`), `createPhosphorTheme()` and `createPhosphorColorMap()` (`IPhosphor`)
  - `@nevware21/chromacon-plain`: the `plain` theme (`PLAIN_THEME`)
  - `@nevware21/chromacon-themes`: all of the themes

### ANSI Parsing and Colors

- **Style Parsing**: `parseAnsiStyles()` and the streaming `createAnsiStyleParser()` (with `end()` for the rest of the output) return the styled runs of ANSI output (including OSC 8 links), with the `AnsiColor`, `AnsiColorMap`, `IAnsiStyle`, `IAnsiStyledRun` and `IAnsiStyleParser` types, and `getSgrName()` names an SGR code
  - See [#278: Add a parser that resolves ANSI SGR codes into styled text runs](https://github.com/nevware21/chromacon/issues/278)
- **Color Helpers**: `ansi256ToRgb()`, `rgbToAnsi256()`, `ansiColorToCss()`, `hexToRgb()`, `DEFAULT_ANSI_PALETTE`, `AnsiPalette`, `IRgb`, and the `CsiBaseColors`, `Csi256BaseColors` and `CsiOffsets` enums

### Packaging

- **Node ES Modules**: Node's `import` uses a module that re-exports the CommonJS build (so `import` and `require` share one copy, with the same theme and color level), bundlers use the ES6 module (the `module` and `import` conditions), without changing the package type
- **Default Export**: the ES modules also have a default export, a plain object with all of the exports, like the CommonJS module (as the types are CommonJS, TypeScript needs `esModuleInterop` or `allowSyntheticDefaultImports` to import the default)
- **ASCII Bundles**: the minified bundles only contain ASCII characters (the others are escaped), so they also load on a page without a UTF-8 charset
- **Bundle Size**: the minified bundles are larger, as they now include ts-async, the theme system (with the registry that the copies of chromacon share) and the ANSI parsing: `chromacon.min.js` grows from 10.6 kB (4.9 kB gzipped) to 32.1 kB (14.4 kB gzipped) for ES5, and from 10.5 kB (5.0 kB gzipped) to 30.4 kB (13.8 kB gzipped) for ES6

### Dependencies

- **Updated @nevware21/ts-utils**: Bumped the minimum version from 0.12.6 to 0.21.1
- **Added @nevware21/ts-async**: Creates the promise returned by `requestTheme()` (with `createPromise`, so an app that uses the same copy of ts-async can select the implementation with `setCreatePromiseImpl`), which is also included in the core's bundles and the request bundle (where it always uses ts-async's default implementation)

## Behavior Changes

- **stripAnsi** (and `replaceAnsi`, `matchAnsi` and `parseAnsi`):
  - A CSI with intermediate bytes, a string (OSC, DCS, SOS, PM or APC) with non-ASCII text, and a sequence interrupted by another escape sequence (or cancelled by CAN or SUB) are removed, e.g. `stripAnsi("\x1b]0;título\x07rest")` is now `"rest"`
  - An incomplete CSI or a lone ESC at the end is removed, e.g. `"\x1b[31"` is now `""` and `"x\x1b"` is now `"x"`, while a string that is never ended is still kept
  - `ESC 5` (and the other single character sequences) no longer removes the next character, e.g. `"\x1b5n"` is now `"n"`
  - A CSI interrupted by a control character (e.g. a newline) is removed and the control character is kept, e.g. `"x\x1b[31\nmy"` is now `"x\nmy"`
  - Only an OSC is ended by a BEL (like xterm)
- **escapeAnsi**: also escapes any ESC or 8-bit introducer that is not a part of a complete escape sequence
- **Nested formatting**: restores the outer style after compound codes (e.g. `0;32`), off codes with leading zeros, off codes and resets with sub-parameters (e.g. `ESC[0:m` or `ESC[22:m`) and 8-bit codes, turns off a nested `dim()` (or `bold()`) before the outer one is restored, as they share the off code (e.g. the " c" of `bold(red("a " + dim("b") + " c"))` is no longer dim), restores `encircled()` after a nested `framed()`, as framed's off code (`54`) also turns off encircled (e.g. the " c" of `encircled(framed("b") + " c")` is encircled again), restores the underline after the colon form that turns it off (`4:0`), and writes fewer redundant codes when the formatted text is nested again
- **Values**: every value is formatted as its string, and `null` and `undefined` as an empty string
- **Color detection**: `NO_COLOR` (when it's not empty) disables the colors (unless `FORCE_COLOR` or an argument enables them), `--no-color` (or `--no-color=true`) and `--color=false` (or `never`, `none`, `no` or `off`, and `FORCE_COLOR` also accepts `no` and `off`) now disable them while `--no-color=false` and `--color=auto` (or `tty` or `if-tty`) are ignored, `FORCE_COLOR=auto` (or `tty` or `if-tty`) is also ignored (it forced the basic colors), and `--color=<level>` (e.g. `--color=16` or `--color=256`) is no longer replaced by the detected level, while `--color` (or `--color=true`) is the minimum level, which the rest of the detection can raise but no longer lowers (TeamCity before 9.1 turned the colors off), the Windows version is also detected when Node's `import` loads the package in an app that is an ES module, and in a bundled ES module with Node 20.16, 22.3 or later (which have `process.getBuiltinModule()`), the terminal (`TERM`, `COLORTERM` or `TERM_PROGRAM`) can raise the level of the Windows version but no longer lowers it (e.g. Git Bash's `TERM=xterm-256color` was the 256 colors on Windows 10 build 14931 or later, and is now true color) while `TERM=dumb` still disables the colors, Windows has the basic colors when its version can't be read (it had none, e.g. when Node can't load `os`), and in Deno each environment variable is read (they were ignored) when its `env` permission is granted (e.g. with `--allow-env`, or `--allow-env=TERM` for only some of them), so that the detection doesn't make Deno ask for it, while `NO_COLOR` is still used without the permission (from `Deno.noColor`, which is also used with it), a terminal (`Deno.stdout.isTerminal()`) has the basic colors when its `TERM` can't be read (it had none), and the Windows version (`Deno.osRelease()`) is only read when the `sys` permission is granted (it was always read)
- **Tree shaking**: `setColorLevel()` and `setColorDetector()` are no longer marked as having no side effects, so a bundler no longer removes a call to them (e.g. `setColorLevel(0)`)

## Breaking Changes

### TypeScript

- **TypeScript 4.5 or later**: the type definitions now need TypeScript 4.5 or later (or 3.6 or later with `skipLibCheck`, like v0.1.4), as they use the `IPromise` type of `@nevware21/ts-async`, whose types use `Awaited` (TypeScript 4.5) and also add the ES2018 library types (`/// <reference lib="es2018" />`) to the project

### CI / Tooling

- **Updated NodeCI Matrix**: Removed Node.js 16 and added Node.js 24 in CI
  - Node.js 16 is End-of-Life and no longer supported by required dependencies (for example `puppeteer`, `@pnpm/error`)
  - Node.js 16 CI jobs were failing due to missing `structuredClone`

---

# v0.1.4, Feb 3rd 2026

## Enhancements

### Code Quality & Maintenance

- **Removed Unused Dependencies**: Cleaned up chai and @types/chai packages that were no longer being used
  - Reduces package size and dependency surface area
  - Improves installation times
  - See [#143: Remove unused chai dependencies](https://github.com/nevware21/chromacon/pull/143)

- **Enhanced Test Coverage**: Added additional test cases for `replaceAnsi()` function
  - Improves code reliability and edge case handling
  - See [#140: Add additional replaceAnsi test](https://github.com/nevware21/chromacon/pull/140)

### Dependencies

- **Updated @nevware21/ts-utils**: Bumped minimum version from 0.11.8 to 0.12.6
  - Includes latest improvements and fixes from ts-utils library
  - Fixed internal typing issue with `_lazyGetValue`
  - See [#139: Bump @nevware21/ts-utils minimum version to 0.12.6](https://github.com/nevware21/chromacon/pull/139)

- **Updated Development Dependencies**:
  - @types/node from 24.10.9 to 25.1.0
  - puppeteer from 24.34.0 to 24.36.1
  - @microsoft/rush from 5.164.0 to 5.166.0
  - lewagon/wait-on-check-action from 1.4.1 to 1.5.0

### Links

- **Pull Requests & Issues**:
  - [#143: Remove unused chai dependencies](https://github.com/nevware21/chromacon/pull/143)
  - [#141: Update Changelist for 0.1.3](https://github.com/nevware21/chromacon/pull/141)
  - [#140: Add additional replaceAnsi test](https://github.com/nevware21/chromacon/pull/140)
  - [#139: Bump @nevware21/ts-utils minimum version to 0.12.6](https://github.com/nevware21/chromacon/pull/139)
  - [#137: Bump @types/node from 24.10.9 to 25.1.0](https://github.com/nevware21/chromacon/pull/137)
  - [#136: Bump puppeteer from 24.36.0 to 24.36.1](https://github.com/nevware21/chromacon/pull/136)
  - [#134: Bump lewagon/wait-on-check-action from 1.4.1 to 1.5.0](https://github.com/nevware21/chromacon/pull/134)
  - [#133: Bump puppeteer from 24.35.0 to 24.36.0](https://github.com/nevware21/chromacon/pull/133)
  - [#131: Bump @microsoft/rush from 5.165.0 to 5.166.0](https://github.com/nevware21/chromacon/pull/131)
  - [#130: Bump puppeteer from 24.34.0 to 24.35.0](https://github.com/nevware21/chromacon/pull/130)
  - [#129: Delete .github/workflows/sync-rush-versions.yml](https://github.com/nevware21/chromacon/pull/129)
  - [#128: Update auto-approve conditions for PRs](https://github.com/nevware21/chromacon/pull/128)
  - [#127: Update GitHub Actions workflow for Rush version sync](https://github.com/nevware21/chromacon/pull/127)
  - [#126: Bump @microsoft/rush from 5.164.0 to 5.165.0](https://github.com/nevware21/chromacon/pull/126)
- **Full Changelog**: https://github.com/nevware21/chromacon/compare/0.1.3...0.1.4

---

# v0.1.3, Dec 26th 2025

## New Features

### Text Processing Utilities

- **Added `escapeAnsi()` Function**: New utility that escapes ANSI escape sequences in strings by converting them to their string representation
  - Converts `\x1b` to `\\x1b` for visible display of ANSI codes
  - Useful for debugging, logging, and displaying formatted text as plain text
  - Handles all ANSI escape sequence types including colors, styles, cursor movements, and terminal links
  - See [escapeAnsi API](https://nevware21.github.io/chromacon/typedoc/core/functions/escapeAnsi.html) for details

- **Added `replaceAnsi()` Function**: Replace ANSI escape sequences with custom content
  - Supports string replacement or custom callback functions for advanced transformations
  - Enables flexible text processing and format conversion
  - Perfect for sanitizing or transforming colored output
  - See [replaceAnsi API](https://nevware21.github.io/chromacon/typedoc/core/functions/replaceAnsi.html) for details

- **Exposed `parseAnsi()` Function**: Previously internal, now publicly available for parsing ANSI sequences
  - Parse ANSI escape sequences into structured data
  - Returns detailed information about escape codes, positions, and content
  - Enables advanced ANSI sequence analysis and manipulation
  - See [parseAnsi API](https://nevware21.github.io/chromacon/typedoc/core/functions/parseAnsi.html) for details

### Enhancements

- **Improved Code Organization**: Reordered function files to avoid circular dependencies for better maintainability
- **Enhanced Linting**: Added auto semi-colon fixing to ESLint configuration for consistent code style

### Dependencies

- **Updated Dependencies**: Bumped various development dependencies including:
  - chai from 6.2.1 to 6.2.2
  - puppeteer from 24.32.1 to 24.34.0
  - @microsoft/rush from 5.163.0 to 5.164.0
  - peter-evans/rebase from 2 to 4

### Links

- **Pull Requests & Issues**:
  - [#124: Add additional functions, escapeAnsi, replaceAnsi, expose parseAnsi](https://github.com/nevware21/chromacon/pull/124)
  - [#123: Bump chai from 6.2.1 to 6.2.2 in /core](https://github.com/nevware21/chromacon/pull/123)
  - [#122: Bump puppeteer from 24.33.1 to 24.34.0 in the puppeteer group](https://github.com/nevware21/chromacon/pull/122)
  - [#121: Include common/scripts in sync-rush-versions workflow commits](https://github.com/nevware21/chromacon/pull/121)
  - [#120: Add write permissions to sync-rush-versions workflow](https://github.com/nevware21/chromacon/pull/120)
  - [#119: Bump puppeteer from 24.33.0 to 24.33.1 in the puppeteer group](https://github.com/nevware21/chromacon/pull/119)
  - [#118: Fix sync-rush-versions workflow detached HEAD error](https://github.com/nevware21/chromacon/pull/118)
  - [#117: Fix git diff glob pattern in sync-rush-versions workflow](https://github.com/nevware21/chromacon/pull/117)
  - [#116: Update sync-rush-versions.yml](https://github.com/nevware21/chromacon/pull/116)
  - [#115: Add fetch-depth to checkout action in workflow](https://github.com/nevware21/chromacon/pull/115)
  - [#114: Bump @microsoft/rush from 5.163.0 to 5.164.0](https://github.com/nevware21/chromacon/pull/114)
  - [#109: Bump peter-evans/rebase from 2 to 4](https://github.com/nevware21/chromacon/pull/109)
  - [#105: Bump puppeteer from 24.32.1 to 24.33.0 in the puppeteer group](https://github.com/nevware21/chromacon/pull/105)
- **Full Changelog**: https://github.com/nevware21/chromacon/compare/0.1.2...0.1.3

---

# v0.1.2, Dec 10th 2025

## New Features

### Enhancements

- **Added `normal` Style**: New text style that sets normal intensity, providing an explicit way to reset bold/dim effects while preserving other formatting
  - Useful for fine-grained control over text intensity within formatted output
  - Complements existing `bold` and `dim` styles
  - See [normal style API](https://nevware21.github.io/chromacon/typedoc/core/variables/normal.html) for details

### Links

- **Pull Requests & Issues**:
  - [#98: Add normal style (sets the normal intensity)](https://github.com/nevware21/chromacon/pull/98)
- **Full Changelog**: https://github.com/nevware21/chromacon/compare/0.1.1...0.1.2

---

# v0.1.1, Dec 9th 2025

## Documentation Improvements

### Updates

- **Updated Style Exports**: Styles are now exported as `ChromaStyle` types and not just `CsiStyle` for better TypeScript support
- **Enhanced Examples**: Updated all color and style examples to show all three usage patterns:
  - Function call syntax: `color("text")` - includes automatic reset
  - Template literal syntax: `` `${color}text` `` - no reset included  
  - String concatenation: `color + "text"` - no reset included
  - Concat method: `color.concat("text")` - no reset included
  - *Each example now clearly indicates whether reset codes are included or not

### Links

- **Full Changelog**: https://github.com/nevware21/chromacon/compare/0.1.0...0.1.1

---

# v0.1.0, Dec 6th 2025

## Initial Release

This is the first release of **@nevware21/chromacon** - a powerful, TypeScript/JavaScript library for adding colors and text formatting to your console and terminal output.

### Features

#### Rich Color & Text Formatting Support
- **16 Basic Colors**: Standard terminal colors (black, red, green, yellow, blue, magenta, cyan, white, gray)
- **Bright Color Variants**: Enhanced brightness versions of all basic colors
- **Background Colors**: Full background color support for both basic and bright colors
- **Text Styling**: Bold, dim, italic, underline, strikethrough, overlined, blink, inverse, hidden, framed, encircled
- **Advanced Color Support**: 256-color palette and true color (24-bit RGB) support

#### Intelligent Environment Detection
- **Automatic Color Support Detection**: Intelligently detects color capabilities across different environments
- **Color Level Configuration**: Manual override support for specific color levels (None, Basic, 256-color, True color)
- **Cross-Platform Compatibility**: Works seamlessly in Node.js, browsers, and web workers
- **Graceful Degradation**: Automatically falls back to supported color levels

#### Text Processing Utilities
- **`stripAnsi()`**: Remove ANSI escape sequences from text for plain text output
- **`matchAnsi()`**: Find and extract ANSI codes from formatted text
- **Polynomial Regex Protection**: Secure regex implementation to prevent ReDoS attacks

#### Theming Architecture  
- **ANSI Theme**: Default theme with standard ANSI escape sequences
- **Theme System Foundation**: Extensible architecture for future theme implementations
- **Future Theme Support**: Prepared for HTML, Markdown, and custom theme implementations

#### Developer Experience
- **Full TypeScript Support**: Comprehensive type definitions and IntelliSense support
- **Flexible API**: Both functional (`red("text")`) and string-based (`${red}text${reset}`) usage patterns
- **Smart Color Restoration**: Automatic color context restoration when nesting color functions
- **Output Optimization**: Intelligent removal of redundant ANSI escape sequences for cleaner output
- **Tree-Shakable Exports**: Import only what you need for optimal bundle size
- **Minimal Dependencies**: Lightweight with only essential utilities (@nevware21/ts-utils)

#### Platform Support
- **Node.js**: Full support for terminal applications and server-side logging
- **Modern Browsers**: Complete ANSI support in developer tools console
- **Web Workers**: Seamless operation in web worker environments
- **Cross-Environment**: Consistent behavior across different JavaScript runtimes


### Links

- **Pull Requests & Issues**:
  - [#82: Update ansi formatter to reduce duplicates and unnecessary escape codes](https://github.com/nevware21/chromacon/pull/82)
  - [#76: Bump lewagon/wait-on-check-action from 1.3.4 to 1.4.1](https://github.com/nevware21/chromacon/pull/76)
  - [#75: Address karme-typescript browser failures](https://github.com/nevware21/chromacon/pull/75)
  - [#74: Update api-reference links](https://github.com/nevware21/chromacon/pull/74)
  - [#73: Add Dependabot auto approval action](https://github.com/nevware21/chromacon/pull/73)
  - [#72: Update Pure annotations](https://github.com/nevware21/chromacon/pull/72)
  - [#69: Remove the auto merge action](https://github.com/nevware21/chromacon/pull/69)
  - [#68: Update dependabot auto merge action](https://github.com/nevware21/chromacon/pull/68)
  - [#64: Bump puppeteer from 24.31.0 to 24.32.0 in the puppeteer group](https://github.com/nevware21/chromacon/pull/64)
  - [#62: Bump @types/eslint from 8.56.12 to 9.6.1 in the types group](https://github.com/nevware21/chromacon/pull/62)
  - [#60: Update Readme and add examples to better call out color restoration and direct usage](https://github.com/nevware21/chromacon/pull/60)
  - [#57: Bump the rollup group in /core with 3 updates](https://github.com/nevware21/chromacon/pull/57)
  - [#49: Update dependencies](https://github.com/nevware21/chromacon/pull/49)
  - [#46: Bump actions/setup-node from 4 to 6](https://github.com/nevware21/chromacon/pull/46)
  - [#45: Bump actions/checkout from 4 to 6](https://github.com/nevware21/chromacon/pull/45)
  - [#44: Auto sync rush.json dependabot changes](https://github.com/nevware21/chromacon/pull/44)
  - [#2: Initial Support for stripAnsi and color support detection](https://github.com/nevware21/chromacon/pull/2)

### Documentation

- [API Documentation](https://nevware21.github.io/chromacon/#api-reference)
- [GitHub Repository](https://github.com/nevware21/chromacon)
- [NPM Package](https://www.npmjs.com/package/@nevware21/chromacon)

### Planned Features

- **HTML Theme**: Convert colors and styles to HTML markup
- **Markdown Theme**: Generate markdown-compatible formatting  
- **Plain Text Theme**: Strip all formatting for plain text output (Can already be indirectly achieved with the default ANSI theme by setting the color support to None)
- **Custom Themes**: Developer-defined theme implementations
- **Extended Color Palettes**: Additional built-in color schemes
- **Performance Optimizations**: Further runtime improvements

---

**Full Changelog**: https://github.com/nevware21/chromacon/commits/0.1.0
