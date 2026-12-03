# @nevware21/chromacon-html

The HTML theme and ANSI to HTML conversion for [@nevware21/chromacon](https://github.com/nevware21/chromacon), so the same code that writes colors and styles to a terminal can generate a web page, a report or a log viewer.

## Installation

```bash
npm install @nevware21/chromacon @nevware21/chromacon-html --save
```

## Usage

The package registers the `"html"` theme when it's loaded, so it can be selected by name. With the HTML theme each color and style returns its HTML, with the text HTML-escaped and the `<span>` elements nested like the calls, so the output can be added to a page as it is:

```typescript
import { setTheme, red, blue, bold, reset } from "@nevware21/chromacon";
import { ansiToHtml, createAnsiToHtmlParser, createHtmlTheme } from "@nevware21/chromacon-html";

setTheme("html");
red("Error");                       // <span class="nwchroma-fg-1">Error</span>
red("a < " + blue("b"));            // <span class="nwchroma-fg-1">a &lt; <span class="nwchroma-fg-4">b</span></span>
`${red}Error${reset} done`;         // <span class="nwchroma-fg-1">Error</span> done
reset(`${red}${bold}<b>${reset}`);  // <span class="nwchroma-fg-1"><span class="nwchroma-bold">&lt;b&gt;</span></span>

// Inline styles instead of classes
setTheme(createHtmlTheme({ inlineStyles: true }));
red(bold("Error"));                 // <span style="color:#cd0000"><span style="font-weight:bold">Error</span></span>

// Convert existing ANSI output
ansiToHtml("\x1b[1;31mFAIL\x1b[0m done");   // <span class="nwchroma-bold nwchroma-fg-1">FAIL</span> done

// Convert output that's received in chunks, the style carries from one chunk to the next
const parser = createAnsiToHtmlParser();
parser.push("\x1b[31mred\x1b");     // <span class="nwchroma-fg-1">red</span>
parser.push("[1m bold");            // <span class="nwchroma-bold nwchroma-fg-1"> bold</span>
parser.end();                       // The rest that's held back, "" here
```

- The text is HTML-escaped, and the theme's own markup in it (e.g. of a nested call) is kept: its `<span>` tags with exactly the attributes it writes, the `</span>` that closes one of them, and the `&amp;`, `&lt;`, `&gt;`, `&quot;` and `&#39;` entities. Any other markup (or text that only looks like the theme's tags) is escaped. The span tags are paired like a browser pairs them, so the closing tag of any other span tag (e.g. `<span id="x">` or `<SPAN>`) is also escaped, a closing tag other than `</span>` (e.g. `</SPAN>` or `</span >`) never closes one of the theme's spans, a `</span>` that doesn't close one of the theme's spans is escaped and a span that isn't closed is closed, so the output is always balanced, and the text can only add the theme's own spans, never any other markup or attribute. The other span tags are paired as they're shown, after the escape codes of their text are removed (or shown). The output never nests more than 257 spans deep (Chrome's limit is 512), deeper own spans are shown as text (a deeper opening tag of the theme is escaped, with its `</span>`), as a browser doesn't nest the elements beyond its limit, which would move the deeper text out of the spans that it's in (e.g. a `hidden`). So a color or style keeps up to 256 spans in its value, and `reset(...)` up to 257, so passing an output to `reset()` again doesn't change it.
- Untrusted text can use up that depth, so a formatted value that is added after it is shown as text and loses its style, e.g. `red("Error: " + "<span>".repeat(256) + hidden("TOKEN"))` shows `TOKEN`. So pass untrusted text through a formatter (e.g. `reset(user)`, which adds no span) before combining it with other formatted values, which closes its spans: `red(reset(user) + hidden("TOKEN"))` keeps it hidden.
- Used as a string, a color or style is its opening tag and an off code (e.g. `reset` or `normal`) is a `</span>`, so `${red}Error${reset}` is balanced. The text between them isn't passed to the theme, so pass the whole string to a color or style (e.g. `reset(...)`, which adds no span) to escape its text and balance its spans.
- With the inline styles each span has its own colors, so the colors nested in an `inverse` (or a `dim`) keep their own colors, e.g. `inverse(red("x"))` is red text on the swapped colors, while the stylesheet of the classes swaps (and dims) the classes nested in them.
- The theme doesn't convert the ANSI escape codes in the text, they're removed by default (the whole introducer of a string that isn't ended, e.g. an OSC, is removed and its text is kept, like the plain theme), or shown as text (like `escapeAnsi()`) with `createHtmlTheme({ escapeCodes: "keep" })`, in each text between the theme's markup on its own (so a sequence that is not complete can't remove the markup after it). The entities are the theme's markup too, so they also split a sequence, e.g. an OSC 8 link whose URL has an `&amp;` is cut there and its URL is shown as text. Any other control character, other than a tab, LF, FF or CR (e.g. a BEL, NUL or DEL that isn't in a sequence), is also removed or shown as text (e.g. `\x07`), so the output never has a raw ESC, C1 or other control character that HTML doesn't allow in the text. Use `ansiToHtml()` or `createAnsiToHtmlParser()` to show the colors, styles and OSC 8 links of ANSI output as HTML, which remove the same control characters (including the introducer of a string that is never ended, whose text is kept). The control characters of a link are also removed, before it's checked to be safe. `createAnsiToHtmlParser()` holds back a string that isn't ended until `end()`, and one that becomes longer than 4096 characters is dropped, with the output after it up to its end or the next escape sequence, while `ansiToHtml()` keeps it as text.
- The text is only escaped while the HTML theme is the active theme (including with `ColorLevel.None`, where only the escaped text is written), so set the theme object (e.g. `setTheme(HTML_THEME)`) and check that it returns `true`, as `setTheme("html")` uses the default ANSI theme when the theme isn't registered.

The self-contained browser bundles (`bundle/es5/umd/chromacon-html.min.js`, ...) also register the theme when the script is loaded, before or after the core's script.

See [Themes and HTML Output](https://nevware21.github.io/chromacon/Themes.html) for the stylesheet of the classes, the options, loading the theme on demand with `requestTheme()`, and screenshots, and the [API Reference](https://nevware21.github.io/chromacon/typedoc/html/index.html) for the details.

## License

[MIT](https://github.com/nevware21/chromacon/blob/main/LICENSE)
