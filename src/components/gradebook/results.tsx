import { useState } from "react";
import {
  Download,
  UsersRound,
  ChartNoAxesCombined,
  CircleCheck,
  ClipboardList,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { studentResult, scoreText } from "@/lib/gradebook/calculations";
import { resultsCsv, downloadFile } from "@/lib/gradebook/export";
import type { Student } from "@/lib/gradebook/types";
import { PageHeading, Metric, SearchField, LoadingIndicator } from "./shared";
import { DistributionChart, SubjectComparisonChart } from "./charts";
import { StudentTable } from "./student-table";
import { StudentProfile, StudentEditor } from "./dialogs";
export function Results() {
  const { data, analytics } = useGradebook();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("average");
  const [profile, setProfile] = useState<string | null>(null);
  const [edit, setEdit] = useState<Student | null>(null);
  const filtered = data.students
    .filter((s) => `${s.name} ${s.id}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "id"
          ? a.id.localeCompare(b.id, undefined, { numeric: true })
          : ((analytics.studentResults[b.id] ?? studentResult(b)).average ?? -1) -
            ((analytics.studentResults[a.id] ?? studentResult(a)).average ?? -1),
    );
  const complete = analytics.completeResults;
  const recorded = analytics.recordedMarks;
  return (
    <>
      <LoadingIndicator />
      <PageHeading
        title="Results"
        description="See the bigger picture. Celebrate every step forward."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              downloadFile(
                resultsCsv({ ...data, students: filtered }, analytics.studentResults),
                "gradebook-results.csv",
              );
              toast.success("Results exported");
            }}
          >
            <Download />
            Export CSV
          </Button>
        }
      />
      <div className="metric-grid results-metrics">
        <Metric
          label="Total students"
          value={analytics.totalStudents}
          caption="Each with their own journey"
          icon={UsersRound}
        />
        <Metric
          label="Class average"
          value={scoreText(analytics.overallAverage)}
          caption="Across recorded marks only"
          icon={ChartNoAxesCombined}
          tone="pink"
        />
        <Metric
          label="Complete results"
          value={complete}
          caption={`${analytics.totalStudents - complete} results still in progress`}
          icon={CircleCheck}
          tone="mint"
        />
        <Metric
          label="Recorded marks"
          value={recorded}
          caption="Milestones captured so far"
          icon={ClipboardList}
          tone="peach"
        />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Student results</h2>
            <p>Averages use only recorded subjects, with equal weighting</p>
          </div>
        </div>
        <div className="table-toolbar">
          <SearchField value={search} onChange={setSearch} />
          <select
            className="sort-select"
            aria-label="Sort results"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="average">Highest average</option>
            <option value="name">Name: A–Z</option>
            <option value="id">Student ID</option>
          </select>
        </div>
        <StudentTable students={filtered} mode="results" onView={(s) => setProfile(s.id)} />
        <div className="table-footer">
          <span>
            Showing <strong>{filtered.length}</strong> students
          </span>
          <span>Missing marks ≠ zero marks</span>
        </div>
      </section>
      <div className="results-charts">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Subject-wise comparison</h2>
              <p>Average percentage by subject</p>
            </div>
          </div>
          <SubjectComparisonChart />
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Student performance distribution</h2>
              <p>Students by average score range · no grading policy</p>
            </div>
          </div>
          <DistributionChart />
        </section>
      </div>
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
      {edit && <StudentEditor student={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
