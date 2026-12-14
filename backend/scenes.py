"""Storage for the saved scenes (the grid of tiles under "Scenes" on the Home page).

A scene is a set of devices, each with the colour it is set to when the scene is applied. The list lives in
one JSON file, so it survives server restarts and is shared by every device that opens the app. With no
file yet (or after the defaults are restored) there is the one default scene, "Everyday Home".
"""
import json
import logging
import os
import re
import threading
from pathlib import Path

log = logging.getLogger("app.scenes")

DEFAULT_SCENES = [
    {
        "id": "everyday-home",
        "name": "Everyday Home",
        "devices": [
            {"id": "living-room", "color": "#ff9d32", "level": 100},
            {"id": "bedroom", "color": "#ff9d32", "level": 100},
        ],
    },
]
MAX_SCENES = 64  # sanity caps; the frontend decides how many it actually offers
MAX_DEVICES = 64
MAX_NAME = 40

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")  # a scene's id, and a device's id
_HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


class InvalidScenes(ValueError):
    pass


def _validate_color(color):
    if not isinstance(color, str) or not _HEX_COLOR.match(color):
        raise InvalidScenes('a color must be like "#rrggbb"')
    return color.lower()


def _validate_level(level):
    """A device's level, 0 to 100, or None (a scene saved before levels, which leaves the level alone)."""
    if level is None:
        return None
    if isinstance(level, bool) or not isinstance(level, (int, float)) or not 0 <= level <= 100:
        raise InvalidScenes("a level must be a number from 0 to 100")
    return round(level)


def _validate_device_id(device_id):
    if not isinstance(device_id, str) or not _ID.match(device_id):
        raise InvalidScenes("each device id must be a short string")
    return device_id


def validate_scene(value):
    """Return one scene as a clean dict, or raise InvalidScenes. A scene is
        id       str     unique, short
        name     str     what its tile says
        devices  [{id, color, level}]  the devices it sets, each with its own color ("#rrggbb") and level (0-100;
                 left out in a scene saved before levels, which then leaves the level as it is)

    An older scene, saved when one color was set on all its devices ({deviceIds: [...], color}), is read as
    each of those devices with that color, and is saved in the new form the next time the scenes are saved.
    """
    if not isinstance(value, dict):
        raise InvalidScenes("a scene must be an object")
    scene_id, name = value.get("id"), value.get("name")
    if not isinstance(scene_id, str) or not _ID.match(scene_id):
        raise InvalidScenes("a scene needs a short id")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= MAX_NAME:
        raise InvalidScenes(f"a scene's name must be 1 to {MAX_NAME} characters")

    entries = value.get("devices")
    if entries is None and "deviceIds" in value:  # the older form
        color = _validate_color(value.get("color"))
        entries = [{"id": d, "color": color} for d in value["deviceIds"]] if isinstance(value["deviceIds"], list) else None
    if not isinstance(entries, list) or len(entries) > MAX_DEVICES:
        raise InvalidScenes(f"devices must be a list of at most {MAX_DEVICES} devices")
    devices = {}  # by id, so a device is in a scene once (the first entry wins)
    for entry in entries:
        if not isinstance(entry, dict):
            raise InvalidScenes("each device must be an object with an id and a color")
        device_id = _validate_device_id(entry.get("id"))
        color, level = _validate_color(entry.get("color")), _validate_level(entry.get("level"))
        devices.setdefault(device_id, {"id": device_id, "color": color, **({"level": level} if level is not None else {})})
    return {"id": scene_id, "name": name.strip(), "devices": list(devices.values())}


def validate(value):
    """Return `value` as a clean list of scenes, or raise InvalidScenes."""
    if not isinstance(value, list):
        raise InvalidScenes("scenes must be a list")
    if len(value) > MAX_SCENES:
        raise InvalidScenes(f"at most {MAX_SCENES} scenes")
    scenes = [validate_scene(s) for s in value]
    if len({s["id"] for s in scenes}) != len(scenes):
        raise InvalidScenes("scene ids must be unique")
    return scenes


class SceneStore:
    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.Lock()  # the server handles requests on several threads

    def load(self):
        with self._lock:
            try:
                return validate(json.loads(self.path.read_text(encoding="utf-8"))["scenes"])
            except FileNotFoundError:
                return list(DEFAULT_SCENES)
            except (OSError, ValueError, KeyError, TypeError) as e:
                # Unreadable or hand-edited into nonsense. Serve the defaults, and leave the file alone
                # until the next save so nothing is destroyed silently.
                log.warning("Ignoring unreadable %s (%s); using defaults", self.path, e)
                return list(DEFAULT_SCENES)

    def save(self, scenes):
        """Validate and store `scenes`; returns the cleaned list. Raises InvalidScenes."""
        scenes = validate(scenes)
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({"scenes": scenes}, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp, self.path)  # atomic: a crash mid-write can't leave a half-written file
        return scenes

    def reset(self):
        """Forget the saved scenes (delete the file) so the defaults apply again; returns them."""
        with self._lock:
            self.path.unlink(missing_ok=True)
        return list(DEFAULT_SCENES)
