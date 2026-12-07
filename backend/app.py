import json
import logging
import os
import re
import sqlite3
import sys
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import (
    BadRequest,
    HTTPException,
    MethodNotAllowed,
    NotFound,
    RequestEntityTooLarge,
    UnsupportedMediaType,
)

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import (
    database_mode,
    initialize_database,
    reject_memory_database,
    transaction,
    verify_database_mode,
)
from service import (
    assign_students_to_subject,
    assign_subjects,
    delete_mark,
    delete_student,
    delete_subject,
    get_gradebook_response,
    load_demo_data,
    save_mark,
    save_marks,
    save_student,
    save_subject,
)
from validation import GradebookError

DEFAULT_STANDARD_DATABASE_PATH = "instance/gradebook.sqlite3"
DEFAULT_DEMO_DATABASE_PATH = "instance/demo.sqlite3"
DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
MAX_REQUEST_BYTES = 1024 * 1024  # 1 MiB
REQUIRED_TABLES = {
    "database_metadata",
    "students",
    "subjects",
    "enrollments",
    "marks",
}

logger = logging.getLogger(__name__)


def resolve_database_path(raw_path):
    path_str = reject_memory_database(raw_path)
    path = Path(path_str)
    if not path.is_absolute():
        path = BACKEND_DIR / path
    return str(path.resolve())


def parse_allowed_origins(raw_origins):
    if isinstance(raw_origins, (list, tuple)):
        values = raw_origins
    elif isinstance(raw_origins, str):
        values = raw_origins.split(",")
    else:
        raise ValueError("Invalid CORS configuration.")

    origins = []

    for value in values:
        if not isinstance(value, str):
            raise ValueError("Invalid CORS origin.")

        origin = value.strip()

        if not origin:
            continue

        parsed = urlsplit(origin)

        if (
            parsed.scheme not in ("http", "https")
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path
            or parsed.query
            or parsed.fragment
            or any(c.isspace() for c in origin)
            or any(c in origin for c in "*{}\\")
        ):
            raise ValueError("CORS requires an exact HTTP or HTTPS origin.")

        port = parsed.port
        if (parsed.scheme == "http" and port == 80) or (
            parsed.scheme == "https" and port == 443
        ):
            port = None

        host = parsed.hostname

        if ":" in host:
            host = f"[{host}]"
        elif not re.fullmatch(r"[A-Za-z0-9.-]+", host):
            raise ValueError("Invalid origin hostname.")

        normalized = f"{parsed.scheme}://{host}"

        if port is not None:
            normalized += f":{port}"

        if normalized not in origins:
            origins.append(normalized)

    return origins


def parse_bool(value):
    if isinstance(value, bool):
        return value
    if not isinstance(value, str):
        raise ValueError("Invalid boolean configuration value.")
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(f"Invalid boolean configuration value: {value!r}")


def load_demo_fixture():
    fixture_path = BACKEND_DIR / "demo_data.json"
    return json.loads(fixture_path.read_text(encoding="utf-8"))


def error_response(code, message, status):
    return jsonify({"error": {"code": code, "message": message}}), status


def log_sanitized_error(exc):
    diagnostic_id = uuid4().hex[:12]
    route = request.url_rule.rule if request.url_rule else request.endpoint
    logger.error(
        "Unhandled error diagnostic_id=%s method=%s route=%s exception=%s",
        diagnostic_id,
        request.method,
        route,
        type(exc).__name__,
    )
    return diagnostic_id


def parse_json_body(required_fields):
    if not request.is_json:
        raise GradebookError(
            "Content-Type must be application/json.",
            415,
            "unsupported_media_type",
        )

    try:
        payload = request.get_json(silent=False)
    except BadRequest as exc:
        raise GradebookError(
            "Malformed JSON request body.",
            400,
            "invalid_json",
        ) from exc

    if not isinstance(payload, dict):
        raise GradebookError(
            "Request body must be a JSON object.",
            400,
            "validation_error",
        )

    expected = set(required_fields)
    received = set(payload.keys())

    missing = sorted(expected - received)
    if missing:
        raise GradebookError(
            f"Missing required field(s): {', '.join(missing)}.",
            400,
            "missing_field",
        )

    unexpected = sorted(received - expected)
    if unexpected:
        raise GradebookError(
            f"Unexpected field(s): {', '.join(unexpected)}.",
            400,
            "unexpected_fields",
        )

    return payload


def create_app(test_config=None):
    app = Flask(__name__)

    if test_config and "DEMO_MODE" in test_config:
        demo_mode = parse_bool(test_config["DEMO_MODE"])
    else:
        demo_mode = parse_bool(os.environ.get("GRADEBOOK_DEMO_MODE", "false"))

    if test_config and "DATABASE_PATH" in test_config:
        raw_db_path = test_config["DATABASE_PATH"]
    else:
        env_db_path = os.environ.get("GRADEBOOK_DATABASE_PATH")
        if env_db_path is not None and env_db_path.strip():
            raw_db_path = env_db_path
        else:
            raw_db_path = (
                DEFAULT_DEMO_DATABASE_PATH
                if demo_mode
                else DEFAULT_STANDARD_DATABASE_PATH
            )

    if test_config and "ALLOWED_ORIGINS" in test_config:
        raw_origins = test_config["ALLOWED_ORIGINS"]
    else:
        raw_origins = os.environ.get(
            "GRADEBOOK_ALLOWED_ORIGINS",
            DEFAULT_ALLOWED_ORIGINS,
        )

    app.config.update(
        DATABASE_PATH=resolve_database_path(raw_db_path),
        ALLOWED_ORIGINS=parse_allowed_origins(raw_origins),
        DEMO_MODE=demo_mode,
        MAX_CONTENT_LENGTH=MAX_REQUEST_BYTES,
    )

    if test_config:
        for key, value in test_config.items():
            if key not in {"DATABASE_PATH", "ALLOWED_ORIGINS", "DEMO_MODE"}:
                app.config[key] = value

    exact_origins = [
        re.compile(r"\A" + re.escape(origin) + r"\Z")
        for origin in app.config["ALLOWED_ORIGINS"]
    ]

    CORS(
        app,
        resources={r"/api/*": {"origins": exact_origins}},
    )

    def expected_db_mode():
        return database_mode(app.config["DEMO_MODE"])

    @app.after_request
    def disable_api_caching(response):
        if request.path.startswith("/api/v1"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.errorhandler(GradebookError)
    def handle_gradebook_error(exc):
        return error_response(exc.code, exc.message, exc.status)

    @app.errorhandler(RequestEntityTooLarge)
    def handle_request_too_large(_exc):
        return error_response(
            "payload_too_large",
            "Request body exceeds the 1 MiB size limit.",
            413,
        )

    @app.errorhandler(UnsupportedMediaType)
    def handle_unsupported_media_type(_exc):
        return error_response(
            "unsupported_media_type",
            "Content-Type must be application/json.",
            415,
        )

    @app.errorhandler(NotFound)
    def handle_not_found(_exc):
        return error_response(
            "not_found",
            "Resource not found.",
            404,
        )

    @app.errorhandler(MethodNotAllowed)
    def handle_method_not_allowed(_exc):
        return error_response(
            "method_not_allowed",
            "HTTP method is not allowed for this endpoint.",
            405,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc):
        return error_response(
            "http_error",
            exc.description or "HTTP error.",
            exc.code or 500,
        )

    @app.errorhandler(sqlite3.OperationalError)
    def handle_sqlite_operational_error(_exc):
        return error_response(
            "database_unavailable",
            "Database is temporarily unavailable.",
            503,
        )

    @app.errorhandler(sqlite3.IntegrityError)
    def handle_sqlite_integrity_error(exc):
        log_sanitized_error(exc)
        return error_response(
            "internal_error",
            "An unexpected internal error occurred.",
            500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(exc):
        log_sanitized_error(exc)
        return error_response(
            "internal_error",
            "An unexpected internal error occurred.",
            500,
        )

    @app.get("/health")
    def health_check():
        db_path = app.config["DATABASE_PATH"]
        if not Path(db_path).exists():
            return jsonify({"status": "unavailable"}), 503

        try:
            with transaction(db_path, write=False) as connection:
                rows = connection.execute(
                    """
                    SELECT name
                    FROM sqlite_master
                    WHERE type = 'table'
                    """
                ).fetchall()
                tables = {row["name"] for row in rows}
                if not REQUIRED_TABLES.issubset(tables):
                    return jsonify({"status": "unavailable"}), 503
                verify_database_mode(connection, expected_db_mode())
        except (sqlite3.Error, GradebookError):
            return jsonify({"status": "unavailable"}), 503

        return jsonify({"status": "ok"}), 200

    @app.get("/api/v1/gradebook")
    def get_gradebook():
        with transaction(app.config["DATABASE_PATH"], write=False) as connection:
            verify_database_mode(connection, expected_db_mode())
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.post("/api/v1/students")
    def create_student():
        payload = parse_json_body(("id", "name"))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_student(connection, payload["id"], payload["name"])
            response = get_gradebook_response(connection)
        return jsonify(response), 201

    @app.put("/api/v1/students/<student_id>")
    def update_student(student_id):
        payload = parse_json_body(("id", "name"))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_student(
                connection,
                payload["id"],
                payload["name"],
                original_id=student_id,
            )
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.delete("/api/v1/students/<student_id>")
    def remove_student(student_id):
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            delete_student(connection, student_id)
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.post("/api/v1/subjects")
    def create_subject():
        payload = parse_json_body(("name",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_subject(connection, payload["name"])
            response = get_gradebook_response(connection)
        return jsonify(response), 201

    @app.put("/api/v1/subjects/<subject_id>")
    def update_subject(subject_id):
        payload = parse_json_body(("name",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_subject(
                connection,
                payload["name"],
                original_id=subject_id,
            )
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.delete("/api/v1/subjects/<subject_id>")
    def remove_subject(subject_id):
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            delete_subject(connection, subject_id)
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.put("/api/v1/students/<student_id>/subjects")
    def replace_student_subjects(student_id):
        payload = parse_json_body(("subjectIds",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            assign_subjects(connection, student_id, payload["subjectIds"])
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.put("/api/v1/subjects/<subject_id>/students")
    def replace_subject_students(subject_id):
        payload = parse_json_body(("studentIds",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            assign_students_to_subject(connection, subject_id, payload["studentIds"])
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.put("/api/v1/students/<student_id>/marks/<subject_id>")
    def upsert_student_mark(student_id, subject_id):
        payload = parse_json_body(("value",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_mark(connection, student_id, subject_id, payload["value"])
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.patch("/api/v1/students/<student_id>/marks")
    def patch_student_marks(student_id):
        payload = parse_json_body(("marks",))
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            save_marks(connection, student_id, payload["marks"])
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.delete("/api/v1/students/<student_id>/marks/<subject_id>")
    def remove_student_mark(student_id, subject_id):
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            verify_database_mode(connection, expected_db_mode())
            delete_mark(connection, student_id, subject_id)
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.post("/api/v1/demo/reset")
    def reset_demo():
        if request.get_data(cache=False):
            raise GradebookError(
                "Demo reset does not accept a request body.",
                400,
                "unexpected_body",
            )
        fixture = load_demo_fixture()
        with transaction(app.config["DATABASE_PATH"], write=True) as connection:
            load_demo_data(
                connection,
                fixture,
                demo_enabled=app.config["DEMO_MODE"],
                reset=True,
            )
            response = get_gradebook_response(connection)
        return jsonify(response), 200

    @app.cli.command("init-db")
    def init_db_command():
        """Initialize the SQLite database schema."""
        db_path = app.config["DATABASE_PATH"]
        initialize_database(db_path, demo_enabled=app.config["DEMO_MODE"])
        print(f"Initialized {expected_db_mode()} database at {db_path}")

    @app.cli.command("seed-demo")
    def seed_demo_command():
        """Seed the database with the fictional demo dataset."""
        db_path = app.config["DATABASE_PATH"]
        fixture = load_demo_fixture()
        with transaction(db_path, write=True) as connection:
            load_demo_data(
                connection,
                fixture,
                demo_enabled=app.config["DEMO_MODE"],
                reset=False,
            )
        print(f"Seeded demo dataset into {db_path}")

    return app


app = create_app()
