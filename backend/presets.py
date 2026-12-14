"""Storage for the saved preset colours (the row of tiles under the colour wheel).

The list lives in one JSON file, so it survives server restarts and is shared by every
device that opens the app. With no file yet, DEFAULT_PRESETS is used.
"""
import json
import logging
import os
import re
import threading
from pathlib import Path

log = logging.getLogger("app.presets")

# Lower-case "#rrggbb", the same form the frontend produces.
DEFAULT_PRESETS = [
    "#ff0000",  # red
    "#88ff00",  # green, leaning chartreuse (hue 88)
    "#0088ff",  # blue, leaning sky blue (hue 208)
    "#ff9d32",  # amber
]
MAX_PRESETS = 32  # a sanity cap; the frontend decides how many slots it actually shows

_HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


class InvalidPresets(ValueError):
    pass


def validate(value):
    """Return `value` as a clean list of lower-case "#rrggbb" strings, or raise InvalidPresets."""
    if not isinstance(value, list):
        raise InvalidPresets("presets must be a list")
    if len(value) > MAX_PRESETS:
        raise InvalidPresets(f"at most {MAX_PRESETS} presets")
    if not all(isinstance(c, str) and _HEX_COLOR.match(c) for c in value):
        raise InvalidPresets('each preset must be a colour like "#rrggbb"')
    return [c.lower() for c in value]


class PresetStore:
    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.Lock()  # the server handles requests on several threads

    def load(self):
        with self._lock:
            try:
                return validate(json.loads(self.path.read_text(encoding="utf-8"))["presets"])
            except FileNotFoundError:
                return list(DEFAULT_PRESETS)
            except (OSError, ValueError, KeyError, TypeError) as e:
                # Unreadable or hand-edited into nonsense. Serve the defaults, and leave the
                # file alone until the next save so nothing is destroyed silently.
                log.warning("Ignoring unreadable %s (%s); using defaults", self.path, e)
                return list(DEFAULT_PRESETS)

    def save(self, presets):
        """Validate and store `presets`; returns the cleaned list. Raises InvalidPresets."""
        presets = validate(presets)
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({"presets": presets}, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp, self.path)  # atomic: a crash mid-write can't leave a half-written file
        return presets

    def reset(self):
        """Forget the saved presets (delete the file) so the defaults apply again; returns them."""
        with self._lock:
            self.path.unlink(missing_ok=True)
        return list(DEFAULT_PRESETS)
