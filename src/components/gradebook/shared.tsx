import type { ReactNode } from "react";
import {
  Search,
  UsersRound,
  Calculator,
  FlaskConical,
  BookOpen,
  Landmark,
  Globe2,
  Monitor,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import { useGradebook } from "@/lib/gradebook/context";
import type { Student, Subject } from "@/lib/gradebook/types";
import { studentResult, scoreText } from "@/lib/gradebook/calculations";
const subjectIcons: Record<string, LucideIcon> = {
  math: Calculator,
  science: FlaskConical,
  english: BookOpen,
  history: Landmark,
  geography: Globe2,
  computer: Monitor,
};
const tones = ["lavender", "mint", "pink", "peach", "blue", "yellow"] as const;
export function SubjectIcon({ subject, size = 18 }: { subject: Subject; size?: number }) {
  const Icon = subjectIcons[subject.id] ?? BookOpen;
  return <Icon size={size} />;
}
export function Avatar({ student }: { student: Pick<Student, "id" | "name"> }) {
  const index = Array.from(student.id).reduce(
    (hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0,
    0,
  );
  return (
    <span
      className={`avatar tone-${tones[index % tones.length]}`}
      title={student.name}
      aria-hidden="true"
    >
      {student.name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export function StudentIdentity({
  student,
  showId = false,
}: {
  student: Student;
  showId?: boolean;
}) {
  return (
    <div className="student-cell">
      <Avatar student={student} />
      <div>
        <div className="student-name">{student.name}</div>
        {showId && <div className="student-subtitle">Student ID · {student.id}</div>}
      </div>
    </div>
  );
}
export function PageHeading({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </div>
  );
}
export function SearchField({
  value,
  onChange,
  placeholder = "Search students by name or ID…",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-field">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function Metric({
  label,
  value,
  caption,
  icon: Icon,
  tone = "lavender",
  positive = false,
}: {
  label: string;
  value: ReactNode;
  caption: string;
  icon: LucideIcon;
  tone?: string;
  positive?: boolean;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon tone-${tone}`}>
          <Icon size={17} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-caption">
        {positive && <ArrowUpRight size={12} />} {caption}
      </div>
    </div>
  );
}
export function Status({ student }: { student: Student }) {
  const { analytics } = useGradebook();
  const result = analytics.studentResults[student.id] ?? studentResult(student);
  return (
    <span
      className={`pill ${result.complete ? "tone-mint" : result.recorded > 0 ? "tone-peach" : "tone-lavender"}`}
    >
      <span className="pill-dot" />
      {result.complete ? "Complete" : result.recorded > 0 ? "Incomplete" : "No marks yet"}
    </span>
  );
}
export function EmptyState({
  title = "No students found",
  description = "Try a different name or student ID.",
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <UsersRound size={34} />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function SubjectPerformance() {
  const { data, analytics } = useGradebook();
  return (
    <div className="subject-performance">
      {data.subjects.map((subject) => {
        const average = analytics.subjectAverages[subject.id] ?? null;
        return (
          <div className="subject-progress-row" key={subject.id}>
            <span className={`subject-symbol tone-${subject.color}`}>
              <SubjectIcon subject={subject} size={15} />
            </span>
            <div>
              <div className="subject-name">{subject.name}</div>
              <progress
                className={`progress-meter ${subject.color}`}
                value={average ?? 0}
                max={100}
                aria-label={`${subject.name} average ${scoreText(average)}`}
              />
            </div>
            <span className="subject-score">
              {average === null ? "—" : `${Math.round(average)}%`}
            </span>
          </div>
        );
      })}
      {!data.subjects.length && (
        <EmptyState title="No subjects yet" description="Add subjects to see class performance." />
      )}
    </div>
  );
}
export function LoadingIndicator() {
  const { loading, busy } = useGradebook();
  return loading || busy ? (
    <div className="loading-strip" role="progressbar" aria-label="Loading records" />
  ) : null;
}
