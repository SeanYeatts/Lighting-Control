"""Minimal static web server for the Lighting Control proof of concept.

Run: python3 app/server.py
[--port 8080] [--dir app/static]
"""
import argparse
import functools
import socket
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Always fetch fresh files so edits show up on a phone refresh.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def lan_ips():
    """Best-effort list of this machine's non-loopback IPv4 addresses."""
    try:
        infos = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        return sorted({i[4][0] for i in infos if not i[4][0].startswith("127.")})
    except OSError:
        return []


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default="0.0.0.0", help="bind address (default: all interfaces)")
    p.add_argument("--port", type=int, default=8080)
    p.add_argument("--dir", default="app/static", help="directory to serve, relative to the repo root")
    args = p.parse_args()

    directory = (ROOT / args.dir).resolve()
    if not directory.is_dir():
        raise SystemExit(f"Directory not found: {directory}")

    handler = functools.partial(Handler, directory=str(directory))
    server = ThreadingHTTPServer((args.host, args.port), handler)

    print(f"Serving {directory}")
    print(f"  local:   http://localhost:{args.port}/")
    for ip in lan_ips():
        print(f"  network: http://{ip}:{args.port}/")
    print("Ctrl+C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
