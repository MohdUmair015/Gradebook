import sqlite3
from contextlib import contextmanager
from pathlib import Path


def connect_database(database_path):
    connection = sqlite3.connect(
        database_path,
        timeout=5,
        isolation_level=None,
    )

    connection.row_factory = sqlite3.Row

    connection.execute("PRAGMA foreign_keys = ON")

    return connection


def initialize_database(database_path):
    if str(database_path) != ":memory:":
        Path(database_path).parent.mkdir(parents=True, exist_ok=True)

    schema_path = Path(__file__).with_name("schema.sql")

    schema = schema_path.read_text(encoding="utf-8")

    connection = connect_database(database_path)

    try:
        connection.executescript(
            "BEGIN IMMEDIATE;\n" + schema + "\nCOMMIT;"
        )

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
