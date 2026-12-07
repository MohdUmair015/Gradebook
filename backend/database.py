import sqlite3
from contextlib import contextmanager
from pathlib import Path

from validation import GradebookError

ACADEMIC_TABLES = ("students", "subjects", "enrollments", "marks")


def reject_memory_database(database_path):
    path_str = str(database_path).strip()
    if not path_str or path_str == ":memory:" or path_str.startswith("file::memory:"):
        raise ValueError("In-memory SQLite databases (:memory:) are not supported.")
    return path_str


def database_mode(demo_enabled):
    return "demo" if demo_enabled else "standard"


def verify_database_mode(connection, expected_mode):
    row = connection.execute(
        """
        SELECT mode
        FROM database_metadata
        WHERE id = 1
        """
    ).fetchone()

    if row is None:
        raise GradebookError(
            "Database mode has not been initialized.",
            503,
            "database_uninitialized",
        )

    if row["mode"] != expected_mode:
        raise GradebookError(
            "Database mode does not match configuration.",
            503,
            "database_mode_mismatch",
        )


def connect_database(database_path):
    path_str = reject_memory_database(database_path)

    connection = sqlite3.connect(
        path_str,
        timeout=5,
        isolation_level=None,
    )

    connection.row_factory = sqlite3.Row

    connection.execute("PRAGMA foreign_keys = ON")

    return connection


def initialize_database(database_path, *, demo_enabled=False):
    path_str = reject_memory_database(database_path)
    Path(path_str).parent.mkdir(parents=True, exist_ok=True)

    schema_path = Path(__file__).with_name("schema.sql")
    schema = schema_path.read_text(encoding="utf-8")

    expected_mode = database_mode(demo_enabled)
    connection = connect_database(path_str)

    try:
        connection.execute("BEGIN IMMEDIATE")

        existing_tables = {
            row["name"]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }

        has_academic_tables = any(
            table in existing_tables for table in ACADEMIC_TABLES
        )
        has_metadata_table = "database_metadata" in existing_tables

        for statement in schema.split(";"):
            stmt = statement.strip()
            if stmt:
                connection.execute(stmt)

        metadata_row = connection.execute(
            "SELECT mode FROM database_metadata WHERE id = 1"
        ).fetchone()

        if metadata_row is None:
            if has_academic_tables and not has_metadata_table:
                raise GradebookError(
                    "Existing database has no mode metadata; explicit operator-reviewed migration or recreation is required.",
                    503,
                    "database_uninitialized",
                )
            if has_academic_tables:
                raise GradebookError(
                    "Existing database has no mode metadata; explicit operator-reviewed migration or recreation is required.",
                    503,
                    "database_uninitialized",
                )
            connection.execute(
                "INSERT INTO database_metadata (id, mode) VALUES (1, ?)",
                (expected_mode,),
            )

        verify_database_mode(connection, expected_mode)

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


@contextmanager
def transaction(database_path, *, write=False):
    connection = connect_database(database_path)

    try:
        if write:
            connection.execute("BEGIN IMMEDIATE")
        else:
            connection.execute("BEGIN")

        yield connection

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()
