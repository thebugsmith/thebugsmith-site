#!/usr/bin/env python3
"""Generate crawler files and canonical URLs from the actual static pages."""
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import html
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
BASE_URL = json.loads((ROOT / 'content/site.json').read_text())['base_url'].rstrip('/')
parts = urlsplit(BASE_URL)
if parts.scheme not in ('https', 'http') or not parts.netloc or parts.path or parts.query or parts.fragment or parts.username:
    raise ValueError('base_url must be an HTTP(S) origin with no path, credentials, query, or fragment.')


def page_date(text):
    """A page's own date: the article timestamp, else the newest date it shows."""
    match = re.search(r'<meta property="article:published_time" content="(\d{4}-\d{2}-\d{2})', text)
    if match:
        return match.group(1)
    dates = re.findall(r'<time datetime="(\d{4}-\d{2}-\d{2})', text)
    return max(dates) if dates else None


ASSET_REF = re.compile(
    r'(?P<attr>\b(?:href|src))="(?P<path>(?!https?:|//|mailto:|#|data:)[^"]+\.(?:css|js|woff2))(?:\?v=[0-9a-f]{8})?"'
)


def versioned_assets(text, directory):
    """Point local CSS, JS and font links at a content hash.

    Cached copies outlive a deploy otherwise: the edge keeps serving the old
    app.js for hours after the files change, so the page and its script drift.
    """

    def swap(match):
        path = match['path']
        target = DIST / path.lstrip('/') if path.startswith('/') else directory / path
        if not target.is_file():
            return match.group(0)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()[:8]
        return f'{match["attr"]}="{path}?v={digest}"'

    return ASSET_REF.sub(swap, text)


def build_metadata():
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    ET.register_namespace('', namespace)
    root = ET.Element(f'{{{namespace}}}urlset')
    pages = sorted(DIST.rglob('index.html'), key=lambda p: (len(p.relative_to(DIST).parts), str(p)))
    for page in pages:
        text = page.read_text()
        if re.search(r'<meta\s+name=[\"\']robots[\"\'][^>]*noindex', text, re.I):
            continue
        directory = page.parent.relative_to(DIST).as_posix()
        path = '/' if directory == '.' else f'/{directory}/'
        url = BASE_URL + path
        node = ET.SubElement(root, f'{{{namespace}}}url')
        ET.SubElement(node, f'{{{namespace}}}loc').text = url
        date = page_date(text)
        if date:
            ET.SubElement(node, f'{{{namespace}}}lastmod').text = date
        text = re.sub(r'\s*<link\s+rel="canonical"[^>]*>', '', text)
        text = re.sub(r'<meta\s+property="og:url"[^>]*>', f'<meta property="og:url" content="{html.escape(url, quote=True)}">', text)
        text = text.replace('</head>', f'  <link rel="canonical" href="{html.escape(url, quote=True)}">\n</head>', 1)
        page.write_text(text)
    for page in DIST.rglob('*.html'):
        text = page.read_text()
        stamped = versioned_assets(text, page.parent)
        if stamped != text:
            page.write_text(stamped)
    ET.indent(root, space='  ')
    ET.ElementTree(root).write(DIST / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
    (DIST / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {BASE_URL}/sitemap.xml\n')
    print(f'Generated robots.txt, sitemap.xml ({len(root)} pages), and canonical metadata.')


if __name__ == '__main__':
    build_metadata()
