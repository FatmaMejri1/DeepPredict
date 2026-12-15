"""Settings bootstrap used only by the isolated browser E2E entry point."""

import copy
import os
import tempfile
import uuid
from pathlib import Path

# Build the shared settings with inert PostgreSQL values, then explicitly
# replace the database with an isolated SQLite test database below.
os.environ.update(
    {
        "DB_ENGINE": "postgres",
        "POSTGRES_DB": "deeppredict_test_bootstrap",
        "POSTGRES_USER": "deeppredict_test_bootstrap",
        "POSTGRES_PASSWORD": "not-used",
        "POSTGRES_HOST": "127.0.0.1",
        "POSTGRES_PORT": "1",
    }
)

from .settings import *  # noqa: F403,E402

# The isolated test server uses HTTP on localhost; production HTTPS redirects
# must not turn API test requests into 301 responses.
SECURE_SSL_REDIRECT = False


DATABASES = copy.deepcopy(DATABASES)  # noqa: F405
DATABASES["default"] = {
    "ENGINE": "django.db.backends.sqlite3",
}

E2E_TEST_MODE = True
_is_full_regression_bootstrap = (
    os.environ.get("DJANGO_SETTINGS_MODULE") == "config.full_regression_settings"
)
E2E_TEST_DB_OWNER = (
    os.environ.get("DEEPPREDICT_FULL_REGRESSION_OWNER")
    if _is_full_regression_bootstrap
    else uuid.uuid4().hex
)
if not E2E_TEST_DB_OWNER:
    raise RuntimeError("Full-regression bootstrap owner is missing.")
E2E_TEST_TEMP_ROOT = Path(tempfile.gettempdir()).resolve(strict=False)
_directory_prefix = (
    "deeppredict-full-regression-"
    if _is_full_regression_bootstrap
    else "deeppredict-e2e-"
)
E2E_TEST_DB_DIRECTORY = E2E_TEST_TEMP_ROOT / f"{_directory_prefix}{E2E_TEST_DB_OWNER}"
E2E_TEST_DB_PATH = E2E_TEST_DB_DIRECTORY / "test.sqlite3"
DATABASES["default"]["NAME"] = str(
    E2E_TEST_DB_DIRECTORY / "application.sqlite3"
)
DATABASES["default"].setdefault("TEST", {})["NAME"] = str(E2E_TEST_DB_PATH)
