# thebugsmith.site

Personal portfolio: a buildless static site with Markdown-driven notes.

![The home page](docs/screenshot.png)

Live at [thebugsmith.site](https://thebugsmith.site).

## Structure

- `content/posts/` notes as Markdown with frontmatter
- `dist/` the generated site, served as plain static files
- `scripts/` Python 3 generators, no dependencies

## Build and preview

```sh
python3 scripts/build_site.py   # work cards, stack tabs, blog pages, sitemap
python3 scripts/serve.py        # http://localhost:8000, with the real 404 page
```

Writing notes, covers, project cards and illustrations: [docs/AUTHORING.md](docs/AUTHORING.md).
