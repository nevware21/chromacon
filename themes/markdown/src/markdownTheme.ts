/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrFind, arrForEach, arrSlice, asString, getGlobal, getInst, isStrictNullOrUndefined, isStrictUndefined, objDefine,
    objFreeze, safe, strIndexOf, strReplace, strSplit, strSubstring
} from "@nevware21/ts-utils";
import {
    ansiColorToCss, applySgr, ColorLevel, escapeAnsi, getAnsiCsi, IAnsiStyle, IColorDef, ITheme, IThemeFormatter, stripAnsi
} from "@nevware21/chromacon";

const EMPTY_STRING = "";

// The markers around the Markdown of each color and style, U+2063 (INVISIBLE SEPARATOR) before it and U+2064 (INVISIBLE
// PLUS) after it, which are not shown, so that a color or style finds (and reads) the Markdown of the colors and styles
// in its value, and any marker in the value
const MARKER_START = "\u2063";
const MARKER_END = "\u2064";
const MARKER_REGEXP = /[\u2063\u2064]/g;

// The word joiner (U+2060, which is not shown) as an entity, which the hosts decode before they find the mentions and
// references in the text (so it's added after the @ of a mention, ...), and which is punctuation in the Markdown (as it
// starts with an & and ends with a ;), so that an emphasis delimiter next to it is next to punctuation
const WORD_JOINER = "&#8288;";

// The word joiner character, which is not white space or punctuation (like a letter), so that an emphasis delimiter
// next to it is next to a letter, and a word joiner in the text, which is written as the hex entity, as the theme adds
// the decimal entity and the character, which are removed when the Markdown is read
const WORD_JOINER_CHAR = "\u2060";
const TEXT_WORD_JOINER = "&#x2060;";

// The invisible characters that are not white space or punctuation (like a letter), the word joiner and the markers
const INVISIBLE_LETTERS = WORD_JOINER_CHAR + MARKER_START + MARKER_END;

// The characters of the text that may be escaped, and an underscore within a word (which is not emphasis, so it's kept)
const ESCAPE_REGEXP = /[A-Za-z0-9]_+(?=[A-Za-z0-9])|[!#$%&)*+\-.\/:;<=>@[\\\]_`{|~\u2060]/g;

// The characters that are escaped anywhere, and at the start of a line (after any indent): a heading, a list, a block
// quote, a setext heading underline, a table delimiter row (or a definition), a GitLab quick action (e.g. /close) and
// GitLab front matter (;;;)
const ESCAPED_CHARS = "`*_~[]|$";
const LINE_START_CHARS = "#+-=>:/;";

// The rest of the # characters at the end of a line (and the spaces after them), which are the end of a heading when the
// first one is after a space (e.g. ## Page #)
const HEADING_END_REGEXP = /^#*[ \t]*$/;

// The context of a character: an entity (after an &), the number of an ordered list (before the . or ) at the start of a
// line), the www. of a link (up to the .), the GH- of a GH-1 reference (up to the -) and an emoji shortcode (after its
// first :, e.g. :smile: or :+1:, but not the digits of a time such as 10:30:00)
const ENTITY_REGEXP = /^#?[A-Za-z0-9]+;/;
const NUMBER_REGEXP = /^\d{1,9}$/;
const WWW_REGEXP = /(?:^|[^A-Za-z0-9])[Ww]{3}$/;

// The www. of a link at the start of the text after a delimiter, which the GFM links after a *, _ or ~ in the Markdown
const WWW_START_REGEXP = /^[Ww]{3}\./;
// The GH of a GH-1 reference (and the GL of GitLab's GL-1), also after a letter (e.g. a**gh-1**, as GitHub may find the
// references in each part of the rendered text)
const GH_REGEXP = /[Gg][Hh]$/;
const GL_REGEXP = /[Gg][Ll]$/;
const EMOJI_REGEXP = /^(?:\d*[A-Za-z_+-][\w+-]*|100|1234):/;

// The GitLab references after the character: a merge request (!1, which is also an Azure DevOps pull request), an epic
// (&1), a snippet ($1), a milestone (%1, %name or %"name"), a label (~1, ~name or ~"name"), an iteration
// (*iteration:1), an inline diff ({+ a +}, [- a -], ...), a table of contents ([TOC] or [[_TOC_]]) and the references
// in brackets ([vulnerability:1], [feature_flag:1], [cadence:"name"], ...)
const GITLAB_NAME_REGEXP = /^[\w"]/;
const GITLAB_DIFF_REGEXP = /^[+-]/;
const GITLAB_BRACKET_REGEXP = /^(?:[+\-[]|toc\]|[a-z_]+:)/i;
const GITLAB_ITERATION_REGEXP = /^iteration:/i;

// The indent of a line, an indent of 4 or more columns (which would be an indented code block) and the entities of its
// first character
const INDENT_REGEXP = /^[ \t]*/;
const CODE_INDENT_REGEXP = /^(?: {4}| {0,3}\t)/;
const INDENT_ENTITIES: { [chr: string]: string } = {
    " ": "&#32;",
    "\t": "&#9;"
};

// The line ends, a line feed, a carriage return or both
const LINE_END_REGEXP = /(\r\n?|\n)/;

// The line ends of a table cell (and a backslash before them, which would be a line break), a backslash (or an escaped
// backslash) at the end of the cell, which would escape the | after it, the escapes and a |
const TABLE_CELL_REGEXP = /\\?(?:\r\n?|\n)|(\\\\?$)|\\[\s\S]|\|/g;

// The introducers that are left after stripAnsi(): an ESC (with the character of a string, OSC, DCS, SOS, PM or APC,
// that is not ended) and the 8-bit (C1) control characters, which are never a part of the text
// eslint-disable-next-line no-control-regex
const INTRODUCER_REGEXP = /\x1b[\]PX^_]?|[\x80-\x9f]/g;

// The Markdown that the theme writes, as it's read: a line end, an escape, the entities (the word joiner that the theme
// adds, a word joiner in the text, a <, and the space or tab of an indent), the word joiner character (which only the
// theme adds), the HTML tags of the styles and colors (with a valid color), and a run of the emphasis delimiters
const READ_REGEXP = /\r\n?|\n|\\[!-\/:-@[-`{-~]|&#(?:8288|x2060|60|32|9);|\u2060|<(\/?)(b|i|s|ins)>|<span style="(background-)?color:(#[\da-f]{6}|rgb\(\d{1,3}, \d{1,3}, \d{1,3}\))">|<\/span>|\*+|_+|~+/g;

// The text of the entities that the theme writes
const READ_ENTITIES: { [entity: string]: string } = {
    "&#8288;": EMPTY_STRING,
    "&#x2060;": WORD_JOINER_CHAR,
    "&#60;": "<",
    "&#32;": " ",
    "&#9;": "\t"
};

// The styles of the HTML tags
const READ_TAGS: { [tag: string]: string } = { "b": "b", "i": "i", "s": "s", "ins": "u" };

// An escape, a line end or a run of the emphasis delimiters, to find the next run after a run that opens both the bold
// and the italic, and a letter or digit next to an underscore within a word
const NEXT_RUN_REGEXP = /\\[\s\S]|[\r\n]|\*+|_+/g;
const WORD_CHAR_REGEXP = /[A-Za-z0-9]/;

// The kind of the characters next to an emphasis delimiter: white space (and the start or end of the line), punctuation,
// or any other character (like a letter), with the Unicode white space, punctuation and symbols of CommonMark
const WHITE_SPACE = 0;
const PUNCTUATION = 1;
const LETTER = 2;
const WHITE_SPACE_REGEXP = /[\t-\r \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/;
const ASCII_PUNCTUATION_REGEXP = /[!-\/:-@[-`{-~]/;

// The Unicode punctuation that cmark-gfm (the GFM) doesn't have, as its table is from Unicode 7.0: the punctuation of the
// later versions in the BMP, and (as a surrogate) all of the punctuation outside of the BMP
const NEW_PUNCTUATION_REGEXP = /[\u061d\u09fd\u0a76\u0c77\u0c84\u1b4e\u1b4f\u1b7d-\u1b7f\u2e43-\u2e5d\ua8fc\ud800-\udfff]/;

// The styles that a host supports: strikethrough, underline, the colors and the emphasis (bold and italic, which every
// host supports, so it's added to the features of the host)
const STRIKETHROUGH = 1;
const UNDERLINE = 2;
const COLORS = 4;
const EMPHASIS = 16;

// The host renders inline HTML (e.g. <b> and <ins>)
const HTML = 8;

// The host finds the GitLab references in the text (see GITLAB_NAME_REGEXP), and the pull requests (or merge requests)
// after a ! (e.g. !1, with GitLab and Azure DevOps)
const GITLAB_REFERENCES = 32;
const PULL_REQUESTS = 64;

const HOST_FEATURES: { [host: string]: number } = {
    "github": STRIKETHROUGH | UNDERLINE | HTML,
    "gitlab": STRIKETHROUGH | UNDERLINE | HTML | GITLAB_REFERENCES | PULL_REQUESTS,
    "azure-devops": STRIKETHROUGH | UNDERLINE | COLORS | HTML | PULL_REQUESTS,
    "bitbucket": STRIKETHROUGH,
    "generic": STRIKETHROUGH | UNDERLINE | COLORS | HTML,
    "commonmark": 0
};

// The environment variable set by each CI service and the host of its Markdown
const CI_HOSTS = [["GITHUB_ACTIONS", "github"], ["GITLAB_CI", "gitlab"], ["TF_BUILD", "azure-devops"], ["BITBUCKET_BUILD_NUMBER", "bitbucket"]];

// The kinds of the formatting that a color or style changes, the text color, the background color, underline,
// strikethrough, italic and bold, which are written in this order (the colors outermost) when a color or style changes
// more than one of them, and the feature of each kind
const KINDS = ["f", "g", "u", "s", "i", "b"];
const KIND_FEATURES: { [kind: string]: number } = { "f": COLORS, "g": COLORS, "u": UNDERLINE, "s": STRIKETHROUGH, "i": EMPHASIS, "b": EMPHASIS };

// The colors of the same kind nested in each other that are kept (then the innermost is replaced, as only it's shown)
const MAX_NESTED_COLORS = 8;

// The number of times the markup of a line is changed (when the Markdown wouldn't parse as nested), after which every
// style uses its last markup, which always parses as nested
const MAX_PASSES = 16;

/**
 * @internal
 * The markup of a style: the delimiter (e.g. `**`), the open and close tags, or the delimiter with the word joiners
 * that are needed next to it (1).
 */
type _Markup = [string, string?, number?];

// The markup of the styles with the hosts that render inline HTML, the Markdown delimiter or the HTML tags
const HTML_MARKUP: { [kind: string]: _Markup[] } = {
    "b": [["**"], ["<b>", "</b>"]],
    "i": [["*"], ["<i>", "</i>"]],
    "s": [["~~"], ["<s>", "</s>"]],
    "u": [["<ins>", "</ins>"]]
};

// And without the HTML, the Markdown delimiter, the other delimiter of the emphasis (which doesn't pair with the * of
// the other emphasis) or the delimiter with the word joiners
const TEXT_MARKUP: { [kind: string]: _Markup[] } = {
    "b": [["**"], ["__"], ["**", EMPTY_STRING, 1]],
    "i": [["*"], ["_"], ["*", EMPTY_STRING, 1]],
    "s": [["~~"], ["~~", EMPTY_STRING, 1]]
};

/**
 * The Markdown host (or flavor) that the Markdown theme writes for, which sets the styles that are formatted, as
 * bold and italic are supported by all of them:
 * - `"github"` - GitHub (issues, pull requests, discussions, files, wikis and job summaries), strikethrough and underline.
 * - `"gitlab"` - GitLab, strikethrough and underline.
 * - `"azure-devops"` - Azure DevOps wiki pages, strikethrough, underline and the colors.
 * - `"bitbucket"` - Bitbucket, strikethrough (inline HTML is escaped).
 * - `"generic"` - CommonMark (with the GFM strikethrough) that renders inline HTML, strikethrough, underline and the
 * colors, e.g. markdown-it with the `html: true` option (which the VS Code preview uses). A renderer that doesn't render
 * inline HTML (such as markdown-it's default `html: false`) shows the tags as text, so use `"commonmark"` for it. Only
 * the `://`, `www.` and email links are escaped, so a renderer that links any domain name (such as markdown-it's
 * `linkify` option) also links names like `README.md`, and other dialects (such as kramdown, used by GitHub Pages) have
 * other syntax that is not escaped.
 * - `"commonmark"` - CommonMark without any extensions or inline HTML, only bold and italic.
 *
 * GitHub and GitLab remove the inline styles, so they don't support the colors.
 * @since 0.2.0
 */
export type MarkdownHost = "github" | "gitlab" | "azure-devops" | "bitbucket" | "generic" | "commonmark";

/**
 * The options of {@link createMarkdownTheme}.
 * @since 0.2.0
 */
export interface IMarkdownThemeOptions {
    /**
     * The Markdown host to write for, which sets the styles that are formatted. When not set the theme uses the
     * host set with {@link setMarkdownHost}, or the host detected from the CI environment (`"generic"` when not
     * running in a CI service that has Markdown), see {@link getMarkdownHost}.
     */
    host?: MarkdownHost;

    /**
     * What is done with the ANSI escape codes in the text (e.g. the output of a terminal, or of a value that was
     * formatted with the ANSI theme), which the theme doesn't convert to Markdown:
     * - `"strip"` (the default) - the escape codes are removed, like `stripAnsi()`. The text of a string (e.g. an OSC)
     * that is not ended is kept without its introducer, like the plain theme: `red("a\x1b]0;title")` is `a0;title`.
     * - `"keep"` - the escape codes are kept as visible text, like `escapeAnsi()`, e.g. `\x1b[31m` (which is escaped
     * as `\x1b\[31m`).
     *
     * Any other ESC or 8-bit introducer (C1 control) is removed (or shown as `\x1b`, ...) too, so the Markdown never
     * contains one. The escape codes of each text between the output of the nested colors and styles are removed (or
     * shown) on their own, so an escape sequence doesn't include the output of a nested call, e.g.
     * `red("a \x1b]0;" + bold("b") + "\x1b\\ c")` is `a 0;**b** c`.
     * @since 0.2.0
     */
    escapeCodes?: "strip" | "keep";
}

// The name of the shared Markdown settings on the global object, the version changes when the settings change
const SETTINGS_NAME = "__nevware21$chromacon$markdown$1";

/**
 * @internal
 * The Markdown settings, which are shared (via the global object) by every copy of this package, like the
 * registered themes, so that the host is used by the registered theme from any copy.
 */
interface _IMarkdownSettings {
    /**
     * The host set with setMarkdownHost().
     */
    h?: MarkdownHost;

    /**
     * The detected host.
     */
    d?: MarkdownHost;
}

/**
 * @internal
 * A formatting of the text, the text or background color (with its CSS color) or a style.
 */
interface _IFormat {
    /**
     * The kind (one of KINDS) and the value (the CSS color, or "1" for a style).
     */
    k: string;
    v: string;

    /**
     * The key, which is the same for the same formatting at the same place: the kind of a style, and the kind and the
     * CSS colors of a color and of the colors of its kind that it's in (as its element is only kept in them).
     */
    y?: string;

    /**
     * The formatting that a formatting that the Markdown turned on removed from the formatting of the text when it was
     * added (the innermost color of its kind, when there are too many of them), or null, and its index, so that it's
     * undone.
     */
    r?: _IFormat | null;
    n?: number;
}

/**
 * @internal
 * The text of a value and its formatting, from the outermost to the innermost.
 */
interface _ISegment {
    /**
     * The text (or the text of a line).
     */
    t: string;

    /**
     * The formatting, and its key (the keys of the formatting).
     */
    f: _IFormat[];
    k: string;
}

/**
 * @internal
 * The value, or the Markdown between a pair of markers, as it's read.
 */
interface _ILevel {
    /**
     * The formatting around it (of the color or style, and of the Markdown it's in).
     */
    b: _IFormat[];

    /**
     * The formatting that the Markdown turned on (none for the value, which is text), and the styles of it that are
     * on.
     */
    o?: _IFormat[];
    s?: { [kind: string]: boolean };

    /**
     * The formatting around it with the first of the formatting that the Markdown turned on added (and the number of
     * them), which is changed in place: the formatting is added in its order when there is text, and when one is
     * turned off the ones after it are undone (from the last), so that each one is only added again when one before it
     * is turned off, in a linear time and size.
     */
    c?: _IFormat[];
    a?: number;

    /**
     * The formatting of its text (when it's not changed), and its key.
     */
    f?: _IFormat[] | null;
    k?: string;
}

/**
 * @internal
 * A color or style written in a line.
 */
interface _IElement {
    /**
     * The id of the element in the line.
     */
    d: number;

    /**
     * The key of its formatting.
     */
    y: string;

    /**
     * The element it's in (when it's in another element).
     */
    p: _IElement | null;

    /**
     * The markups of the element, and the index of the one that's used.
     */
    m: _Markup[];
    i: number;

    /**
     * The number of the delimiter characters next to each other that open the element (with the delimiters of the
     * element at its start).
     */
    r?: number;
}

/**
 * @internal
 * The text of a line (when there is no element) or the start (when open) or end of an element.
 */
interface _IToken {
    s?: string;
    e?: _IElement;
    o?: boolean;
}

/**
 * @internal
 * An emphasis delimiter in the Markdown of a line.
 */
interface _IDelimiter {
    /**
     * The element, and whether it's the delimiter that opens it.
     */
    e: _IElement;
    o: boolean;

    /**
     * The index of the start and of the end of the delimiter, and its character.
     */
    s: number;
    x: number;
    c: string;
}

let _settings: _IMarkdownSettings;

// The Unicode punctuation and symbols at the start and at the end of a text, when the runtime supports the Unicode
// property escapes (which are not ES5)
let _unicode: RegExp[] | null;

function _getSettings(): _IMarkdownSettings {
    if (!_settings) {
        let globalObj: any = getGlobal() || {};
        _settings = globalObj[SETTINGS_NAME];
        if (!_settings) {
            _settings = {};
            objDefine(globalObj, SETTINGS_NAME, { v: _settings, e: false });
        }
    }

    return _settings;
}

/**
 * Set the Markdown host used by the Markdown themes that were created without a host, including
 * {@link MARKDOWN_THEME}, which replaces the detected host. The host is used the next time a color or style is called,
 * and like the registered themes it's shared (via the global object) by every copy of this package.
 * @param host - The host to use, when not provided (or `undefined`) the host is detected again.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, bold } from "@nevware21/chromacon";
 * import { setMarkdownHost } from "@nevware21/chromacon-markdown";
 *
 * // The output is shown without the invisible markers around it
 * setTheme("markdown");
 * setMarkdownHost("github");
 * red("Error: " + bold("file"));   // Error: **file**
 *
 * setMarkdownHost("generic");
 * red("Error");                    // <span style="color:#cd0000">Error</span>
 *
 * setMarkdownHost();               // Detect the host again
 * ```
 */
export function setMarkdownHost(host?: MarkdownHost): void {
    let settings = _getSettings();
    settings.h = host;
    settings.d = undefined;
}

/**
 * @internal
 * Returns the value of the environment variable, or a falsy value when it's not set (or can't be read). In Deno it's only
 * read when its env permission is granted (e.g. with `--allow-env` or `--allow-env=GITHUB_ACTIONS`, also through its
 * global process, in Deno 2), as Deno would otherwise ask the user for it (in a terminal).
 */
function _getEnvVar(name: string): any {
    let deno = getInst<any>("Deno");
    if (deno) {
        // A version of Deno without Deno.permissions.querySync() throws
        return safe(() => deno.permissions.querySync({ name: "env", variable: name }).state === "granted" && deno.env.get(name)).v;
    }

    let proc = getInst<any>("process");
    let env = proc && proc.env;
    return env && env[name];
}

/**
 * Returns the Markdown host used by the Markdown themes that were created without a host (and by
 * {@link escapeMarkdown} and {@link toMarkdownCell} without a host), which is the host set with
 * {@link setMarkdownHost}, or the host detected from the environment variables of the CI service (`GITHUB_ACTIONS`
 * for `"github"`, `GITLAB_CI` for `"gitlab"`, `TF_BUILD` for `"azure-devops"` and `BITBUCKET_BUILD_NUMBER` for
 * `"bitbucket"`, in Deno only those whose env permission is granted, e.g. with `--allow-env` or
 * `--allow-env=GITHUB_ACTIONS`, so that it doesn't ask for it), and `"generic"` otherwise (including in a browser).
 * @returns The Markdown host.
 * @since 0.2.0
 * @example
 * ```ts
 * import { getMarkdownHost } from "@nevware21/chromacon-markdown";
 *
 * getMarkdownHost();               // "github" in GitHub Actions, "generic" when not running in a CI service
 * ```
 */
export function getMarkdownHost(): MarkdownHost {
    let settings = _getSettings();
    if (!settings.h && !settings.d) {
        let ci = arrFind(CI_HOSTS, (host) => _getEnvVar(host[0]));
        settings.d = ci ? ci[1] as MarkdownHost : "generic";
    }

    return settings.h || settings.d as MarkdownHost;
}

/**
 * @internal
 * Returns the regular expressions of the Unicode punctuation and the symbols (with the surrogates that are not in a
 * pair) at the start and at the end of a text, or null when the runtime doesn't support the Unicode property escapes.
 */
function _getUnicode(): RegExp[] | null {
    if (isStrictUndefined(_unicode)) {
        _unicode = null;
        try {
            // Created from the sources (rather than constant arguments), as a minifier would make a constant
            // RegExp a regular expression literal, and the u flag is not ES5
            let unicode: RegExp[] = [];
            arrForEach(["^\\p{P}", "\\p{P}$", "^[\\p{S}\\p{Cs}]", "[\\p{S}\\p{Cs}]$"], (source) => {
                // eslint-disable-next-line security/detect-non-literal-regexp -- the constant sources above
                unicode.push(new RegExp(source, "u"));
            });

            _unicode = unicode;
        } catch (e) {
            // Not supported
        }
    }

    return _unicode;
}

/**
 * @internal
 * Returns the kind of the character at the start (or end) of the text next to an emphasis delimiter: white space,
 * punctuation or a letter. A symbol (the Unicode S category, which is punctuation in CommonMark 0.31 but not in the
 * earlier versions that some hosts use, and a NUL or a surrogate that's not in a pair, which CommonMark replaces with
 * U+FFFD) is punctuation on the inner side of the delimiter (between it and the text of the emphasis) and a letter on
 * the outer side, so that the delimiter is checked in the way that it may not render, as is the punctuation that
 * cmark-gfm doesn't have (see NEW_PUNCTUATION_REGEXP) and any character that is not ASCII when the runtime doesn't
 * support the Unicode property escapes (except the word joiner and the markers, which are letters). A vertical tab is
 * white space (as in markdown-it) on the inner side, and a letter (as in cmark-gfm) on the outer side.
 */
function _charKind(chars: string, atEnd: boolean, inner: boolean): number {
    let chr = chars.charAt(atEnd ? chars.length - 1 : 0);
    let result = LETTER;
    if (!chr || (WHITE_SPACE_REGEXP.test(chr) && (inner || chr !== "\v"))) {
        result = WHITE_SPACE;
    } else if (chr < "\x80") {
        result = ASCII_PUNCTUATION_REGEXP.test(chr) ? PUNCTUATION : (chr === "\0" && inner ? PUNCTUATION : LETTER);
    } else if (strIndexOf(INVISIBLE_LETTERS, chr) === -1) {
        let unicode = _getUnicode();
        let idx = atEnd ? 1 : 0;
        let isPunctuation = unicode && unicode[idx].test(chars);
        if (!unicode || unicode[idx + 2].test(chars) || (isPunctuation && NEW_PUNCTUATION_REGEXP.test(chr))) {
            result = inner ? PUNCTUATION : LETTER;
        } else if (isPunctuation) {
            result = PUNCTUATION;
        }
    }

    return result;
}

/**
 * @internal
 * Escape a character of the text (or keep an underscore within a word), the line is used for the context of the
 * character, with the end of the text it's in (where the markup may follow) and the start of the line (after its indent),
 * and the features of the host (for its references).
 */
function _escapeChar(match: string, line: string, pos: number, end: number, lineStart: number, features: number): string {
    let result = match;
    if (match.length < 2) {
        let next = line.charAt(pos + 1);
        let ahead = strSubstring(line, pos + 1, pos + 65);
        let isDigit = next >= "0" && next <= "9";
        let gitlab = features & GITLAB_REFERENCES;
        let joiner: any = false;
        if (match === "\\") {
            // A backslash before punctuation (or a word joiner, which is an entity) would be an escape, and at the end of
            // the line a line break, and at the end of the text (or before the spaces at its end, which are moved
            // outside of the markup) the markup may follow it
            let idx = pos + 1;
            while (idx < end && (line.charAt(idx) === " " || line.charAt(idx) === "\t")) {
                idx++;
            }

            if (idx >= end || ASCII_PUNCTUATION_REGEXP.test(next) || next === WORD_JOINER_CHAR) {
                result = "\\\\";
            }
        } else if (match === "<") {
            // An entity, which (unlike a backslash escape) also works in an HTML block
            result = "&#60;";
        } else if (match === WORD_JOINER_CHAR) {
            result = TEXT_WORD_JOINER;
        } else if (match === "&") {
            result = ENTITY_REGEXP.test(ahead) ? "\\&" : match;
            joiner = gitlab && isDigit;
        } else {
            if (strIndexOf(ESCAPED_CHARS, match) !== -1 || (pos === lineStart && strIndexOf(LINE_START_CHARS, match) !== -1) ||
                    ((match === "." || match === ")") && pos - lineStart < 10 && NUMBER_REGEXP.test(strSubstring(line, lineStart, pos))) ||
                    (match === "#" && pos && _countSpaces(line.charAt(pos - 1)) && HEADING_END_REGEXP.test(strSubstring(line, pos + 1)))) {
                result = "\\" + match;
            }

            let before = strSubstring(line, pos - 4, pos);
            if (match === ":" && strSubstring(ahead, 0, 2) === "//") {
                // The : of a link (e.g. https://) and the . of www., with a word joiner (the character, as the hosts may
                // find the links in the rendered text)
                result += WORD_JOINER_CHAR;
            } else if (match === "." && WWW_REGEXP.test(before)) {
                result = WORD_JOINER_CHAR + result;
            } else {
                // A mention (or an email), an issue reference, an emoji shortcode or a GH-1 reference (or GL-1 with GitLab),
                // an Azure DevOps pull request (!1) and the other GitLab references
                joiner = match === "@" || (match === "#" && isDigit) || (match === ":" && EMOJI_REGEXP.test(ahead)) ||
                    (match === "-" && isDigit && (GH_REGEXP.test(before) || (gitlab && GL_REGEXP.test(before)))) ||
                    (match === "!" && isDigit && (features & PULL_REQUESTS)) ||
                    (gitlab && ((match === "$" && isDigit) || ((match === "%" || match === "~") && GITLAB_NAME_REGEXP.test(ahead)) ||
                        (match === "{" && GITLAB_DIFF_REGEXP.test(ahead)) || (match === "[" && GITLAB_BRACKET_REGEXP.test(ahead)) ||
                        (match === "*" && GITLAB_ITERATION_REGEXP.test(ahead))));
            }
        }

        if (joiner) {
            result += WORD_JOINER;
        }
    }

    return result;
}

/**
 * @internal
 * Escape the text of the line from the start to the end index.
 */
function _escapeText(line: string, start: number, end: number, lineStart: number, features: number): string {
    return strReplace(strSubstring(line, start, end), ESCAPE_REGEXP, (match: string, offset: number) => {
        return _escapeChar(match, line, start + offset, end, lineStart, features);
    });
}

/**
 * @internal
 * Returns the number of spaces and tabs at the start (or end) of the text.
 */
function _countSpaces(text: string, fromEnd?: boolean): number {
    let count = 0;
    let len = text.length;
    while (count < len) {
        let chr = text.charAt(fromEnd ? len - 1 - count : count);
        if (chr !== " " && chr !== "\t") {
            break;
        }

        count++;
    }

    return count;
}

/**
 * @internal
 * Returns the text with the ANSI escape codes removed, or shown as text (like `escapeAnsi()`), without any ESC or C1
 * control. As in the plain theme, stripAnsi() leaves a string (e.g. an OSC) that is not ended (so that the rest of the
 * text is not lost), so its whole introducer is then removed.
 */
function _removeCodes(value: string, keepCodes: boolean): string {
    return keepCodes ? escapeAnsi(value) : strReplace(stripAnsi(value), INTRODUCER_REGEXP, EMPTY_STRING);
}

/**
 * @internal
 * Returns the index of the last formatting of the kind, or -1.
 */
function _lastFormat(formats: _IFormat[], kind: string): number {
    let idx = formats.length;
    while (--idx >= 0 && formats[idx].k !== kind) {
        // Next
    }

    return idx;
}

/**
 * @internal
 * Returns the key of the formatting, and sets the key of each formatting, which is the same for the same formatting at
 * the same place, so that the text with the same formatting is merged and the elements are kept: a style is only once
 * in the formatting, and a color is keyed with the colors of its kind that it's in, so that it's only kept (and opened)
 * in them, as the innermost color is shown.
 *
 * The formatting objects are shared with the segments that were already read (a segment keeps a copy of the array, with
 * the same objects), and the keys are only read when the segments are written, so this also writes the key of the
 * objects of those segments. This relies on the colors of its kind before a color never changing while it's in the
 * formatting (so its key stays the same): a `</span>` closes only the last color (only the styles after it are added
 * again), closing a style adds the formatting after it again with the same colors before each of them, and when there
 * are too many colors only the last color of the kind is removed (see _addFormat).
 */
function _formatKey(formats: _IFormat[]): string {
    let colors: { [kind: string]: string } = {};
    let result = EMPTY_STRING;
    arrForEach(formats, (format) => {
        let kind = format.k;
        format.y = kind === "f" || kind === "g" ? colors[kind] = (colors[kind] || kind) + format.v : kind;
        result += format.y + ";";
    });

    return result;
}

/**
 * @internal
 * Add the formatting that the Markdown turned on to the formatting of the text (in place), when the host supports it:
 * a style that is already on is not added again (as it's redundant), nor a color that is already the color of its
 * kind. When there are too many colors of a kind, the innermost is replaced (the color that is shown), so the outer
 * colors stay the same, and the elements of the text next to each other are kept. The formatting is added itself (not
 * a copy), so that it's found as the last one until it's undone. The segments that were already read may hold the same
 * object: this writes its r and n, which only the level that turned it on reads (to undo it), and _formatKey writes its
 * key, which the segments read and which doesn't change (see _formatKey).
 */
function _addFormat(formats: _IFormat[], format: _IFormat, features: number) {
    let kind = format.k;
    let count = 0;
    arrForEach(formats, (item) => {
        count += item.k === kind ? 1 : 0;
    });

    let last = _lastFormat(formats, kind);
    format.r = count >= MAX_NESTED_COLORS && formats[last].v !== format.v ? formats.splice(format.n = last, 1)[0] : null;
    if (format.r) {
        last = _lastFormat(formats, kind);
    }

    if ((features & KIND_FEATURES[kind]) && (last === -1 || ((kind === "f" || kind === "g") && formats[last].v !== format.v))) {
        formats.push(format);
    }
}

/**
 * @internal
 * Remove the formatting that the Markdown turned on at the index (as it's turned off), and undo the formatting that was
 * added from the last one to it, so that the ones after it are added again.
 */
function _removeFormat(level: _ILevel, idx: number) {
    let open = level.o as _IFormat[];
    let formats = level.c as _IFormat[];
    let count = level.a as number;
    while (count > idx) {
        let format = open[--count];
        if (formats[formats.length - 1] === format) {
            formats.pop();
        }

        if (format.r) {
            formats.splice(format.n as number, 0, format.r);
        }
    }

    level.a = count;
    open.splice(idx, 1);
}

/**
 * @internal
 * Returns the level with the formatting of its text (and its key), the formatting around it with the formatting that
 * the Markdown turned on added in its order, after the ones that are already added.
 */
function _levelFormats(level: _ILevel, features: number): _ILevel {
    if (!level.f) {
        let open = level.o;
        let result = level.b;
        if (open) {
            let idx = level.a as number;
            result = level.c = idx ? level.c as _IFormat[] : arrSlice(result);
            while (idx < open.length) {
                _addFormat(result, open[idx++], features);
            }

            level.a = idx;
            result = arrSlice(result);
        }

        level.f = result;
        level.k = _formatKey(result);
    }

    return level;
}

/**
 * @internal
 * Add the text with the formatting of the level, the text with the same formatting next to each other is merged.
 */
function _addText(segments: _ISegment[], text: string, level: _ILevel, features: number) {
    if (text) {
        _levelFormats(level, features);
        let last = segments[segments.length - 1];
        if (last && last.k === level.k) {
            last.t += text;
        } else {
            segments.push({ t: text, f: level.f as _IFormat[], k: level.k as string });
        }
    }
}

/**
 * @internal
 * Returns true when the delimiters of the emphasis (an underscore) are within a word, as letters or digits are next to
 * them, so they're text.
 */
function _inWord(markdown: string, pos: number, len: number): boolean {
    return WORD_CHAR_REGEXP.test(markdown.charAt(pos - 1)) && WORD_CHAR_REGEXP.test(markdown.charAt(pos + len));
}

/**
 * @internal
 * Returns the number of the delimiter characters of the next run of the character in the line (skipping the escapes and
 * the underscores within a word), or 0 when there is none.
 */
function _nextRun(markdown: string, pos: number, chr: string): number {
    let result = 0;
    let match: RegExpExecArray | null;
    NEXT_RUN_REGEXP.lastIndex = pos;
    while (!result && (match = NEXT_RUN_REGEXP.exec(markdown))) {
        let token = match[0];
        let first = token.charAt(0);
        if (first === "\r" || first === "\n") {
            break;
        }

        if (first === chr && !(chr === "_" && _inWord(markdown, match.index, token.length))) {
            result = token.length;
        }
    }

    return result;
}

/**
 * @internal
 * Read the HTML tag or the run of the emphasis delimiters (or tildes) of a style or color, which turns it on or off,
 * and returns false when it's text. The theme writes 1 (italic), 2 (bold) or 3 (both) delimiters next to each other
 * (or 2 tildes), which only open or close the styles, so when 3 delimiters open both styles the next run (which closes
 * one or both of them) is used to find which one is in the other. A tag that closes a style that is off (or a color
 * when none is on), or that opens a style that is on, is text.
 */
function _readFormat(markdown: string, match: RegExpExecArray, level: _ILevel): boolean {
    let token = match[0];
    let pos = match.index;
    let chr = token.charAt(0);
    let len = token.length;
    let open = level.o as _IFormat[];
    let styles = level.s as { [kind: string]: boolean };
    let kinds: string[] | null = null;
    if (match[2]) {
        let kind = READ_TAGS[match[2]];
        kinds = !styles[kind] !== !!match[1] ? [kind] : null;
    } else if (match[4]) {
        open.push({ k: match[3] ? "g" : "f", v: match[4] });
        kinds = [];
    } else if (chr === "<") {
        // The end of the last color (only the styles are after it)
        let idx = open.length;
        while (--idx >= 0 && open[idx].k !== "f" && open[idx].k !== "g") {
            // Next
        }

        if (idx !== -1) {
            _removeFormat(level, idx);
            kinds = [];
        }
    } else if (chr === "~") {
        kinds = len === 2 ? ["s"] : null;
    } else if (len < 4 && !(chr === "_" && _inWord(markdown, pos, len))) {
        kinds = len === 1 ? ["i"] : (len === 2 ? ["b"] : ["i", "b"]);
        if (len === 3 && !styles.i && !styles.b && _nextRun(markdown, pos + len, chr) === 1) {
            // The italic is closed first, so it's in the bold
            kinds = ["b", "i"];
        }
    }

    if (kinds) {
        // Turn each style on (when it's off) or off (when it's on)
        arrForEach(kinds, (kind) => {
            if (styles[kind]) {
                _removeFormat(level, _lastFormat(open, kind));
            } else {
                open.push({ k: kind, v: "1" });
            }

            styles[kind] = !styles[kind];
        });

        level.f = null;
    }

    return !!kinds;
}

/**
 * @internal
 * Read the Markdown that the theme wrote (between a pair of markers), the text without the escapes and the word joiners
 * that the theme adds, and the formatting of the delimiters and HTML tags that the theme writes. Any other Markdown
 * (or HTML) is text, which is escaped again when it's written. Each line is written on its own, so the styles of the
 * Markdown end at the end of a line.
 */
function _readMarkdown(markdown: string, level: _ILevel, segments: _ISegment[], features: number) {
    let start = 0;
    let match: RegExpExecArray | null;
    READ_REGEXP.lastIndex = 0;
    while ((match = READ_REGEXP.exec(markdown))) {
        let token = match[0];
        let pos = match.index;
        let chr = token.charAt(0);
        let text = EMPTY_STRING;
        _addText(segments, strSubstring(markdown, start, pos), level, features);
        start = pos + token.length;
        if (chr === "\r" || chr === "\n") {
            _addText(segments, token, level, features);
            if ((level.o as _IFormat[]).length) {
                level.o = [];
                level.s = {};
                level.a = 0;
                level.f = null;
            }
        } else if (chr === "\\") {
            text = token.charAt(1);
        } else if (chr === "&") {
            text = READ_ENTITIES[token];
        } else if (chr !== WORD_JOINER_CHAR) {
            text = _readFormat(markdown, match, level) ? EMPTY_STRING : token;
        }

        _addText(segments, text, level, features);
    }

    _addText(segments, strSubstring(markdown, start), level, features);
}

/**
 * @internal
 * Returns the value as a string, null and undefined are an empty string (as with the colors and styles).
 */
function _asText(value: string): string {
    return isStrictNullOrUndefined(value) ? EMPTY_STRING : asString(value);
}

/**
 * @internal
 * Calls the callback with each text between the markers that are in a pair (a start and the next end that is not in a
 * pair, which is the output of a color or style), and the paired marker after it (or an empty string after the last
 * text). A marker that isn't in a pair is removed (the text around it is joined). The escape codes of each text are
 * removed (or shown) on their own, so that an escape sequence (e.g. a string that is not ended) doesn't remove the
 * output of a nested color or style.
 */
function _forEachText(text: string, keepCodes: boolean, callback: (text: string, marker: string) => void) {
    let markers: number[] = [];
    let starts: number[] = [];
    let paired: { [pos: number]: boolean } = {};
    let pending = EMPTY_STRING;
    let start = 0;
    let match: RegExpExecArray | null;

    MARKER_REGEXP.lastIndex = 0;
    while ((match = MARKER_REGEXP.exec(text))) {
        let pos = match.index;
        markers.push(pos);
        if (match[0] === MARKER_START) {
            starts.push(pos);
        } else if (starts.length) {
            paired[starts.pop() as number] = paired[pos] = true;
        }
    }

    arrForEach(markers, (pos) => {
        pending += strSubstring(text, start, pos);
        start = pos + 1;
        if (paired[pos]) {
            callback(_removeCodes(pending, keepCodes), text.charAt(pos));
            pending = EMPTY_STRING;
        }
    });

    callback(_removeCodes(pending + strSubstring(text, start), keepCodes), EMPTY_STRING);
}

/**
 * @internal
 * Returns the text and the formatting of a value, with the formatting of the color or style around it: the Markdown
 * between each pair of markers is read, and the rest of the value is text (see _forEachText).
 */
function _read(text: string, formats: _IFormat[], features: number, keepCodes: boolean): _ISegment[] {
    let segments: _ISegment[] = [];
    let levels: _ILevel[] = [{ b: formats }];

    _forEachText(text, keepCodes, (pending, marker) => {
        // The pairs are nested, so the text after the last one is at the first level
        let level = levels[levels.length - 1];
        if (level.o) {
            _readMarkdown(pending, level, segments, features);
        } else {
            _addText(segments, pending, level, features);
        }

        if (marker === MARKER_START) {
            levels.push({ b: _levelFormats(level, features).f as _IFormat[], o: [], s: {}, a: 0 });
        } else if (marker) {
            levels.pop();
        }
    });

    return segments;
}

/**
 * @internal
 * Returns the element that the element is in (or its parent, ...) which uses the emphasis delimiter character.
 */
function _delimiterParent(element: _IElement, chr: string): _IElement | null {
    let parent = element.p;
    while (parent) {
        let markup = parent.m[parent.i];
        if (!markup[1] && markup[0].charAt(0) === chr) {
            break;
        }

        parent = parent.p;
    }

    return parent;
}

/**
 * @internal
 * Returns the first (up to 2) characters of the token's Markdown, as needed for the word joiners of the delimiters, or
 * the characters after the line when there is no token.
 */
function _tokenStart(token: _IToken, after: string): string {
    let result = after;
    if (token) {
        let element = token.e;
        if (element) {
            let markup = element.m[element.i];
            result = !token.o && markup[2] ? WORD_JOINER_CHAR : (token.o || !markup[1] ? markup[0] : markup[1]).charAt(0);
        } else {
            result = strSubstring(token.s, 0, 2);
        }
    }

    return result;
}

/**
 * @internal
 * Returns the Markdown of the tokens of a line, after the characters before it and its indent (the start), and adds the
 * emphasis delimiters, the word joiners are added next to the delimiters that use them as needed, so that each
 * delimiter opens (or closes) its emphasis: a word joiner character between the delimiter and the punctuation of its
 * text, and an entity between the delimiter and a letter (or a `~`, see _checkDelimiters) before it (when its parent uses
 * the same delimiter character) or the same delimiter character next to it. A word joiner character is also added
 * before the `.` of a `www.` at the start of the text after a delimiter, which the GFM makes into a link (as after a
 * space). The Markdown is written in chunks, so that the time is linear.
 */
function _writeTokens(start: string, tokens: _IToken[], delimiters: _IDelimiter[], after: string): string {
    let chunks: string[] = [start];
    let length = start.length;
    let tail = strSubstring(start, length - 2);

    function _add(text: string) {
        let len = text.length;
        if (len) {
            chunks.push(text);
            length += len;
            tail = len > 1 ? strSubstring(text, len - 2) : strSubstring(tail, tail.length - 1) + text;
        }
    }

    arrForEach(tokens, (token, idx) => {
        let element = token.e;
        if (element) {
            let markup = element.m[element.i];
            let isOpen = !!token.o;
            if (markup[1]) {
                _add(markup[isOpen ? 0 : 1] as string);
            } else {
                let delimiter = markup[0];
                let chr = delimiter.charAt(0);
                let joiners = markup[2];
                if (joiners) {
                    if (!isOpen) {
                        if (_charKind(tail, true, true) !== LETTER) {
                            _add(WORD_JOINER_CHAR);
                        }
                    } else {
                        let prev = tail.charAt(tail.length - 1);
                        if (prev === chr || ((prev === "~" || _charKind(tail, true, false) === LETTER) && _delimiterParent(element, chr))) {
                            _add(WORD_JOINER);
                        }
                    }
                }

                delimiters.push({ e: element, o: isOpen, s: length, x: length + delimiter.length, c: chr });
                _add(delimiter);
                if (joiners) {
                    let next = _tokenStart(tokens[idx + 1], after);
                    if (isOpen && _charKind(next, false, true) !== LETTER) {
                        _add(WORD_JOINER_CHAR);
                    } else if (!isOpen && next.charAt(0) === chr) {
                        _add(WORD_JOINER);
                    }
                }
            }
        } else {
            let text = token.s as string;
            let last = delimiters[delimiters.length - 1];
            if (last && last.x === length && WWW_START_REGEXP.test(text)) {
                text = strSubstring(text, 0, 3) + WORD_JOINER_CHAR + strSubstring(text, 3);
            }

            _add(text);
        }
    });

    return chunks.join(EMPTY_STRING);
}

/**
 * @internal
 * Returns the elements that use another markup (of the elements that have another markup), as their emphasis
 * delimiters wouldn't open or close the emphasis as nested (in CommonMark and the GFM). Each run of the same
 * delimiter character is either the delimiters that open an element (or an element and the element at its start), or
 * that close an element (or an element and the element at its end), and it must open (or close) the emphasis, as
 * it's next to the right characters. A delimiter that opens and could also close an emphasis is only used when it's
 * not in an element with the same delimiter character (which it would close), unless the sum of their lengths is a
 * multiple of 3 and neither length is (e.g. `*a**b**c*`), as they don't match then. With these, each delimiter only
 * pairs with the delimiter of its element, as the delimiters in the elements it's in pair first.
 *
 * The GFM renderers with the strikethrough of cmark-gfm or comrak (GitHub and GitLab) ignore any `~` next to a `*` or
 * `_` delimiter (e.g. the characters next to the second `**` of `**a:**~~b~~` are the `:` and the `b`), and the others
 * don't, so it must open (or close) the emphasis both with and without the `~`.
 */
function _checkDelimiters(markdown: string, delimiters: _IDelimiter[]): _IElement[] {
    let changes: _IElement[] = [];
    let changed: { [id: number]: boolean } = {};
    let idx = 0;

    function _change(elements: Array<_IElement | null>) {
        // The first element that has another markup, unless it's already changed
        let element = arrFind(elements, (value) => value && value.i < value.m.length - 1);
        if (element && !changed[element.d]) {
            changed[element.d] = true;
            changes.push(element);
        }
    }

    // Change the markup of an element, when the run doesn't open (or close) the emphasis as it's next to the characters
    // before the start and after the end, returns false when it does
    function _checkRun(first: _IDelimiter, last: _IDelimiter, start: number, end: number): boolean {
        let elements: _IElement[] | null = null;
        let isOpen = first.o;
        let length = last.x - first.s;
        let before = _charKind(strSubstring(markdown, start > 2 ? start - 2 : 0, start), true, !isOpen);
        let after = _charKind(strSubstring(markdown, end, end + 2), false, isOpen);
        let left = after !== WHITE_SPACE && (after !== PUNCTUATION || before !== LETTER);
        let right = before !== WHITE_SPACE && (before !== PUNCTUATION || after !== LETTER);
        let underscore = first.c === "_";
        if (isOpen) {
            if (!left || (underscore && right && before !== PUNCTUATION)) {
                // It doesn't open the emphasis
                elements = [first.e, last.e];
            } else if (right && (!underscore || after === PUNCTUATION)) {
                // It could also close an emphasis, which it would in an element with the same delimiter character,
                // unless they don't match as the sum of their lengths is a multiple of 3 (and neither length is)
                let parent = _delimiterParent(first.e, first.c);
                let parentLength = parent ? parent.r as number : 0;
                if (parent && ((parentLength + length) % 3 || !(parentLength % 3) || !(length % 3))) {
                    let next = parent.m[parent.i + 1];
                    elements = next && !next[2] ? [parent, first.e] : [first.e, parent];
                }
            }
        } else if (!right || (underscore && left && after !== PUNCTUATION)) {
            // It doesn't close the emphasis
            elements = [last.e, first.e];
        }

        if (elements) {
            _change(elements);
        }

        return !!elements;
    }

    while (idx < delimiters.length) {
        let first = delimiters[idx];
        let last = first;
        let opener: _IDelimiter | null = first.o ? first : null;
        let mixed = false;
        while (++idx < delimiters.length && delimiters[idx].s === last.x && delimiters[idx].c === first.c) {
            last = delimiters[idx];
            mixed = mixed || last.o !== first.o;
            opener = opener || (last.o ? last : null);
        }

        let length = last.x - first.s;
        if (opener) {
            opener.e.r = length;
            if (last.o) {
                last.e.r = length;
            }
        }

        if (mixed || (last !== first && delimiters[idx - 2] !== first)) {
            // The delimiter that closes an element is next to one that opens another (or there are more than 2)
            _change([opener ? opener.e : null, first.e, last.e]);
        } else if (!_checkRun(first, last, first.s, last.x) && first.c !== "~") {
            // Also without the ~ next to it
            let start = first.s;
            let end = last.x;
            while (markdown.charAt(start - 1) === "~") {
                start--;
            }

            while (markdown.charAt(end) === "~") {
                end++;
            }

            if (start !== first.s || end !== last.x) {
                _checkRun(first, last, start, end);
            }
        }
    }

    return changes;
}

/**
 * @internal
 * Returns the Markdown of a line of the text, with the formatting of each part of it, each line is written on its own
 * (the elements are closed at the end of each line), with the characters before and after the line (the markers around
 * the first and the last line, which are like letters next to the delimiters). The indent of the line, and the spaces
 * at the start and end of the text of each element, are written outside of the element, as an emphasis can't start or
 * end with a space. A blank line is not changed, except the last line (the spaces and tabs at the end of the text),
 * whose first space or tab is an entity, as it's the indent of the text after it. The features of the host set the
 * markup (with or without the HTML) and the references that are escaped.
 */
function _writeLine(parts: _ISegment[], features: number, before: string, after: string): string {
    let texts: string[] = [];
    arrForEach(parts, (part) => {
        texts.push(part.t);
    });

    let line = texts.join(EMPTY_STRING);
    let lineStart = INDENT_REGEXP.exec(line)[0].length;
    let isBlank = lineStart === line.length;
    if (isBlank && !after) {
        // A blank line
        return line;
    }

    let indent = isBlank || CODE_INDENT_REGEXP.test(line) ? INDENT_ENTITIES[line.charAt(0)] + strSubstring(line, 1, lineStart) : strSubstring(line, 0, lineStart);
    let tokens: _IToken[] = [];
    let stack: _IElement[] = [];
    let spaces = EMPTY_STRING;
    let offset = 0;
    let ids = 0;
    let ends: { [id: string]: number }[] = [];

    // The index of the last part (that is not only spaces) that each formatting (its key) is in from each part, without
    // a part that doesn't have it, or -1. A color doesn't last longer than the colors of its kind that it's in (which are
    // in its key), so they're opened before it
    for (let idx = parts.length - 1; idx >= 0; idx--) {
        let next = ends[idx + 1];
        let partEnds: { [id: string]: number } = {};
        let text = parts[idx].t;
        arrForEach(parts[idx].f, (format) => {
            let id = format.y as string;
            let end = next && !isStrictUndefined(next[id]) ? next[id] : -1;
            partEnds[id] = end === -1 && _countSpaces(text) < text.length ? idx : end;
        });

        ends[idx] = partEnds;
    }

    // Returns the order to open the formatting in: the formatting that lasts longer first (outside), then in its order,
    // except that an italic is outside a bold that is next to it and ends at the same place (as a run of 3 delimiters is
    // read in that order)
    function _openOrder(formats: _IFormat[], unused: number[], partIdx: number): number[] {
        let partEnds = ends[partIdx];

        function _end(idx: number): number {
            return partEnds[formats[idx].y as string];
        }

        let result = unused.sort((a, b) => (_end(b) - _end(a)) || (a - b));
        for (let idx = 1; idx < result.length; idx++) {
            let prev = result[idx - 1];
            let next = result[idx];
            if (formats[prev].k === "b" && formats[next].k === "i" && _end(prev) === _end(next)) {
                result[idx - 1] = next;
                result[idx] = prev;
            }
        }

        return result;
    }

    // Close the elements that are not in the formatting, and open the formatting that is not open, a style is kept open
    // when the formatting has it (in any order), and a color when it's in the same colors of its kind (its key)
    function _sync(formats: _IFormat[], open: boolean, partIdx?: number) {
        let index: { [key: string]: number } = {};
        let used: boolean[] = [];
        let keep = 0;
        arrForEach(formats, (format, idx) => {
            index[format.y as string] = idx;
        });

        while (keep < stack.length) {
            let idx = index[stack[keep].y];
            if (!formats[idx]) {
                break;
            }

            used[idx] = true;
            keep++;
        }

        while (stack.length > keep) {
            tokens.push({ e: stack.pop() });
        }

        if (open) {
            let unused: number[] = [];
            arrForEach(formats, (format, idx) => {
                if (!used[idx]) {
                    unused.push(idx);
                }
            });

            arrForEach(_openOrder(formats, unused, partIdx as number), (idx) => {
                let format = formats[idx];
                let kind = format.k;
                let element: _IElement = {
                    d: ids++,
                    y: format.y as string,
                    p: stack[stack.length - 1] || null,
                    m: kind === "f" || kind === "g" ? [["<span style=\"" + (kind === "g" ? "background-" : EMPTY_STRING) + "color:" + format.v + "\">", "</span>"]] :
                        (features & HTML ? HTML_MARKUP : TEXT_MARKUP)[kind],
                    i: 0
                };

                stack.push(element);
                tokens.push({ e: element, o: true });
            });
        }
    }

    arrForEach(parts, (part, partIdx) => {
        let start = offset > lineStart ? offset : lineStart;
        offset += part.t.length;
        if (start < offset) {
            let text = _escapeText(line, start, offset, lineStart, features);
            let len = text.length;
            let lead = _countSpaces(text);
            if (lead === len) {
                // Only spaces, which are outside of the elements that the part isn't in
                _sync(part.f, false);
                spaces += text;
            } else {
                let trail = _countSpaces(text, true);
                spaces += strSubstring(text, 0, lead);
                if (spaces) {
                    _sync(part.f, false);
                    tokens.push({ s: spaces });
                }

                _sync(part.f, true, partIdx);
                tokens.push({ s: strSubstring(text, lead, len - trail) });
                spaces = strSubstring(text, len - trail);
            }
        }
    });

    _sync([], false);
    if (spaces) {
        tokens.push({ s: spaces });
    }

    // Use another markup for the elements whose delimiters wouldn't parse as nested, until they all do
    let start = before + indent;
    let delimiters: _IDelimiter[] = [];
    let result = _writeTokens(start, tokens, delimiters, after);
    let changes: _IElement[];
    for (let round = 0; round <= MAX_PASSES && (changes = _checkDelimiters(result + after, delimiters)).length; round++) {
        arrForEach(changes, (element) => {
            element.i++;
        });

        if (round === MAX_PASSES) {
            // Too many changes, so every element uses its last markup
            arrForEach(tokens, (token) => {
                if (token.e) {
                    token.e.i = token.e.m.length - 1;
                }
            });
        }

        delimiters = [];
        result = _writeTokens(start, tokens, delimiters, after);
    }

    return strSubstring(result, before.length);
}

/**
 * @internal
 * Returns the Markdown of the text and its formatting, each line is written on its own, between the markers (when
 * they're added), which are around the lines that are not blank, so that the blank lines (and the line ends) at the
 * start and end are outside of them (as a marker would be text in a blank line), and there are no markers when every
 * line is blank. The first of these lines is after a marker, and the last of them is before one. The spaces and tabs at
 * the end of the text (its last line) are the indent of the text after it, so the last line is not blank when it's not
 * empty (it's written with an entity, between the markers), so that it can't start an indented code block (or a
 * paragraph of a list item, ...). The features are the features of the host.
 */
function _write(segments: _ISegment[], features: number, markers?: boolean): string {
    let lines: _ISegment[][] = [];
    let ends: string[] = [];
    let parts: _ISegment[] = [];
    let first = -1;
    let last = -1;
    let result: string[] = [];
    arrForEach(segments, (segment) => {
        arrForEach(strSplit(segment.t, LINE_END_REGEXP), (part, idx) => {
            if (idx & 1) {
                lines.push(parts);
                ends.push(part);
                parts = [];
            } else if (part) {
                parts.push({ t: part, f: segment.f, k: segment.k });
                if (_countSpaces(part) < part.length) {
                    first = first === -1 ? lines.length : first;
                    last = lines.length;
                }
            }
        });
    });

    lines.push(parts);
    if (parts.length) {
        last = lines.length - 1;
        first = first === -1 ? last : first;
    }

    arrForEach(lines, (line, idx) => {
        let isFirst = idx === first;
        let isLast = idx === last;
        result.push(markers && isFirst ? MARKER_START : EMPTY_STRING, _writeLine(line, features, isFirst ? MARKER_START : EMPTY_STRING, isLast ? MARKER_END : EMPTY_STRING),
            markers && isLast ? MARKER_END : EMPTY_STRING, ends[idx] || EMPTY_STRING);
    });

    return result.join(EMPTY_STRING);
}

/**
 * @internal
 * Returns the Markdown of the value with the formatting of the color or style (the CSS color or "1" of each of the
 * KINDS, or null for the text without any formatting), between the markers (unless it's empty, or blank and ends with
 * a line end).
 */
function _format(value: string, values: string[] | null, host: MarkdownHost | undefined, keepCodes: boolean): string {
    let features = HOST_FEATURES[host || getMarkdownHost()] | EMPHASIS;
    let formats: _IFormat[] = [];
    if (values) {
        arrForEach(KINDS, (kind, idx) => {
            if (values[idx] && (features & KIND_FEATURES[kind])) {
                formats.push({ k: kind, v: values[idx] });
            }
        });
    }

    return _write(_read(_asText(value), formats, values ? features : 0, keepCodes), features, true);
}

/**
 * @internal
 * Returns the text and the formatting of a value as the colors and styles of the Markdown theme read it (the Markdown
 * between each pair of markers, and the rest of the value as text), with the formatting that the host supports, e.g.
 * `["b", "f=#cd0000"]`, which is only used by the tests.
 */
export function _readValue(value: string, host: MarkdownHost, keepCodes?: boolean): { t: string, f: string[] }[] {
    let result: { t: string, f: string[] }[] = [];
    arrForEach(_read(value, [], HOST_FEATURES[host] | EMPHASIS, !!keepCodes), (segment) => {
        let formats: string[] = [];
        arrForEach(segment.f, (format) => {
            formats.push(format.k === "f" || format.k === "g" ? format.k + "=" + format.v : format.k);
        });

        result.push({ t: segment.t, f: formats });
    });

    return result;
}

/**
 * @internal
 * Returns the level of the Markdown that the theme wrote (the Markdown between a pair of markers) after it's read, with
 * the formatting that the host supports, which is only used by the tests (to check what it keeps).
 */
export function _readLevel(markdown: string, host: MarkdownHost): object {
    let level: _ILevel = { b: [], o: [], s: {}, a: 0 };
    _readMarkdown(markdown, level, [], HOST_FEATURES[host] | EMPHASIS);

    return level;
}

/**
 * Escape the characters of the text that have a meaning in Markdown, so that the text is shown as is, in the same
 * way as the Markdown theme escapes the text of a value. Use it for any other text that is added to the Markdown,
 * e.g. the text of a list item, `"- " + escapeMarkdown(fileName)`, and with {@link toMarkdownCell} for a table cell
 * (as the line ends of the text are kept).
 *
 * The characters are escaped with a backslash: the backtick and the `*`, `_` (except within a word), `~`, `[`, `]`,
 * `|` and `$` characters, an `&` that starts an entity, a backslash before punctuation (or at the end of a line), the
 * `#`, `+`, `-`, `=`, `>`, `:`, `/` and `;` characters at the start of a line (after any spaces or tabs), which would
 * be a heading, a list, a block quote, a setext heading underline, a table delimiter row (e.g. `:-`), a GitLab quick
 * action (e.g. `/close`) or GitLab front matter (`;;;`), the `.` or `)` after a number at the start of a line, the first
 * of the `#` characters at the end of a line (after a space or tab), which would be the end of a heading, and a `!` at the
 * end of the text, which would make a link after it an image. A `<` is escaped as `&#60;`, which (unlike a backslash
 * escape) also works in an HTML block, the first space (or tab) of an indent of 4 or more columns (on a line that isn't
 * blank) is `&#32;` (or `&#9;`), so the line is not an indented code block, as is the first space (or tab) at the end
 * of the text (after its last line end, or of a text that is only spaces and tabs), which would be the indent of the
 * text after it, e.g. `escapeMarkdown("    ")` is `&#32;   `, a word joiner (U+2060) in the text is `&#x2060;`, and a
 * word joiner (U+2060, the character) is added after the `:` of `://` and before the `.` of `www.` (except within a
 * word), so that a host doesn't make them into a link. Any ANSI escape codes in the text are removed (as with the
 * Markdown theme's default `escapeCodes: "strip"`, from each text between the output of the colors and styles, so
 * that an escape sequence doesn't remove their output, e.g.
 * `escapeMarkdown("Note \x1b]0;" + bold("WARNING") + "\x1b\\ end", "github")` is `Note 0;\*\*WARNING\*\* end`).
 *
 * The text is escaped as one whole value (e.g. a `.` is only escaped after a number at the start of a line), so escape
 * all of the text at once, as the values that are escaped separately can still be Markdown when they're joined, e.g.
 * `escapeMarkdown("1") + escapeMarkdown(". item")` is `1. item` (a list item), while `escapeMarkdown("1. item")` is
 * `1\. item`.
 *
 * The hosts find the mentions, the issue references and the emoji shortcodes in the rendered text (where the escapes
 * and the entities are already removed), so a word joiner (`&#8288;`, U+2060, which is not shown) is added after an `@`
 * (a mention or an email), after a `#` before a number (an issue reference), after the `GH-` of a `GH-1` reference (and the
 * `GL-` of a `GL-1` reference with the `"gitlab"` host) and after the first `:` of an emoji shortcode (e.g. `:smile:`,
 * but not the digits of a time such as `10:30:00`). With the `"azure-devops"` host, a word joiner is also added after
 * the `!` before a number (a pull request reference). With the `"gitlab"` host, a word joiner is also added after the
 * `!`, `&` and `$` before a number, after the `%` and `~` before a name, a number or a `"`, and after the `*` of
 * `*iteration:` (the GitLab merge request, epic, snippet, milestone, label and iteration references), after the `{` or
 * `[` of an inline diff (`{+ a +}`, `[- a -]`, ...), and after the `[` of a table of contents (`[TOC]` and `[[_TOC_]]`)
 * and of a reference in brackets (e.g. `[vulnerability:1]`, `[feature_flag:1]` and `[cadence:"name"]`). A commit SHA is
 * not changed, so a host may still make it into a link (which doesn't notify anyone).
 *
 * The whole value is text: the invisible markers (U+2063 and U+2064) around the output of the Markdown theme's colors
 * and styles are removed, so a formatted value is escaped as text (its Markdown is shown), and the text can't add any
 * formatting. Pass the text to a color or style to combine it with formatted values, e.g.
 * `reset("a*b " + bold("c"))`. Every character is escaped, so escaping the text again escapes the escapes (e.g. `\*` is
 * `\\\*`, which is shown as `\*`), so only escape the text once. The output doesn't have the markers. `null` and
 * `undefined` are returned as an empty string.
 * @param value - The text to escape.
 * @param host - The host that the Markdown is for, which only changes the references that are escaped (the GitLab
 * references with `"gitlab"`, and the pull requests with `"azure-devops"`). When not set the host of
 * {@link getMarkdownHost} is used, like {@link toMarkdownCell} and the Markdown themes created without a host.
 * @returns The escaped text.
 * @since 0.2.0
 * @example
 * ```ts
 * import { escapeMarkdown } from "@nevware21/chromacon-markdown";
 *
 * escapeMarkdown("src/*.ts", "github");                    // src/\*.ts
 * escapeMarkdown("my_file [1/2]", "github");               // my_file \[1/2\]
 * escapeMarkdown("# Not a heading", "github");             // \# Not a heading
 * escapeMarkdown("Page #", "github");                      // Page \#
 * escapeMarkdown("Wow!", "github") + "[docs](url)";        // Wow\![docs](url)
 * escapeMarkdown("Fixed #12 for @me :tada:", "github");    // Fixed #&#8288;12 for @&#8288;me :&#8288;tada:
 * escapeMarkdown("See !34\n/close", "gitlab");             // See !&#8288;34\n\/close
 * ```
 */
export function escapeMarkdown(value: string, host?: MarkdownHost): string {
    // The markers are removed, and the escape codes of each text between them (like the theme)
    let text = EMPTY_STRING;
    _forEachText(_asText(value), false, (pending) => {
        text += pending;
    });

    return strReplace(_write([{ t: text, f: [], k: EMPTY_STRING }], HOST_FEATURES[host || getMarkdownHost()]), /!$/, "\\!");
}

/**
 * Returns the Markdown as the text of a (GFM) table cell, which must be a single line without an unescaped `|`: each
 * line end (`\n`, `\r\n` or `\r`) is a `<br>` with the hosts that render inline HTML, and a space with the
 * `"bitbucket"` and `"commonmark"` hosts, a `|` that isn't escaped is escaped (`\|`), and a backslash (or an escaped
 * backslash) at the end of the cell is `&#92;`, as it would escape the `|` after the cell. The other escapes (and the
 * markup) are kept, so it's for Markdown: the text escaped with {@link escapeMarkdown}, or the output of the Markdown
 * theme's colors and styles, which writes each line on its own, e.g. `bold("pass\ned")` is `**pass**\n**ed**` (and
 * `**pass**<br>**ed**` as a cell). Use it on the formatted value, as a `<br>` in the text of a color or style is
 * escaped. The invisible markers (U+2063 and U+2064) around the formatted values are kept, as they keep the Markdown of
 * the values next to each other apart, so the cell is the final Markdown (don't pass it to a color or style, which
 * would show the `<br>` as text). `null` and `undefined` are returned as an empty string.
 * @param markdown - The Markdown of the cell.
 * @param host - The host that the Markdown is for, when not set the host of {@link getMarkdownHost} is used, like
 * {@link escapeMarkdown} and the Markdown themes created without a host.
 * @returns The Markdown of the cell.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, bold } from "@nevware21/chromacon";
 * import { escapeMarkdown, setMarkdownHost, toMarkdownCell } from "@nevware21/chromacon-markdown";
 *
 * // The output is shown without the invisible markers
 * setTheme("markdown");
 * setMarkdownHost("github");
 * "| " + toMarkdownCell(escapeMarkdown("a|b\nc")) + " | " + toMarkdownCell(bold("pass\ned")) + " |";
 * // | a\|b<br>c | **pass**<br>**ed** |
 * toMarkdownCell("line 1\nline 2", "commonmark");  // line 1 line 2
 * ```
 */
export function toMarkdownCell(markdown: string, host?: MarkdownHost): string {
    let lineEnd = HOST_FEATURES[host || getMarkdownHost()] & HTML ? "<br>" : " ";
    return strReplace(_asText(markdown), TABLE_CELL_REGEXP, (match, backslash) => {
        return match === "|" ? "\\|" : (backslash ? "&#92;" : (LINE_END_REGEXP.test(match) ? lineEnd : match));
    });
}

/**
 * Create a theme that formats the styles with Markdown for a {@link MarkdownHost}: bold as `**text**`, italic as
 * `*text*`, strikethrough as `~~text~~`, underline as `<ins>text</ins>` and the text and background colors as
 * `<span style="color:#cd0000">text</span>` (with the hosts that support them). The other styles (and the colors with
 * the hosts that don't support them) don't change the text.
 *
 * Each color and style returns the final Markdown of its value, between 2 invisible markers: U+2063 (INVISIBLE
 * SEPARATOR) before it and U+2064 (INVISIBLE PLUS) after it. The markers are not shown, but they're characters of the
 * Markdown: they stay in the string (when it's written, or added to other Markdown), and in the rendered text (e.g. when
 * it's copied to the clipboard). Don't remove them, as they keep the Markdown of the values next to each other apart,
 * e.g. without them `bold("a") + bold("b")` is `**a****b**`, which renders as `<strong>a****b</strong>` (rather than 2
 * bold words). When the value of a color or style includes the output of other colors
 * and styles (e.g. `red("Error in " + bold("src/*.ts"))`), it reads their Markdown between the markers back into the
 * text and its formatting, escapes the rest of the value as text, and writes the whole value again with its color or
 * style, so the nesting is kept, the text is escaped once and only the outer markers are kept:
 * - The text is escaped (see {@link escapeMarkdown}), so the output of existing code shows the text as is, including
 * any backslashes and Markdown in it, e.g. `red("D:\\a\\_temp")` is `D:\a\\\_temp`. The ANSI escape codes in the text
 * are not converted, they're removed or shown as text (see {@link IMarkdownThemeOptions.escapeCodes}), and a marker
 * that is not in a pair (a start and the next end) is removed.
 * - Only the formatting that the theme writes is read from the Markdown between a pair of markers (the emphasis
 * delimiters, and the `<b>`, `<i>`, `<s>`, `<ins>` and `<span style="color:...">` tags with a valid color), with the
 * escapes and entities that the theme writes. Everything else is text that is escaped again, so text with a pair of
 * markers around some Markdown can only add the formatting of the styles and colors, never a link, an image, or any
 * other Markdown or HTML.
 * - Each line (ended by `\n`, `\r\n` or `\r`) is written on its own, and the spaces at the start and end of the text
 * of each color and style (and the indent of a line) are kept outside of its markup, as an emphasis can't start or end
 * with a space, so `bold(" a ")` is `" **a** "`. The blank lines (and the line ends) at the start and end of the value
 * are outside of the markers (so they stay blank), and a value that is empty, or blank (only spaces, tabs and line
 * ends) and ends with a line end, is returned as is, without the markers. The spaces and tabs at the end of a value
 * (after its last line end, or of a value that is only spaces and tabs) would be the indent of the text after it, so
 * they're between the markers, with the first one as an entity, e.g. `red("    ")` is `"\u2063&#32;   \u2064"` and
 * `red("    ") + green("ok")` is a paragraph (rather than an indented code block). So a line that only has a blank
 * value isn't a blank line, and doesn't end the paragraph, e.g. `["a", "  ", "b"].map((line) => red(line)).join("\n")`
 * is one paragraph, while `red("a\n  \nb")` is 2 paragraphs: use an empty line, or write the line ends outside of the
 * values, e.g. `red("a") + "\n\n" + red("b")`.
 * - The same style nested in itself (e.g. `strikethrough("a " + strikethrough("b"))`) is redundant, so it's not
 * written again, and the same formatting next to itself in a value is merged (e.g. `red(bold("a") + bold("b"))` is
 * `**ab**`), as the same emphasis next to (or in) itself wouldn't render. The formatting that lasts longer is written
 * outside, so `bold(italic("x") + "y")` is `***x*y**` and `italic(bold("x") + "y")` is `***x**y*`. The color or style
 * applies to all of its value, as with the ANSI theme, so an off code called as a function (e.g. `normal("b")` or
 * `reset("b")`) doesn't turn off the color or style it's in, e.g. `bold("a " + normal("b"))` is `**a b**`.
 * - The markers are characters of the Markdown (like letters), so the delimiters at the start and end of a value are
 * next to them. The Markdown delimiters are used when they open and close the emphasis as nested (in CommonMark and
 * the GFM), otherwise (e.g. `**a.**b`, as an emphasis doesn't close after punctuation before a letter, or a delimiter
 * that could close the emphasis it's in) the `<b>`, `<i>` and `<s>` tags are used with the hosts that render inline
 * HTML, e.g. `bold("[WARN]")` is `<b>\[WARN\]</b>` while `red("- " + bold("[WARN]") + " Disk full")` is
 * `\- **\[WARN\]** Disk full`. With the `"bitbucket"` and `"commonmark"` hosts the other delimiter of the emphasis is
 * used, e.g. `red("x " + italic(bold("a") + "b" + bold("c")) + " y")` is `x _**a**b**c**_ y` (while
 * `italic(bold("a") + "b" + bold("c"))` is `*\u2060**a**b**c**\u2060*`, as an `_` doesn't open after a marker nor
 * close before one), or a word joiner (U+2060, which is not shown) is added next to the delimiter, e.g. `bold("a.")` is
 * `**a.\u2060**`. A vertical tab and the Unicode punctuation that cmark-gfm doesn't have (added in Unicode 8.0 and
 * later, e.g. U+2E43) next to a delimiter are checked in both ways, as markdown-it and cmark-gfm read them differently.
 * - Writing raw Markdown emphasis (or other Markdown delimiters) around a formatted value isn't supported, e.g.
 * `"**Total: " + green(bold("3") + " ok") + "**"`, as the markers are like letters, so a delimiter at the start (or end)
 * of the value may close (or open) the emphasis around it, which then renders (with the `"github"` host) as
 * `<strong>Total: </strong>3** ok**`. Format the whole text with the colors and styles instead, which nest correctly,
 * e.g. `bold("Total: " + green(bold("3") + " ok"))` is `**Total: 3 ok**` with the `"github"` host (and
 * `<b>Total: <span style="color:#00cd00">3 ok</span></b>` with the `"generic"` host).
 * - Used as strings (e.g. `${bold}text${normal}`) the colors and styles are an empty string, as the Markdown must be
 * balanced, so call them as functions.
 * - With `ColorLevel.None` the text is only escaped, between the markers, and the Markdown of the colors and styles in
 * the value is read (without its formatting), so it's not escaped again.
 * @param options - Optional settings, which are copied when the theme is created.
 * @returns A new theme which can be passed to `setTheme`.
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, bold, underline } from "@nevware21/chromacon";
 * import { createMarkdownTheme } from "@nevware21/chromacon-markdown";
 *
 * // The output is shown without the invisible markers around it
 * setTheme(createMarkdownTheme({ host: "github" }));
 * red("Error in " + bold("src/*.ts"));     // Error in **src/\*.ts**
 * underline("Note");                       // <ins>Note</ins>
 * bold("\x1b[31mred\x1b[39m");             // **red**
 *
 * setTheme(createMarkdownTheme({ host: "generic", escapeCodes: "keep" }));
 * red("Error in " + bold("src/*.ts"));     // <span style="color:#cd0000">Error in **src/\*.ts**</span>
 * bold("\x1b[31mred\x1b[39m");             // <b>\x1b\[31mred\x1b\[39m</b>
 * ```
 */
/*#__NO_SIDE_EFFECTS__*/
export function createMarkdownTheme(options?: IMarkdownThemeOptions): ITheme {
    let host: MarkdownHost | undefined = options ? options.host : undefined;
    let keepCodes = !!options && options.escapeCodes === "keep";

    return {
        colorLevel: ColorLevel.Rgb,
        detector: () => ColorLevel.Rgb,
        getFormatter: (colorLevel: ColorLevel, color: IColorDef): IThemeFormatter => {
            let params = getAnsiCsi(color, colorLevel);
            let style: IAnsiStyle = {};
            if (params) {
                applySgr(style, params);
            }

            // The CSS color (or "1" for a style) of each of the KINDS
            let values = [
                style.fg ? ansiColorToCss(style.fg) : EMPTY_STRING,
                style.bg ? ansiColorToCss(style.bg) : EMPTY_STRING,
                style.underline ? "1" : EMPTY_STRING,
                style.strikethrough ? "1" : EMPTY_STRING,
                style.italic ? "1" : EMPTY_STRING,
                style.bold ? "1" : EMPTY_STRING
            ];

            return {
                format: (value: string) => _format(value, values, host, keepCodes),
                toString: () => EMPTY_STRING
            };
        },
        formatText: (value: string) => _format(value, null, host, keepCodes)
    };
}

/**
 * A predefined theme that formats the colors and styles with Markdown for the host set with
 * {@link setMarkdownHost} or detected from the CI environment (see {@link getMarkdownHost}), the text is
 * escaped (also with `ColorLevel.None`) and any ANSI escape codes in it are removed, see {@link createMarkdownTheme}
 * for the details and options. Each color and style returns the final Markdown of its value, between 2 invisible
 * markers (U+2063 and U+2064).
 * @since 0.2.0
 * @example
 * ```ts
 * import { setTheme, red, bold, italic } from "@nevware21/chromacon";
 * import { MARKDOWN_THEME, setMarkdownHost } from "@nevware21/chromacon-markdown";
 *
 * // The output is shown without the invisible markers around it
 * setTheme(MARKDOWN_THEME); // or setTheme("markdown")
 * setMarkdownHost("github");
 * red("Error: " + bold("my_file*.ts"));    // Error: **my_file\*.ts**
 * bold("a " + italic("b"));                // **a *b***
 * bold("[WARN]") + " Disk full";           // <b>\[WARN\]</b> Disk full
 * ```
 */
export const MARKDOWN_THEME: Readonly<ITheme> = /*#__PURE__*/ objFreeze(/*#__PURE__*/ createMarkdownTheme());
