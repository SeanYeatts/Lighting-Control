"""Minimal static web server for the Lighting Control proof of concept.

Run:
python3 backend/server.py
[--host 0.0.0.0] [--port 8080] [--dir frontend] [--data-dir backend/data] [--log-level INFO]

Defaults come from backend/config/.env (see .env.example there); flags override it.
"""
import argparse
import functools
import json
import logging
import logging.handlers
import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from automations import AutomationStore, InvalidAutomation
from device_order import DeviceOrderStore, InvalidDeviceOrder
from presets import InvalidPresets, PresetStore
from scenes import InvalidScenes, SceneStore

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = Path(__file__).resolve().parent / "config" / ".env"

log = logging.getLogger("app")
http_log = logging.getLogger("app.http")
LOG_LEVELS = ("DEBUG", "INFO", "WARNING", "ERROR")
LOG_FORMAT = "%(asctime)s %(levelname)-7s %(name)s: %(message)s"
LOG_DATEFMT = "%Y-%m-%d %H:%M:%S"
LOG_DIR = ROOT / "temp" / "log"  # temp/ is git-ignored
HTTP_LOG_FILE = LOG_DIR / "http.log"
DEFAULT_DATA_DIR = ROOT / "backend" / "data"  # saved user data (git-ignored)
API_PRESETS = "/api/presets"
API_DEVICE_ORDER = "/api/device-order"  # GET: the devices' ids in order; PUT {"order": [...]}: replace it; DELETE: forget it
API_SCENES = "/api/scenes"  # GET: the saved scenes; PUT {"scenes": [...]}: replace them; DELETE: forget them
API_AUTOMATIONS = "/api/automations"  # GET: every saved state; PUT /api/automations/<id>: one; DELETE: forget all
MAX_BODY_BYTES = 16 * 1024


def setup_logging(level):
    """App logs go to stderr; HTTP logs go to a rotating file and stay off the terminal."""
    logging.basicConfig(level=level, format=LOG_FORMAT, datefmt=LOG_DATEFMT)

    LOG_DIR.mkdir(parents=True, exist_ok=True)
    file_handler = logging.handlers.RotatingFileHandler(
        HTTP_LOG_FILE, maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(logging.Formatter(LOG_FORMAT, LOG_DATEFMT))
    http_log.addHandler(file_handler)
    http_log.propagate = False  # don't also echo to the terminal via the root handler


def load_env(path=ENV_FILE):
    """Load KEY=VALUE lines from `path` into os.environ.

    Variables already set in the real environment win, and empty values (KEY=) count as "not set".
    """
    if not path.is_file():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip("\"'")
        if value:
            os.environ.setdefault(key.strip(), value)


class Handler(SimpleHTTPRequestHandler):
    presets: PresetStore  # set in main()
    automations: AutomationStore  # set in main()
    scenes: SceneStore  # set in main()
    device_order: DeviceOrderStore  # set in main()

    # The app is ~90 small files (modules and stylesheets), so reuse the connection for them instead of opening a new one
    # per file (HTTP/1.0, the default). Every response here carries a Content-Length, which keep-alive needs.
    protocol_version = "HTTP/1.1"
    timeout = 30  # drop a kept-alive connection that has been idle this long (a phone that went to sleep)

    def end_headers(self):
        if getattr(self, "path", "").startswith("/api/"):  # (no path yet if the request line itself was bad)
            self.send_header("Cache-Control", "no-store")  # saved data is always read fresh
        else:
            # Static files may be cached, but must be checked with the server every time, so edits still show up on a
            # phone refresh: an unchanged file is answered with a short 304 (from its Last-Modified time) instead of being sent again.
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def parse_request(self):
        # Browsers sometimes try HTTPS first. A TLS handshake begins with the bytes 0x16 0x03, which
        # isn't valid HTTP and would otherwise be logged as several garbled "400 Bad request" pairs.
        # We can't speak TLS here, so drop the connection with a single warning; the browser falls
        # back to HTTP.
        if self.raw_requestline[:2] == b"\x16\x03":
            http_log.warning(
                "%s attempted an HTTPS (TLS) connection on the plain-HTTP port; "
                "closing so the client falls back to HTTP",
                self.address_string(),
            )
            self.close_connection = True
            return False
        return super().parse_request()

    def send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def request_path(self):
        return self.path.split("?", 1)[0]

    def read_json_body(self):
        """The request's JSON body. Raises ValueError if it is missing, too big or not JSON."""
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_BODY_BYTES:
            raise ValueError("missing or oversized body")
        return json.loads(self.rfile.read(length))

    def automation_id(self):
        """The <id> of /api/automations/<id>, or None for any other path."""
        prefix = API_AUTOMATIONS + "/"
        path = self.request_path()
        return path[len(prefix):] if path.startswith(prefix) else None

    def do_GET(self):
        path = self.request_path()
        if path == API_PRESETS:
            self.send_json({"presets": self.presets.load()})
        elif path == API_DEVICE_ORDER:
            self.send_json({"order": self.device_order.load()})
        elif path == API_SCENES:
            self.send_json({"scenes": self.scenes.load()})
        elif path == API_AUTOMATIONS:
            self.send_json({"automations": self.automations.load()})
        else:
            super().do_GET()  # static files

    def do_PUT(self):
        automation_id = self.automation_id()
        if self.request_path() not in (API_PRESETS, API_SCENES, API_DEVICE_ORDER) and automation_id is None:
            self.send_error(404)
            return
        try:
            data = self.read_json_body()
            if automation_id is not None:
                saved = {"state": self.automations.save(automation_id, data)}
            elif self.request_path() == API_DEVICE_ORDER:
                if not isinstance(data, dict):
                    raise InvalidDeviceOrder('expected {"order": [...]}')
                saved = {"order": self.device_order.save(data.get("order"))}
            elif self.request_path() == API_SCENES:
                if not isinstance(data, dict):
                    raise InvalidScenes('expected {"scenes": [...]}')
                saved = {"scenes": self.scenes.save(data.get("scenes"))}
            else:
                if not isinstance(data, dict):
                    raise InvalidPresets('expected {"presets": [...]}')
                saved = {"presets": self.presets.save(data.get("presets"))}
        except (ValueError, InvalidPresets, InvalidAutomation, InvalidScenes, InvalidDeviceOrder) as e:  # bad length, bad JSON, or invalid data (ValueErrors)
            self.send_error(400, str(e))
            return
        except OSError:
            http_log.exception("Could not save %s", self.request_path())
            self.send_error(500, "could not save")
            return
        self.send_json(saved)

    def do_DELETE(self):
        # Forget what is saved, so the defaults apply again. The kinds of saved data are separate
        # resources, so restoring all the default settings is one DELETE for each.
        path = self.request_path()
        if path not in (API_PRESETS, API_SCENES, API_DEVICE_ORDER, API_AUTOMATIONS):
            self.send_error(404)
            return
        try:
            if path == API_PRESETS:
                self.send_json({"presets": self.presets.reset()})
            elif path == API_SCENES:
                self.send_json({"scenes": self.scenes.reset()})
            elif path == API_DEVICE_ORDER:
                self.send_json({"order": self.device_order.reset()})
            else:
                self.send_json({"automations": self.automations.reset()})
        except OSError:
            http_log.exception("Could not reset %s", path)
            self.send_error(500, "could not reset")

    # The base class writes access/error lines straight to stderr; route them through logging.
    def log_message(self, format, *args):
        http_log.info("%s " + format, self.address_string(), *args)

    def log_error(self, format, *args):
        http_log.warning("%s " + format, self.address_string(), *args)


class Server(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        # Default behaviour prints a traceback to stderr; log it instead.
        exc = sys.exc_info()[1]
        if isinstance(exc, ConnectionError):  # phone went to sleep / navigated away mid-request
            http_log.debug("%s connection dropped: %s", client_address[0], exc)
        else:
            http_log.exception("Unhandled error serving %s", client_address[0])


def lan_ips():
    """Best-effort list of this machine's non-loopback IPv4 addresses."""
    try:
        infos = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        return sorted({i[4][0] for i in infos if not i[4][0].startswith("127.")})
    except OSError:
        return []


def main():
    load_env()
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--host", default=os.environ.get("LIGHTING_CONTROL_HOST") or "0.0.0.0",
                   help="bind address (default: all interfaces)")
    p.add_argument("--port", type=int, default=int(os.environ.get("LIGHTING_CONTROL_PORT") or 8080))
    p.add_argument("--data-dir", default=os.environ.get("LIGHTING_CONTROL_DATA_DIR") or str(DEFAULT_DATA_DIR),
                   help="where saved settings (presets, scenes, device order, automations) are stored (default: backend/data)")
    p.add_argument("--dir", default="frontend", help="directory to serve, relative to the repo root")
    p.add_argument("--log-level", type=str.upper, choices=LOG_LEVELS,
                   default=(os.environ.get("LIGHTING_CONTROL_LOG_LEVEL") or "INFO").upper(),
                   help="minimum severity to log (default: INFO)")
    args = p.parse_args()
    setup_logging(args.log_level)

    directory = (ROOT / args.dir).resolve()
    if not directory.is_dir():
        log.error("Frontend directory not found: %s", directory)
        raise SystemExit(1)

    data_dir = Path(args.data_dir).resolve()
    Handler.presets = PresetStore(data_dir / "presets.json")
    Handler.automations = AutomationStore(data_dir / "automations.json")
    Handler.scenes = SceneStore(data_dir / "scenes.json")
    Handler.device_order = DeviceOrderStore(data_dir / "device-order.json")
    handler = functools.partial(Handler, directory=str(directory))
    server = Server((args.host, args.port), handler)

    log.info("Serving %s", directory)
    log.info("Saved data: %s", data_dir)
    log.info("HTTP log: %s", HTTP_LOG_FILE)
    log.info("Local:   http://localhost:%d/", args.port)
    for ip in lan_ips():
        log.info("Network: http://%s:%d/", ip, args.port)
    log.info("Ctrl+C to stop")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log.info("Stopping")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
