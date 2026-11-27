#!/usr/bin/env python3
"""A small Markdown renderer for field notes. Standard library only.

Supported syntax (everything else is treated as plain text):

    ## Section                 article section + table of contents entry
    ### Subsection             h3 inside the current section
    #### Minor heading         h4 inside the current section

    **bold**  *italic*  ~~strike~~  `inline code`
    [link](https://example.com)  ![alt](/path.jpg)
    <https://autolink.example>

    ```python                 fenced code block, language is shown in the header
    code
    ```

    - bullet list             (one level of nesting with 2+ extra spaces)
    1. numbered list

    | Column | Column |          pipe table
    | --- | --- |

    > A quote renders as the large green pull quote.

    > [!NOTE] A useful constraint
    > Renders as the bordered callout box.
    Kinds: NOTE, TIP, IMPORTANT, WARNING, CAUTION.

    ---                       horizontal rule
"""
from __future__ import annotations

import html
import re

PLACEHOLDER = '\ue000'


class MarkdownError(ValueError):
    """Raised when a note uses syntax this renderer does not support."""


FENCE_RE = re.compile(r'^\s*(```|~~~)\s*([\w+#.-]*)\s*$')
HEADING_RE = re.compile(r'^(#{1,6})\s+(.*?)\s*#*\s*$')
ITEM_RE = re.compile(r'^(\s*)([-*+]|\d+[.)])\s+(.*)$')
HR_RE = re.compile(r'^\s*([-*_])(?:\s*\1){2,}\s*$')
TABLE_SEP_RE = re.compile(r'^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$')
CALLOUT_RE = re.compile(r'^\[!(\w+)\]\s*(.*)$')
BLOCK_IMAGE_RE = re.compile(r'^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"([^"]*)")?\s*\)$')

CALLOUT_KINDS = {
    'NOTE': ('Note', 'spark'),
    'TIP': ('Tip', 'spark'),
    'IMPORTANT': ('Important', 'spark'),
    'WARNING': ('Warning', 'shield'),
    'CAUTION': ('Caution', 'shield'),
}


def escape(text: str) -> str:
    """Escape text for an HTML text node. Entities typed by the author survive."""
    return html.escape(html.unescape(text), quote=False)


def attr(value: str) -> str:
    return html.escape(value, quote=True)


def slugify(text: str) -> str:
    text = re.sub(r'`([^`]*)`', r'\1', text)
    text = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = text.replace('*', '').replace('_', '').replace('~~', '')
    text = re.sub(r'[^\w\s-]', '', text, flags=re.UNICODE).strip().lower()
    return re.sub(r'[\s_-]+', '-', text) or 'section'


def _safe_url(url: str, kind: str) -> str:
    url = url.strip()
    if re.match(r'^(https?:|mailto:|/|#|\.\.?/|[\w.-]+\.(?:html?|jpe?g|png|gif|svg|webp|avif))', url, re.I):
        if re.match(r'^\s*(javascript|data|vbscript):', url, re.I):
            return '#'
        return url
    if kind == 'image' and re.match(r'^data:image/', url, re.I):
        return url
    return '#'


def inline(text: str) -> str:
    """Render inline Markdown (emphasis, code, links, images) to HTML."""
    stash: list[str] = []

    def hold(markup: str) -> str:
        stash.append(markup)
        return f'{PLACEHOLDER}{len(stash) - 1}{PLACEHOLDER}'

    # 1. Backslash escapes: keep the following character literal.
    text = re.sub(r'\\([\\`*_{}\[\]()#+\-.!>~|])', lambda m: hold(escape(m.group(1))), text)

    # 2. Code spans (single and double backticks).
    text = re.sub(r'``(.+?)``', lambda m: hold(f'<code>{escape(m.group(1))}</code>'), text, flags=re.S)
    text = re.sub(r'`([^`]+)`', lambda m: hold(f'<code>{escape(m.group(1))}</code>'), text)

    # 3. Images, then links (labels may themselves contain inline markup).
    def image(m: re.Match) -> str:
        alt, src, title = m.group(1), _safe_url(m.group(2), 'image'), m.group(3)
        title_attr = f' title="{attr(title)}"' if title else ''
        return hold(f'<img src="{attr(src)}" alt="{attr(alt)}" loading="lazy"{title_attr}>')

    def link(m: re.Match) -> str:
        label, href, title = m.group(1), _safe_url(m.group(2), 'link'), m.group(3)
        title_attr = f' title="{attr(title)}"' if title else ''
        return hold(f'<a href="{attr(href)}"{title_attr}>{inline(label)}</a>')

    text = re.sub(r'!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"([^"]*)")?\s*\)', image, text)
    text = re.sub(r'\[([^\]]+)\]\(\s*([^)\s]+)(?:\s+"([^"]*)")?\s*\)', link, text)

    # 4. Autolinks before escaping so the angle brackets survive.
    text = re.sub(
        r'<(https?://[^>\s]+|mailto:[^>\s]+)>',
        lambda m: hold(f'<a href="{attr(m.group(1))}">{escape(m.group(1))}</a>'),
        text,
    )

    # 5. Escape whatever is left, then apply emphasis.
    text = escape(text)
    text = re.sub(r'\*\*(?=\S)(.+?)(?<=\S)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)', r'<strong>\1</strong>', text)
    text = re.sub(r'(?<![*\w])\*(?=\S)(.+?)(?<=\S)\*(?![*\w])', r'<em>\1</em>', text)
    text = re.sub(r'(?<![A-Za-z0-9_])_(?=\S)(.+?)(?<=\S)_(?![A-Za-z0-9_])', r'<em>\1</em>', text)
    text = re.sub(r'~~(?=\S)(.+?)(?<=\S)~~', r'<del>\1</del>', text)

    # 6. Restore the protected spans.
    while PLACEHOLDER in text:
        text = re.sub(
            f'{PLACEHOLDER}(\\d+){PLACEHOLDER}',
            lambda m: stash[int(m.group(1))],
            text,
        )
    return text


def _split_row(line: str) -> list[str]:
    line = line.strip()
    if line.startswith('|'):
        line = line[1:]
    if line.endswith('|') and not line.endswith('\\|'):
        line = line[:-1]
    cells = re.split(r'(?<!\\)\|', line)
    return [cell.strip().replace('\\|', '|') for cell in cells]


def _is_block_start(lines: list[str], i: int) -> bool:
    line = lines[i]
    if not line.strip() or FENCE_RE.match(line) or HEADING_RE.match(line):
        return True
    if ITEM_RE.match(line) or HR_RE.match(line) or line.lstrip().startswith('>'):
        return True
    return '|' in line and i + 1 < len(lines) and TABLE_SEP_RE.match(lines[i + 1].strip()) is not None


def _paragraph(raw_lines: list[str]) -> str:
    parts: list[str] = []
    for raw in raw_lines:
        hard = raw.endswith('  ') or raw.rstrip().endswith('\\')
        text = raw.strip()
        if text.endswith('\\'):
            text = text[:-1].rstrip()
        parts.append(inline(text))
        parts.append('<br>' if hard else ' ')
    return f'<p>{"".join(parts).strip()}</p>'


def _code_block(language: str, body: list[str], counter: list[int]) -> str:
    counter[0] += 1
    code_id = f'code-{counter[0]}'
    label = (language or 'text').upper()
    return (
        '<div class="code-block"><div class="code-header mono">'
        f'<span>{escape(label)}</span>'
        f'<button class="copy-code" data-code="{code_id}">'
        '<svg aria-hidden="true"><use href="#i-copy"/></svg> Copy code</button></div>'
        f'<pre tabindex="0" aria-label="{attr(label)} code example"><code id="{code_id}">'
        f'{escape(chr(10).join(body))}</code></pre></div>'
    )


def _callout(kind: str, title: str, body_lines: list[str], counter: list[int]) -> str:
    default_title, icon = CALLOUT_KINDS[kind]
    title = title.strip() or default_title
    body = render_blocks(body_lines, counter).strip()
    modifier = ' article-callout--warning' if kind in ('WARNING', 'CAUTION') else ''
    return (
        f'<aside class="article-callout{modifier}">'
        f'<svg aria-hidden="true"><use href="#i-{icon}"/></svg>'
        f'<div><strong>{inline(title)}</strong>{body}</div></aside>'
    )


def _blockquote(body_lines: list[str], counter: list[int]) -> str:
    first = body_lines[0].strip() if body_lines else ''
    match = CALLOUT_RE.match(first)
    if match and match.group(1).upper() in CALLOUT_KINDS:
        return _callout(match.group(1).upper(), match.group(2), body_lines[1:], counter)
    inner = render_blocks(body_lines, counter)
    return f'<blockquote>{inner}</blockquote>'


def _table(header: list[str], rows: list[list[str]], align: list[str]) -> str:
    width = len(header)

    def cell(tag: str, value: str, index: int, scope: str = '') -> str:
        style = f' style="text-align:{align[index]}"' if index < len(align) and align[index] else ''
        scope_attr = f' scope="{scope}"' if scope else ''
        return f'<{tag}{scope_attr}{style}>{inline(value)}</{tag}>'

    head = '<tr>' + ''.join(cell('th', value, i, 'col') for i, value in enumerate(header)) + '</tr>'
    body = ''
    for row in rows:
        padded = list(row) + [''] * (width - len(row))
        body += '<tr>' + ''.join(cell('td', value, i) for i, value in enumerate(padded[:width])) + '</tr>'
    return (
        '<div class="article-table" tabindex="0" role="region" aria-label="Comparison table">'
        f'<table><thead>{head}</thead><tbody>{body}</tbody></table></div>'
    )


def _alignments(separator: str) -> list[str]:
    align = []
    for cell in _split_row(separator):
        left, right = cell.startswith(':'), cell.endswith(':')
        align.append('center' if left and right else 'right' if right else 'left' if left else '')
    return align


def _list(lines: list[str], i: int, indent: int, counter: list[int]) -> tuple[str, int]:
    first = ITEM_RE.match(lines[i])
    ordered = first.group(2)[0].isdigit()
    start = int(re.match(r'\d+', first.group(2)).group()) if ordered else 1
    tag = 'ol' if ordered else 'ul'
    start_attr = f' start="{start}"' if ordered and start != 1 else ''
    items: list[str] = []
    while i < len(lines):
        match = ITEM_RE.match(lines[i])
        if not match or len(match.group(1)) != indent:
            break
        nested: list[str] = []
        content = match.group(3).strip()
        i += 1
        while i < len(lines):
            child = ITEM_RE.match(lines[i])
            if child and len(child.group(1)) > indent:
                markup, i = _list(lines, i, len(child.group(1)), counter)
                nested.append(markup)
                continue
            break
        items.append(f'<li>{inline(content)}{"".join(nested)}</li>')
    return f'<{tag}{start_attr}>{"".join(items)}</{tag}>', i


def plain_text(text: str) -> str:
    """Strip Markdown and HTML markup, for meta text and word counts."""
    text = re.sub(r'```.*?```', ' ', text, flags=re.S)
    text = re.sub(r'<[^>]+>', ' ', text)
    text = html.unescape(text)
    text = re.sub(r'!\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = re.sub(r'[`*_~#>|-]', ' ', text)
    return re.sub(r'\s+', ' ', text).strip()


def render_fragment(markdown_text: str) -> str:
    """Render a short Markdown block (a dialog body) without section splitting.

    Headings are shifted down one level so "##" becomes an h3 under the page's
    own h2 heading.
    """
    lines = markdown_text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
    shifted: list[str] = []
    in_fence = False
    fence_marker = ''
    for line in lines:
        fence = FENCE_RE.match(line)
        if fence:
            if not in_fence:
                in_fence, fence_marker = True, fence.group(1)
            elif fence.group(1) == fence_marker:
                in_fence = False
            shifted.append(line)
            continue
        heading = None if in_fence else re.match(r'^(#{1,4})\s+(.*)$', line)
        if heading:
            level = len(heading.group(1)) + 1
            if level < 3:
                raise MarkdownError('use "##" for headings in a short body; "#" is reserved for the page title')
            line = f'{"#" * level} {heading.group(2)}'
        shifted.append(line)
    return render_blocks(shifted, [0])


def render_blocks(lines: list[str], counter: list[int]) -> str:
    """Render a list of Markdown lines (no ## section headings) to HTML."""
    out: list[str] = []
    i, total = 0, len(lines)
    while i < total:
        line = lines[i]
        if not line.strip():
            i += 1
            continue

        fence = FENCE_RE.match(line)
        if fence:
            marker, language = fence.group(1), fence.group(2)
            i += 1
            body: list[str] = []
            while i < total and not re.match(rf'^\s*{re.escape(marker)}\s*$', lines[i]):
                body.append(lines[i])
                i += 1
            if i >= total:
                raise MarkdownError(f'unclosed code fence opened with "{marker}"')
            i += 1
            out.append(_code_block(language, body, counter))
            continue

        heading = HEADING_RE.match(line)
        if heading:
            level = len(heading.group(1))
            out.append(f'<h{level}>{inline(heading.group(2))}</h{level}>')
            i += 1
            continue

        if line.lstrip().startswith('>'):
            body = []
            while i < total and lines[i].lstrip().startswith('>'):
                body.append(re.sub(r'^\s*>\s?', '', lines[i]))
                i += 1
            out.append(_blockquote(body, counter))
            continue

        if ITEM_RE.match(line):
            markup, i = _list(lines, i, len(ITEM_RE.match(line).group(1)), counter)
            out.append(markup)
            continue

        if HR_RE.match(line):
            out.append('<hr>')
            i += 1
            continue

        if '|' in line and i + 1 < total and TABLE_SEP_RE.match(lines[i + 1].strip()):
            header = _split_row(line)
            align = _alignments(lines[i + 1])
            i += 2
            rows = []
            while i < total and lines[i].strip() and '|' in lines[i]:
                rows.append(_split_row(lines[i]))
                i += 1
            out.append(_table(header, rows, align))
            continue

        image = BLOCK_IMAGE_RE.match(line.strip())
        if image:
            alt, src, title = image.group(1), _safe_url(image.group(2), 'image'), image.group(3)
            caption_text = title or alt
            caption = f'<figcaption>{inline(caption_text)}</figcaption>' if caption_text else ''
            out.append(
                f'<figure class="article-figure"><a class="article-figure-link" href="{attr(src)}">'
                f'<img src="{attr(src)}" alt="{attr(alt)}" loading="lazy"></a>{caption}</figure>'
            )
            i += 1
            continue

        block = [line]
        i += 1
        while i < total and not _is_block_start(lines, i):
            block.append(lines[i])
            i += 1
        out.append(_paragraph(block))
    return ''.join(out)


def render_sections(markdown_text: str) -> list[dict]:
    """Split a note into `##` sections and render each one.

    Returns a list of {"id", "title", "title_html", "html"} dicts in document
    order. Text before the first `##` heading becomes a section with no title.
    """
    lines = markdown_text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
    counter = [0]
    groups: list[dict] = [{'title': None, 'lines': []}]
    in_fence = False
    fence_marker = ''
    for line in lines:
        fence = FENCE_RE.match(line)
        if fence:
            if not in_fence:
                in_fence, fence_marker = True, fence.group(1)
            elif fence.group(1) == fence_marker:
                in_fence = False
            groups[-1]['lines'].append(line)
            continue
        heading = None if in_fence else re.match(r'^(#{1,2})\s+(.*?)\s*#*\s*$', line)
        if heading and len(heading.group(1)) == 2:
            groups.append({'title': heading.group(2), 'lines': []})
            continue
        if heading and len(heading.group(1)) == 1:
            raise MarkdownError(
                'found a "#" heading in the note body; the page title comes from frontmatter, '
                'use "##" for sections'
            )
        groups[-1]['lines'].append(line)

    sections: list[dict] = []
    seen: set[str] = set()
    for group in groups:
        content = '\n'.join(group['lines']).strip()
        if group['title'] is None and not content:
            continue
        title = group['title']
        if title is None:
            sections.append({'id': None, 'title': None, 'title_html': None, 'html': render_blocks(group['lines'], counter)})
            continue
        explicit = None
        anchor = re.search(r'\s*\{#([A-Za-z0-9_-]+)\}\s*$', title)
        if anchor:
            explicit, title = anchor.group(1), title[:anchor.start()].strip()
        base = explicit or slugify(title)
        slug, suffix = base, 2
        while slug in seen:
            slug, suffix = f'{base}-{suffix}', suffix + 1
        seen.add(slug)
        sections.append({
            'id': slug,
            'title': re.sub(r'[`*_~]', '', title),
            'title_html': inline(title),
            'html': render_blocks(group['lines'], counter),
        })
    return sections
