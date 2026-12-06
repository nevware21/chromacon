/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrForEach, asString, encodeAsHtml, isStrictNullOrUndefined, mathFloor, mathMax, mathMin, strReplace
} from "@nevware21/ts-utils";
import {
    AnsiColor, AnsiColorMap, ansiColorToCss, AnsiPalette, createAnsiStyleParser, DEFAULT_ANSI_PALETTE, IAnsiStyle,
    IAnsiStyledRun, parseAnsiStyles
} from "@nevware21/chromacon";

/**
 * @internal
 * An empty string.
 */
export const EMPTY_STRING = "";

/**
 * The options of the classes or inline styles, which are shared by the HTML theme (see
 * {@link IHtmlThemeOptions}) and the converters {@link ansiToHtml} and {@link createAnsiToHtmlParser}
 * (see {@link IAnsiToHtmlOptions}).
 * @since 0.2.0
 */
export interface IHtmlStyleOptions {
    /**
     * Emit inline styles instead of classes, default false. Colors outside of the 16 color
     * palette always use inline styles. There is no inline style for `blink`, so it's dropped.
     * With the HTML theme each color and style has its own inline style, so the colors nested in
     * an `inverse` (or a `dim`) keep their own colors, e.g. `inverse(red("x"))` is red text on the
     * swapped background, see {@link createHtmlTheme}.
     */
    inlineStyles?: boolean;

    /**
     * The class prefix when using classes, default `nwchroma-` (also used when null). It should
     * only contain letters, digits, `_` and `-`, it isn't validated but any control character and
     * whitespace (a space, tab, LF, FF or CR, which would split the class) is removed and it's HTML-escaped.
     */
    classPrefix?: string;

    /**
     * CSS colors used for the inline styles of the colors 0-15, defaults to `DEFAULT_ANSI_PALETTE`,
     * either the colors or an object with the `colors` (see `AnsiPalette`), such as the
     * `LOW_LIGHT_PALETTE` of `@nevware21/chromacon-palette`. A missing or empty entry (including an
     * entry that is an empty string as a string, e.g. `[]`) uses the default color. The entries are
     * not checked to be colors, only to be safe: an entry with any character other than the letters,
     * digits, `_`, spaces, tabs and `.,%#/+()-`, unbalanced parentheses or a function that is not a
     * color function (such as `rgb()`, `color-mix()` or `var()`) uses the default color, so that it can't
     * add another declaration, comment out the following declarations or load a resource. Any other
     * entry is written as it is (e.g. `banana` is written as `color:banana`, which the browser
     * ignores).
     */
    palette?: AnsiPalette;

    /**
     * Optional function to map each color before it is rendered, for example
     * `createPhosphorColorMap` for a green, amber or white screen. Mapped colors that are
     * not one of the 16 basic colors are rendered with inline styles. A mapped color is used as
     * a `basic` (when its `type` is `"basic"`), `rgb` or `ansi256` color, with whole numbers from
     * 0 to 255 (other numbers are clamped, and a value that is not a number is 0), and a mapped
     * color that is null (or undefined) is not rendered.
     */
    mapColor?: AnsiColorMap;
}

/**
 * Options for {@link ansiToHtml} and {@link createAnsiToHtmlParser}, the options of the classes
 * or inline styles ({@link IHtmlStyleOptions}) and the OSC 8 links.
 * @since 0.2.0
 */
export interface IAnsiToHtmlOptions extends IHtmlStyleOptions {
    /**
     * Set to false to not emit the OSC 8 links of the escape codes as anchors (only their text is
     * emitted), default true. Only the `http`, `https`, `mailto` and `ftp` links, and the links to a
     * local file (`file:///` followed by a path of printable ASCII characters, without a backslash,
     * `//`, `.` or `..` segment, or an encoded dot, slash or backslash, as a file on another host
     * would connect to it), of up to 2083 characters (when HTML-escaped) are emitted. Any control
     * character of a link, other than a tab, LF, FF or CR, is removed (like in the text) before
     * it's checked, so a link that is safe without them is emitted without them, e.g. `https:\x01//x`
     * is `https://x`, while `java\x01script:` is `javascript:`, which is not emitted. Set it to
     * false when the output may include the escape codes of untrusted input (e.g. a user's text or
     * the output of another program), so that it can't add a link (with its own text) to the page.
     * The HTML theme doesn't convert the escape codes in the text (see the `escapeCodes` option of
     * {@link IHtmlThemeOptions}), so this option only applies to {@link ansiToHtml} and
     * {@link createAnsiToHtmlParser}.
     * @since 0.2.0
     */
    links?: boolean;
}

/**
 * A stateful converter returned by {@link createAnsiToHtmlParser}, which carries the style
 * (and link) from one chunk to the next.
 * @since 0.2.0
 */
export interface IAnsiToHtmlParser {
    /**
     * Convert the next chunk to HTML, starting with the style left by the previous chunk. Like
     * `createAnsiStyleParser()`, an incomplete escape sequence (or the first half of a surrogate
     * pair, e.g. of an emoji) at the end of the chunk is held back and completed by the next chunk.
     * The HTML of each chunk is complete, the tags are closed at the end of the chunk (and opened
     * again by the next chunk), so it can be added to the page.
     * @param chunk - The string to convert.
     * @returns The HTML of the chunk, with the text HTML-escaped.
     */
    push(chunk: string): string;

    /**
     * Returns a copy of the style left by the last chunk.
     * @returns The style, with only the attributes that are on.
     */
    state(): IAnsiStyle;

    /**
     * End the output, returning the HTML of the escape sequence that is still held back (e.g. a
     * string that is never ended, after a stray introducer), in the same way as {@link ansiToHtml}
     * converts it at the end of a value: an incomplete CSI is dropped and the rest of a string that
     * is not ended is kept as text (without its introducer), so that the rest of the output is not
     * lost, unless it's longer than 4096 characters: the string (or CSI) is then already dropped,
     * with the output after it (up to its end or the next escape sequence), so it's not returned,
     * while {@link ansiToHtml} keeps it as text. The parser can then be used for new output,
     * starting with the current style.
     * @returns The HTML of the rest of the output, with the text HTML-escaped (or an empty string).
     * @since 0.2.0
     * @example
     * ```ts
     * import { createAnsiToHtmlParser } from "@nevware21/chromacon-html";
     *
     * const parser = createAnsiToHtmlParser();
     * parser.push("\u001b[31mdone \u001b]0;never ended");
     * //=> '<span class="nwchroma-fg-1">done </span>'
     *
     * parser.end();
     * //=> '<span class="nwchroma-fg-1">0;never ended</span>'
     * ```
     */
    end(): string;
}

/**
 * @internal
 * The closing tag for the tags returned by `_htmlOpenTag`.
 */
export const CLOSE_SPAN = "</span>";

/**
 * @internal
 * The controls that are never written to the HTML, which HTML doesn't allow in the text: the C0 controls other than
 * the ASCII whitespace (tab, LF, FF and CR), so also a NUL (which a browser drops), DEL and the C1 controls, including
 * the ESC and C1 controls (e.g. an 8-bit introducer) that start an escape sequence. Like the plain theme, an ESC is
 * matched with the character of a string that is not ended (an OSC, DCS, SOS, PM or APC), so its whole introducer is
 * removed. With the escape codes kept there is no ESC left to match (they're all shown as text by `escapeAnsi`).
 */
// eslint-disable-next-line no-control-regex
export const CONTROLS_REGEXP = /\x1b[\]PX^_]|[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f]/g;

// The closing tag for the anchors returned by `_htmlLinks`
const CLOSE_LINK = "</a>";

// [style key, inline style], dim is added with the colors as it only dims the text
const FLAGS = [
    ["bold", "font-weight:bold"], ["dim", EMPTY_STRING], ["italic", "font-style:italic"], ["blink", EMPTY_STRING],
    ["inverse", EMPTY_STRING], ["hidden", "visibility:hidden"], ["framed", "border:1px solid"],
    ["encircled", "border:1px solid;border-radius:50%"]
];

// [style key, text-decoration line]
const DECORATIONS = [["underline", "underline"], ["strikethrough", "line-through"], ["overlined", "overline"]];

// Only allow known safe schemes, a block list can be bypassed (e.g. "java\tscript:" or leading control characters),
// and only the files on this computer, as opening a file on another host (e.g. file://host/share) connects to it,
// which can send the user's credentials on Windows. A browser may read a host from other file links (e.g.
// "file:/host/share", or "file:///a/..//host/share" which is normalized to "file:////host/share"), so a file link
// is only allowed as "file:///" followed by a path of printable ASCII characters (as a non-ASCII or invisible
// character may be read as a slash, or removed), without a backslash, "//", a "." or ".." segment or an encoded ".",
// "/" or "\"
const SAFE_LINK_REGEXP = /^(?:https?|mailto|ftp):|^file:\/\/(?!.*(?:\/\/|\/\.\.?(?:[\/?#]|$)|%(?:2[ef]|5c)))\/[ -[\]-~]+$/i;

// The characters that URL parsers remove from a link, so "file:/\t/host/share" is a link to the host
const URL_REMOVED_REGEXP = /[\t\n\r]/g;

// The longest link (when HTML-escaped) that is emitted, which is the limit of the VTE terminals, so that the anchors
// opened again for the runs of a link (in each chunk of a parser) can't make the output much longer than the text
const MAX_LINK = 2083;

// A palette color is only used when it's a safe CSS value, like a hex color, a name (e.g. "red" or "currentColor") or
// a color function (e.g. "rgb(...)", "var(--red)" or "color-mix(...)"), so that it can't add another declaration (e.g.
// "red;position:fixed"), comment out the following declarations ("red/*") or load a resource ("url(...)"), so it's
// not used when it has any other character (including a line terminator, which the "." of the theme's COLOR_REGEXP
// doesn't match), or a function (or parenthesis) that is not a color function
const UNSAFE_CSS_COLOR_REGEXP = /[^\w \t.,%#\/+()-]|(?:^|[^\w-])(?!(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|var)\()[\w-]*\(/i;

/**
 * @internal
 * Returns whether the palette color is a safe CSS value, with balanced parentheses (as an unclosed function would
 * include the following declarations). An empty value is not used (e.g. a palette entry of `[]`, which is an empty
 * string), as the theme's markup always has a value, so that its tag is kept when it's nested.
 */
export function _isSafeCss(css: string): boolean {
    let depth = !css || UNSAFE_CSS_COLOR_REGEXP.test(css) ? -1 : 0;
    for (let lp = 0; lp < css.length && depth >= 0; lp++) {
        depth += css[lp] === "(" ? 1 : (css[lp] === ")" ? -1 : 0);
    }

    return !depth;
}

/**
 * @internal
 * Returns the value as a string, null and undefined are an empty string.
 */
export function _asText(value: any): string {
    return isStrictNullOrUndefined(value) ? EMPTY_STRING : asString(value);
}

/**
 * @internal
 * Returns the CSS color of the color, a palette color that is not a safe CSS value uses the default color.
 */
function _cssColor(color: AnsiColor, palette?: AnsiPalette): string {
    let css = asString(ansiColorToCss(color, palette));
    return _isSafeCss(css) ? css : ansiColorToCss(color);
}

/**
 * @internal
 * Returns a function that returns the opening anchor of a link, or an empty string when there is no link, it's not a
 * safe link (only `http`, `https`, `mailto`, `ftp` and local `file` links), it's too long or the links are not
 * emitted. A link is only converted again when it's not the previous link, as the runs of a link have the same link.
 * The controls are removed from the link (like the text) before it's checked, so that what is checked is what is
 * written, and a control can't hide or forge a scheme (a link that is safe without them is still a link).
 * @param opts - The rendering options.
 */
function _htmlLinks(opts: IAnsiToHtmlOptions): (link?: string) => string {
    let last: string | undefined;
    let html = EMPTY_STRING;

    return (link?: string) => {
        if (link !== last) {
            let u = link && opts.links !== false ? strReplace(link, CONTROLS_REGEXP, EMPTY_STRING) : EMPTY_STRING;
            let href = SAFE_LINK_REGEXP.test(strReplace(u, URL_REMOVED_REGEXP, EMPTY_STRING)) ? encodeAsHtml(u) : EMPTY_STRING;

            last = link;
            html = href && href.length <= MAX_LINK ? "<a href=\"" + href + "\" rel=\"noopener noreferrer\">" : EMPTY_STRING;
        }

        return html;
    };
}

// A whole number from 0 to 255
function _byte(value: number): number {
    return mathMin(255, mathMax(0, mathFloor(value) || 0));
}

// Returns the mapped color, or null (or undefined) when there is no color
function _mapColor(color: AnsiColor | undefined, isBg: boolean, opts: IHtmlStyleOptions): AnsiColor | null | undefined {
    let mapped: any = color && opts.mapColor ? opts.mapColor(color, isBg) : color;

    // The color is rebuilt from whole numbers, so that a mapped color can't add to the CSS (e.g. with a "r" of
    // "0);background-image:url(...)")
    return mapped && (mapped.type === "rgb" ? { type: "rgb", r: _byte(mapped.r), g: _byte(mapped.g), b: _byte(mapped.b) } :
        { type: mapped.type === "basic" ? "basic" : "ansi256", index: _byte(mapped.index) });
}

// Returns true when the (mapped) color has a class, only the basic colors 0-15 have a class
function _isClassColor(color: AnsiColor | null | undefined, opts: IHtmlStyleOptions): color is AnsiColor & { type: "basic" } {
    return !!color && color.type === "basic" && !opts.inlineStyles && !!DEFAULT_ANSI_PALETTE[color.index];
}

// Returns the CSS color when it's added as an inline style
function _addColor(classes: string[], css: string[], prefix: string, kind: string, prop: string, color: AnsiColor | null | undefined, opts: IHtmlStyleOptions): string | undefined {
    if (color) {
        if (_isClassColor(color, opts)) {
            classes.push(prefix + kind + "-" + color.index);
        } else {
            let value = _cssColor(color, opts.palette);
            css.push(prop + ":" + value);
            return value;
        }
    }
}

// The HTML whitespace (a space, tab, LF, FF or CR), which separates the classes of a class attribute
const WHITESPACE_REGEXP = /[ \t\n\f\r]/g;

/**
 * @internal
 * Returns the class prefix of the options without its controls and whitespace (before it's HTML-escaped), as the
 * whitespace would split each class.
 */
export function _classPrefix(opts: IHtmlStyleOptions): string {
    return isStrictNullOrUndefined(opts.classPrefix) ? "nwchroma-" :
        strReplace(strReplace(asString(opts.classPrefix), CONTROLS_REGEXP, EMPTY_STRING), WHITESPACE_REGEXP, EMPTY_STRING);
}

/**
 * @internal
 * Returns the opening `<span>` tag for the style, or an empty string when there is nothing to style. The colors of an
 * inverse are swapped, and the inline text color of a dim is dimmed.
 * @param style - The style to render.
 * @param opts - The rendering options.
 */
export function _htmlOpenTag(style: IAnsiStyle, opts: IHtmlStyleOptions): string {
    let prefix = _classPrefix(opts);
    let inline = opts.inlineStyles;
    let classes: string[] = [];
    let css: string[] = [];
    let lines: string[] = [];

    // The colors are mapped by their role in the escape codes (as a terminal would), before an inline inverse swaps them
    let fg = _mapColor(style.fg, false, opts);
    let bg = _mapColor(style.bg, true, opts);
    let attrs = EMPTY_STRING;

    arrForEach(FLAGS, (flag) => {
        if ((style as any)[flag[0]]) {
            if (!inline) {
                classes.push(prefix + flag[0]);
            } else if (flag[1] && !(flag[0] === "framed" && style.encircled)) {
                // The encircled border includes the frame
                css.push(flag[1]);
            }
        }
    });

    arrForEach(DECORATIONS, (decoration) => {
        if ((style as any)[decoration[0]]) {
            if (inline) {
                lines.push(decoration[1]);
            } else {
                classes.push(prefix + decoration[0]);
            }
        }
    });

    if (style.underline === "double") {
        if (inline) {
            lines.push("double");
        } else {
            classes.push(prefix + "double-underline");
        }
    }

    if (lines.length) {
        // A single declaration, as separate text-decoration declarations would override each other
        css.push("text-decoration:" + lines.join(" "));
    }

    // The stylesheet swaps the colors of the classes for an inverse, but not the inline colors (256, rgb or mapped
    // colors), so the properties of the inline colors are swapped, and with inline styles the colors are swapped
    // (using the palette white on black for the default colors)
    let isSwapped = style.inverse && !inline;
    if (style.inverse && inline) {
        let text = bg || _mapColor({ type: "basic", index: 0 }, true, opts);
        bg = fg || _mapColor({ type: "basic", index: 7 }, false, opts);
        fg = text;
    }

    let fgCss = _addColor(classes, css, prefix, "fg", isSwapped ? "background-color" : "color", fg, opts);
    let bgCss = _addColor(classes, css, prefix, "bg", isSwapped ? "color" : "background-color", bg, opts);
    let textCss = isSwapped ? bgCss : fgCss;
    if (style.dim && (textCss || inline)) {
        // Like a terminal, dim (faint) only dims the text and not the background (as opacity would), the
        // previous color declaration is kept for the browsers that don't support color-mix. An inline text
        // color of a dim span is also dimmed, as it replaces the dimmed color (the stylesheet dims the classes)
        css.push("color:color-mix(in srgb, " + (textCss || "currentColor") + " 60%, transparent)");
    }

    // The underline color of the underline, a mapped color that is null is not used
    let ul = style.underline && _mapColor(style.ul, false, opts);
    if (ul) {
        css.push("text-decoration-color:" + _cssColor(ul, opts.palette));
    }

    if (classes.length) {
        attrs += " class=\"" + encodeAsHtml(classes.join(" ")) + "\"";
    }

    if (css.length) {
        attrs += " style=\"" + encodeAsHtml(css.join(";")) + "\"";
    }

    return attrs ? "<span" + attrs + ">" : EMPTY_STRING;
}

/**
 * @internal
 * Returns the HTML of the runs, with one anchor for the runs of the same link (with any style).
 */
function _runsToHtml(runs: IAnsiStyledRun[], opts: IAnsiToHtmlOptions, getLink: (link?: string) => string): string {
    let result = EMPTY_STRING;
    let openLink = EMPTY_STRING;

    arrForEach(runs, (run) => {
        // Like the HTML theme, the controls that HTML doesn't allow in the text are removed (e.g. a BEL, or the ESC of
        // a string that is not ended), and a run that has no other text is not written
        let text = encodeAsHtml(strReplace(run.text, CONTROLS_REGEXP, EMPTY_STRING));
        if (text) {
            let link = getLink(run.style.link);
            if (link !== openLink) {
                result += (openLink ? CLOSE_LINK : EMPTY_STRING) + link;
                openLink = link;
            }

            let tag = _htmlOpenTag(run.style, opts);
            result += tag ? tag + text + CLOSE_SPAN : text;
        }
    });

    return openLink ? result + CLOSE_LINK : result;
}

/**
 * Convert a string containing ANSI SGR sequences to HTML, the text is HTML-escaped and each
 * styled run is wrapped in a `<span>` using either classes (e.g. `nwchroma-bold nwchroma-fg-1`) or
 * inline styles. The OSC 8 hyperlinks are emitted as `<a href rel="noopener noreferrer">`, one
 * anchor for the runs of the same link, unless the `links` option is false, and only for the safe
 * links (the `http`, `https`, `mailto` and `ftp` links, and the links to a local file, see
 * {@link IAnsiToHtmlOptions.links}), any other link only emits its text. An incomplete escape
 * sequence at the end of the value is ignored (an unended string, such as an OSC, is kept as text
 * without its introducer, like the plain theme, e.g. `a\x1b]0;t` is `a0;t`), use
 * {@link createAnsiToHtmlParser} for output that's received in chunks.
 * Like the HTML theme, any control character that is left, other than a tab, LF, FF or CR (e.g. a
 * BEL, NUL or DEL that is not in a sequence, or the ESC or C1 control of a sequence that is not
 * complete), is removed, so the HTML never has a control character that HTML doesn't allow in the
 * text.
 * This is the way to show the escape codes of existing output (e.g. of another program, or of the
 * ANSI theme) as HTML, as the HTML theme doesn't convert the escape codes in its text (see the
 * `escapeCodes` option of {@link IHtmlThemeOptions}).
 * @param value - The string to convert.
 * @param options - Optional settings.
 * @returns The HTML, with the text HTML-escaped.
 * @since 0.2.0
 * @example
 * ```ts
 * import { ansiToHtml } from "@nevware21/chromacon-html";
 *
 * ansiToHtml("\u001b[1;31m<b>\u001b[0m plain");
 * //=> '<span class="nwchroma-bold nwchroma-fg-1">&lt;b&gt;</span> plain'
 *
 * ansiToHtml("\u001b[31mred", { inlineStyles: true });
 * //=> '<span style="color:#cd0000">red</span>'
 *
 * ansiToHtml("\u001b]8;;https://example.com\u0007docs\u001b]8;;\u0007");
 * //=> '<a href="https://example.com" rel="noopener noreferrer">docs</a>'
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function ansiToHtml(value: string, options?: IAnsiToHtmlOptions): string {
    let opts = options || {};
    return _runsToHtml(parseAnsiStyles(_asText(value)), opts, _htmlLinks(opts));
}

/**
 * Create a stateful converter for ANSI output that's received in chunks (such as a line at a
 * time, or from a stream), which converts each chunk to HTML like {@link ansiToHtml}, with the
 * style (and link) left by the previous chunks. An escape sequence (or a surrogate pair, e.g. an
 * emoji) that is split across chunks is held back until it's complete (like
 * `createAnsiStyleParser()`), and the HTML of each chunk is
 * complete (its tags are closed), so it can be added to the page as it arrives. Call `end()` when
 * the output ends, to convert the rest of a sequence that is still held back (e.g. a string that
 * is never ended). A string that is not ended is held back, so a stray introducer also holds back
 * the output after it, and one that becomes longer than 4096 characters is dropped, with the
 * output after it (up to its end or the next escape sequence), so unlike {@link ansiToHtml} it's
 * not in the output of `end()`.
 * @param options - Optional settings, the same as {@link ansiToHtml}.
 * @param state - Optional style to start with, e.g. the `state()` of another parser.
 * @returns A converter ({@link IAnsiToHtmlParser}) with a `push` method that returns the HTML of
 * each chunk, a `state` method and an `end` method that returns the HTML of the rest.
 * @since 0.2.0
 * @example
 * ```ts
 * import { createAnsiToHtmlParser } from "@nevware21/chromacon-html";
 *
 * const parser = createAnsiToHtmlParser();
 * parser.push("\u001b[31mred\u001b");
 * //=> '<span class="nwchroma-fg-1">red</span>'
 *
 * parser.push("[1m bold");
 * //=> '<span class="nwchroma-bold nwchroma-fg-1"> bold</span>'
 *
 * parser.end();
 * //=> ''
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createAnsiToHtmlParser(options?: IAnsiToHtmlOptions, state?: IAnsiStyle): IAnsiToHtmlParser {
    let opts = options || {};
    let parser = createAnsiStyleParser(state);
    let getLink = _htmlLinks(opts);

    return {
        push: (chunk: string) => _runsToHtml(parser.push(chunk), opts, getLink),
        state: parser.state,
        end: () => _runsToHtml(parser.end(), opts, getLink)
    };
}
