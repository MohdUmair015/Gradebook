import sqlite3

from app import create_app


def test_health_endpoint_ok_and_unavailable(tmp_path):
    uninit_path = str(tmp_path / "missing.sqlite3")
    uninit_app = create_app({"TESTING": True, "DATABASE_PATH": uninit_path})
    uninit_client = uninit_app.test_client()

    res = uninit_client.get("/health")
    assert res.status_code == 503
    assert res.get_json() == {"status": "unavailable"}


def test_full_api_lifecycle_and_persistence(client, db_path):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.get_json() == {"status": "ok"}

    # Initial empty gradebook
    res = client.get("/api/v1/gradebook")
    assert res.status_code == 200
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


def test_api_error_handling_validation_and_cors(client):
    # Numeric student ID rejected
    res = client.post("/api/v1/students", json={"id": 1, "name": "Aarav"})
    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "validation_error"

    # Malformed JSON
    res = client.post(
        "/api/v1/students",
        data="{bad json",
        content_type="application/json",
    )
    assert res.status_code == 400
    assert res.get_json()["error"]["code"] == "invalid_json"

    # Unsupported media type
    res = client.post("/api/v1/students", data="plain text", content_type="text/plain")
    assert res.status_code == 415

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

    # 404 & 405
    assert client.get("/api/v1/unknown").status_code == 404
    assert client.patch("/api/v1/students").status_code == 405

    # Demo disabled by default (403)
    res = client.post("/api/v1/demo/reset")
    assert res.status_code == 403

    # CORS allowed vs disallowed
    allowed = client.get("/api/v1/gradebook", headers={"Origin": "http://localhost:5173"})
    assert allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"

    disallowed = client.get("/api/v1/gradebook", headers={"Origin": "https://evil.example"})
    assert disallowed.headers.get("Access-Control-Allow-Origin") is None


def test_demo_reset_endpoint_and_internal_error_masking(demo_client, demo_app, monkeypatch):
    # Reject body on demo reset
    res = demo_client.post("/api/v1/demo/reset", json={"students": []})
    assert res.status_code == 400

    # Valid demo reset
    res = demo_client.post("/api/v1/demo/reset")
    assert res.status_code == 200
    payload = res.get_json()
    assert payload["analytics"]["totalStudents"] == 12
    assert payload["analytics"]["recordedMarks"] == 57

    # Internal sqlite operational error does not leak details
    def broken_snapshot(_conn):
        raise sqlite3.OperationalError("database is locked at /secret/path.sqlite3")

    monkeypatch.setattr("app.get_gradebook_response", broken_snapshot)
    res = demo_client.get("/api/v1/gradebook")
    assert res.status_code == 503
    body = res.get_json()
    assert body == {
        "error": {
            "code": "database_unavailable",
            "message": "Database is temporarily unavailable.",
        }
    }


def test_cli_init_db_and_seed_demo(tmp_path):
    db_file = tmp_path / "cli.sqlite3"
    cli_app = create_app({"DATABASE_PATH": str(db_file), "DEMO_MODE": True})
    runner = cli_app.test_cli_runner()

    init_result = runner.invoke(args=["init-db"])
    assert init_result.exit_code == 0

    seed_result = runner.invoke(args=["seed-demo"])
    assert seed_result.exit_code == 0

    client = cli_app.test_client()
    res = client.get("/api/v1/gradebook")
    assert res.status_code == 200
    assert res.get_json()["analytics"]["totalStudents"] == 12
