import { useState, useRef } from "react";
import { Save, Pencil, Trash2, Info, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import { validateMarks } from "@/lib/gradebook/calculations";
import {
  PageHeading,
  SearchField,
  StudentIdentity,
  SubjectIcon,
  EmptyState,
  LoadingIndicator,
} from "./shared";
import { BulkMarks } from "./bulk-marks";
import { ConfirmDialog } from "./dialogs";
export function Marks() {
  const { data, busy, mutationBlocked, mutate } = useGradebook();
  const [mode, setMode] = useState<"individual" | "bulk">("individual");
  const [studentId, setStudentId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [remove, setRemove] = useState<{ studentId: string; subjectId: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const student = data.students.find((s) => s.id === studentId);
  const enrolled = data.subjects.filter((s) => student?.subjectIds.includes(s.id));
  const existing = student?.marks[subjectId];
  const records = data.students
    .flatMap((s) =>
      data.subjects
        .filter((subject) => s.subjectIds.includes(subject.id))
        .map((subject) => ({ student: s, subject, mark: s.marks[subject.id] })),
    )
    .filter(
      (r) =>
        `${r.student.name} ${r.student.id} ${r.subject.name}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (filter === "all" ||
          (filter === "missing" && r.mark === undefined) ||
          (filter === "recorded" && r.mark !== undefined)),
    );
  const pages = Math.max(1, Math.ceil(records.length / 8));
  const activePage = Math.min(page, pages - 1);
  const visible = records.slice(activePage * 8, activePage * 8 + 8);
  function selectStudent(id: string) {
    setStudentId(id);
    const s = data.students.find((x) => x.id === id);
    const first = s?.subjectIds[0] ?? "";
    setSubjectId(first);
    const mark = s?.marks[first];
    setValue(mark === undefined ? "" : String(mark));
    setError(null);
  }
  function selectSubject(id: string) {
    setSubjectId(id);
    const mark = student?.marks[id];
    setValue(mark === undefined ? "" : String(mark));
    setError(null);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId || !subjectId) {
      setError("Please select a student and an enrolled subject.");
      return;
    }
    const err = validateMarks(value);
    setError(err);
    if (err) return;
    await mutate(
      () => gradebookService.saveMark(studentId, subjectId, value),
      existing === undefined ? "Marks recorded" : "Marks updated",
    );
    inputRef.current?.focus();
  }
  function edit(record: (typeof records)[number]) {
    setMode("individual");
    setStudentId(record.student.id);
    setSubjectId(record.subject.id);
    setValue(record.mark === undefined ? "" : String(record.mark));
    setError(null);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
      inputRef.current?.focus();
    });
  }
  const recordActions = (r: (typeof records)[number]) => (
    <div className="record-list-actions">
      <Button
        variant="ghost"
        size="icon"
        title={r.mark === undefined ? "Enter marks" : "Edit marks"}
        aria-label={`${r.mark === undefined ? "Enter" : "Edit"} ${r.subject.name} marks for ${r.student.name}`}
        onClick={() => edit(r)}
      >
        <Pencil size={14} />
      </Button>
      {r.mark !== undefined && (
        <Button
          variant="ghost"
          size="icon"
          disabled={mutationBlocked}
          title="Remove marks"
          aria-label={`Remove ${r.subject.name} marks for ${r.student.name}`}
          onClick={() => setRemove({ studentId: r.student.id, subjectId: r.subject.id })}
        >
          <Trash2 size={14} />
        </Button>
      )}
    </div>
  );
  return (
    <>
      <LoadingIndicator />
      <PageHeading
        title="Marks"
        description="Small entries. Meaningful milestones. Capture every achievement."
      />
      <div className="marks-layout">
        <section className="panel entry-form">
          <h2>Enter marks</h2>
          <p>A simple space to record progress.</p>
          <div className="entry-modes" role="group" aria-label="Marks entry mode">
            {(["individual", "bulk"] as const).map((entry) => (
              <Button
                key={entry}
                variant="ghost"
                size="sm"
                aria-pressed={mode === entry}
                onClick={() => {
                  if (mode === entry) return;
                  setMode(entry);
                  selectSubject(subjectId);
                }}
              >
                {entry === "individual" ? "Individual entry" : "Bulk entry"}
              </Button>
            ))}
          </div>
          <div className="student-picker">
            <label htmlFor="mark-student" className="field-label">
              Student
            </label>
            <select
              id="mark-student"
              className="field-input"
              value={studentId}
              onChange={(e) => selectStudent(e.target.value)}
            >
              <option value="">Select a student</option>
              {data.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.id}
                </option>
              ))}
            </select>
          </div>
          {mode === "bulk" ? (
            student ? (
              <BulkMarks key={student.id} student={student} subjects={enrolled} />
            ) : (
              <p className="form-hint">Select a student to enter their subject marks together.</p>
            )
          ) : (
            <form ref={formRef} className="form-stack" onSubmit={save}>
              <div>
                <label htmlFor="mark-subject" className="field-label">
                  Subject
                </label>
                <select
                  id="mark-subject"
                  className="field-input"
                  value={subjectId}
                  onChange={(e) => selectSubject(e.target.value)}
                  disabled={!student}
                >
                  <option value="">
                    {student && !enrolled.length ? "No enrolled subjects" : "Select a subject"}
                  </option>
                  {enrolled.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mark-value" className="field-label">
                  Marks <span className="font-normal text-muted-foreground">(out of 100)</span>
                </label>
                <input
                  ref={inputRef}
                  id="mark-value"
                  className="field-input"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="e.g. 85"
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError(null);
                  }}
                  aria-invalid={!!error}
                  aria-describedby="marks-error"
                />
                <p className="form-hint">
                  {existing === undefined
                    ? "Not recorded yet. Enter a value from 0 to 100."
                    : `Current mark: ${existing} / 100. Save to update.`}
                </p>
              </div>
              {error && (
                <p id="marks-error" className="form-error" role="alert">
                  {error}
                </p>
              )}
              <Button disabled={mutationBlocked || !student || !subjectId} type="submit">
                <Save />
                {busy ? "Saving…" : existing === undefined ? "Save marks" : "Update marks"}
              </Button>
            </form>
          )}
          <div className="marks-hint">
            <Info size={16} />
            <span>Every score counts. Missing marks are kept separate from zero marks.</span>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Academic records</h2>
              <p>Recorded marks and the next steps ahead</p>
            </div>
            <span className="pill tone-lavender">
              {records.filter((r) => r.mark !== undefined).length} recorded
            </span>
          </div>
          <div className="table-toolbar">
            <SearchField
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(0);
              }}
              placeholder="Search students or subjects…"
            />
            <select
              className="sort-select"
              aria-label="Filter marks"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">All records</option>
              <option value="recorded">Recorded marks</option>
              <option value="missing">Not entered</option>
            </select>
          </div>
          {visible.length ? (
            <>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>SUBJECT</th>
                    <th>MARKS</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={`${r.student.id}-${r.subject.id}`}>
                      <td>
                        <StudentIdentity student={r.student} showId />
                      </td>
                      <td>
                        <span className="no-wrap">{r.subject.name}</span>
                      </td>
                      <td>
                        {r.mark === undefined ? (
                          <span className="pill tone-peach">Not entered</span>
                        ) : (
                          <strong>
                            {r.mark}
                            <span className="font-normal text-muted-foreground"> / 100</span>
                          </strong>
                        )}
                      </td>
                      <td>{recordActions(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mobile-student-list">
                {visible.map((r) => (
                  <div className="mobile-record" key={`${r.student.id}-${r.subject.id}`}>
                    <div>
                      <StudentIdentity student={r.student} />
                      <div className="record-mobile-detail">
                        {r.subject.name} ·{" "}
                        {r.mark === undefined ? "Not entered" : `${r.mark} / 100`}
                      </div>
                    </div>
                    {recordActions(r)}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState
              title="No academic records"
              description="Assign subjects to students, or try a different search."
            />
          )}
          <div className="table-footer">
            <span>
              Showing {records.length ? activePage * 8 + 1 : 0}–
              {Math.min((activePage + 1) * 8, records.length)} of {records.length}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                title="Previous records"
                aria-label="Previous records"
                disabled={activePage === 0}
                onClick={() => setPage(activePage - 1)}
              >
                <ChevronLeft size={14} />
              </Button>
              <select
                className="records-page"
                aria-label="Records page"
                value={activePage}
                onChange={(event) => setPage(Number(event.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1} / {pages}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="icon"
                title="Next records"
                aria-label="Next records"
                disabled={activePage >= pages - 1}
                onClick={() => setPage(activePage + 1)}
              >
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        </section>
      </div>
      {remove && (
        <ConfirmDialog
          title="Remove this mark?"
          description="The student will remain enrolled. This subject will be marked as not entered until a new score is saved."
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            if (
              await mutate(
                () => gradebookService.deleteMark(remove.studentId, remove.subjectId),
                "Mark removed",
              )
            ) {
              if (remove.studentId === studentId && remove.subjectId === subjectId) setValue("");
              setRemove(null);
            }
          }}
        />
      )}
    </>
  );
}
