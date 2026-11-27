#!/usr/bin/env python3
"""Serve the portable site locally, including its real HTTP 404 page."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse

DIST = Path(__file__).resolve().parents[1] / 'dist'


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def redirect_index(self):
        """Match the server: /blog/index.html answers 301 to /blog/.

        Every page then has one address, which is what the canonical tags and
        the sitemap already claim.
        """
        path, _, query = self.path.partition('?')
        if not path.endswith('/index.html'):
            return False
        target = path[:-len('index.html')] or '/'
        self.send_response(301)
        self.send_header('Location', target + (f'?{query}' if query else ''))
        self.send_header('Content-Length', '0')
        self.end_headers()
        return True

    def do_GET(self):
        if not self.redirect_index():
            super().do_GET()

    def do_HEAD(self):
        if not self.redirect_index():
            super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_error(self, code, message=None, explain=None):
        if code != 404:
            return super().send_error(code, message, explain)
        content = (DIST / '404.html').read_bytes()
        self.send_response(404)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('X-Robots-Tag', 'noindex')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(content)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    print(f'Portfolio: http://localhost:{args.port} - Ctrl+C to stop', flush=True)
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
