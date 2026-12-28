import json

from django.conf import settings
from ninja.responses import NinjaJSONEncoder

from config.api import api


def test_frontend_api_types_are_current():
    """The frontends' types come from packages/api/src/openapi.json. Fix: `pnpm api:types`."""
    committed = json.loads((settings.REPO_DIR / "packages/api/src/openapi.json").read_text())
    current = json.loads(json.dumps(api.get_openapi_schema(), cls=NinjaJSONEncoder))
    assert committed == current, "API changed: run `pnpm api:types` and commit the result."
