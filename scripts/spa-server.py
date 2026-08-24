#!/usr/bin/env python3
"""Serve dist/ with SPA fallback under a URL prefix (GitHub Pages–like)."""

from __future__ import annotations

import argparse
import mimetypes
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


class SpaHandler(SimpleHTTPRequestHandler):
    base_prefix: str = "/midnight-profile"
    spa_root: Path

    def translate_path(self, path: str) -> str:
        path = urlsplit(path).path
        path = unquote(path)
        prefix = self.base_prefix.rstrip("/")
        if path == prefix or path.startswith(prefix + "/"):
            rel = path[len(prefix) :].lstrip("/")
            candidate = (self.spa_root / rel).resolve()
            try:
                candidate.relative_to(self.spa_root.resolve())
            except ValueError:
                return str(self.spa_root / "__missing__")
            if candidate.is_file():
                return str(candidate)
            if candidate.is_dir():
                index = candidate / "index.html"
                if index.is_file():
                    return str(index)
            return str(self.spa_root / "index.html")
        return str(self.spa_root / "__missing__")

    def guess_type(self, path):
        typ, _ = mimetypes.guess_type(path)
        if path.endswith(".wasm"):
            return "application/wasm"
        return typ or "application/octet-stream"

    def log_message(self, fmt: str, *args) -> None:
        print("[%s] %s" % (self.log_date_time_string(), fmt % args))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--prefix", default="/midnight-profile")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()

    SpaHandler.base_prefix = args.prefix.rstrip("/") or "/"
    SpaHandler.spa_root = Path(args.root).resolve()
    if not (SpaHandler.spa_root / "index.html").is_file():
        raise SystemExit(f"missing index.html in {SpaHandler.spa_root}")

    os.chdir(SpaHandler.spa_root)
    server = ThreadingHTTPServer((args.bind, args.port), SpaHandler)
    print(f"SPA server {args.bind}:{args.port} → {SpaHandler.spa_root} (prefix {SpaHandler.base_prefix})")
    server.serve_forever()


if __name__ == "__main__":
    main()
