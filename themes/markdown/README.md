# @nevware21/chromacon-markdown

The Markdown theme for [@nevware21/chromacon](https://github.com/nevware21/chromacon), so the same code that writes colors and styles to a terminal can write Markdown, for example for a GitHub issue, a pull request comment, a job summary or a wiki page. The text is escaped, so the output of existing code is valid Markdown that shows the text as is.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-markdown --save
```

## Usage

The package registers the `"markdown"` theme when it's loaded, so it can be selected by name. With the theme each color and style returns the final Markdown of its value, which is written (or added to the Markdown) as is:

```typescript
import { setTheme, red, bold, italic, strikethrough, underline } from "@nevware21/chromacon";
import { createMarkdownTheme, setMarkdownHost } from "@nevware21/chromacon-markdown";

// The output is shown without the invisible markers around it (see below)
setTheme("markdown");
setMarkdownHost("github");
red("Error in " + bold("src/*.ts"));    // Error in **src/\*.ts**
bold("a " + italic("b"));               // **a *b***
strikethrough("old");                   // ~~old~~
underline("new");                       // <ins>new</ins>

// The colors with the hosts that allow inline HTML
setMarkdownHost("generic");
red("Error");                           // <span style="color:#cd0000">Error</span>

// A theme for a host
setTheme(createMarkdownTheme({ host: "commonmark" }));
underline(bold("new"));                 // **new**
```

The theme formats the styles for a host: `"github"`, `"gitlab"`, `"azure-devops"` (wiki pages), `"bitbucket"`, `"generic"` or `"commonmark"`. When the host isn't set with `setMarkdownHost()` (or the theme's options), it's detected from the CI service (`GITHUB_ACTIONS`, `GITLAB_CI`, `TF_BUILD` or `BITBUCKET_BUILD_NUMBER`, in Deno only those whose `env` permission is granted, e.g. with `--allow-env` or `--allow-env=GITHUB_ACTIONS`), and it's `"generic"` otherwise, see `getMarkdownHost()`. The host is used when a color or style is called. GitHub and GitLab remove inline styles, so the colors only change the text with the `"azure-devops"` and `"generic"` hosts. `"generic"` is CommonMark that renders inline HTML, such as markdown-it with `html: true` (which the VS Code preview uses); a renderer without inline HTML (markdown-it's default) shows the tags as text, so use `"commonmark"` for it. A renderer that links bare domain names (markdown-it's `linkify`) also links names like `README.md`, and other dialects (such as kramdown on GitHub Pages) have syntax that isn't escaped.

### Markers

The Markdown of each color and style is between 2 invisible markers, U+2063 (INVISIBLE SEPARATOR) before it and U+2064 (INVISIBLE PLUS) after it, e.g. `bold("x")` is `"\u2063**x**\u2064"`. The markers aren't shown, but they're characters of the Markdown: they stay in the string (when it's written or added to other Markdown), and in the rendered text (e.g. when it's copied to the clipboard). With them a color or style finds the output of the colors and styles in its value: it reads the Markdown between each pair of markers back into the text and its formatting, escapes the rest of the value as text, and writes the whole value again with its own color or style, so the text is escaped once and only the outer markers are kept. The blank lines at the start and end of a value are outside of the markers (so they stay blank), and an empty value (or a blank value that ends with a line end) is returned as is. The spaces and tabs after the last line end of a value (or a value that is only spaces and tabs) are kept between the markers, with the first one as an entity (`red("    ")` is `"\u2063&#32;   \u2064"`), so they can't be the indent of the next value (`red("    ") + green("ok")` isn't an indented code block), while the spaces at the end of a line with text don't get an entity (`red("ok   ")` is `"\u2063ok   \u2064"` with the `"github"` host). So a line that only has a blank value isn't a blank line, and doesn't end the paragraph: `["a", "  ", "b"].map((line) => red(line)).join("\n")` is one paragraph, while `red("a\n  \nb")` is 2 paragraphs, so use an empty line, or write the line ends outside of the values (`red("a") + "\n\n" + red("b")`).

Only the formatting that the theme writes is read between the markers (the emphasis delimiters, and the `<b>`, `<i>`, `<s>`, `<ins>` and `<span style="color:...">` tags with a valid color), and everything else is escaped again, so text that has a pair of markers around some Markdown can only add the formatting of the styles and colors, never a link, an image or any other Markdown or HTML. A marker that isn't in a pair is removed.

The markers are also next to the delimiters at the start and end of each value (like letters), so the Markdown of values next to each other doesn't mix, e.g. `bold("a") + bold("b")` renders as 2 bold words. Don't remove the markers: without them `bold("a") + bold("b")` is `**a****b**`, which renders as `<strong>a****b</strong>`.

Writing raw Markdown emphasis (or other Markdown delimiters) around a formatted value isn't supported: as the markers are like letters, a delimiter at the start (or end) of the value can close (or open) the emphasis around it, e.g. with the `"github"` host `"**Total: " + green(bold("3") + " ok") + "**"` renders as `<strong>Total: </strong>3** ok**`. Format the whole text with the colors and styles instead, which nest correctly: with the `"github"` host `bold("Total: " + green(bold("3") + " ok"))` is `**Total: 3 ok**` (and with `"generic"` it's `<b>Total: <span style="color:#00cd00">3 ok</span></b>`).

### Escaping and nesting

The Markdown parses (as CommonMark and the GFM) with the formatting that each character has in the nested colors and styles:

- The text is escaped once, so it's shown as is (including any backslashes and Markdown in it), and each line is written on its own.
- A style nested in itself (e.g. `strikethrough("a " + strikethrough("b"))`) isn't written again, the same formatting next to itself is merged (`red(bold("a") + bold("b"))` is `**ab**`), and the formatting that lasts longer is written outside (`bold(italic("x") + "y")` is `***x*y**`). A color or style applies to all of its value (as with the ANSI theme), so an off code called as a function (e.g. `normal("b")` or `reset("b")`) doesn't turn off the style it's in: `bold("a " + normal("b"))` is `**a b**`.
- When the `**`, `*` or `~~` delimiters wouldn't open and close as nested, e.g. next to punctuation before a letter or a marker (`bold("[WARN]")` and `red(bold("[WARN]") + "msg")`), also when there's a strikethrough between them (`bold("Was:") + strikethrough("10")` in a value), or between letters (`italic(bold("a") + "b" + bold("c"))`), the `<b>`, `<i>` and `<s>` tags are used (with `"github"`: `<b>\[WARN\]</b>`, `<b>\[WARN\]</b>msg` and `<i>**a**b**c**</i>`), while `red("- " + bold("[WARN]") + " Disk full")` is `\- **\[WARN\]** Disk full`. With the `"bitbucket"` and `"commonmark"` hosts (which don't render HTML) the `_` delimiters are used (`red("x " + italic(bold("a") + "b" + bold("c")) + " y")` is `x _**a**b**c**_ y`), or a word joiner (U+2060, which isn't shown) next to the delimiter.
- The mentions, issue references and emoji shortcodes (`@me`, `#12`, `GH-12`, `:smile:`, the GitLab references such as `!12`, `GL-12`, `~bug` and `[vulnerability:1]` with the `"gitlab"` host, and the pull requests such as `!12` with the `"azure-devops"` host) get a word joiner (`&#8288;`) after the `@`, `#` or `:` (...), the `:` of `://` and the `.` of `www.` (also after a delimiter, e.g. `**x**www.`) get a word joiner (U+2060), and a `/` or `;` at the start of a line is escaped (`\/close` and `\;;;`, with every host), so the Markdown doesn't link (or notify) anyone, run a GitLab quick action or start GitLab front matter.
- The ANSI escape codes in the text aren't converted: they're removed, or shown as text (e.g. `\x1b[31m`) with `createMarkdownTheme({ escapeCodes: "keep" })`. When they're removed, the text of a string (e.g. an OSC) that is not ended is kept without its introducer, e.g. `red("a\x1b]0;title")` is `a0;title`. The Markdown never contains an ESC or another C1 control.
- Used as strings (e.g. `` `${bold}Error${normal}` ``) the colors and styles are an empty string, as the Markdown must be balanced, so call them as functions.
- With `ColorLevel.None` the text is still escaped (between the markers), without any formatting, and the output of the nested colors and styles isn't escaped again.

Use `escapeMarkdown()` for any other text that's added to the Markdown, e.g. `"- " + escapeMarkdown(fileName)`. It escapes the whole value as text: the markers are removed, so a formatted value shows its Markdown and the text can't add any formatting, and the escape codes are removed from each text between the markers, like the theme. Escape all of the text at once, as the values that are escaped separately can still be Markdown when they're joined (e.g. `escapeMarkdown("1") + escapeMarkdown(". item")` is a list item). Use `toMarkdownCell()` for the text of a table cell: it replaces the line ends with `<br>` (or a space when the host doesn't render HTML), escapes any `|` and writes a backslash at the end as `&#92;`, e.g. `"| " + toMarkdownCell(escapeMarkdown(fileName)) + " | " + toMarkdownCell(green(status)) + " |"`. Like the theme, both use the host of `getMarkdownHost()` when one isn't passed (e.g. `escapeMarkdown(fileName, "gitlab")`). A formatted value is written line by line, so use `toMarkdownCell()` on it (not on the text passed to the colors and styles), which keeps its markers. The self-contained browser bundles (`bundle/es5/umd/chromacon-markdown.min.js`, ...) also register the theme when the script is loaded, before or after the core's script.

See [Markdown Theme](https://nevware21.github.io/chromacon/Themes.html#markdown-theme) for the details and screenshots, and the [API Reference](https://nevware21.github.io/chromacon/typedoc/markdown/index.html).

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
