#!/usr/bin/env python3
"""Serve the buildless lab with browser-safe JavaScript module MIME types."""

from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


DOCS = Path(__file__).resolve().parents[1] / "docs"


class LabHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".wasm": "application/wasm",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve the local ZX Spectrum color lab")
    parser.add_argument("--port", type=int, default=0, help="loopback TCP port (0 selects an available port)")
    args = parser.parse_args()
    handler = partial(LabHandler, directory=str(DOCS))
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    server.daemon_threads = True
    host, port = server.server_address[:2]
    print(f"Serving local lab at http://{host}:{port}/ (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping local lab server.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
