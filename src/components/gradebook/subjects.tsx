import { useState } from "react";
import { Plus, MoreHorizontal, Pencil, Trash2, UsersRound, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import { scoreText } from "@/lib/gradebook/calculations";
import type { Subject } from "@/lib/gradebook/types";
import {
  PageHeading,
  SearchField,
  SubjectIcon,
  Avatar,
  EmptyState,
  LoadingIndicator,
} from "./shared";
import { SubjectEditor, AssignmentDialog, ConfirmDialog } from "./dialogs";
export function Subjects() {
  const { data, analytics, mutationBlocked, mutate } = useGradebook();
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<Subject | "new" | null>(null);
  const [remove, setRemove] = useState<Subject | null>(null);
  const [assign, setAssign] = useState<Subject | null>(null);
  const subjects = data.subjects.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <LoadingIndicator />
      <PageHeading
        title="Subjects"
        description="Different subjects. Endless opportunities to learn."
        actions={
          <Button disabled={mutationBlocked} onClick={() => setEdit("new")}>
            <Plus />
            Add subject
          </Button>
        }
      />
      <div className="section-toolbar">
        <span className="count-label">
          <strong>{data.subjects.length}</strong> subjects in your curriculum
        </span>
        <SearchField value={search} onChange={setSearch} placeholder="Search subjects…" />
      </div>
      <div className="subject-grid">
        {subjects.map((subject) => {
          const students = data.students.filter((s) => s.subjectIds.includes(subject.id));
          const average = analytics.subjectAverages[subject.id] ?? null;
          return (
            <article className="subject-card" key={subject.id}>
              <div className="subject-card-top">
                <span className={`subject-card-icon tone-${subject.color}`}>
                  <SubjectIcon subject={subject} size={23} />
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      title={`Actions for ${subject.name}`}
                      aria-label={`Actions for ${subject.name}`}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem disabled={mutationBlocked} onSelect={() => setEdit(subject)}>
                      <Pencil />
                      Edit subject
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={mutationBlocked}
                      onSelect={() => setAssign(subject)}
                    >
                      <UsersRound />
                      Manage students
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={mutationBlocked}
                      className="text-destructive"
                      onSelect={() => setRemove(subject)}
                    >
                      <Trash2 />
                      Delete subject
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <h2>{subject.name}</h2>
              <p>{subject.area}</p>
              <div className="subject-card-stats">
                <span>
                  <strong>{students.length}</strong> students enrolled
                </span>
                <span>
                  <strong>{scoreText(average)}</strong> avg.
                </span>
              </div>
              <progress
                value={average ?? 0}
                max={100}
                className={`progress-meter ${subject.color}`}
                aria-label={`${subject.name} average`}
              />
              <div className="subject-card-foot">
                <div className="avatar-stack">
                  {students.slice(0, 4).map((s) => (
                    <Avatar student={s} key={s.id} />
                  ))}
                  {students.length > 4 && (
                    <span className="avatar tone-lavender">+{students.length - 4}</span>
                  )}
                  {!students.length && (
                    <span className="text-[10px] text-muted-foreground">Not assigned yet</span>
                  )}
                </div>
                <Button
                  variant="link"
                  disabled={mutationBlocked}
                  className="h-auto p-0 text-[10px]"
                  onClick={() => setAssign(subject)}
                >
                  Assign students <ArrowRight size={13} />
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      {!subjects.length && (
        <EmptyState
          title={search ? "No matching subjects" : "A fresh curriculum"}
          description={
            search ? "Try another subject name." : "Add your first subject to get started."
          }
          action={
            !search ? (
              <Button disabled={mutationBlocked} onClick={() => setEdit("new")}>
                <Plus />
                Add subject
              </Button>
            ) : undefined
          }
        />
      )}{" "}
      {edit && (
        <SubjectEditor
          {...(edit === "new" ? {} : { subject: edit })}
          onClose={() => setEdit(null)}
        />
      )}{" "}
      {assign && <AssignmentDialog subject={assign} onClose={() => setAssign(null)} />}{" "}
      {remove && (
        <ConfirmDialog
          title={`Delete ${remove.name}?`}
          description={
            data.students.some((s) => typeof s.marks[remove.id] === "number")
              ? "This subject contains academic records. Deleting it will permanently remove all its recorded marks and student assignments."
              : "This subject and its student assignments will be removed. This cannot be undone."
          }
          onClose={() => setRemove(null)}
          onConfirm={async () => {
            if (await mutate(() => gradebookService.deleteSubject(remove.id), "Subject deleted"))
              setRemove(null);
          }}
        />
      )}
    </>
  );
}
