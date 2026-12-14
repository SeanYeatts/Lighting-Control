"""Storage for the state of each automation (on or off, its time of day, period and devices).

What an automation *is* (its name, icon and description) is part of the app. This stores only what
the user has set on it, one small record per automation, keyed by the automation's id. The records
live in one JSON file, so they survive server restarts and are shared by every device that opens
the app. An automation with no record yet has its defaults, which the frontend supplies.
"""
import json
import logging
import os
import re
import threading
from pathlib import Path

log = logging.getLogger("app.automations")

_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")  # an automation's id, as it appears in the URL
_DEVICE_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")  # "HH:MM" on a 24-hour clock
MAX_AUTOMATIONS = 64  # sanity caps; the frontend decides what it actually offers
MAX_DEVICES = 64
MAX_PERIOD_MINUTES = 24 * 60


class InvalidAutomation(ValueError):
    pass


def validate_id(value):
    """Return `value` if it is a usable automation id, or raise InvalidAutomation."""
    if not isinstance(value, str) or not _ID.match(value):
        raise InvalidAutomation("invalid automation id")
    return value


def validate_state(value):
    """Return `value` as a clean state record, or raise InvalidAutomation.

    A record may hold any of these fields, and only these (anything else is dropped):
      enabled     bool    the automation is switched on
      followSun   bool    it follows the local sunrise or sunset; time and period are then ignored
      time        str     the time of day it runs, "HH:MM" on a 24-hour clock
      period      int     how often it updates, in minutes
      deviceIds   [str]   the devices it applies to
    """
    if not isinstance(value, dict):
        raise InvalidAutomation("an automation's state must be an object")
    state = {}
    for key in ("enabled", "followSun"):
        if key in value:
            if not isinstance(value[key], bool):
                raise InvalidAutomation(f"{key} must be true or false")
            state[key] = value[key]
    if "time" in value:
        if not isinstance(value["time"], str) or not _TIME.match(value["time"]):
            raise InvalidAutomation('time must be like "06:30"')
        state["time"] = value["time"]
    if "period" in value:
        period = value["period"]
        if isinstance(period, bool) or not isinstance(period, int) or not 1 <= period <= MAX_PERIOD_MINUTES:
            raise InvalidAutomation(f"period must be a whole number of minutes, 1 to {MAX_PERIOD_MINUTES}")
        state["period"] = period
    if "deviceIds" in value:
        ids = value["deviceIds"]
        if not isinstance(ids, list) or len(ids) > MAX_DEVICES:
            raise InvalidAutomation(f"deviceIds must be a list of at most {MAX_DEVICES} ids")
        if not all(isinstance(i, str) and _DEVICE_ID.match(i) for i in ids):
            raise InvalidAutomation("each device id must be a short string")
        state["deviceIds"] = list(dict.fromkeys(ids))  # no repeats, order kept
    return state


class AutomationStore:
    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.Lock()  # the server handles requests on several threads

    def _read(self):
        """The records in the file, as {id: state}. Anything unreadable is skipped, not fatal."""
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))["automations"]
            if not isinstance(raw, dict):
                raise TypeError("automations must be an object")
        except FileNotFoundError:
            return {}
        except (OSError, ValueError, KeyError, TypeError) as e:
            # Unreadable or hand-edited into nonsense. Serve nothing (the defaults), and leave the
            # file alone until the next save so nothing is destroyed silently.
            log.warning("Ignoring unreadable %s (%s); using defaults", self.path, e)
            return {}
        records = {}
        for automation_id, state in raw.items():
            try:
                records[validate_id(automation_id)] = validate_state(state)
            except InvalidAutomation as e:
                log.warning("Ignoring the saved state of %r in %s (%s)", automation_id, self.path, e)
        return records

    def load(self):
        """The saved state of every automation that has any, as {id: state}."""
        with self._lock:
            return self._read()

    def save(self, automation_id, state):
        """Validate and store one automation's state; returns the cleaned state. Raises InvalidAutomation."""
        automation_id = validate_id(automation_id)
        state = validate_state(state)
        with self._lock:
            records = self._read()
            if automation_id not in records and len(records) >= MAX_AUTOMATIONS:
                raise InvalidAutomation(f"at most {MAX_AUTOMATIONS} automations")
            records[automation_id] = state
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({"automations": records}, indent=2) + "\n", encoding="utf-8")
            os.replace(tmp, self.path)  # atomic: a crash mid-write can't leave a half-written file
        return state

    def reset(self):
        """Forget every saved state (delete the file) so the defaults apply again; returns {}."""
        with self._lock:
            self.path.unlink(missing_ok=True)
        return {}
