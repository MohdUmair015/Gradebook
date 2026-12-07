import { studentResult } from "./calculations";
import type { GradebookData } from "./types";
const csvCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
export function resultsCsv(data: GradebookData): string {
  return [
    [
      "Student ID",
      "Student name",
      "Recorded subjects",
      "Enrolled subjects",
      "Total marks",
      "Average percentage",
      "Status",
    ],
    ...data.students.map((s) => {
      const r = studentResult(s);
      return [
        s.id,
        s.name,
        r.recorded,
        r.enrolled,
        r.total,
        r.average?.toFixed(2) ?? "",
        r.complete ? "Complete" : "Incomplete",
      ];
    }),
  ]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}
export function downloadFile(content: string, filename: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
