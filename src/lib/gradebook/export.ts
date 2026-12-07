import type { GradebookData, StudentResult } from "./types";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function sanitizeCsvText(value: string): string {
  return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

const csvCell = (value: string | number) => {
  const raw = typeof value === "string" ? sanitizeCsvText(value) : String(value);
  return `"${raw.replaceAll('"', '""')}"`;
};

export function resultsCsv(
  data: GradebookData,
  studentResults: Record<string, StudentResult>,
): string {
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
      const r = studentResults[s.id];
      if (!r) {
        return [s.id, s.name, 0, s.subjectIds.length, 0, "", "Incomplete"];
      }
      return [
        s.id,
        s.name,
        r.recorded,
        r.enrolled,
        r.total,
        r.average !== null ? r.average.toFixed(2) : "",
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
