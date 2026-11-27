# Thebugsmith portfolio site

A buildless, responsive portfolio inspired by a Hyprland desktop, Catppuccin Mocha.

Hosted at: [https://thebugsmith.site/](https://thebugsmith.site)

## Writing a note

Blog posts live in `content/posts/` as Markdown files with a YAML frontmatter header.
The build script turns each file into `/blog/<file-name>/index.html`, the blog index,
and the homepage teaser. No dependencies, just Python 3.

```markdown
---
title: Big files. Small memory.
date: 2026-11-26
category: Data
subtitle: A calmer way to think about data work on an 8 GB machine.
excerpt: One or two sentences for the index card.
tags: [DuckDB, Memory, Data workflows]
---

## Start with the question

Body text goes here.
```

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | Article title and index card heading. |
| `date` | yes | `YYYY-MM-DD`. Notes are sorted newest first. |
| `category` | no | Label on the card and the index filters. Defaults to `Notes`. The known categories (`Data`, `Systems`, `Security`, `AI`, `Hardware`) also pick the matching cover art. |
| `subtitle` | no | Deck line under the title. Falls back to the excerpt. |
| `excerpt` | no | Index card text and meta description. Falls back to the first paragraph. |
| `tags` | no | YAML list, inline or block style. Shown on the card and searchable. |
| `cover` | no | Name of a folder in `content/covers/`. Defaults to the cover that claims the note's category. |
| `draft` | no | `true` skips the note entirely. |
| `sample` | no | `true` shows the sample content labels. |
| `slug` | no | Overrides the URL slug taken from the file name. |

Copy `content/posts/_template.md` to start a new note. Files starting with `_` are ignored.

### Post covers

Every note gets a cover panel, on the index card and at the top of the article.
Each cover is a folder:

```
content/covers/chain/
  cover.html   the artwork markup
  cover.css    its styles, written to dist/covers.css on every build
  cover.yaml   optional: category: Systems
```

The folder name is both the wrapper class (`cover-chain`) and the value a note
uses to pick it:

```yaml
cover: chain
```

A cover with a `category:` line becomes the default for notes in that category,
which is why most notes never mention a cover at all. If a note names a cover
that does not exist, or its category has no cover and the note names none, the
build stops and lists the covers it knows about. Classes in `cover.html` must be
unique across covers, so prefix them with the folder name. Copy the template to
start one:

```sh
cp -r content/covers/_template content/covers/dns
```

The panel is `.note-cover`, clipped, with the note path at the top left and the
category at the bottom left. The artwork sits inside it, usually as one absolutely
positioned element with an `inset` that leaves room for both lines.

## Markdown support

`##` starts a section and adds it to the table of contents, `###` and `####` are
subheadings inside a section. Use `## Title {#custom-anchor}` to pin the anchor id.
Also supported: paragraphs, **bold**, *italic*, `inline code`, ~~strikethrough~~,
links, images (as a figure with a caption), bullet and numbered lists with one level
of nesting, pipe tables, horizontal rules, fenced code blocks with the language name,
blockquotes, and GitHub style callouts:

```markdown
> [!NOTE] A useful constraint
> Every unnecessary column is another thing the machine has to carry.
```

Callout kinds: `NOTE`, `TIP`, `IMPORTANT` (green) and `WARNING`, `CAUTION` (peach).

### Images

Images live in a folder named after the note, next to the Markdown file:

```
content/posts/a-domain-is-four-separate-things.md
content/posts/a-domain-is-four-separate-things/cloudflare-a-record-apex.png
```

Reference them by file name. A line that contains only an image becomes a figure:
the alt text is the caption unless a title is given, the image links to the full
file, and its width and height come from the file header so the page does not
jump while loading.

```markdown
![Cloudflare's DNS table showing an A record for @](cloudflare-a-record-apex.png "The apex record, grey cloud")
```

The build copies the folder into the article's output directory and stops with a
list of available files if a referenced image is missing. The first image in the
note also becomes `og:image` and the schema image. Files are copied as they are,
so export screenshots at a sensible width, roughly 600 to 1200 pixels.

## Work and stack

The project cards and the toolbox on the home page are generated from
`content/work/` and `content/stack/`, using the same frontmatter format as notes.

```markdown
---
title: A voice for the city.
category: Hackathon project
card_type: HACKATHON PROJECT
filter: software
file: civic-voice.md
card: A voice-first approach to civic complaints.
summary: The longer paragraph shown at the top of the dialog.
art: civic
tags: [Civic tech, Voice-first UX]
note: A short caveat shown at the bottom of the dialog.
order: 1
---

## Start with the person using it.

The Markdown body becomes the project detail dialog.
```

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | Card heading and dialog title. |
| `category` | yes | Dialog eyebrow, e.g. `Hackathon project`. |
| `filter` | yes | Filter chip id: `software`, `systems`, `hardware`, or any new one (the chip label is the id capitalised). |
| `file` | yes | File name shown in the dialog title bar. |
| `summary` | yes | Dialog intro paragraph. |
| `art` | no | Name of a folder in `content/art/` (see below), or `compact`. Defaults to `compact`. |
| `caption` / `art_note` | no | The two text lines on the illustration. Defaults come from that art's `art.yaml`. |
| `icon` / `accent` | compact only | Sprite icon name and palette accent. |
| `card` | no | Short card line. Falls back to the summary. |
| `card_type` | no | Card label. Falls back to the category in caps. |
| `tags` | no | Dialog tags. |
| `card_tags` | no | Card chips. Falls back to the first three tags. |
| `note` | no | Caveat at the bottom of the dialog. |
| `order` | no | Card order. |
| `draft` | no | `true` hides the project. |

The file name is the project id (`civic.md` becomes `data-project="civic"` and the
`open civic` terminal command). Copy `content/work/_template.md` to start one.

Stack entries in `content/stack/` are frontmatter only: `label`, `file`, `title`,
`description`, `tools`, `icon`, `ext`, and `order`. Copy
`content/stack/_template.md` to start one.

The generated card, filter, and tab markup lives in `dist/index.html` between
`<!-- WORK_* -->` and `<!-- STACK_TABS -->` markers, and the dialog text is
written into the `work-data` and `toolbox-data` JSON blocks. Edit the Markdown
files, not that HTML.

### Card illustrations

Each art is a folder in `content/art/`, and the folder name is what a project's
`art:` field refers to:

```
content/art/civic/
  art.html    the illustration markup, one root element
  art.css     its styles, concatenated into dist/art.css at build time
  art.yaml    optional default caption and note
```

To add one, copy the template folder:

```sh
cp -r content/art/_template content/art/radar
```

then rename the folder, edit `art.html` and `art.css`, and set `art: radar` in a
project. No Python changes. Two rules keep arts from stepping on each other:
classes in `art.html` must be unique across arts (the build fails if you reuse
one, telling you to prefix with the art name), and `art.css` is loaded on every
page, so keep selectors scoped to your own classes.

The card puts the art inside `.project-art` (260px tall, 240px below 900px wide),
with `.art-caption` pinned top left and `.art-bottom` pinned bottom left, and
clips anything outside. The composition itself is one div pinned with
`position:absolute; inset:...` and centred with flex or grid, coloured from the
palette variables (`var(--green)`, `var(--lavender)`, ...). Add a
`@media(max-width:680px)` rule in `art.css` when it needs to shrink with the grid,
and use the existing `.cursor` class for a blinking caret.

What the five included arts use:

| Art | How it is drawn |
| --- | --- |
| `civic` | rotated pill with 24 thin `<i>` bars as the waveform, plus a note card |
| `firmware` | chip div framed by `box-shadow` rings over a `repeating-linear-gradient` for traces |
| `chess` | one div using `repeating-conic-gradient` for the board, rotated |
| `meal` | concentric circles and a two-path inline SVG |
| `window` | a small terminal window with traffic dots |

If an idea does not need an illustration at all, use `art: compact` with `icon:`
and `accent:` instead.

`dist/art.css` is generated from these folders on every build. Edit the folders,
never that file.

## Build and preview

```sh
python3 scripts/build_site.py     # work cards, stack tabs, blog pages, teaser, sitemap
python3 scripts/serve.py          # http://localhost:8000 with the real 404 page
```

`serve.py` mirrors the server: a request for `/blog/index.html` answers `301` to
`/blog/`, so every page has one address locally too.

`build_site.py` runs three steps in order: `build_portfolio.py` fills the work and
stack sections of `dist/index.html` and writes `dist/art.css`, `build_blog.py`
writes `dist/blog/**` and the homepage teaser, and `build_metadata.py`
regenerates `sitemap.xml`, `robots.txt`, and canonical URLs from the pages in
`dist/`. Each step only rewrites its own marker regions and files, deleted notes
have their generated article folder removed, so running the build twice produces
the same files.

Social cards come from the note's own cover art: `scripts/og_image.py` renders
`dist/og/<slug>.png` at 1200x630 with headless Chrome, and the article head points
`og:image` at it. Rendering is cached until the note or the cover changes. Without
Chrome the build reuses an existing card; a new note simply gets no `og:image`
until one is rendered on a machine that has it.
