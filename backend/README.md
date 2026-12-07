# Gradebook — Python Backend

Standalone Flask + SQLite REST API for the Gradebook Student Management System.

## Requirements

- Python 3.11 or newer (verified on Python 3.14.7)
- Flask, Flask-CORS, and Python's built-in `sqlite3` module
- `pytest` for running the test suite

## Local Installation & Virtual Environment Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```

For production-only dependencies without `pytest`:

```bash
pip install -r requirements.txt
```

## Configuration Variables

Export environment variables in your shell before running Flask commands. (Flask does not automatically load `.env` files unless `python-dotenv` is installed separately; `.env.example` is provided as a reference template.)

| Variable | Default | Description |
|---|---|---|
| `GRADEBOOK_DATABASE_PATH` | `instance/gradebook.sqlite3` (standard) or `instance/demo.sqlite3` (demo) | SQLite file path. Relative paths are resolved against `backend/`. `:memory:` is rejected. |
| `GRADEBOOK_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated exact HTTP/HTTPS origins (no wildcards, paths, credentials, queries, or fragments). |
| `GRADEBOOK_DEMO_MODE` | `false` | Enables demo seeding/reset when `true`. Invalid values fail startup rather than defaulting to `false`. |

## Database Initialization & Mode Safeguards

Database initialization is explicit and non-destructive. Parent directories are created automatically, and `database_metadata` records the database mode (`standard` or `demo`) atomically with the schema:

- Repeated `init-db` preserves the stored mode and all existing records without silently switching modes.
- Every `/api/v1` transaction, `/health` check, and demo CLI command verifies that the stored mode matches `GRADEBOOK_DEMO_MODE`. Mismatches return `503` (`database_mode_mismatch`).
- If a pre-existing database has academic tables without `database_metadata`, initialization fails safely (`database_uninitialized`) and requires explicit, operator-reviewed migration or recreation.

### Standard mode initialization and startup

```bash
cd backend
export GRADEBOOK_DEMO_MODE=false
export GRADEBOOK_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
.venv/bin/flask --app app init-db
.venv/bin/flask --app app run --host 127.0.0.1 --port 5055
```

### Complete demo-mode setup, seeding, and startup

Use the same shell configuration for initialization, seeding, and starting the server (defaults to `instance/demo.sqlite3`):

```bash
cd backend
export GRADEBOOK_DEMO_MODE=true
export GRADEBOOK_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
.venv/bin/flask --app app init-db
.venv/bin/flask --app app seed-demo
.venv/bin/flask --app app run --host 127.0.0.1 --port 5055
```

## Running Tests

```bash
cd backend
.venv/bin/pytest -v
```

## Database Schema & Relationships

Defined in `schema.sql` with `PRAGMA foreign_keys = ON` enforced on every connection:

- **`database_metadata`**: single-row table (`id = 1`) storing `mode` (`'standard'` or `'demo'`).
- **`students`**: `id` (digit-only `TEXT PRIMARY KEY`, max 32 digits), `name` (non-empty trimmed `TEXT`, max 120 chars, no control chars), `added_at` (`TEXT`).
- **`subjects`**: `id` (`TEXT PRIMARY KEY`), `name` (`TEXT`), `name_key` (`TEXT UNIQUE`, Unicode casefolded), `area` (`TEXT`), `color` (`lavender | mint | pink | peach | blue | yellow`).
- **`enrollments`**: `(student_id, subject_id)` composite primary key with `position` (`INTEGER >= 0`) and `ON DELETE CASCADE ON UPDATE CASCADE` referencing `students(id)` and `subjects(id)`.
- **`marks`**: `(student_id, subject_id)` composite primary key with `score` (`REAL` between `0` and `100`) and composite `FOREIGN KEY (student_id, subject_id) REFERENCES enrollments(student_id, subject_id) ON DELETE CASCADE ON UPDATE CASCADE`.
- **`idx_enrollments_subject`**: index on `enrollments(subject_id)`.

## API Endpoints

All endpoints under `/api/v1` return `{ "data": ..., "analytics": ..., "mode": "standard" | "demo" }` on success.

| Method | Endpoint | Description | Success Status |
|---|---|---|---|
| `GET` | `/health` | Checks DB accessibility and initialized tables (`ok` / `unavailable`) | `200` / `503` |
| `GET` | `/api/v1/gradebook` | Returns full gradebook snapshot and analytics | `200` |
| `POST` | `/api/v1/students` | Create student (`{"id", "name"}`) | `201` |
| `PUT` | `/api/v1/students/<id>` | Update student ID/name (`{"id", "name"}`) | `200` |
| `DELETE` | `/api/v1/students/<id>` | Delete student and cascade enrollments/marks | `200` |
| `POST` | `/api/v1/subjects` | Create subject (`{"name"}`) | `201` |
| `PUT` | `/api/v1/subjects/<id>` | Rename subject (`{"name"}`) | `200` |
| `DELETE` | `/api/v1/subjects/<id>` | Delete subject and cascade enrollments/marks | `200` |
| `PUT` | `/api/v1/students/<id>/subjects` | Replace student enrollments (`{"subjectIds": [...]}`) | `200` |
| `PUT` | `/api/v1/subjects/<id>/students` | Atomically replace subject enrollments (`{"studentIds": [...]}`) | `200` |
| `PUT` | `/api/v1/students/<id>/marks/<subjectId>` | Save or update a single mark (`{"value": ...}`) | `200` |
| `PATCH` | `/api/v1/students/<id>/marks` | Bulk update marks (`{"marks": {...}}`); blank string leaves unchanged | `200` |
| `DELETE` | `/api/v1/students/<id>/marks/<subjectId>` | Explicitly delete a recorded mark | `200` |
| `POST` | `/api/v1/demo/reset` | Reset DB to `demo_data.json` (requires `GRADEBOOK_DEMO_MODE=true`) | `200` |

### Example Requests

```bash
# Create a student
curl -X POST http://127.0.0.1:5055/api/v1/students \
  -H "Content-Type: application/json" \
  -d '{"id":"001","name":"Aarav Sharma"}'

# Create a subject
curl -X POST http://127.0.0.1:5055/api/v1/subjects \
  -H "Content-Type: application/json" \
  -d '{"name":"Mathematics"}'

# Assign subjects
curl -X PUT http://127.0.0.1:5055/api/v1/students/001/subjects \
  -H "Content-Type: application/json" \
  -d '{"subjectIds":["<subject-uuid>"]}'

# Save a mark
curl -X PUT http://127.0.0.1:5055/api/v1/students/001/marks/<subject-uuid> \
  -H "Content-Type: application/json" \
  -d '{"value":85}'
```

## Error Handling

Errors return structured JSON without exposing SQL statements, file paths, or stack traces:

```json
{
  "error": {
    "code": "duplicate_student",
    "message": "This student ID is already in use."
  }
}
```

Supported status codes: `400` (validation/malformed JSON), `403` (demo disabled), `404` (missing record/route), `405` (method not allowed), `409` (duplicate/conflict), `413` (>1 MiB payload), `415` (non-JSON body), `500` (internal error), `503` (DB unavailable/uninitialized/mode mismatch).

All `/api/v1` responses (including errors) include `Cache-Control: no-store`.

## Academic Calculation Rules

- **Zero vs Missing**: `0` is a valid recorded mark and is included in totals and averages; unrecorded subjects are absent from `marks` and excluded from averages.
- **Null Averages**: When no marks are recorded for a student, subject, or class, the average is `null` (not `0`).
- **Completion**: `complete` is `true` only when `enrolled > 0` and `recorded == enrolled`.
- **Weighted Overall Average**: `overallAverage` divides the sum of all recorded marks across all enrolled student-subject pairs by the total count of recorded marks.
- **No Rounding**: Raw floating-point averages are returned without internal rounding; no letter grades or GPA scales are applied.

## Persistence & Transaction Behaviour

- Each request opens a fresh SQLite connection via `transaction(database_path, write=...)` and closes it in `finally`.
- Read endpoints use `BEGIN` transactions; mutations use `BEGIN IMMEDIATE` write transactions.
- Mutation responses are queried inside the same transaction and returned only after `commit()` succeeds. Any exception triggers `rollback()`.

## Security & Deployment Limitations

- **No authentication or authorization**: Intended for isolated local development/review only. Do not expose unauthenticated student records or mutation endpoints publicly.
- **CORS**: Restricted to `GRADEBOOK_ALLOWED_ORIGINS`; CORS is a browser policy, not an access-control boundary.
- **Demo isolation**: Keep `GRADEBOOK_DEMO_MODE=false` for real data, and use a separate SQLite file when testing demo mode.

## Evolution of the original Python student management program

This backend evolves a first-year college Python dictionary program:

```python
student = {
    "001": {
        "name": "Student Name",
        "subjects": set(),
        "marks": {}
    }
}
```

1. **Dictionary to relational records**: Each outer dictionary key (`"001"`) and `"name"` field maps to a row in the `students` table (`id`, `name`, `added_at`). Storing `id` as `TEXT` preserves leading zeros like `"001"`.
2. **Subject set to `enrollments`**: The in-memory `subjects` `set()` maps to the `enrollments` join table (`student_id`, `subject_id`, `position`), which links `students` and `subjects` while also preserving display order.
3. **Marks dictionary to `marks` table**: The inner `marks` dictionary (`{subject_id: score}`) maps to the `marks` table (`student_id`, `subject_id`, `score`), constrained by a composite foreign key to `enrollments` so marks can only exist for enrolled subjects.
4. **Terminal `input()` to validated JSON**: Interactive `input()` prompts and `try/except ValueError` checks map to `validation.py` (`validate_student_id`, `validate_name`, `validate_mark`) and JSON schema checks in `app.py`.
5. **Menu choices to service functions and HTTP endpoints**: Terminal menu branches (add, edit, delete, view) map to pure functions in `service.py` (`save_student`, `delete_student`, `assign_subjects`, `save_mark`, `get_gradebook_response`) exposed over REST endpoints in `app.py`.
6. **In-memory storage to SQLite**: Instead of losing data when the Python script exits, records persist on disk in SQLite.
7. **Transactions prevent partial modifications**: Bulk operations (like `save_marks` and `load_demo_data`) validate all inputs first and run inside `BEGIN IMMEDIATE ... COMMIT` blocks, rolling back completely if any step fails.
8. **Cascading foreign keys preserve integrity**: Updating a student's ID (`ON UPDATE CASCADE`) automatically updates their enrollments and marks; deleting a student or subject (`ON DELETE CASCADE`) removes dependent rows without leaving orphaned records.
