#!/usr/bin/env python3
"""Serves the food-scale folder on this computer only, and lets the sticker lab
(tools/sticker-lab.html) save the stickers it makes into stickers/.

    python3 food-scale/tools/serve.py 3140
"""
import json
import os
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, HTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STICKERS = os.path.join(ROOT, 'stickers')
CREDITS = os.path.join(STICKERS, 'credits.json')


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        if self.path.startswith('/tools/') and not self.path.startswith('/tools/intro-player'): # the intro player needs to reach into the game
            # lets the sticker lab's cut-out tool use every processor core
            self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
            self.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
        super().end_headers()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        os.makedirs(STICKERS, exist_ok=True)
        m = re.match(r'^/save/([a-z0-9-]+\.webp)$', self.path)
        if m:
            with open(os.path.join(STICKERS, m.group(1)), 'wb') as f:
                f.write(body)
        elif self.path == '/credits':
            credits = {}
            if os.path.exists(CREDITS):
                with open(CREDITS) as f:
                    credits = json.load(f)
            credits.update(json.loads(body.decode('utf-8')))
            with open(CREDITS, 'w') as f:
                json.dump(credits, f, indent=1, sort_keys=True)
        else:
            self.send_error(404)
            return
        self.send_response(204)
        self.end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3140
    HTTPServer(('127.0.0.1', port), partial(Handler, directory=ROOT)).serve_forever()
