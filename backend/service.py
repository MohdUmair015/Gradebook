from datetime import datetime, timezone
from uuid import uuid4

from calculations import academic_summary
from database import verify_database_mode
from validation import (
    GradebookError,
    subject_name_key,
    validate_mark,
    validate_name,
    validate_student_id,
    validate_subject_id,
)

SUBJECT_COLORS = {
    "lavender",
    "mint",
    "pink",
    "peach",
    "blue",
    "yellow",
}


def current_timestamp():
    return (
        datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def require_student(connection, student_id):
    student_id = validate_student_id(student_id)

    student = connection.execute(
        "SELECT * FROM students WHERE id = ?",
        (student_id,),
    ).fetchone()

    if student is None:
        raise GradebookError(
            "Student not found.",
            404,
            "student_not_found",
        )

    return student


def require_subject(connection, subject_id):
    subject_id = validate_subject_id(subject_id)

    subject = connection.execute(
        "SELECT * FROM subjects WHERE id = ?",
        (subject_id,),
    ).fetchone()

    if subject is None:
        raise GradebookError(
            "Subject not found.",
            404,
            "subject_not_found",
        )

    return subject


def require_enrollment(connection, student_id, subject_id):
    enrollment = connection.execute(
        """
        SELECT 1
        FROM enrollments
        WHERE student_id = ?
          AND subject_id = ?
        """,
        (student_id, subject_id),
    ).fetchone()

    if enrollment is None:
        raise GradebookError(
            "The student is not enrolled in this subject.",
            400,
            "not_enrolled",
        )


def save_student(connection, student_id, name, original_id=None):
    student_id = validate_student_id(student_id)

    name = validate_name(name, "Student name")

    if original_id is not None:
        original = require_student(connection, original_id)
        original_id = original["id"]

    existing = connection.execute(
        "SELECT id FROM students WHERE id = ?",
        (student_id,),
    ).fetchone()

    if existing is not None and existing["id"] != original_id:
        raise GradebookError(
            "This student ID is already in use.",
            409,
            "duplicate_student",
        )

    if original_id is None:
        connection.execute(
            """
            INSERT INTO students (
                id,
                name,
                added_at
            )
            VALUES (?, ?, ?)
            """,
            (student_id, name, current_timestamp()),
        )

    else:
        connection.execute(
            """
            UPDATE students
            SET id = ?, name = ?
            WHERE id = ?
            """,
            (student_id, name, original_id),
        )

    return student_id


def delete_student(connection, student_id):
    student = require_student(connection, student_id)

    connection.execute(
        "DELETE FROM students WHERE id = ?",
        (student["id"],),
    )


def ensure_unique_subject_name(connection, name, original_id=None):
    key = subject_name_key(name)

    existing = connection.execute(
        """
        SELECT id FROM subjects
        WHERE name_key = ?
        """,
        (key,),
    ).fetchone()

    if existing is not None and existing["id"] != original_id:
        raise GradebookError(
            "A subject with this name already exists.",
            409,
            "duplicate_subject",
        )

    return key


def insert_subject(
    connection,
    subject_id,
    name,
    area="Academic subject",
    color="lavender",
):
    subject_id = validate_subject_id(subject_id)

    name = validate_name(name, "Subject name")

    area = validate_name(area, "Subject area")

    if not isinstance(color, str) or color not in SUBJECT_COLORS:
        raise GradebookError("Invalid subject color.")

    key = ensure_unique_subject_name(connection, name)

    connection.execute(
        """
        INSERT INTO subjects (
            id,
            name,
            name_key,
            area,
            color
        )
        VALUES (?, ?, ?, ?, ?)
        """,
        (subject_id, name, key, area, color),
    )

    return subject_id


def save_subject(connection, name, original_id=None):
    name = validate_name(name, "Subject name")

    if original_id is None:
        return insert_subject(connection, str(uuid4()), name)

    subject = require_subject(connection, original_id)

    key = ensure_unique_subject_name(
        connection,
        name,
        subject["id"],
    )

    connection.execute(
        """
        UPDATE subjects
        SET name = ?, name_key = ?
        WHERE id = ?
        """,
        (name, key, subject["id"]),
    )

    return subject["id"]


def delete_subject(connection, subject_id):
    subject = require_subject(connection, subject_id)

    connection.execute(
        "DELETE FROM subjects WHERE id = ?",
        (subject["id"],),
    )


def assign_subjects(connection, student_id, subject_ids):
    student = require_student(connection, student_id)

    student_id = student["id"]

    if not isinstance(subject_ids, list):
        raise GradebookError("Subject IDs must be a list.")

    validated_ids = []
    seen = set()

    # Validate every requested subject before
    # modifying any existing enrollments.

    for subject_id in subject_ids:
        subject = require_subject(connection, subject_id)

        subject_id = subject["id"]

        if subject_id in seen:
            raise GradebookError("Duplicate subject assignment.")

        seen.add(subject_id)

        validated_ids.append(subject_id)

    current = connection.execute(
        """
        SELECT subject_id
        FROM enrollments
        WHERE student_id = ?
        """,
        (student_id,),
    ).fetchall()

    current_ids = {row["subject_id"] for row in current}

    removed_ids = current_ids - seen

    # Only remove obsolete enrollments.
    # Retained subjects must retain their marks.

    for subject_id in removed_ids:
        connection.execute(
            """
            DELETE FROM enrollments
            WHERE student_id = ?
              AND subject_id = ?
            """,
            (student_id, subject_id),
        )

    for position, subject_id in enumerate(validated_ids):
        connection.execute(
            """
            INSERT INTO enrollments (
                student_id,
                subject_id,
                position
            )
            VALUES (?, ?, ?)

            ON CONFLICT (
                student_id,
                subject_id
            )

            DO UPDATE SET
                position = excluded.position
            """,
            (student_id, subject_id, position),
        )


def assign_students_to_subject(connection, subject_id, student_ids):
    subject = require_subject(connection, subject_id)

    subject_id = subject["id"]

    if not isinstance(student_ids, list):
        raise GradebookError("Student IDs must be a list.")

    desired_ids = set()

    for student_id in student_ids:
        student = require_student(connection, student_id)

        student_id = student["id"]

        if student_id in desired_ids:
            raise GradebookError("Duplicate student assignment.")

        desired_ids.add(student_id)

    rows = connection.execute(
        """
        SELECT student_id
        FROM enrollments
        WHERE subject_id = ?
        """,
        (subject_id,),
    ).fetchall()

    current_ids = {row["student_id"] for row in rows}

    removed_ids = current_ids - desired_ids
    added_ids = desired_ids - current_ids

    for student_id in sorted(removed_ids):
        connection.execute(
            """
            DELETE FROM enrollments
            WHERE student_id = ?
              AND subject_id = ?
            """,
            (student_id, subject_id),
        )

    for student_id in sorted(added_ids):
        connection.execute(
            """
            INSERT INTO enrollments (
                student_id,
                subject_id,
                position
            )
            VALUES (
                ?, ?,
                (
                    SELECT COALESCE(
                        MAX(position), -1
                    ) + 1
                    FROM enrollments
                    WHERE student_id = ?
                )
            )
            """,
            (student_id, subject_id, student_id),
        )


def upsert_mark(connection, student_id, subject_id, score):
    connection.execute(
        """
        INSERT INTO marks (
            student_id,
            subject_id,
            score
        )
        VALUES (?, ?, ?)

        ON CONFLICT (
            student_id,
            subject_id
        )

        DO UPDATE SET
            score = excluded.score
        """,
        (student_id, subject_id, score),
    )


def save_mark(connection, student_id, subject_id, value):
    student = require_student(connection, student_id)

    subject = require_subject(connection, subject_id)

    student_id = student["id"]
    subject_id = subject["id"]

    require_enrollment(connection, student_id, subject_id)

    score = validate_mark(value)

    upsert_mark(connection, student_id, subject_id, score)


def save_marks(connection, student_id, draft):
    student = require_student(connection, student_id)

    student_id = student["id"]

    if not isinstance(draft, dict):
        raise GradebookError("Bulk marks must be an object.")

    validated_updates = {}

    # First validate the complete submission.
    # No writes occur during this loop.

    for subject_id, value in draft.items():
        subject = require_subject(connection, subject_id)

        subject_id = subject["id"]

        require_enrollment(connection, student_id, subject_id)

        # Blank input means leave unchanged.
        # It does not mean zero or delete.

        if isinstance(value, str) and not value.strip():
            continue

        validated_updates[subject_id] = validate_mark(value)

    # Only write after every field is valid.

    for subject_id, score in validated_updates.items():
        upsert_mark(connection, student_id, subject_id, score)


def delete_mark(connection, student_id, subject_id):
    student = require_student(connection, student_id)

    subject = require_subject(connection, subject_id)

    student_id = student["id"]
    subject_id = subject["id"]

    require_enrollment(connection, student_id, subject_id)

    cursor = connection.execute(
        """
        DELETE FROM marks
        WHERE student_id = ?
          AND subject_id = ?
        """,
        (student_id, subject_id),
    )

    if cursor.rowcount == 0:
        raise GradebookError(
            "Recorded mark not found.",
            404,
            "mark_not_found",
        )


def get_gradebook_data(connection):
    student_rows = connection.execute(
        """
        SELECT id, name, added_at
        FROM students
        ORDER BY rowid
        """
    ).fetchall()

    subject_rows = connection.execute(
        """
        SELECT id, name, area, color
        FROM subjects
        ORDER BY rowid
        """
    ).fetchall()

    students = {
        row["id"]: {
            "id": row["id"],
            "name": row["name"],
            "subjectIds": [],
            "marks": {},
            "addedAt": row["added_at"],
        }
        for row in student_rows
    }

    enrollments = connection.execute(
        """
        SELECT student_id, subject_id
        FROM enrollments
        ORDER BY
            student_id,
            position,
            subject_id
        """
    ).fetchall()

    for enrollment in enrollments:
        students[enrollment["student_id"]]["subjectIds"].append(
            enrollment["subject_id"]
        )

    mark_rows = connection.execute(
        """
        SELECT student_id, subject_id, score
        FROM marks
        """
    ).fetchall()

    for mark in mark_rows:
        students[mark["student_id"]]["marks"][mark["subject_id"]] = (
            mark["score"]
        )

    return {
        "students": list(students.values()),
        "subjects": [dict(row) for row in subject_rows],
    }


def get_gradebook_response(connection):
    data = get_gradebook_data(connection)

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

    return {
        "data": data,
        "analytics": academic_summary(data),
        "mode": row["mode"],
    }


def load_demo_data(connection, fixture, *, demo_enabled, reset=False):
    if not demo_enabled:
        raise GradebookError(
            "Demo operations are disabled.",
            403,
            "demo_disabled",
        )

    verify_database_mode(connection, "demo")

    if reset:
        connection.execute("DELETE FROM students")
        connection.execute("DELETE FROM subjects")

    else:
        student_exists = connection.execute(
            "SELECT 1 FROM students LIMIT 1"
        ).fetchone()

        subject_exists = connection.execute(
            "SELECT 1 FROM subjects LIMIT 1"
        ).fetchone()

        if student_exists or subject_exists:
            raise GradebookError(
                "Demo seeding requires an empty database.",
                409,
                "database_not_empty",
            )

    for subject in fixture["subjects"]:
        insert_subject(
            connection,
            subject["id"],
            subject["name"],
            subject["area"],
            subject["color"],
        )

    for student in fixture["students"]:
        student_id = save_student(
            connection,
            student["id"],
            student["name"],
        )

        added_at = validate_name(student["addedAt"], "Added timestamp")

        connection.execute(
            """
            UPDATE students
            SET added_at = ?
            WHERE id = ?
            """,
            (added_at, student_id),
        )

        assign_subjects(connection, student_id, student["subjectIds"])

        save_marks(connection, student_id, student["marks"])
