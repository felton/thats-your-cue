"""Logs as one JSON object per line, for production, where a platform collects stdout."""

import json
import logging
from datetime import UTC, datetime


class JsonFormatter(logging.Formatter):
    """Write each record as JSON: time, level, logger and message, plus the exception if any."""

    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        if record.stack_info:
            entry["stack"] = self.formatStack(record.stack_info)
        return json.dumps(entry, default=str)


def json_logging(level: str) -> dict:
    """A LOGGING setting that sends Django's and uvicorn's logs to stdout as JSON."""
    handler = {"handlers": ["json"], "level": level, "propagate": False}
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {"json": {"()": JsonFormatter}},
        "handlers": {
            "json": {
                "class": "logging.StreamHandler",
                "stream": "ext://sys.stdout",
                "formatter": "json",
            }
        },
        "root": {"handlers": ["json"], "level": level},
        # uvicorn and Django set up their own loggers. These replace their handlers with JSON.
        "loggers": {
            name: handler for name in ("django", "uvicorn", "uvicorn.error", "uvicorn.access")
        },
    }
