import { ArrowUpRight, MoreHorizontal, Eye, Pencil, Trash2, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { Student } from "@/lib/gradebook/types";
import { useGradebook } from "@/lib/gradebook/context";
import { scoreText } from "@/lib/gradebook/calculations";
import { StudentIdentity, Status, EmptyState } from "./shared";
interface Props {
  students: Student[];
  mode?: "recent" | "directory" | "results";
  onView: (s: Student) => void;
  onEdit?: (s: Student) => void;
  onDelete?: (s: Student) => void;
  onAssign?: (s: Student) => void;
}
export function StudentTable({
  students,
  mode = "directory",
  onView,
  onEdit,
  onDelete,
  onAssign,
}: Props) {
  const { analytics, mutationBlocked } = useGradebook();
  const actions = (s: Student) =>
    mode === "recent" ? (
      <Button
        variant="ghost"
        size="icon"
        title={`View ${s.name}`}
        aria-label={`View ${s.name}`}
        onClick={() => onView(s)}
      >
        <ArrowUpRight size={16} />
      </Button>
    ) : (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            title={`Actions for ${s.name}`}
            aria-label={`Actions for ${s.name}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onView(s)}>
            <Eye />
            View {mode === "results" ? "result" : "student"}
          </DropdownMenuItem>
          {onEdit && (
            <DropdownMenuItem disabled={mutationBlocked} onSelect={() => onEdit(s)}>
              <Pencil />
              Edit student
            </DropdownMenuItem>
          )}
          {onAssign && (
            <DropdownMenuItem disabled={mutationBlocked} onSelect={() => onAssign(s)}>
              <BookOpen />
              Manage subjects
            </DropdownMenuItem>
          )}
          {onDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={mutationBlocked}
                className="text-destructive"
                onSelect={() => onDelete(s)}
              >
                <Trash2 />
                Delete student
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  if (!students.length) return <EmptyState />;
  return (
    <>
      <table className="data-table student-table">
        <thead>
          <tr>
            <th>STUDENT NAME</th>
            <th>STUDENT ID</th>
            <th>{mode === "results" ? "RECORDED SUBJECTS" : "SUBJECTS"}</th>
            {mode === "results" && <th>TOTAL MARKS</th>}
            <th>AVERAGE SCORE</th>
            <th>
              {mode === "recent" ? "STATUS" : mode === "results" ? "RESULT STATUS" : "ADDED ON"}
            </th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {students.map((s) => {
            const r = analytics.studentResults[s.id];
            if (!r) return null;
            return (
              <tr key={s.id}>
                <td>
                  <Button
                    variant="link"
                    className="profile-link h-auto p-0 text-foreground hover:no-underline"
                    onClick={() => onView(s)}
                  >
                    <StudentIdentity student={s} />
                  </Button>
                </td>
                <td>
                  <span className="id-text">#{s.id}</span>
                </td>
                <td>
                  {mode === "results" ? (
                    `${r.recorded} of ${r.enrolled}`
                  ) : (
                    <span className="pill tone-lavender">{r.enrolled} subjects</span>
                  )}
                </td>
                {mode === "results" && (
                  <td>
                    {r.recorded > 0 ? (
                      <>
                        {r.total}{" "}
                        <span className="text-muted-foreground">/ {r.recorded * 100}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                )}
                <td className="font-semibold">
                  {scoreText(r.average)}
                  {mode === "directory" && !r.complete && (
                    <div className="record-status">
                      {r.recorded > 0 ? `${r.recorded}/${r.enrolled} recorded` : "No marks yet"}
                    </div>
                  )}
                </td>
                <td>
                  {mode === "directory" ? (
                    <span className="id-text">
                      {new Date(s.addedAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  ) : (
                    <Status student={s} />
                  )}
                </td>
                <td>{actions(s)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mobile-student-list">
        {students.map((s) => {
          const r = analytics.studentResults[s.id];
          if (!r) return null;
          return (
            <div className="mobile-record" key={s.id}>
              <Button
                variant="link"
                className="profile-link h-auto p-0 text-foreground hover:no-underline"
                onClick={() => onView(s)}
              >
                <StudentIdentity student={s} showId />
              </Button>
              <div className="mobile-record-right">
                <div className="text-right">
                  <strong className="text-xs">{scoreText(r.average)}</strong>
                  <div className="record-mobile-detail">
                    {r.recorded === 0
                      ? "No marks yet"
                      : `${r.complete ? "" : "Incomplete · "}${r.recorded}/${r.enrolled}`}
                  </div>
                </div>
                {actions(s)}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
