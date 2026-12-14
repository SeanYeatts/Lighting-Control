"""Storage for the order of the devices, as set by moving them on the Devices page.

Every page that lists the devices (the Home page's tiles, an automation's device list, ...) uses this order. It
is the list of the devices' ids, first to last, in one JSON file, so it survives server restarts and is shared
by every device that opens the app. With no file yet the devices are in their default order (the empty list).
"""
import json
import logging
import os
import re
import threading
from pathlib import Path

log = logging.getLogger("app.device_order")

DEFAULT_ORDER = []
MAX_DEVICES = 256  # a sanity cap; the frontend decides which devices there are

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class InvalidDeviceOrder(ValueError):
    pass


def validate(value):
    """Return `value` as a clean list of unique device ids, or raise InvalidDeviceOrder."""
    if not isinstance(value, list):
        raise InvalidDeviceOrder("order must be a list")
    if len(value) > MAX_DEVICES:
        raise InvalidDeviceOrder(f"at most {MAX_DEVICES} devices")
    if not all(isinstance(i, str) and _ID.match(i) for i in value):
        raise InvalidDeviceOrder("each device id must be a short string")
    return list(dict.fromkeys(value))


class DeviceOrderStore:
    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.Lock()  # the server handles requests on several threads

    def load(self):
        with self._lock:
            try:
                return validate(json.loads(self.path.read_text(encoding="utf-8"))["order"])
            except FileNotFoundError:
                return list(DEFAULT_ORDER)
            except (OSError, ValueError, KeyError, TypeError) as e:
                # Unreadable or hand-edited into nonsense. Serve the default, and leave the file alone
                # until the next save so nothing is destroyed silently.
                log.warning("Ignoring unreadable %s (%s); using the default order", self.path, e)
                return list(DEFAULT_ORDER)

    def save(self, order):
        """Validate and store `order`; returns the cleaned list. Raises InvalidDeviceOrder."""
        order = validate(order)
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({"order": order}, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp, self.path)  # atomic: a crash mid-write can't leave a half-written file
        return order

    def reset(self):
        """Forget the saved order (delete the file) so the default applies again; returns it."""
        with self._lock:
            self.path.unlink(missing_ok=True)
        return list(DEFAULT_ORDER)
