import { useState } from "react";
import { Plus, BookOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import {
  validateStudent,
  validateSubject,
  studentResult,
  scoreText,
} from "@/lib/gradebook/calculations";
import type { Student, Subject } from "@/lib/gradebook/types";
import { Avatar, SubjectIcon, Status } from "./shared";
export function StudentEditor({ student, onClose }: { student?: Student; onClose: () => void }) {
  const { data, busy, mutate } = useGradebook();
  const [id, setId] = useState(student?.id ?? "");
  const [name, setName] = useState(student?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateStudent(id, name, data.students, student?.id);
    setError(err);
    if (err) return;
    if (
      await mutate(
        () => gradebookService.saveStudent({ id, name }, student?.id),
        student ? "Student updated" : "Student added",
      )
    )
      onClose();
  }
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{student ? "Edit student" : "Add a new student"}</DialogTitle>
          <DialogDescription>
            {student
              ? "Update their details. Their academic records stay connected."
              : "A new name. A new chapter. Let’s get them started."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="form-stack">
          <div>
            <label className="field-label" htmlFor="student-id">
              Student ID <span className="text-destructive">*</span>
            </label>
            <input
              autoFocus
              id="student-id"
              className="field-input"
              placeholder="e.g. 013"
              inputMode="numeric"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setError(null);
              }}
              aria-invalid={!!error}
              aria-describedby="student-error"
            />
            <p className="form-hint">Digits only. Leading zeros are kept.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="student-name">
              Full name <span className="text-destructive">*</span>
            </label>
            <input
              id="student-name"
              className="field-input"
              placeholder="e.g. Maya Kapoor"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </div>
          {error && (
            <p className="form-error" id="student-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button variant="outline" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              <Plus size={16} />
              {busy ? "Saving…" : student ? "Save changes" : "Add student"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function ConfirmDialog({
  title,
  description,
  onConfirm,
  onClose,
  label = "Delete",
  destructive = true,
}: {
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  label?: string;
  destructive?: boolean;
}) {
  const { busy } = useGradebook();
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="dialog-actions">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy}
            onClick={onConfirm}
          >
            {destructive && <Trash2 size={15} />} {busy ? "Please wait…" : label}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function SubjectEditor({ subject, onClose }: { subject?: Subject; onClose: () => void }) {
  const { data, busy, mutate } = useGradebook();
  const [name, setName] = useState(subject?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateSubject(name, data, subject?.id);
    setError(err);
    if (err) return;
    if (
      await mutate(
        () => gradebookService.saveSubject(name, subject?.id),
        subject ? "Subject updated" : "Subject added",
      )
    )
      onClose();
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{subject ? "Edit subject" : "Add a subject"}</DialogTitle>
          <DialogDescription>Make room for something new to learn.</DialogDescription>
        </DialogHeader>
        <form className="form-stack" onSubmit={submit}>
          <div>
            <label className="field-label" htmlFor="subject-name">
              Subject name
            </label>
            <input
              autoFocus
              id="subject-name"
              className="field-input"
              placeholder="e.g. Art & Design"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={busy}>
              {busy ? "Saving…" : subject ? "Save changes" : "Add subject"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function AssignmentDialog({
  student,
  subject,
  onClose,
}: {
  student?: Student;
  subject?: Subject;
  onClose: () => void;
}) {
  const { data, busy, mutate } = useGradebook();
  const [ids, setIds] = useState<string[]>(
    student
      ? student.subjectIds
      : data.students.filter((s) => subject && s.subjectIds.includes(subject.id)).map((s) => s.id),
  );
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const removedMarks = student
    ? Object.keys(student.marks).filter((id) => !ids.includes(id)).length
    : data.students.filter(
        (s) => subject && !ids.includes(s.id) && typeof s.marks[subject.id] === "number",
      ).length;
  async function save() {
    if (removedMarks && !confirmRemoval) {
      setConfirmRemoval(true);
      return;
    }
    const action = async () => {
      if (student) return gradebookService.assignSubjects(student.id, ids);
      if (subject) {
        const results = await Promise.all(
          data.students.map((s) =>
            gradebookService.assignSubjects(
              s.id,
              ids.includes(s.id)
                ? Array.from(new Set([...s.subjectIds, subject.id]))
                : s.subjectIds.filter((id) => id !== subject.id),
            ),
          ),
        );
        return results.at(-1) ?? data;
      }
      return data;
    };
    if (await mutate(action, "Subject assignments updated")) onClose();
  }
  const options = student
    ? data.subjects.map((s) => ({ id: s.id, name: s.name, sub: "Academic subject" }))
    : data.students.map((s) => ({ id: s.id, name: s.name, sub: `Student ID · ${s.id}` }));
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{student ? "Enrolled subjects" : "Assign students"}</DialogTitle>
          <DialogDescription>
            {student
              ? `Choose subjects for ${student.name}.`
              : `Manage students enrolled in ${subject?.name ?? "this subject"}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="assignment-list">
          {options.map((option) => (
            <label key={option.id} className="assignment-option">
              <div>
                {option.name}
                <div className="student-subtitle">{option.sub}</div>
              </div>
              <input
                type="checkbox"
                checked={ids.includes(option.id)}
                onChange={(e) => {
                  setIds(
                    e.target.checked ? [...ids, option.id] : ids.filter((id) => id !== option.id),
                  );
                  setConfirmRemoval(false);
                }}
              />
            </label>
          ))}
          {!options.length && (
            <p className="text-sm text-muted-foreground">
              {student ? "Add a subject first." : "Add a student first."}
            </p>
          )}
        </div>
        {removedMarks > 0 && (
          <p className="form-error">
            Removing these assignments will also remove {removedMarks} recorded{" "}
            {removedMarks === 1 ? "mark" : "marks"}.
            {confirmRemoval ? " Select Confirm removal to continue." : ""}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            variant={confirmRemoval ? "destructive" : "default"}
            onClick={save}
          >
            {busy ? "Saving…" : confirmRemoval ? "Confirm removal" : "Save assignments"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function StudentProfile({
  studentId,
  onClose,
  onEdit,
}: {
  studentId: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { data } = useGradebook();
  const student = data.students.find((s) => s.id === studentId);
  const [assign, setAssign] = useState(false);
  if (!student) return null;
  const r = studentResult(student);
  return (
    <>
      <Dialog
        open={!assign}
        onOpenChange={(v) => {
          if (!v) onClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Student profile</DialogTitle>
            <DialogDescription>Every step of their academic journey.</DialogDescription>
          </DialogHeader>
          <div className="profile-top">
            <Avatar student={student} />
            <div>
              <h2 className="text-lg font-bold">{student.name}</h2>
              <p className="student-subtitle">Student ID · {student.id}</p>
            </div>
          </div>
          <div className="profile-stats">
            <div>
              <span>Enrolled subjects</span>
              <strong>{r.enrolled}</strong>
            </div>
            <div>
              <span>Recorded marks</span>
              <strong>{r.recorded}</strong>
            </div>
            <div>
              <span>Average score</span>
              <strong>{scoreText(r.average)}</strong>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Subjects & marks</h3>
            <Status student={student} />
          </div>
          <div>
            {data.subjects
              .filter((s) => student.subjectIds.includes(s.id))
              .map((subject) => (
                <div key={subject.id} className="profile-subject">
                  <span className="flex items-center gap-2">
                    <span className={`subject-symbol tone-${subject.color}`}>
                      <SubjectIcon subject={subject} size={15} />
                    </span>
                    {subject.name}
                  </span>
                  <strong>
                    {typeof student.marks[subject.id] === "number"
                      ? `${student.marks[subject.id]} / 100`
                      : "Not entered"}
                  </strong>
                </div>
              ))}
            {!student.subjectIds.length && (
              <p className="text-sm text-muted-foreground">No subjects assigned yet.</p>
            )}
          </div>
          {!r.complete && (
            <p className="form-hint">
              Incomplete result · The average includes only recorded marks.
            </p>
          )}
          <div className="dialog-actions">
            <Button variant="outline" onClick={() => setAssign(true)}>
              <BookOpen />
              Subjects
            </Button>
            <Button onClick={onEdit}>Edit student</Button>
          </div>
        </DialogContent>
      </Dialog>
      {assign && <AssignmentDialog student={student} onClose={() => setAssign(false)} />}
    </>
  );
}
