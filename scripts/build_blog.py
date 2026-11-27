#!/usr/bin/env python3
"""Build the blog from Markdown notes in content/posts. Standard library only.

Each note is a Markdown file with a YAML frontmatter header:

    ---
    title: Big files. Small memory.
    date: 2026-11-26
    category: Data
    subtitle: A calmer way to think about data work on an 8 GB machine.
    excerpt: One or two sentences for the index card.
    tags: [DuckDB, Memory, Data workflows]
    sample: true
    ---

The file name becomes the URL slug (big-files-small-memory.md -> /blog/big-files-small-memory/).
"""
from pathlib import Path
from datetime import date as date_type
import html
import json
import math
import re
import shutil
import struct

import frontmatter
import markdown_lite
import og_image
from build_metadata import BASE_URL, build_metadata

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
POSTS_DIR = ROOT / 'content/posts'
HOME = (DIST / 'index.html').read_text()
ICONS = re.search(r'<svg class="svg-definitions".*?</defs></svg>', HOME, re.S).group()
e = html.escape

SLUG_RE = re.compile('[a-z0-9]+(?:-[a-z0-9]+)*')
IMAGE_SUFFIXES = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg'}
IMAGE_REF_RE = re.compile(r'!\[([^\]]*)\]\(\s*([^)\s]+)')
FIELDS = {'title', 'date', 'category', 'subtitle', 'excerpt', 'tags', 'sample', 'draft', 'slug', 'cover'}
COVER_DIR = ROOT / 'content/covers'
COVER_META_FIELDS = {'category'}
SHARED_COVER_CLASSES = {'mono', 'green', 'muted', 'lavender', 'peach', 'pink', 'teal', 'red', 'yellow', 'cursor'}


def compact(markup):
    """Join the pretty-printed cover markup into the single line the page needs."""
    return re.sub(r'>\s+<', '><', markup).strip()


def image_size(path):
    """Width and height straight from the file header, with no image library."""
    try:
        with open(path, 'rb') as handle:
            head = handle.read(32)
            if head[:8] == b'\x89PNG\r\n\x1a\n':
                return struct.unpack('>II', head[16:24])
            if head[:6] in (b'GIF87a', b'GIF89a'):
                return struct.unpack('<HH', head[6:10])
            if head[:2] == b'\xff\xd8':
                handle.seek(2)
                while True:
                    marker = handle.read(2)
                    length = handle.read(2)
                    if len(marker) < 2 or len(length) < 2 or marker[0] != 0xFF:
                        return None
                    size = struct.unpack('>H', length)[0]
                    if 0xC0 <= marker[1] <= 0xCF and marker[1] not in (0xC4, 0xC8, 0xCC):
                        data = handle.read(5)
                        height, width = struct.unpack('>HH', data[1:5])
                        return width, height
                    handle.seek(size - 2, 1)
    except OSError:
        return None
    return None


def decorate_images(markup, images):
    """Give images from the note's folder their intrinsic size and async decoding."""
    def fix(match):
        tag = match.group(0)
        path = images.get(match.group('src').rsplit('/', 1)[-1])
        if not path or ' width=' in tag:
            return tag
        size = image_size(path)
        addition = f' width="{size[0]}" height="{size[1]}"' if size else ''
        return tag[:-1] + addition + ' decoding="async">'
    return re.sub(r'<img src="(?P<src>[^"]+)"[^>]*>', fix, markup)


def load_covers():
    """Read content/covers/<name>/. A cover can claim a category or be picked by name."""
    if not COVER_DIR.is_dir():
        raise SystemExit(f'Missing {COVER_DIR}; create it and add one folder per cover.')
    covers, by_category, errors, used = {}, {}, [], {}
    for folder in sorted(COVER_DIR.iterdir()):
        if not folder.is_dir() or folder.name.startswith('_'):
            continue
        name = folder.name
        try:
            if not SLUG_RE.fullmatch(name):
                raise ValueError('folder name must be lowercase words separated by hyphens')
            source = folder / 'cover.html'
            if not source.is_file():
                raise ValueError('missing cover.html')
            markup = compact(source.read_text(encoding='utf-8'))
            if not markup:
                raise ValueError('cover.html is empty')
            meta = {}
            meta_file = folder / 'cover.yaml'
            if meta_file.is_file():
                meta = frontmatter.parse_fields(meta_file.read_text(encoding='utf-8'), f'covers/{name}/cover.yaml')
                unknown = set(meta) - COVER_META_FIELDS
                if unknown:
                    raise ValueError(f'cover.yaml: unknown key(s) {", ".join(sorted(unknown))}; allowed: {", ".join(sorted(COVER_META_FIELDS))}')
            category = str(meta.get('category') or '').strip()
            if category:
                if category in by_category:
                    raise ValueError(f'category "{category}" already uses the "{by_category[category]}" cover')
                by_category[category] = name
            for cls in re.findall(r'class="([^"]*)"', markup):
                for token in cls.split():
                    if token in SHARED_COVER_CLASSES:
                        continue
                    if token in used and used[token] != name:
                        raise ValueError(f'cover.html uses class "{token}", which the "{used[token]}" cover already uses; prefix your classes with "{name}-"')
                    used[token] = name
            css_file = folder / 'cover.css'
            covers[name] = {
                'markup': markup,
                'css': css_file.read_text(encoding='utf-8').strip() if css_file.is_file() else '',
                'category': category,
            }
        except (ValueError, frontmatter.FrontmatterError) as error:
            errors.append(f'{name}: {error}')
    if errors:
        raise SystemExit('Could not load the post covers:\n  ' + '\n  '.join(errors))
    if not covers:
        raise SystemExit(f'No covers found in {COVER_DIR}.')
    return covers, by_category


COVERS, COVER_BY_CATEGORY = load_covers()


def icon(name):
    return f'<svg aria-hidden="true"><use href="#i-{name}"/></svg>'


def plain(text):
    """Markdown text without the markup, for meta tags and word counts."""
    return markdown_lite.plain_text(text)


def minutes(post):
    return max(1, math.ceil(len(post['words'].split()) / 200))


def meta(post):
    day = date_type.fromisoformat(post['date']).strftime('%d %b %Y')
    return f'<span class="category-label cat-{post["category"].lower()}">{e(post["category"])}</span><span class="meta-separator">/</span><time datetime="{post["date"]}">{day}</time><span class="meta-separator">/</span><span>{minutes(post)} min read</span>'


def cover(post):
    art = COVERS[post['cover']]
    return f'<div class="note-cover cover-{post["cover"]}" aria-hidden="true"><span class="cover-file">~/{e(post["slug"])}.md</span>{art["markup"]}<span class="cover-caption">{e(post["category"].upper())} / FIELD NOTES</span></div>'


def card(post, prefix, featured=False):
    label = '<span class="sample-label">SAMPLE POST</span>' if post.get('sample') else ''
    search = ' '.join([post['title'], post['excerpt'], *post['tags']]).lower()
    return f'''<a href="{prefix}blog/{post['slug']}/" class="note-card{' featured-note' if featured else ''}" data-category="{e(post['category'])}" data-search="{e(search,quote=True)}">{cover(post)}<div class="note-card-copy"><div class="note-topline">{'<span class="featured-label">FEATURED NOTE</span>' if featured else ''}{label}</div><div class="note-meta mono">{meta(post)}</div><h2>{e(post['title'])}</h2><p>{e(post['excerpt'])}</p><div class="note-card-bottom"><div class="tags">{''.join(f'<span>{e(t)}</span>' for t in post['tags'][:2])}</div><span class="read-note">Read note {icon('plus')}</span></div></div></a>'''


def json_ld(payload):
    data = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    return f'<script type="application/ld+json">{data}</script>'


def breadcrumbs(*crumbs):
    items = []
    for position, (name, path) in enumerate(crumbs, start=1):
        item = {'@type': 'ListItem', 'position': position, 'name': name}
        if path:
            item['item'] = BASE_URL + path
        items.append(item)
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': items}


def shell(title, description, prefix, body, post=None, head_extra=''):
    nav = ''.join(f'<a href="{prefix}#{key}"><span class="nav-tilde">~/</span>{key}</a>' for key in ['home','work','stack','about'])
    nav += f'<a class="active" aria-current="page" href="{prefix}blog/"><span class="nav-tilde">~/</span>blog</a>'
    footer = re.search(r'<footer class="footer">.*?</footer>',HOME,re.S).group().replace('href="#home"',f'href="{prefix}#home"')
    data = {'home':prefix,'blog':prefix+'blog/','posts':[{'title':p['title'],'category':p['category'],'keywords':' '.join(p['tags']),'url':f'{prefix}blog/{p["slug"]}/'} for p in POSTS]}
    data_json = json.dumps(data,ensure_ascii=False).replace('<','\\u003c')
    url = BASE_URL + (f'/blog/{post["slug"]}/' if post else '/blog/')
    return f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#181825"><title>{e(title)}</title><meta name="description" content="{e(description,quote=True)}"><meta property="og:title" content="{e(title,quote=True)}"><meta property="og:description" content="{e(description,quote=True)}"><meta property="og:type" content="{'article' if post else 'website'}"><meta property="og:url" content="{url}"><link rel="icon" href="{prefix}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="{prefix}styles.css"><link rel="stylesheet" href="{prefix}blog.css"><link rel="stylesheet" href="{prefix}art.css"><link rel="stylesheet" href="{prefix}covers.css"><script src="{prefix}blog.js" defer></script>{head_extra}</head>
<body class="blog-page {'article-page' if post else 'blog-index-page'}"><a class="skip-link" href="#main">Skip to content</a>{ICONS}<header class="waybar"><a class="identity" href="{prefix}#home" aria-label="thebugsmith, home"><span class="logo">a<span>_</span></span><span>cookie<span class="muted">@arch</span></span></a><nav class="workspace-nav" aria-label="Portfolio sections">{nav}</nav><div class="bar-right"><span class="timezone">IST <time id="clock">--:--</time></span><button class="search-trigger icon-button" aria-label="Search notes" title="Search notes (Ctrl+K)">{icon('search')}<kbd>Ctrl K</kbd></button></div></header>
{'<div class="reading-track"><div id="reading-progress" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div></div>' if post else ''}<main id="main" class="blog-main">{body}</main>{footer}<div class="statusbar mono"><span>{icon('branch')} main <span class="status-separator">/</span> blog</span><span>{'reading <span id="reading-percent">0%</span>' if post else 'notes from the workbench'}</span><span class="status-right"><button class="search-trigger">search notes <kbd>Ctrl K</kbd></button></span></div>
<dialog class="command-dialog" id="blog-search-dialog" aria-label="Search notes"><div class="command-input-row">{icon('search')}<label class="sr-only" for="blog-command-input">Search notes and pages</label><input id="blog-command-input" placeholder="Find a note or page…" autocomplete="off" role="combobox" aria-controls="blog-command-results" aria-expanded="true" aria-autocomplete="list"><button class="micro-button" id="close-blog-search" aria-label="Close search">esc</button></div><div class="command-results" id="blog-command-results" role="listbox" aria-label="Search results"></div><div class="command-hint mono">↑ ↓ to navigate <span>↵ to open</span></div></dialog><div class="toast" id="toast" role="status" aria-live="polite"></div><script type="application/json" id="blog-data">{data_json}</script></body></html>'''


def build_index():
    categories = list(dict.fromkeys(p['category'] for p in POSTS))
    filters = '<button class="note-filter active" data-filter="all" aria-pressed="true">All notes</button>' + ''.join(f'<button class="note-filter" data-filter="{e(c)}" aria-pressed="false">{e(c)}</button>' for c in categories)
    count = len(POSTS)
    sample_count = sum(bool(p.get('sample')) for p in POSTS)
    notice = f'<div class="sample-notice"><span>SAMPLE CONTENT</span><p>{sample_count} demo posts to preview this corner of the workspace.</p></div>' if sample_count else ''
    body = f'''<section class="blog-hero"><div class="blog-breadcrumb mono"><a href="../">~/home</a><span>/</span>blog</div><p class="eyebrow"><span class="prompt-symbol">❯</span> cat field-notes.md</p><div class="blog-intro"><h1>A few notes from<br><span class="green">below the surface.</span></h1><div class="blog-intro-side"><p>Systems, software, and the small<br>details worth understanding.</p><span class="mono">An open notebook.<br>A work in progress.</span></div></div>{notice}</section><section class="notes-section" aria-label="Blog posts"><div class="notes-toolbar"><div class="note-filters" role="group" aria-label="Filter notes by topic">{filters}</div><label class="notes-search">{icon('search')}<span class="sr-only">Search blog posts</span><input id="notes-query" type="search" placeholder="Search notes…" autocomplete="off"></label></div><div class="notes-summary mono"><span id="notes-count" role="status" aria-live="polite">{count} notes</span><span>newest first</span></div><div class="notes-grid" id="notes-grid">{''.join(card(p,'../',i==0) for i,p in enumerate(POSTS))}</div><div class="notes-empty" id="notes-empty" hidden><span class="green mono">0 matches</span><h2>A quiet corner.</h2><p>Try a different topic or search term.</p><button class="button secondary" id="reset-notes">Clear filters</button></div></section><section class="blog-end"><span class="mono green">EOF</span><p>That’s the notebook for now.<br><span class="muted">There’s always something else to take apart.</span></p><a class="button secondary" href="../#work">{icon('grid')} Back to the workbench</a></section>'''
    path = DIST/'blog/index.html';path.parent.mkdir(parents=True,exist_ok=True)
    description = 'Notes from the workbench on systems, hosting, and the small mechanics behind the projects.'
    extra = json_ld(breadcrumbs(('Home', '/'), ('Field notes', None))) + json_ld({
        '@context': 'https://schema.org', '@type': 'Blog', 'name': 'Field notes',
        'description': description, 'url': BASE_URL + '/blog/', 'inLanguage': 'en',
        'author': {'@type': 'Person', 'name': 'thebugsmith', 'url': BASE_URL + '/'},
        'blogPost': [{'@type': 'BlogPosting', 'headline': p['title'],
                      'url': f'{BASE_URL}/blog/{p["slug"]}/', 'datePublished': p['date'],
                      'articleSection': p['category']} for p in POSTS],
    })
    path.write_text(shell('Field notes', description, '../', body, head_extra=extra))


def render_section(section):
    heading = f'<h2>{section["title_html"]}</h2>' if section['title'] else ''
    anchor = f' id="{e(section["id"])}"' if section['id'] else ''
    return f'<section class="article-section"{anchor}>{heading}{section["html"]}</section>'


def build_article(post):
    links = [f'<a href="#{e(s["id"])}">{e(s["title"])}</a>' for s in post['sections'] if s['id']]
    toc = f'<p class="mono">IN THIS NOTE</p><nav class="article-toc" aria-label="Table of contents">{"".join(links)}</nav>' if links else ''
    sample = '<div class="article-sample mono"><span class="sample-label">SAMPLE POST</span> Demo content for previewing this blog.</div>' if post.get('sample') else ''
    index = POSTS.index(post); related = (POSTS[index+1:]+POSTS[:index])[:2]
    body = f'''<header class="article-header"><div class="blog-breadcrumb mono"><a href="../">~/blog</a><span>/</span><span>{e(post['category'].lower())}</span></div>{sample}<h1>{e(post['title'])}</h1><p class="article-deck">{e(post['subtitle'])}</p><div class="article-byline"><span class="author-avatar">a_</span><div><strong>thebugsmith</strong><div class="note-meta mono">{meta(post)}</div></div><button class="text-button" id="copy-article-link">{icon('copy')} Copy link</button></div></header><div class="article-layout"><article class="article-body" id="article-body">{cover(post)}{''.join(render_section(s) for s in post['sections'])}<div class="article-finish"><span class="green mono">// end of note</span><div class="tags">{''.join(f'<span>{e(t)}</span>' for t in post['tags'])}</div></div></article><aside class="article-sidebar"><div class="toc-box">{toc}<div class="sidebar-caption">{icon('terminal')}<p>From the workbench<br><span>of cookie@arch.</span></p></div><a class="all-notes" href="../">All field notes</a></div></aside></div><section class="related-notes"><div class="section-heading"><div><p class="eyebrow"><span class="prompt-symbol">❯</span> keep exploring</p><h2>A little more rabbit hole.</h2></div><a class="text-button" href="../">All notes</a></div><div class="notes-grid">{''.join(card(p,'../../') for p in related)}</div></section>'''
    directory = DIST/'blog'/post['slug'];directory.mkdir(parents=True,exist_ok=True)
    url = f'{BASE_URL}/blog/{post["slug"]}/'
    extra = (f'<meta property="article:published_time" content="{post["date"]}">'
             f'<meta property="article:author" content="thebugsmith">'
             f'<meta property="article:section" content="{e(post["category"], quote=True)}">')
    extra += ''.join(f'<meta property="article:tag" content="{e(tag, quote=True)}">' for tag in post['tags'])
    for name, source in post['images'].items():
        shutil.copy2(source, directory / name)
    card = og_image.build_card(post, post['cover'], COVERS[post['cover']]['markup'],
                               [COVER_DIR / post['cover'] / 'cover.html',
                                COVER_DIR / post['cover'] / 'cover.css'])
    og_url = f'{BASE_URL}/og/{card.name}' if card else None
    if og_url:
        extra += (f'<meta property="og:image" content="{og_url}">'
                  '<meta property="og:image:width" content="1200">'
                  '<meta property="og:image:height" content="630">'
                  f'<meta property="og:image:alt" content="{e(post["title"], quote=True)}">'
                  '<meta name="twitter:card" content="summary_large_image">')
    extra += json_ld({
        '@context': 'https://schema.org', '@type': 'BlogPosting',
        'headline': post['title'], 'description': post['excerpt'],
        'datePublished': post['date'], 'dateModified': post['date'],
        'articleSection': post['category'], 'keywords': ', '.join(post['tags']),
        'url': url, 'mainEntityOfPage': {'@type': 'WebPage', '@id': url},
        'author': {'@type': 'Person', 'name': 'thebugsmith', 'url': BASE_URL + '/'},
        'publisher': {'@type': 'Person', 'name': 'thebugsmith', 'url': BASE_URL + '/'},
        'isPartOf': {'@type': 'Blog', 'name': 'Field notes', 'url': BASE_URL + '/blog/'},
        'inLanguage': 'en',
        **({'image': og_url} if og_url else {}),
    })
    extra += json_ld(breadcrumbs(('Home', '/'), ('Field notes', '/blog/'), (post['title'], None)))
    (directory/'index.html').write_text(shell(post['title'],post['excerpt'],'../../',body,post,head_extra=extra))


def home_teaser():
    current = (DIST / 'index.html').read_text()
    teaser = '<section class="home-notes" aria-labelledby="home-notes-title"><div class="section-heading"><div><p class="eyebrow"><span class="prompt-symbol">❯</span> ls ~/blog</p><h2 id="home-notes-title">From the workbench.<br><span class="muted">A few things worth writing down.</span></h2></div><a class="button secondary" href="blog/">'+icon('code')+' Explore the blog</a></div><div class="home-note-list">'
    for p in POSTS[:3]:
        sample = ' / sample' if p.get('sample') else ''
        teaser += f'<a href="blog/{p["slug"]}/" class="home-note"><span class="category-label cat-{p["category"].lower()}">{e(p["category"])}</span><h3>{e(p["title"])}</h3><span class="mono small">{minutes(p)} min read{sample}</span>{icon("plus")}</a>'
    teaser += '</div></section>'
    updated = re.sub(r'<!-- BLOG_TEASER_START -->.*?<!-- BLOG_TEASER_END -->', lambda _: '<!-- BLOG_TEASER_START -->'+teaser+'<!-- BLOG_TEASER_END -->', current, flags=re.S)
    if updated == current and '<!-- BLOG_TEASER_START -->' not in current:
        raise SystemExit('dist/index.html is missing the BLOG_TEASER markers')
    (DIST/'index.html').write_text(updated)


def prune_articles():
    """Delete generated article folders and cards whose note no longer exists."""
    keep = {post['slug'] for post in POSTS}
    removed = []
    for folder in sorted((DIST / 'blog').iterdir()):
        if folder.is_dir() and folder.name not in keep and (folder / 'index.html').is_file():
            shutil.rmtree(folder)
            removed.append(folder.name)
    if og_image.OG_DIR.is_dir():
        for image in sorted(og_image.OG_DIR.glob('*.png')):
            if image.stem not in keep:
                image.unlink()
                removed.append(image.name)
    return removed


def cover_stylesheet(covers):
    parts = ['/* Generated by scripts/build_blog.py from content/covers. Do not edit here. */']
    for name, art in covers.items():
        if art['css']:
            parts.append(f'\n/* {name} */\n{art["css"]}')
    return '\n'.join(parts).rstrip('\n') + '\n'


def build():
    (DIST / 'covers.css').write_text(cover_stylesheet(COVERS))
    build_index()
    for post in POSTS:
        build_article(post)
    removed = prune_articles()
    home_teaser()
    build_metadata()
    drafts = f' ({SKIPPED} skipped as drafts)' if SKIPPED else ''
    stale = f' Removed {len(removed)} stale article(s): {", ".join(removed)}.' if removed else ''
    print(f'Built blog index, {len(POSTS)} articles, and homepage teaser{drafts}.{stale}')


def load_note(path):
    data, body = frontmatter.parse(path.read_text(encoding='utf-8'), path.name)
    unknown = set(data) - FIELDS
    if unknown:
        raise ValueError(f'{path.name}: unknown frontmatter key(s) {", ".join(sorted(unknown))}; allowed: {", ".join(sorted(FIELDS))}')

    slug = str(data.get('slug') or path.stem).strip().lower()
    if not SLUG_RE.fullmatch(slug):
        raise ValueError(f'{path.name}: slug "{slug}" must be lowercase words separated by hyphens')
    title = str(data.get('title') or '').strip()
    if not title:
        raise ValueError(f'{path.name}: frontmatter needs a "title"')
    raw_date = data.get('date')
    if raw_date in (None, ''):
        raise ValueError(f'{path.name}: frontmatter needs a "date" (YYYY-MM-DD)')
    try:
        day = date_type.fromisoformat(str(raw_date)).isoformat()
    except ValueError:
        raise ValueError(f'{path.name}: date "{raw_date}" is not YYYY-MM-DD')

    tags = data.get('tags') or []
    if isinstance(tags, str):
        tags = [tags]
    tags = [str(tag).strip() for tag in tags if str(tag).strip()]

    category = str(data.get('category') or 'Notes').strip()
    cover_name = str(data.get('cover') or '').strip()
    if cover_name:
        if cover_name not in COVERS:
            raise ValueError(f'{path.name}: unknown cover "{cover_name}"; available: {", ".join(sorted(COVERS))}')
    else:
        cover_name = COVER_BY_CATEGORY.get(category)
        if not cover_name:
            raise ValueError(f'{path.name}: no cover for category "{category}"; add one under content/covers or set "cover:"')

    folder = POSTS_DIR / slug
    images = {}
    if folder.is_dir():
        images = {item.name: item for item in sorted(folder.iterdir())
                  if item.is_file() and item.suffix.lower() in IMAGE_SUFFIXES}
    first_image = None
    for alt, src in IMAGE_REF_RE.findall(body):
        if re.match(r'^(?:[a-z]+:|/)', src):
            continue
        if src not in images:
            available = ', '.join(sorted(images)) or 'none'
            raise ValueError(f'{path.name}: image "{src}" is not in content/posts/{slug}/; available: {available}')
        if first_image is None:
            first_image = (src, alt)

    sections = markdown_lite.render_sections(body)
    if not any(section['html'] for section in sections):
        raise ValueError(f'{path.name}: the note body is empty')
    sections = [dict(section, html=decorate_images(section['html'], images)) for section in sections]

    excerpt = str(data.get('excerpt') or '').strip()
    if not excerpt:
        first = next((plain(section['html']) for section in sections if section['html']), '')
        excerpt = (first[:157].rstrip() + '…') if len(first) > 158 else first
    subtitle = str(data.get('subtitle') or '').strip() or excerpt

    return {
        'slug': slug,
        'title': title,
        'date': day,
        'category': category,
        'cover': cover_name,
        'subtitle': subtitle,
        'excerpt': excerpt,
        'tags': tags[:5],
        'sample': bool(data.get('sample')),
        'draft': bool(data.get('draft')),
        'sections': sections,
        'images': images,
        'image': first_image,
        'path': path,
        'words': plain(body),
    }


def load_posts():
    if not POSTS_DIR.is_dir():
        raise SystemExit(f'Missing {POSTS_DIR}; create it and add Markdown notes.')
    posts, errors, skipped = [], [], []
    for path in sorted(POSTS_DIR.glob('*.md')):
        if path.name.startswith('_'):
            continue
        try:
            post = load_note(path)
        except (ValueError, frontmatter.FrontmatterError, markdown_lite.MarkdownError) as error:
            errors.append(str(error))
            continue
        if post['draft']:
            skipped.append(path.name)
            continue
        posts.append(post)
    if errors:
        raise SystemExit('Could not build the blog:\n  ' + '\n  '.join(errors))
    if not posts:
        raise SystemExit(f'No published notes found in {POSTS_DIR}.')
    slugs = [p['slug'] for p in posts]
    duplicates = {slug for slug in slugs if slugs.count(slug) > 1}
    if duplicates:
        raise SystemExit(f'Duplicate slug(s): {", ".join(sorted(duplicates))}')
    posts.sort(key=lambda p: (p['date'], p['slug']), reverse=True)
    return posts, skipped


POSTS, SKIPPED = load_posts()


if __name__ == '__main__':
    build()
