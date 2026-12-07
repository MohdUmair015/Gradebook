import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Plus,
  ClipboardPenLine,
  UsersRound,
  BookOpen,
  ChartNoAxesCombined,
  CircleCheck,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { scoreText } from "@/lib/gradebook/calculations";
import { PageHeading, Metric, SubjectPerformance, LoadingIndicator } from "./shared";
import { PerformanceChart } from "./charts";
import { StudentEditor, StudentProfile } from "./dialogs";
import { StudentTable } from "./student-table";
import type { Student } from "@/lib/gradebook/types";
export function Overview() {
  const { data, analytics, mutationBlocked } = useGradebook();
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState<Student | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const recent = [...data.students].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 4);
  const recorded = analytics.studentsWithMarks;
  return (
    <>
      <LoadingIndicator />
      <PageHeading
        title="Overview"
        description="A little clarity for your day. A lot of possibility for your students."
        actions={
          <span className="date-label">
            <CalendarDays size={15} />
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        }
      />
      <section className="welcome-banner">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold text-lavender-foreground">
            <Sparkles size={12} /> EVERY STUDENT. EVERY STEP FORWARD.
          </div>
          <h2>Good things are growing.</h2>
          <p>
            Your classroom, all in one place.
            <br />
            Let’s make today another step forward.
          </p>
          <div className="banner-actions">
            <Button disabled={mutationBlocked} onClick={() => setAdd(true)}>
              <Plus size={15} />
              Add student
            </Button>
            <Button variant="outline" asChild>
              <Link to="/marks">
                <ClipboardPenLine size={15} />
                Enter marks
              </Link>
            </Button>
          </div>
        </div>
        <NotebookArt />
      </section>
      <div className="metric-grid">
        <Metric
          label="Total students"
          value={analytics.totalStudents}
          caption="A classroom full of potential"
          icon={UsersRound}
          tone="lavender"
        />
        <Metric
          label="Active subjects"
          value={analytics.totalSubjects}
          caption="Different paths to discovery"
          icon={BookOpen}
          tone="mint"
        />
        <Metric
          label="Overall average"
          value={scoreText(analytics.overallAverage)}
          caption="Across all recorded marks"
          icon={ChartNoAxesCombined}
          tone="pink"
          positive
        />
        <Metric
          label="Students with marks"
          value={
            <>
              {recorded}
              <span className="ml-1 text-base font-medium text-muted-foreground">
                / {analytics.totalStudents}
              </span>
            </>
          }
          caption={`${analytics.totalStudents - recorded} ${analytics.totalStudents - recorded === 1 ? "student awaits" : "students await"} their first marks`}
          icon={CircleCheck}
          tone="peach"
        />
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Academic performance</h2>
              <p>A snapshot of every student’s progress</p>
            </div>
            <span className="pill tone-lavender">Current records</span>
          </div>
          <div className="legend">
            <span>
              <i className="legend-dot" />
              Student average
            </span>
            <span>
              <i className="legend-dot mint" />
              Class average · {scoreText(analytics.overallAverage)}
            </span>
          </div>
          <PerformanceChart />
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Subject performance</h2>
              <p>Average scores, one subject at a time</p>
            </div>
            <Button variant="ghost" size="icon" asChild title="View subjects">
              <Link to="/subjects" aria-label="View subjects">
                <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
          <SubjectPerformance />
        </section>
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Recently added students</h2>
            <p>New faces. Fresh possibilities.</p>
          </div>
          <Link className="panel-link" to="/students">
            View all students <ArrowRight size={14} />
          </Link>
        </div>
        <StudentTable students={recent} mode="recent" onView={(s) => setProfile(s.id)} />
        <div className="table-footer">
          <span>
            Showing <strong>{recent.length}</strong> of <strong>{data.students.length}</strong>{" "}
            students
          </span>
          <span>Every journey starts here.</span>
        </div>
      </section>
      {add && <StudentEditor onClose={() => setAdd(false)} />}{" "}
      {edit && <StudentEditor student={edit} onClose={() => setEdit(null)} />}{" "}
      {profile && (
        <StudentProfile
          studentId={profile}
          onClose={() => setProfile(null)}
          onEdit={() => {
            const student = data.students.find((s) => s.id === profile);
            if (student) setEdit(student);
            setProfile(null);
          }}
        />
      )}
    </>
  );
}
function NotebookArt() {
  return (
    <svg
      className="notebook-art"
      viewBox="0 0 230 155"
      role="img"
      aria-label="A notebook with a checkmark, pencil, and growing sprout"
    >
      <g transform="rotate(-10 125 80)">
        <rect x="59" y="23" width="108" height="130" rx="9" fill="var(--primary)" opacity=".12" />
        <rect
          x="53"
          y="15"
          width="108"
          height="130"
          rx="8"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
        <rect x="53" y="15" width="13" height="130" rx="4" fill="var(--primary)" />
        <path
          d="M81 37h55M81 48h38"
          stroke="var(--lavender-foreground)"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".5"
        />
        <rect x="80" y="68" width="58" height="44" rx="7" fill="var(--mint)" />
        <path
          d="m95 89 10 10 18-21"
          fill="none"
          stroke="var(--mint-foreground)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M83 126h48"
          stroke="var(--lavender-foreground)"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".3"
        />
        {[33, 53, 73, 93, 113, 133].map((y) => (
          <path
            key={y}
            d={`M48 ${y}q-10-7 0-10h10`}
            stroke="var(--lavender-foreground)"
            fill="none"
            strokeWidth="2"
          />
        ))}
      </g>
      <g transform="rotate(25 182 92)">
        <rect x="175" y="52" width="10" height="84" rx="2" fill="var(--peach-foreground)" />
        <path d="m175 136 5 13 5-13" fill="var(--yellow-foreground)" />
        <path d="m178 144 2 5 2-5" fill="var(--foreground)" />
        <rect x="175" y="49" width="10" height="12" rx="3" fill="var(--pink-foreground)" />
        <path d="M179 63v69" stroke="var(--peach)" strokeWidth="2" />
      </g>
      <path d="M182 38c-3-14 6-24 19-25-1 14-8 22-19 25Z" fill="var(--chart-secondary)" />
      <path
        d="M182 40c-12-2-18-10-17-19 12 0 18 8 17 19Z"
        fill="var(--mint-foreground)"
        opacity=".7"
      />
      <path d="m183 27-3 20" stroke="var(--mint-foreground)" strokeWidth="2" />
      <path d="m29 52 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="var(--primary)" opacity=".6" />
      <path d="m206 117 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="var(--pink-foreground)" opacity=".6" />
    </svg>
  );
}
