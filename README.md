# Gradebook

Student Management System built with React 19, TypeScript, TanStack Start/Router, and an optional persistent Python (Flask + SQLite) backend.

## Frontend Data Modes

Gradebook supports two explicitly configured modes via Vite environment variables:

- **`mock` (default when `VITE_GRADEBOOK_MODE` is unset)**: Browser-only demo using fictional records (`src/lib/gradebook/mock-data.ts`). Used by Lovable and the static GitHub Pages deployment.
- **`api` (`VITE_GRADEBOOK_MODE=api`)**: Connects to the Flask + SQLite backend specified by `VITE_API_BASE_URL` (for example `http://127.0.0.1:5055`). Requires `VITE_API_BASE_URL` and never falls back to mock data on API errors.

## Local Full-Stack Setup

### 1. Start the Python Backend (Flask + SQLite)

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```

Choose **standard mode** (`instance/gradebook.sqlite3`) or **demo mode** (`instance/demo.sqlite3`):

```sh
# Option A: Persistent demo database (with fictional sample records)
export GRADEBOOK_DEMO_MODE=true
export GRADEBOOK_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
.venv/bin/flask --app app init-db
.venv/bin/flask --app app seed-demo
.venv/bin/flask --app app run --host 127.0.0.1 --port 5055
```

```sh
# Option B: Persistent standard database (empty workspace, demo reset disabled)
export GRADEBOOK_DEMO_MODE=false
export GRADEBOOK_ALLOWED_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
.venv/bin/flask --app app init-db
.venv/bin/flask --app app run --host 127.0.0.1 --port 5055
```

### 2. Start the Frontend in API Mode

From the repository root:

```sh
bun install --frozen-lockfile
VITE_GRADEBOOK_MODE=api VITE_API_BASE_URL=http://127.0.0.1:5055 bun run dev -- --host 127.0.0.1 --port 5173
```

Or run in default browser-only mock mode:

```sh
bun run dev
```

## Persistence & API Integration

- In `api` mode, all student, subject, enrollment, and mark mutations execute in SQLite `BEGIN IMMEDIATE` transactions and persist across browser refreshes and Flask restarts.
- The backend returns `{ data, analytics, mode }`, and the frontend displays the backend's authoritative `analytics` and `mode` (`standard` or `demo`).
- See [backend/README.md](backend/README.md) for the full API contract, schema details, and the educational walkthrough of how the original college Python dictionary program evolved into this relational backend.

## Running Tests

```sh
# Backend tests (pytest)
cd backend && .venv/bin/pytest -v

# Frontend tests (vitest)
bun run test
```

## Security & Recovery Limitations

- No authentication or authorization is implemented in this phase. Do not expose the Python backend or unauthenticated student records publicly.
- Restrict `GRADEBOOK_ALLOWED_ORIGINS` to trusted local origins; CORS does not provide access control.
- **Ambiguous mutation recovery**: If a save times out or encounters a network/5xx/protocol interruption, the frontend locks further mutations (`reconciliationRequired`) and performs an informational `GET` without repeating the write. Because a browser refresh alone cannot prove whether an earlier interrupted mutation has finished committing on the server, verify that the interrupted backend operation has terminated (restarting the local Flask server if necessary) before clicking **Retry** to unlock editing.
