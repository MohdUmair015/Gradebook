import { useState } from "react";
import { Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import { studentResult } from "@/lib/gradebook/calculations";
import type { Student } from "@/lib/gradebook/types";
import { PageHeading, SearchField, EmptyState, LoadingIndicator } from "./shared";
import { StudentTable } from "./student-table";
import { StudentEditor, StudentProfile, ConfirmDialog, AssignmentDialog } from "./dialogs";
export function Students() {
  const { data, analytics, mutate } = useGradebook();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [editor, setEditor] = useState<Student | "new" | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [remove, setRemove] = useState<Student | null>(null);
  const [assign, setAssign] = useState<Student | null>(null);
  const filtered = data.students
    .filter((s) => `${s.name} ${s.id}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "id"
          ? a.id.localeCompare(b.id, undefined, { numeric: true })
          : sort === "average"
            ? ((analytics.studentResults[b.id] ?? studentResult(b)).average ?? -1) -
              ((analytics.studentResults[a.id] ?? studentResult(a)).average ?? -1)
            : b.addedAt.localeCompare(a.addedAt),
    );
  return (
    <>
      <LoadingIndicator />
      <PageHeading
        title="Students"
        description="Every name has a story. Keep their journey organized."
        actions={
          <Button onClick={() => setEditor("new")}>
            <Plus />
            Add student
          </Button>
        }
      />
      <div className="section-toolbar">
        <span className="count-label">
          <strong>{data.students.length}</strong> students in your classroom
        </span>
        <span className="pill tone-lavender">
          <UsersRound size={12} />
          Student directory
        </span>
      </div>
      <section className="panel">
        <div className="table-toolbar">
          <SearchField value={search} onChange={setSearch} />
          <select
            className="sort-select"
            aria-label="Sort students"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Recently added</option>
            <option value="name">Name: A–Z</option>
            <option value="id">Student ID</option>
            <option value="average">Highest average</option>
          </select>
        </div>
        {!data.students.length ? (
          <EmptyState
            title="Your classroom starts here"
            description="Add your first student to begin their academic journey."
            action={
              <Button onClick={() => setEditor("new")}>
                <Plus />
                Add student
              </Button>
            }
          />
        ) : (
          <StudentTable
            students={filtered}
            onView={(s) => setView(s.id)}
            onEdit={setEditor}
            onDelete={setRemove}
            onAssign={setAssign}
          />
        )}
        <div className="table-footer">
          <span>
            Showing <strong>{filtered.length}</strong> of <strong>{data.students.length}</strong>{" "}
            students
          </span>
          <span>All students</span>
        </div>
      </section>
      {editor && (
        <StudentEditor
          {...(editor === "new" ? {} : { student: editor })}
          onClose={() => setEditor(null)}
        />
      )}{" "}
      {view && (
        <StudentProfile
          studentId={view}
          onClose={() => setView(null)}
          onEdit={() => {
            const student = data.students.find((s) => s.id === view);
            if (student) setEditor(student);
            setView(null);
          }}
        />
      )}
      {remove && (
        <ConfirmDialog
          title={`Delete ${remove.name}?`}
          description="Their subject assignments and recorded marks will also be deleted. This cannot be undone."
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            if (await mutate(() => gradebookService.deleteStudent(remove.id), "Student deleted"))
              setRemove(null);
          }}
        />
      )}
      {assign && <AssignmentDialog student={assign} onClose={() => setAssign(null)} />}
    </>
  );
}
