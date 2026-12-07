import sqlite3

import pytest

from database import connect_database, initialize_database, transaction
from service import (
    assign_students_to_subject,
    assign_subjects,
    delete_mark,
    delete_student,
    delete_subject,
    get_gradebook_data,
    get_gradebook_response,
    load_demo_data,
    save_mark,
    save_marks,
    save_student,
    save_subject,
)
from validation import GradebookError


def test_student_crud_and_id_change_preserves_records(db_path):
    with transaction(db_path, write=True) as conn:
        math_id = save_subject(conn, "Mathematics")
        save_student(conn, " 001 ", "  Aarav Sharma ")
        assign_subjects(conn, "001", [math_id])
        save_mark(conn, "001", math_id, 92)

        before = get_gradebook_data(conn)["students"][0]
        assert before["id"] == "001"
        assert before["name"] == "Aarav Sharma"
        original_added_at = before["addedAt"]

        save_student(conn, "009", "Aarav S.", original_id="001")
        after = get_gradebook_data(conn)["students"][0]
        assert after["id"] == "009"
        assert after["name"] == "Aarav S."
        assert after["addedAt"] == original_added_at
        assert after["subjectIds"] == [math_id]
        assert after["marks"] == {math_id: 92.0}

        with pytest.raises(GradebookError) as dup_err:
            save_student(conn, "009", "Another")
        assert dup_err.value.status == 409

        save_student(conn, "010", "Second Student")
        with pytest.raises(GradebookError) as conflict_err:
            save_student(conn, "009", "Second Student", original_id="010")
        assert conflict_err.value.status == 409

        delete_student(conn, "009")
        assert [s["id"] for s in get_gradebook_data(conn)["students"]] == ["010"]

        with pytest.raises(GradebookError) as missing_err:
            delete_student(conn, "999")
        assert missing_err.value.status == 404


def test_subject_crud_and_cascade_delete(db_path):
    with transaction(db_path, write=True) as conn:
        subj_id = save_subject(conn, "Mathematics")
        with pytest.raises(GradebookError) as empty_err:
            save_subject(conn, "   ")
        assert empty_err.value.status == 400

        with pytest.raises(GradebookError) as dup_err:
            save_subject(conn, "MATHEMATICS")
        assert dup_err.value.status == 409

        edited_id = save_subject(conn, "Applied Mathematics", original_id=subj_id)
        assert edited_id == subj_id

        save_student(conn, "001", "Aarav")
        assign_subjects(conn, "001", [subj_id])
        save_mark(conn, "001", subj_id, 80)

        subject = get_gradebook_data(conn)["subjects"][0]
        assert subject == {
            "id": subj_id,
            "name": "Applied Mathematics",
            "area": "Academic subject",
            "color": "lavender",
        }

        delete_subject(conn, subj_id)
        data = get_gradebook_data(conn)
        assert data["subjects"] == []
        assert data["students"][0]["subjectIds"] == []
        assert data["students"][0]["marks"] == {}


def test_enrollment_ordering_reassignment_and_atomic_validation(db_path):
    with transaction(db_path, write=True) as conn:
        s1 = save_subject(conn, "Math")
        s2 = save_subject(conn, "Science")
        s3 = save_subject(conn, "History")
        save_student(conn, "001", "Aarav")

        assign_subjects(conn, "001", [s2, s1, s3])
        save_mark(conn, "001", s1, 88)
        save_mark(conn, "001", s2, 77)
        save_mark(conn, "001", s3, 66)

        # Reorder and remove s3 while retaining s1 and s2 marks
        assign_subjects(conn, "001", [s1, s2])
        student = get_gradebook_data(conn)["students"][0]
        assert student["subjectIds"] == [s1, s2]
        assert student["marks"] == {s1: 88.0, s2: 77.0}

        # Reject duplicate or nonexistent without modifying current enrollments
        with pytest.raises(GradebookError):
            assign_subjects(conn, "001", [s1, s1])
        with pytest.raises(GradebookError):
            assign_subjects(conn, "001", [s1, "nonexistent"])
        assert get_gradebook_data(conn)["students"][0]["subjectIds"] == [s1, s2]

        # Empty list removes all enrollments and marks
        assign_subjects(conn, "001", [])
        student = get_gradebook_data(conn)["students"][0]
        assert student["subjectIds"] == []
        assert student["marks"] == {}


def test_marks_and_bulk_marks_atomicity_and_deletion(db_path):
    with transaction(db_path, write=True) as conn:
        s1 = save_subject(conn, "Math")
        s2 = save_subject(conn, "Science")
        s3 = save_subject(conn, "History")
        save_student(conn, "001", "Aarav")
        assign_subjects(conn, "001", [s1, s2])

        save_mark(conn, "001", s1, 0)
        save_mark(conn, "001", s2, 95.5)

        # Blank preserves existing mark; zero remains present
        save_marks(conn, "001", {s1: "", s2: 100})
        marks = get_gradebook_data(conn)["students"][0]["marks"]
        assert marks == {s1: 0.0, s2: 100.0}

        # Blank for non-enrolled subject is rejected
        with pytest.raises(GradebookError):
            save_marks(conn, "001", {s3: ""})

        # Invalid value in batch rejects entire batch without partial write
        with pytest.raises(GradebookError):
            save_marks(conn, "001", {s1: 55, s2: 105})
        assert get_gradebook_data(conn)["students"][0]["marks"] == {s1: 0.0, s2: 100.0}

        # Explicit deletion removes recorded mark
        delete_mark(conn, "001", s1)
        assert get_gradebook_data(conn)["students"][0]["marks"] == {s2: 100.0}

        with pytest.raises(GradebookError) as missing_mark:
            delete_mark(conn, "001", s1)
        assert missing_mark.value.status == 404


def test_database_constraints_persistence_and_rollback(db_path):
    conn = connect_database(db_path)
    try:
        fk = conn.execute("PRAGMA foreign_keys").fetchone()[0]
        assert fk == 1

        # Cannot insert mark without enrollment
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO marks (student_id, subject_id, score) VALUES ('001', 'math', 50)"
            )
    finally:
        conn.close()

    with transaction(db_path, write=True) as conn:
        s1 = save_subject(conn, "Math")
        save_student(conn, "001", "Aarav")
        assign_subjects(conn, "001", [s1])

        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO marks (student_id, subject_id, score) VALUES (?, ?, ?)",
                ("001", s1, 101),
            )

    # Deliberately induced failure rolls back transaction
    with pytest.raises(RuntimeError):
        with transaction(db_path, write=True) as conn:
            save_mark(conn, "001", s1, 88)
            raise RuntimeError("Simulated crash")

    with transaction(db_path, write=False) as conn:
        assert get_gradebook_data(conn)["students"][0]["marks"] == {}

    # Re-initializing does not overwrite existing records
    initialize_database(db_path)
    with transaction(db_path, write=False) as conn:
        assert len(get_gradebook_data(conn)["students"]) == 1


def test_demo_seeding_reset_and_rollback(demo_db_path, demo_fixture):
    with transaction(demo_db_path, write=True) as conn:
        with pytest.raises(GradebookError) as disabled_err:
            load_demo_data(conn, demo_fixture, demo_enabled=False)
        assert disabled_err.value.status == 403

        load_demo_data(conn, demo_fixture, demo_enabled=True, reset=False)
        summary = get_gradebook_response(conn)["analytics"]
        assert summary["totalStudents"] == 12
        assert summary["totalSubjects"] == 6
        assert summary["recordedMarks"] == 57
        assert summary["completeResults"] == 8
        assert summary["studentsWithMarks"] == 11
        assert round(summary["overallAverage"], 1) == 85.5

        with pytest.raises(GradebookError) as nonempty_err:
            load_demo_data(conn, demo_fixture, demo_enabled=True, reset=False)
        assert nonempty_err.value.status == 409

    # Failed reset rolls back deletions and preserves existing data
    bad_fixture = {
        "subjects": [{"id": "bad", "name": "Bad", "area": "Area", "color": "invalid_color"}],
        "students": [],
    }
    with pytest.raises(GradebookError):
        with transaction(demo_db_path, write=True) as conn:
            load_demo_data(conn, bad_fixture, demo_enabled=True, reset=True)

    with transaction(demo_db_path, write=False) as conn:
        assert len(get_gradebook_data(conn)["students"]) == 12


def test_database_mode_isolation_and_untagged_schema_safety(tmp_path, db_path, demo_db_path, demo_fixture):
    # Standard database with student records cannot be accessed, seeded, or reset in demo mode
    with transaction(db_path, write=True) as conn:
        save_student(conn, "001", "Real Student")

    with pytest.raises(GradebookError) as mismatch_err:
        with transaction(db_path, write=True) as conn:
            load_demo_data(conn, demo_fixture, demo_enabled=True, reset=True)
    assert mismatch_err.value.code == "database_mode_mismatch"

    with transaction(db_path, write=False) as conn:
        students = get_gradebook_data(conn)["students"]
        assert len(students) == 1
        assert students[0]["name"] == "Real Student"

    # Reinitializing with matching mode preserves records; mismatched mode fails and rolls back
    initialize_database(db_path, demo_enabled=False)
    with transaction(db_path, write=False) as conn:
        assert get_gradebook_data(conn)["students"][0]["name"] == "Real Student"

    with pytest.raises(GradebookError) as reinit_mismatch:
        initialize_database(db_path, demo_enabled=True)
    assert reinit_mismatch.value.code == "database_mode_mismatch"
    with transaction(db_path, write=False) as conn:
        mode = conn.execute("SELECT mode FROM database_metadata WHERE id = 1").fetchone()["mode"]
        assert mode == "standard"
        assert get_gradebook_data(conn)["students"][0]["name"] == "Real Student"

    with pytest.raises(GradebookError) as demo_reinit_mismatch:
        initialize_database(demo_db_path, demo_enabled=False)
    assert demo_reinit_mismatch.value.code == "database_mode_mismatch"
    with transaction(demo_db_path, write=False) as conn:
        mode = conn.execute("SELECT mode FROM database_metadata WHERE id = 1").fetchone()["mode"]
        assert mode == "demo"

    # Untagged pre-existing database fails safely without deleting or classifying as demo
    legacy_path = str(tmp_path / "legacy.sqlite3")
    raw_conn = sqlite3.connect(legacy_path)
    try:
        raw_conn.execute("CREATE TABLE students (id TEXT PRIMARY KEY, name TEXT NOT NULL, added_at TEXT NOT NULL)")
        raw_conn.execute("INSERT INTO students (id, name, added_at) VALUES ('001', 'Legacy Student', '2026-01-01T00:00:00Z')")
        raw_conn.commit()
    finally:
        raw_conn.close()

    with pytest.raises(GradebookError) as untagged_err:
        initialize_database(legacy_path, demo_enabled=True)
    assert untagged_err.value.code == "database_uninitialized"

    verify_conn = connect_database(legacy_path)
    try:
        row = verify_conn.execute("SELECT name FROM students WHERE id = '001'").fetchone()
        assert row["name"] == "Legacy Student"
    finally:
        verify_conn.close()


def test_in_memory_database_is_rejected():
    with pytest.raises(ValueError):
        connect_database(":memory:")
    with pytest.raises(ValueError):
        initialize_database(":memory:")
    with pytest.raises(ValueError):
        with transaction(":memory:"):
            pass


def test_assign_students_to_subject_atomic_and_rollback(db_path):
    with transaction(db_path, write=True) as conn:
        math_id = save_subject(conn, "Mathematics")
        sci_id = save_subject(conn, "Science")
        save_student(conn, "001", "Aarav")
        save_student(conn, "002", "Olivia")
        save_student(conn, "003", "Ethan")

        assign_subjects(conn, "001", [sci_id, math_id])
        save_mark(conn, "001", sci_id, 75)
        save_mark(conn, "001", math_id, 90)
        assign_subjects(conn, "002", [math_id])
        save_mark(conn, "002", math_id, 85)

        # Replace math enrollments: keep 001 (retains mark & position), remove 002, add 003
        assign_students_to_subject(conn, math_id, ["001", "003"])
        data = get_gradebook_data(conn)
        by_id = {s["id"]: s for s in data["students"]}
        assert by_id["001"]["subjectIds"] == [sci_id, math_id]
        assert by_id["001"]["marks"] == {sci_id: 75.0, math_id: 90.0}
        assert by_id["002"]["subjectIds"] == []
        assert by_id["002"]["marks"] == {}
        assert by_id["003"]["subjectIds"] == [math_id]

        # Duplicate or nonexistent student rejects before any writes
        with pytest.raises(GradebookError):
            assign_students_to_subject(conn, math_id, ["001", "001"])
        with pytest.raises(GradebookError):
            assign_students_to_subject(conn, math_id, ["002", "999"])
        with pytest.raises(GradebookError):
            assign_students_to_subject(conn, math_id, "001")

        # State unchanged after rejections
        by_id_after = {s["id"]: s for s in get_gradebook_data(conn)["students"]}
        assert by_id_after["003"]["subjectIds"] == [math_id]

        # Empty list removes all enrollments for math only; unrelated sci enrollment/mark preserved
        assign_students_to_subject(conn, math_id, [])
        by_id_empty = {s["id"]: s for s in get_gradebook_data(conn)["students"]}
        assert by_id_empty["001"]["subjectIds"] == [sci_id]
        assert by_id_empty["001"]["marks"] == {sci_id: 75.0}
        assert by_id_empty["003"]["subjectIds"] == []

    # Rollback on induced exception after assign_students_to_subject
    with pytest.raises(RuntimeError):
        with transaction(db_path, write=True) as conn:
            assign_students_to_subject(conn, math_id, ["001", "002"])
            raise RuntimeError("Simulated crash")

    with transaction(db_path, write=False) as conn:
        by_id_rolled_back = {s["id"]: s for s in get_gradebook_data(conn)["students"]}
        assert by_id_rolled_back["001"]["subjectIds"] == [sci_id]
        assert by_id_rolled_back["002"]["subjectIds"] == []
