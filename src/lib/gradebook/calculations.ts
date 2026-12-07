import type { Student, StudentResult, GradebookData, GradebookAnalytics } from "./types";
export function studentResult(student: Student): StudentResult {
  const scores = student.subjectIds.flatMap((id) =>
    typeof student.marks[id] === "number" ? [student.marks[id] as number] : [],
  );
  const total = scores.reduce((a, b) => a + b, 0);
  return {
    recorded: scores.length,
    enrolled: student.subjectIds.length,
    total,
    average: scores.length ? total / scores.length : null,
    complete: student.subjectIds.length > 0 && scores.length === student.subjectIds.length,
  };
}
export function subjectAverage(data: GradebookData, id: string): number | null {
  const values = data.students.flatMap((s) =>
    s.subjectIds.includes(id) && typeof s.marks[id] === "number" ? [s.marks[id] as number] : [],
  );
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
export function overallAverage(data: GradebookData): number | null {
  const values = data.students.flatMap((s) =>
    s.subjectIds.flatMap((id) => (typeof s.marks[id] === "number" ? [s.marks[id] as number] : [])),
  );
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
export function scoreText(score: number | null): string {
  return score === null ? "—" : `${score.toFixed(1)}%`;
}
export function validateStudent(
  id: string,
  name: string,
  students: Student[],
  originalId?: string,
): string | null {
  if (!/^\d+$/.test(id)) return "Student ID must contain only digits.";
  if (students.some((s) => s.id === id && s.id !== originalId))
    return "This student ID is already in use.";
  if (!name.trim()) return "Please enter the student’s full name.";
  return null;
}
export function validateMarks(value: string): string | null {
  if (!value.trim()) return "Please enter a mark.";
  const number = Number(value);
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim());
  return !decimal || !Number.isFinite(number) || number < 0 || number > 100
    ? "Marks must be a number between 0 and 100."
    : null;
}
export function validateSubject(
  name: string,
  data: GradebookData,
  originalId?: string,
): string | null {
  if (!name.trim()) return "Please enter a subject name.";
  return data.subjects.some(
    (s) => s.id !== originalId && s.name.toLowerCase() === name.trim().toLowerCase(),
  )
    ? "A subject with this name already exists."
    : null;
}
export function distribution(data: GradebookData) {
  return [
    { name: "0–39", min: 0, max: 40 },
    { name: "40–59", min: 40, max: 60 },
    { name: "60–79", min: 60, max: 80 },
    { name: "80–100", min: 80, max: 101 },
  ].map((b) => ({
    name: b.name,
    students: data.students.filter((s) => {
      const avg = studentResult(s).average;
      return avg !== null && avg >= b.min && avg < b.max;
    }).length,
  }));
}

// A blank bulk field keeps its saved score. Validate the whole draft before applying it.
export function bulkMarksDraft(student: Student, draft: Record<string, string>) {
  const updates: Record<string, number> = {};
  const errors: Record<string, string> = {};
  for (const [id, value] of Object.entries(draft)) {
    if (!value.trim()) continue;
    const error = validateMarks(value);
    if (!student.subjectIds.includes(id)) errors[id] = "Select an enrolled subject.";
    else if (error) errors[id] = error;
    else if (Number(value) !== student.marks[id]) updates[id] = Number(value);
  }
  const result = studentResult({ ...student, marks: { ...student.marks, ...updates } });
  return { updates, errors, result };
}

export function academicSummary(data: GradebookData): GradebookAnalytics {
  const studentResults: Record<string, StudentResult> = {};
  let studentsWithMarks = 0;
  let recordedMarks = 0;
  let completeResults = 0;

  for (const student of data.students) {
    const result = studentResult(student);
    studentResults[student.id] = result;
    if (result.recorded > 0) studentsWithMarks += 1;
    recordedMarks += result.recorded;
    if (result.complete) completeResults += 1;
  }

  const subjectAverages: Record<string, number | null> = {};
  for (const subject of data.subjects) {
    subjectAverages[subject.id] = subjectAverage(data, subject.id);
  }

  return {
    totalStudents: data.students.length,
    totalSubjects: data.subjects.length,
    overallAverage: overallAverage(data),
    studentsWithMarks,
    recordedMarks,
    completeResults,
    studentResults,
    subjectAverages,
    distribution: distribution(data),
  };
}
