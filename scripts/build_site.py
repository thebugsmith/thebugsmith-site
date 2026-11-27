#!/usr/bin/env python3
"""Build the whole site: work and stack sections, blog pages, teaser, crawler files."""
import build_blog
import build_portfolio


def main():
    projects, categories, arts = build_portfolio.build()
    print(f'Built {projects} project cards, {categories} toolbox tabs, and {arts} card arts from content/art.')
    build_blog.build()


if __name__ == '__main__':
    main()
