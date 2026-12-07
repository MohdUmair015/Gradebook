import logging
import sqlite3

import pytest

from app import BACKEND_DIR, create_app, parse_allowed_origins, parse_bool


def test_health_endpoint_ok_and_unavailable(tmp_path):
    uninit_path = str(tmp_path / "missing.sqlite3")
    uninit_app = create_app({"TESTING": True, "DATABASE_PATH": uninit_path})
    uninit_client = uninit_app.test_client()

    res = uninit_client.get("/health")
    assert res.status_code == 503
    assert res.get_json() == {"status": "unavailable"}


def test_in_memory_and_invalid_config_rejected(monkeypatch):
    with pytest.raises(ValueError):
        create_app({"DATABASE_PATH": ":memory:"})

    with pytest.raises(ValueError):
        parse_bool("maybe")

    monkeypatch.setenv("GRADEBOOK_DEMO_MODE", "invalid")
    with pytest.raises(ValueError):
        create_app()

    monkeypatch.delenv("GRADEBOOK_DEMO_MODE", raising=False)
    monkeypatch.delenv("GRADEBOOK_DATABASE_PATH", raising=False)
    std_app = create_app()
    assert std_app.config["DATABASE_PATH"] == str((BACKEND_DIR / "instance/gradebook.sqlite3").resolve())

    demo_default_app = create_app({"DEMO_MODE": True})
    assert demo_default_app.config["DATABASE_PATH"] == str((BACKEND_DIR / "instance/demo.sqlite3").resolve())


def test_full_api_lifecycle_and_persistence(client, db_path):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.get_json() == {"status": "ok"}

    # Initial empty gradebook
    res = client.get("/api/v1/gradebook")
    assert res.status_code == 200
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.get_json()["mode"] == "standard"
    assert res.get_json()["data"] == {"students": [], "subjects": []}

    # Create student with leading zeros
    res = client.post("/api/v1/students", json={"id": "001", "name": "Aarav Sharma"})
    assert res.status_code == 201
    assert res.get_json()["data"]["students"][0]["id"] == "001"

    # Create subject
    res = client.post("/api/v1/subjects", json={"name": "Mathematics"})
    assert res.status_code == 201
    math_id = res.get_json()["data"]["subjects"][0]["id"]

    # Assign subject
    res = client.put("/api/v1/students/001/subjects", json={"subjectIds": [math_id]})
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["subjectIds"] == [math_id]

    # Assign students to subject atomically
    res = client.put(f"/api/v1/subjects/{math_id}/students", json={"studentIds": ["001"]})
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["subjectIds"] == [math_id]

    # Save individual mark (including zero)
    res = client.put(f"/api/v1/students/001/marks/{math_id}", json={"value": 0})
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["marks"] == {math_id: 0.0}

    # Bulk marks patch
    res = client.patch("/api/v1/students/001/marks", json={"marks": {math_id: 88.5}})
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["marks"] == {math_id: 88.5}

    # Edit student ID and name
    res = client.put("/api/v1/students/001", json={"id": "002", "name": "Aarav S."})
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["id"] == "002"
    assert res.get_json()["data"]["students"][0]["marks"] == {math_id: 88.5}

    # Edit subject name
    res = client.put(f"/api/v1/subjects/{math_id}", json={"name": "Math"})
    assert res.status_code == 200
    assert res.get_json()["data"]["subjects"][0]["name"] == "Math"

    # Verify persistence across new Flask app instance
    reloaded_app = create_app({"TESTING": True, "DATABASE_PATH": db_path})
    reloaded_client = reloaded_app.test_client()
    res = reloaded_client.get("/api/v1/gradebook")
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["marks"] == {math_id: 88.5}

    # Delete mark
    res = reloaded_client.delete(f"/api/v1/students/002/marks/{math_id}")
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["marks"] == {}

    # Delete subject & student
    res = reloaded_client.delete(f"/api/v1/subjects/{math_id}")
    assert res.status_code == 200
    assert res.get_json()["data"]["subjects"] == []

    res = reloaded_client.delete("/api/v1/students/002")
    assert res.status_code == 200
    assert res.get_json()["data"]["students"] == []


def test_api_error_handling_validation_and_cache_control(client):
    # Numeric student ID rejected
    res = client.post("/api/v1/students", json={"id": 1, "name": "Aarav"})
    assert res.status_code == 400
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.get_json()["error"]["code"] == "validation_error"

    # Malformed JSON
    res = client.post(
        "/api/v1/students",
        data="{bad json",
        content_type="application/json",
    )
    assert res.status_code == 400
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.get_json()["error"]["code"] == "invalid_json"

    # Unsupported media type
    res = client.post("/api/v1/students", data="plain text", content_type="text/plain")
    assert res.status_code == 415
    assert res.headers.get("Cache-Control") == "no-store"

    # Missing / unexpected fields
    res = client.post("/api/v1/students", json={"id": "001"})
    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "missing_field"

    res = client.post("/api/v1/students", json={"id": "001", "name": "Aarav", "extra": 1})
    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "unexpected_fields"

    # Oversized request (> 1 MiB)
    res = client.post(
        "/api/v1/students",
        data='{"id":"001","name":"' + ("a" * (1024 * 1024 + 64)) + '"}',
        content_type="application/json",
    )
    assert res.status_code == 413
    assert res.headers.get("Cache-Control") == "no-store"

    # 404 & 405
    not_found = client.get("/api/v1/unknown")
    assert not_found.status_code == 404
    assert not_found.headers.get("Cache-Control") == "no-store"

    method_not_allowed = client.patch("/api/v1/students")
    assert method_not_allowed.status_code == 405
    assert method_not_allowed.headers.get("Cache-Control") == "no-store"

    # Demo disabled by default (403)
    res = client.post("/api/v1/demo/reset")
    assert res.status_code == 403
    assert res.headers.get("Cache-Control") == "no-store"


def test_cors_exact_origin_matching_and_preflight(tmp_path):
    assert parse_allowed_origins(
        "http://localhost:80, https://example.com:443, http://[::1]:5173"
    ) == ["http://localhost", "https://example.com", "http://[::1]:5173"]

    for bad_origin in [
        "*",
        "https://*.example.com",
        "https://{sub}.example.com",
        "https://example.com\\",
        "http://user:pass@localhost:5173",
        "http://localhost:5173/path",
        "http://localhost:5173?x=1",
        "http://localhost:5173#frag",
        "http://localhost:99999",
        "ftp://localhost:5173",
    ]:
        with pytest.raises(ValueError):
            parse_allowed_origins(bad_origin)

    from database import initialize_database

    db = str(tmp_path / "cors.sqlite3")
    initialize_database(db, demo_enabled=False)
    cors_app = create_app(
        {
            "TESTING": True,
            "DATABASE_PATH": db,
            "ALLOWED_ORIGINS": [
                "http://localhost:5173",
                "https://app.example.com:443",
                "http://[::1]:5173",
            ],
        }
    )
    cors_client = cors_app.test_client()

    allowed = cors_client.get("/api/v1/gradebook", headers={"Origin": "http://localhost:5173"})
    assert allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"

    ipv6 = cors_client.get("/api/v1/gradebook", headers={"Origin": "http://[::1]:5173"})
    assert ipv6.headers.get("Access-Control-Allow-Origin") == "http://[::1]:5173"

    preflight = cors_client.options(
        "/api/v1/students",
        headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("Access-Control-Allow-Origin") == "https://app.example.com"

    disallowed = cors_client.get("/api/v1/gradebook", headers={"Origin": "https://evil.example"})
    assert disallowed.headers.get("Access-Control-Allow-Origin") is None


def test_database_mode_isolation_via_api_and_cli(db_path, demo_db_path):
    # Populate standard DB
    std_app = create_app({"TESTING": True, "DATABASE_PATH": db_path, "DEMO_MODE": False})
    std_client = std_app.test_client()
    assert std_client.post("/api/v1/students", json={"id": "001", "name": "Real Student"}).status_code == 201

    # Demo config pointing at standard DB is rejected everywhere without modifying data
    mismatched_demo_app = create_app({"TESTING": True, "DATABASE_PATH": db_path, "DEMO_MODE": True})
    mismatched_client = mismatched_demo_app.test_client()

    assert mismatched_client.get("/health").status_code == 503
    assert mismatched_client.get("/api/v1/gradebook").status_code == 503
    assert mismatched_client.post("/api/v1/demo/reset").status_code == 503
    assert mismatched_demo_app.test_cli_runner().invoke(args=["seed-demo"]).exit_code != 0

    # Standard config pointing at demo DB is also rejected
    mismatched_std_app = create_app({"TESTING": True, "DATABASE_PATH": demo_db_path, "DEMO_MODE": False})
    assert mismatched_std_app.test_client().get("/api/v1/gradebook").status_code == 503

    # Original standard records remain intact
    res = std_client.get("/api/v1/gradebook")
    assert res.status_code == 200
    assert res.get_json()["data"]["students"][0]["name"] == "Real Student"


def test_demo_reset_endpoint_and_safe_diagnostic_logging(demo_client, demo_app, monkeypatch, caplog):
    # Reject body on demo reset
    res = demo_client.post("/api/v1/demo/reset", json={"students": []})
    assert res.status_code == 400

    # Valid demo reset
    res = demo_client.post("/api/v1/demo/reset")
    assert res.status_code == 200
    payload = res.get_json()
    assert payload["mode"] == "demo"
    assert payload["analytics"]["totalStudents"] == 12
    assert payload["analytics"]["recordedMarks"] == 57

    # Internal sqlite operational error returns 503 without leaking details
    def broken_snapshot(_conn):
        raise sqlite3.OperationalError("database is locked at /secret/path.sqlite3")

    monkeypatch.setattr("app.get_gradebook_response", broken_snapshot)
    res = demo_client.get("/api/v1/gradebook")
    assert res.status_code == 503
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.get_json() == {
        "error": {
            "code": "database_unavailable",
            "message": "Database is temporarily unavailable.",
        }
    }

    # Unexpected integrity error logs sanitized route template and returns generic 500
    def broken_integrity(_conn, _student_id, _name, original_id=None):
        raise sqlite3.IntegrityError("UNIQUE constraint failed: secret_student_name")

    monkeypatch.setattr("app.save_student", broken_integrity)
    with caplog.at_level(logging.ERROR, logger="app"):
        res = demo_client.put("/api/v1/students/001", json={"id": "001", "name": "Secret Name"})
    assert res.status_code == 500
    assert res.headers.get("Cache-Control") == "no-store"
    assert res.get_json() == {
        "error": {
            "code": "internal_error",
            "message": "An unexpected internal error occurred.",
        }
    }
    assert "IntegrityError" in caplog.text
    assert "/api/v1/students/<student_id>" in caplog.text
    assert "Secret Name" not in caplog.text
    assert "001" not in caplog.text


def test_cli_init_db_and_seed_demo(tmp_path):
    db_file = tmp_path / "cli.sqlite3"
    cli_app = create_app({"DATABASE_PATH": str(db_file), "DEMO_MODE": True})
    runner = cli_app.test_cli_runner()

    init_result = runner.invoke(args=["init-db"])
    assert init_result.exit_code == 0

    # Re-initializing with mismatched mode fails and does not overwrite metadata
    mismatched_cli_app = create_app({"DATABASE_PATH": str(db_file), "DEMO_MODE": False})
    mismatched_runner = mismatched_cli_app.test_cli_runner()
    mismatch_init = mismatched_runner.invoke(args=["init-db"])
    assert mismatch_init.exit_code != 0

    seed_result = runner.invoke(args=["seed-demo"])
    assert seed_result.exit_code == 0

    client = cli_app.test_client()
    res = client.get("/api/v1/gradebook")
    assert res.status_code == 200
    assert res.get_json()["mode"] == "demo"
    assert res.get_json()["analytics"]["totalStudents"] == 12
