#!/usr/bin/env python3
"""Render 1200x630 social cards from a post's cover art with headless Chrome.

The card is the cover panel on the left and the title on the right, drawn with
the site's own CSS and fonts, so a shared link looks like the article. The art
goes in an iframe sized to the panel, so its own responsive rules see a 470px
viewport instead of the card's 1200px. Rendering is cached: a card is rebuilt
only when the note or its cover changes.
"""
from datetime import date as date_type
from pathlib import Path
import html
import shutil
import subprocess

DIST = Path(__file__).resolve().parents[1] / 'dist'
OG_DIR = DIST / 'og'
CHROME_NAMES = ('google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'chrome')
e = html.escape

ART_PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="styles.css">
<link rel="stylesheet" href="blog.css">
<link rel="stylesheet" href="covers.css">
<style>
  html, body {{ margin: 0; height: 100%; overflow: hidden; }}
  body {{ position: relative; }}
</style>
</head>
<body class="cover-{cover}">{markup}</body>
</html>
'''

CARD_PAGE = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="styles.css">
<style>
  html, body {{ margin: 0; padding: 0; background: #181825; }}
  body {{ width: 1200px; height: 630px; overflow: hidden; }}
  .og {{ display: flex; width: 1200px; height: 630px; }}
  .og-art {{ flex: 0 0 470px; width: 470px; height: 630px;
            border-right: 1px solid rgba(205, 214, 244, .12); overflow: hidden; }}
  .og-art iframe {{ display: block; width: 470px; height: 630px; border: 0; }}
  .og-copy {{ flex: 1; display: flex; flex-direction: column; justify-content: center;
              gap: 24px; padding: 62px 58px; }}
  .og-site {{ font: 400 20px Mono, monospace; color: #b4befe; letter-spacing: .02em; }}
  .og-copy h1 {{ margin: 0; font-family: Space, Arial, sans-serif; font-weight: 500;
                 font-size: {size}px; line-height: 1.12; letter-spacing: -.035em; color: #cdd6f4;
                 text-wrap: balance; }}
  .og-meta {{ font: 400 16px Mono, monospace; color: #9399b2; letter-spacing: .08em;
              text-transform: uppercase; }}
</style>
</head>
<body>
<div class="og">
  <div class="og-art"><iframe src="{art_page}" scrolling="no"></iframe></div>
  <div class="og-copy">
    <span class="og-site">thebugsmith.site</span>
    <h1>{title}</h1>
    <span class="og-meta">{category} · {date}</span>
  </div>
</div>
</body>
</html>
'''


def find_chrome():
    for name in CHROME_NAMES:
        found = shutil.which(name)
        if found:
            return found
    return None


def card_path(slug):
    return OG_DIR / f'{slug}.png'


def is_stale(slug, sources):
    target = card_path(slug)
    if not target.is_file():
        return True
    built = target.stat().st_mtime
    return any(source.stat().st_mtime > built for source in sources if source.exists())


def build_card(post, cover_name, cover_markup, cover_files):
    """Write dist/og/<slug>.png and return it, or None when Chrome is unavailable."""
    OG_DIR.mkdir(parents=True, exist_ok=True)
    target = card_path(post['slug'])
    sources = [post['path'], *cover_files]
    if not is_stale(post['slug'], sources):
        return target
    chrome = find_chrome()
    if not chrome:
        return target if target.is_file() else None

    try:
        day = date_type.fromisoformat(post['date']).strftime('%d %b %Y')
    except ValueError:
        day = post['date']
    length = len(post['title'])
    size = 56 if length <= 40 else 50 if length <= 62 else 44 if length <= 80 else 38
    art_page = DIST / f'_og-art-{post["slug"]}.html'
    card_page = DIST / f'_og-card-{post["slug"]}.html'
    art_page.write_text(ART_PAGE.format(cover=cover_name, markup=cover_markup), encoding='utf-8')
    card_page.write_text(
        CARD_PAGE.format(art_page=art_page.name, title=e(post['title']), category=e(post['category']),
                         date=e(day), size=size),
        encoding='utf-8',
    )
    try:
        subprocess.run(
            [chrome, '--headless=new', '--disable-gpu', '--hide-scrollbars',
             '--window-size=1200,630', '--force-device-scale-factor=1',
             '--allow-file-access-from-files', '--virtual-time-budget=4000',
             f'--screenshot={target}', card_page.as_uri()],
            check=True, capture_output=True, timeout=90,
        )
    except (subprocess.SubprocessError, OSError):
        return target if target.is_file() else None
    finally:
        art_page.unlink(missing_ok=True)
        card_page.unlink(missing_ok=True)
    return target if target.is_file() else None


if __name__ == '__main__':
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import build_blog
    for post in build_blog.POSTS:
        cover = build_blog.COVERS[post['cover']]
        folder = build_blog.COVER_DIR / post['cover']
        result = build_card(post, post['cover'], cover['markup'],
                            [folder / 'cover.html', folder / 'cover.css'])
        print(post['slug'], '->', result)
