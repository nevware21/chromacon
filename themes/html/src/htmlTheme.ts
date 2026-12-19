/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrEvery, arrSlice, encodeAsHtml, isArray, objForEachKey, objFreeze, strPadStart, strRepeat, strReplace, strSplit,
    strStartsWith, strSubstring
} from "@nevware21/ts-utils";
import { applySgr, ColorLevel, escapeAnsi, getAnsiCsi, IAnsiStyle, IColorDef, isSgrOff, ITheme, IThemeFormatter, stripAnsi } from "@nevware21/chromacon";
import { _asText, _classPrefix, _htmlOpenTag, _isSafeCss, CLOSE_SPAN, CONTROLS_REGEXP, EMPTY_STRING, IHtmlStyleOptions } from "./ansiToHtml";

// The markup that the theme writes, an opening tag with the attributes that it writes (a class and / or a style, in
// that order, which are then validated), the closing tag and the entities of the escaped text
// eslint-disable-next-line security/detect-unsafe-regex -- an attribute ends at the quote that it doesn't match, so it doesn't backtrack
const MARKUP_REGEXP = /<span(?: class="([^"<>]+)")?(?: style="([^"<>]+)")?>|<\/span>|&(?:amp|lt|gt|quot|#39);/g;

// The start of any other opening or closing span tag in a text (after its escape codes are removed or shown), as a
// browser reads it: the name in any (ASCII) case, followed by white space (a tab, LF, FF, CR or space), "/" or ">"
const TAG_REGEXP = /<(\/?)span(?=[\t\n\f\r \/>])/gi;

// A control (of CONTROLS_REGEXP) or a character that is escaped, a text without them is written as it is (e.g. the
// text between the entities of a tag that is escaped)
// eslint-disable-next-line no-control-regex
const SPECIAL_REGEXP = /[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f&<>"']/;

// The deepest nesting of the theme's own spans in the output (including the span of the color or style, so one less in
// its value), the deeper opening tags are escaped, as a browser doesn't nest the elements beyond a limit (512 in
// Chrome), so the deeper spans (and their text) would no longer be in the spans that they're nested in (e.g. a hidden)
const MAX_DEPTH = 257;

// The names of the classes (after the prefix)
const CLASS_REGEXP = /^(?:bold|dim|italic|blink|inverse|hidden|framed|encircled|(?:double-)?underline|strikethrough|overlined|[fb]g-(?:1[0-5]|\d))$/;

// The declarations of the inline styles other than the colors, which are only written with the inline styles, the
// text decoration only has its lines (and spaces)
const STYLE_REGEXP = /^(?:font-weight:bold|font-style:italic|visibility:hidden|border(?::1px solid|-radius:50%)|text-decoration:(?:(?:under|over)line|line-through|double| )+)$/;

// The declarations of a color, with a value that must be a safe CSS value (as for the palette, which has no line
// terminator, so that the "." matches all of it)
const COLOR_REGEXP = /^(?:background-|text-decoration-)?color:(.+)$/;

// Returns a control as text, like escapeAnsi (e.g. "\x07")
function _hex(char: string): string {
    return "\\x" + strPadStart(char.charCodeAt(0).toString(16), 2, "0");
}

/**
 * Options for {@link createHtmlTheme}, the options of the classes or inline styles
 * ({@link IHtmlStyleOptions}, which {@link ansiToHtml} also uses) and what is done with the
 * escape codes in the text.
 * @since 0.2.0
 */
export interface IHtmlThemeOptions extends IHtmlStyleOptions {
    /**
     * What to do with the ANSI escape codes in the text (e.g. the output of another program, or a
     * value formatted with the ANSI theme), as the theme only writes its own colors and styles,
     * default `"strip"`:
     * - `"strip"` - remove them, like `stripAnsi()`, and the whole introducer of a string that is
     * not ended (e.g. an OSC), which keeps its text like the plain theme, e.g. `a\x1b]0;t` is `a0;t`.
     * - `"keep"` - show them as text, like `escapeAnsi()`, e.g. `\x1b[31m`.
     *
     * The escape codes of each text between the theme's own markup (e.g. of a nested call) are
     * removed or shown on their own, so an escape sequence never includes the markup after it (e.g.
     * a sequence that is not complete, or a string that is ended by the text of a nested call). The
     * entities are also the theme's own markup, so they split a sequence too, e.g. an OSC 8 link
     * whose URL has an `&amp;` is cut there and its URL is shown as text (the theme escapes the text,
     * so pass the text with the escape codes unescaped). Any control character that is left, other
     * than a tab, LF, FF or CR (e.g. the ESC or C1 control of a sequence that is not complete, or a
     * BEL, CAN, SUB, NUL or DEL that is not in a sequence) is removed, or shown as text (e.g.
     * `\x07`) when the escape codes are kept, so the HTML never has a control character other than
     * the ASCII whitespace, which HTML doesn't allow in the text. The other span tags of a text are
     * paired (see {@link createHtmlTheme}) after its escape codes are removed (or shown), so a tag
     * that is removed with an escape sequence (e.g. in the title of an OSC) doesn't close (or
     * keep open) another tag. Use {@link ansiToHtml} (or {@link createAnsiToHtmlParser}), which
     * also removes these control characters, to show the colors, styles and links of the escape
     * codes as HTML.
     * @since 0.2.0
     */
    escapeCodes?: "strip" | "keep";
}

/**
 * Create a theme that writes the colors and styles as HTML `<span>` elements, using the same
 * classes or inline styles as {@link ansiToHtml}. Each color and style returns its HTML, with the
 * text HTML-escaped and the `<span>` elements balanced, so the value can be added to a page as it
 * is returned:
 * - Each color or style wraps its value in its `<span>`, so the spans are nested like the calls
 * (e.g. `bold(red(x))`). A value that is empty (after the escape codes are removed) is not
 * wrapped, and an off code called as a function (e.g. `reset(x)` or `normal(x)`) has no span, it
 * only escapes (and balances) its value, so it doesn't turn off the colors and styles it's in.
 * - The markup that the theme writes in the value (e.g. of a nested call) is kept: its own
 * `<span>` tags, with exactly the attributes it writes, the `</span>` that closes one of them and
 * the `&amp;`, `&lt;`, `&gt;`, `&quot;` and `&#39;` entities. Any other markup (or text that only
 * looks like the theme's tags, e.g. with another class prefix, another attribute or a style that
 * the theme doesn't write) is HTML-escaped. The span tags are paired like a browser pairs them: any
 * other span tag is escaped, which is `<span` or `</span` in any case followed by white space (a
 * tab, LF, FF, CR or space), `/` or `>` (e.g. `<span id="x">`, `<SPAN>` or `</span >`). A closing
 * tag closes the last tag that is open, so the closing tag of a tag that is escaped is also escaped,
 * while a closing tag other than `</span>` only closes a tag that is escaped, so it never closes one
 * of the theme's spans. A `</span>` that doesn't close one of its spans is escaped, and a span that
 * is not closed is closed at the end of the value. The other span tags are paired as they are shown,
 * after the escape codes of their text are removed (or shown), see the `escapeCodes` option. The
 * value isn't parsed as HTML, so the theme's markup is also used in the text of other markup (e.g.
 * the entities in an attribute of a tag that is escaped). So text that is exactly the theme's own
 * markup is used as formatting, which can only add the theme's own spans, never any other markup
 * or attribute.
 * - The output never nests more than 257 spans deep (Chrome's limit is 512), deeper own spans are
 * shown as text: a deeper opening tag of the theme (e.g. in a user's text, or of a call nested in
 * more than 256 calls) is escaped, and so is its `</span>`. So a color or style keeps up to 256
 * spans in its value (in its own span), and a value that has no span (e.g. of `reset(x)`) keeps up
 * to 257, so passing an output to `reset()` again doesn't change it. A browser doesn't nest the
 * elements beyond its limit, it would move the deeper spans (and their text) out of the spans that
 * they're in (e.g. a `hidden`). The spans of an untrusted text use up this depth, so pass untrusted
 * text through a formatter (e.g. `reset(user)`, which adds no span) before combining it with other
 * formatted values, as that closes its spans, e.g. `red("Error: " + "<span>".repeat(256) + hidden("TOKEN"))`
 * shows the `TOKEN`, while `red(reset(user) + hidden("TOKEN"))` keeps it hidden.
 * - The own opening tags are `<span>`, `<span class="...">`, `<span style="...">` and
 * `<span class="..." style="...">` (one space, double quotes and no other attribute). The class is
 * one or more (separated by one space) of the `classPrefix` (without controls and ASCII whitespace,
 * HTML-escaped) followed by `bold`, `dim`, `italic`, `underline`, `double-underline`, `blink`, `inverse`, `hidden`,
 * `strikethrough`, `overlined`, `framed`, `encircled`, `fg-0` to `fg-15` or `bg-0` to `bg-15`, and
 * is not used with `inlineStyles`. The style is one or more (separated by `;`, without spaces or a
 * trailing `;`) of the `color:C`, `background-color:C` and `text-decoration-color:C`
 * declarations, where C is a safe CSS value, as for the `palette` (e.g. a hex color, a name or a
 * color function, such as `rgb()`, `color-mix()` or `var()`, with balanced parentheses), and with
 * `inlineStyles` the `font-weight:bold`, `font-style:italic`, `visibility:hidden`,
 * `border:1px solid`, `border-radius:50%` and `text-decoration:` (with only the `underline`,
 * `line-through`, `overline` and `double` lines, and spaces) declarations.
 * - The ANSI escape codes in the text (e.g. the output of another program) are not converted,
 * they're removed or shown as text (see the `escapeCodes` option), use {@link ansiToHtml} to show
 * their colors, styles and links as HTML.
 * - Each span has its own colors, so with the inline styles the colors nested in an `inverse` (or a
 * `dim`) keep their own colors, e.g. `inverse(red("x"))` is red text on the swapped (default)
 * colors, and `red(inverse("x"))` swaps the default colors rather than the red. With the classes
 * the stylesheet swaps (and dims) the colors of the classes nested in (and around) them. A style
 * nested in itself adds another span (e.g. a nested `framed` adds another border).
 * - Used as a string (e.g. `${red}`) a color or style is its opening tag (a `<span>` without
 * attributes when it has no style, e.g. `blink` with the inline styles or a color that is not
 * supported by the color level), and an off code (a code that only turns colors or styles off:
 * `reset`, `normal`, `notFramed`, `notOverlined`, `ulDefaultColor` and
 * `disableProportionalSpacing`, or the codes 39 and 49 that end the colors) is a `</span>`,
 * which closes the last span. So `${red}Error${reset}` is balanced, while an off code doesn't
 * close the other spans of its attributes (e.g. `${red}${bold}x${reset}` leaves the red open), and
 * the text between them is not escaped, as it is not passed to the theme. Pass the whole string to
 * a color or style (e.g. `reset(...)`, which adds no span) to escape its text and balance its
 * spans.
 *
 * With `ColorLevel.None` the value is escaped and balanced in the same way, without adding a
 * span, and the colors and styles used as strings are empty strings. The text is only escaped
 * while this theme is the active theme, so set the theme object (e.g. `setTheme(theme)`) and check
 * that it returns true before adding the output to a page, as `setTheme("html")` returns false
 * (and uses the default ANSI theme) when the theme is not registered, and a pending
 * `requestTheme()` uses the default ANSI theme until it completes (or after it has timed out).
 * @param options - Optional settings, which are copied when the theme is created.
 * @returns A new theme which can be passed to `setTheme`.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, bold, reset } from "@nevware21/chromacon";
 * import { createHtmlTheme } from "@nevware21/chromacon-html";
 *
 * if (setTheme(createHtmlTheme({ inlineStyles: true }))) {
 *     red("Error: " + bold("<file>"));
 *     //=> '<span style="color:#cd0000">Error: <span style="font-weight:bold">&lt;file&gt;</span></span>'
 *
 *     `${red}Error${reset} done`;
 *     //=> '<span style="color:#cd0000">Error</span> done'
 *
 *     reset(`${red}<b>`);
 *     //=> '<span style="color:#cd0000">&lt;b&gt;</span>'
 * }
 *
 * // Show the escape codes in the text, rather than removing them
 * setTheme(createHtmlTheme({ escapeCodes: "keep" }));
 * red("\u001b[1mx");
 * //=> '<span class="nwchroma-fg-1">\\x1b[1mx</span>'
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createHtmlTheme(options?: IHtmlThemeOptions): ITheme {
    // A copy (including the palette), so that later changes to the options don't change the output, the colors of a
    // palette object are copied as an array
    let opts: IHtmlThemeOptions = {};
    objForEachKey(options, (key, value: any) => {
        let colors = value && !isArray(value) && value.colors;
        (opts as any)[key] = isArray(value) ? arrSlice(value) : (isArray(colors) ? arrSlice(colors) : value);
    });

    let inline = opts.inlineStyles;
    let isKeep = opts.escapeCodes === "keep";
    let prefix = encodeAsHtml(_classPrefix(opts));

    // A declaration of the inline styles (with the inline styles), or of a color with a safe CSS color
    function _isDeclaration(css: string): boolean {
        let color = COLOR_REGEXP.exec(css);
        return (inline && STYLE_REGEXP.test(css)) || !!color && _isSafeCss(color[1]);
    }

    function _isClass(name: string): boolean {
        return strStartsWith(name, prefix) && CLASS_REGEXP.test(strSubstring(name, prefix.length));
    }

    // Returns the HTML of the value, with the theme's own markup kept (and balanced) and the rest of the text escaped,
    // in a span when there is a tag and the HTML is not empty
    function _format(value: string, tag: string): string {
        let parts: string[] = [];
        let depth = 0;
        let start = 0;
        let match: RegExpExecArray | null;

        // The span tags that are open, true for the theme's own tags and false for the tags that are escaped
        let open: boolean[] = [];

        // The opening tags of the value that have been validated, as the same tags are usually used many times
        let tags: { [tag: string]: boolean } = {};

        // Adds the HTML of the text from the start to the end (the next markup, or the end of the value), a text without
        // a control or a character that is escaped is added as it is. When the text has a control its escape codes are
        // removed or shown as text on their own, so that an escape sequence (e.g. one that is not complete) never
        // includes the markup after it, and any control that is left (e.g. an ESC of a sequence that is not complete, or
        // a BEL that is not in a sequence) is removed or shown as text, so only the texts that have a control are checked
        // for the escape codes (the searches don't use or change the lastIndex of the global expression). Then the other
        // span tags that are left in the text (so not the tags that are removed with an escape sequence) are paired: an
        // opening tag is open as a tag that is escaped, and a closing tag only closes the last tag when it is escaped, so
        // it never closes one of the theme's spans
        function _text(end?: number) {
            let text = strSubstring(value, start, end);
            if (text.search(SPECIAL_REGEXP) >= 0) {
                if (text.search(CONTROLS_REGEXP) >= 0) {
                    text = strReplace(isKeep ? escapeAnsi(text) : stripAnsi(text), CONTROLS_REGEXP, isKeep ? _hex : EMPTY_STRING);
                }

                text = encodeAsHtml(strReplace(text, TAG_REGEXP, (span: string, close: string) => {
                    if (!close) {
                        open.push(false);
                    } else if (open[open.length - 1] === false) {
                        open.pop();
                    }

                    return span;
                }));
            }

            parts.push(text);
        }

        // A value that is not a string (e.g. of a direct call), null and undefined are an empty string
        value = _asText(value);

        MARKUP_REGEXP.lastIndex = 0;
        while ((match = MARKUP_REGEXP.exec(value))) {
            // An entity is kept, a closing tag when it closes one of the theme's own spans (the last tag that is open, so
            // the closing tag of a tag that is escaped is also escaped), and an opening tag when it has the theme's own
            // attributes (which are not empty when they're matched, the classes are not used with the inline styles) and
            // is not nested too deep. Any other opening tag is text, which is paired with the other span tags of the
            // text, and the theme's markup in it (the entities of its attributes) is used, like in any other tag
            let markup = match[0];
            let isOpen = markup[1] === "s";
            if (isOpen && !(markup in tags)) {
                let cls = match[1];
                let css = match[2];
                tags[markup] = (!cls || (!inline && arrEvery(strSplit(cls, " "), _isClass))) &&
                    (!css || arrEvery(strSplit(css, ";"), _isDeclaration));
            }

            if (isOpen && !(tags[markup] && depth < MAX_DEPTH - (tag ? 1 : 0))) {
                MARKUP_REGEXP.lastIndex = match.index + 1;
            } else {
                _text(match.index);
                let isOwn = markup !== CLOSE_SPAN || !!open.pop();
                if (isOpen) {
                    open.push(true);
                    depth++;
                } else if (markup === CLOSE_SPAN && isOwn) {
                    depth--;
                }

                parts.push(isOwn ? markup : encodeAsHtml(markup));
                start = MARKUP_REGEXP.lastIndex;
            }
        }

        // The rest of the text, and close the spans that are not closed
        _text();
        parts.push(strRepeat(CLOSE_SPAN, depth));
        let html = parts.join(EMPTY_STRING);

        return html && tag ? tag + html + CLOSE_SPAN : html;
    }

    return {
        colorLevel: ColorLevel.Rgb,
        detector: () => ColorLevel.Rgb,
        getFormatter: (colorLevel: ColorLevel, color: IColorDef): IThemeFormatter => {
            // The span of the color or style, which is empty for an off code (and a color that has no code at the
            // color level), as the style of an off code (e.g. 22 or 39) is empty
            let code = getAnsiCsi(color, colorLevel);
            let style: IAnsiStyle = {};
            applySgr(style, code);
            let tag = _htmlOpenTag(style, opts);
            let isOff = !!code && isSgrOff(+code);

            return {
                format: (value: string) => _format(value, tag),

                // An off code closes a span, and a color or style that has no style is a span without attributes, so
                // that the off code after it closes it
                toString: () => colorLevel ? (isOff ? CLOSE_SPAN : (tag || "<span>")) : EMPTY_STRING
            };
        },
        formatText: (value: string) => _format(value, EMPTY_STRING)
    };
}

/**
 * A predefined theme that writes the colors and styles as HTML `<span>` elements with classes
 * (e.g. `<span class="nwchroma-fg-1">`), with the text HTML-escaped, see {@link createHtmlTheme}
 * for the details and options. This theme object is also registered as `"html"`. The text is only
 * escaped while this theme is the active theme (including with `ColorLevel.None`), so set the
 * theme object (`setTheme(HTML_THEME)`) and check that it returns true, as a name that is not
 * registered (or a pending `requestTheme()`) uses the ANSI theme, which doesn't escape the text.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, blue } from "@nevware21/chromacon";
 * import { HTML_THEME } from "@nevware21/chromacon-html";
 *
 * if (setTheme(HTML_THEME)) {   // or setTheme("html")
 *     red("Error");
 *     //=> '<span class="nwchroma-fg-1">Error</span>'
 *
 *     red("a < " + blue("b"));
 *     //=> '<span class="nwchroma-fg-1">a &lt; <span class="nwchroma-fg-4">b</span></span>'
 * }
 * ```
 */
export const HTML_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createHtmlTheme());
