import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { bulkMarksDraft, scoreText } from "@/lib/gradebook/calculations";
import { gradebookService } from "@/lib/gradebook/service";
import type { Student, Subject } from "@/lib/gradebook/types";
import { SubjectIcon } from "./shared";

export function BulkMarks({ student, subjects }: { student: Student; subjects: Subject[] }) {
  const { busy, mutationBlocked, mutate } = useGradebook();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const { errors, updates, result } = bulkMarksDraft(student, draft);
  const invalid = Object.keys(errors).length > 0;
  if (!subjects.length)
    return <p className="form-hint">Assign subjects to this student to begin entering marks.</p>;
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (invalid || !Object.keys(updates).length) return;
    if (
      await mutate(
        () => gradebookService.saveMarks(student.id, draft),
        `Marks saved for ${student.name}`,
      )
    )
      setDraft({});
  }
  return (
    <form className="bulk-form" onSubmit={save}>
      <p className="form-hint">Enter 0–100. Leave a field blank to keep its saved mark.</p>
      <fieldset disabled={mutationBlocked}>
        <legend className="sr-only">Marks for enrolled subjects</legend>
        {subjects.map((subject) => (
          <div className="bulk-row" key={subject.id}>
            <label htmlFor={`bulk-${subject.id}`}>
              <span className={`bulk-icon tone-${subject.color}`}>
                <SubjectIcon subject={subject} size={15} />
              </span>
              {subject.name}
            </label>
            <input
              id={`bulk-${subject.id}`}
              className="field-input"
              inputMode="decimal"
              autoComplete="off"
              placeholder="—"
              value={draft[subject.id] ?? student.marks[subject.id] ?? ""}
              aria-invalid={!!errors[subject.id]}
              aria-describedby={errors[subject.id] ? `error-${subject.id}` : undefined}
              onChange={(e) => setDraft({ ...draft, [subject.id]: e.target.value })}
            />
            {errors[subject.id] && (
              <p id={`error-${subject.id}`} className="form-error">
                {errors[subject.id]}
              </p>
            )}
          </div>
        ))}
      </fieldset>
      <div className="bulk-summary" aria-live="polite">
        {invalid ? (
          <span>Correct the highlighted marks to see the average.</span>
        ) : (
          <>
            <span>
              <strong>{result.recorded}</strong> of {result.enrolled} recorded
            </span>
            <span>
              Average <strong>{scoreText(result.average)}</strong>
            </span>
          </>
        )}
      </div>
      <Button disabled={mutationBlocked || invalid || !Object.keys(updates).length} type="submit">
        <Save />
        {busy ? "Saving…" : "Save all marks"}
      </Button>
    </form>
  );
}
