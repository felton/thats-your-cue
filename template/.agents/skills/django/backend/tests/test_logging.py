import json
import logging
import sys

from config.logging import JsonFormatter, json_logging


def record(exc_info=None):
    return logging.LogRecord(
        "apps.accounts", logging.WARNING, __file__, 1, "login failed for %s", ("felix",), exc_info
    )


def test_formats_one_json_object_per_line():
    line = JsonFormatter().format(record())
    assert "\n" not in line
    entry = json.loads(line)
    assert entry.keys() == {"time", "level", "logger", "message"}
    assert entry["level"] == "WARNING"
    assert entry["logger"] == "apps.accounts"
    assert entry["message"] == "login failed for felix"
    assert entry["time"].endswith("+00:00")


def test_includes_the_exception():
    try:
        raise ValueError("bad input")
    except ValueError:
        exc_info = sys.exc_info()
    entry = json.loads(JsonFormatter().format(record(exc_info)))
    assert "ValueError: bad input" in entry["exception"]
    assert "Traceback" in entry["exception"]


def test_json_logging_covers_django_and_uvicorn():
    config = json_logging("INFO")
    assert config["root"]["handlers"] == ["json"]
    assert {"django", "uvicorn.access"} <= config["loggers"].keys()
