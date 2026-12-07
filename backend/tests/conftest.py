import json
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from database import initialize_database


@pytest.fixture()
def db_path(tmp_path):
    path = tmp_path / "gradebook.sqlite3"
    initialize_database(str(path), demo_enabled=False)
    return str(path)


@pytest.fixture()
def demo_db_path(tmp_path):
    path = tmp_path / "demo.sqlite3"
    initialize_database(str(path), demo_enabled=True)
    return str(path)


@pytest.fixture()
def demo_fixture():
    fixture_path = BACKEND_DIR / "demo_data.json"
    return json.loads(fixture_path.read_text(encoding="utf-8"))


@pytest.fixture()
def app(db_path):
    return create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": db_path,
            "ALLOWED_ORIGINS": ["http://localhost:5173", "http://127.0.0.1:5173"],
            "DEMO_MODE": False,
        }
    )


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def demo_app(demo_db_path):
    return create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": demo_db_path,
            "ALLOWED_ORIGINS": ["http://localhost:5173", "http://127.0.0.1:5173"],
            "DEMO_MODE": True,
        }
    )


@pytest.fixture()
def demo_client(demo_app):
    return demo_app.test_client()
