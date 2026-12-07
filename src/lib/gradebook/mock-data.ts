import type { GradebookData, Student, Subject } from "./types";
const subjects: Subject[] = [
  { id: "math", name: "Mathematics", area: "Numbers & problem solving", color: "lavender" },
  { id: "science", name: "Science", area: "Discovery & exploration", color: "mint" },
  { id: "english", name: "English", area: "Language & literature", color: "pink" },
  { id: "history", name: "History", area: "People & the past", color: "peach" },
  { id: "geography", name: "Geography", area: "Our world & environment", color: "blue" },
  { id: "computer", name: "Computer Science", area: "Technology & innovation", color: "yellow" },
];
const names = [
  "Aarav Sharma",
  "Olivia Bennett",
  "Ethan Williams",
  "Ananya Patel",
  "Noah Johnson",
  "Sofia Martinez",
  "Liam Anderson",
  "Isabella Chen",
  "Arjun Mehta",
  "Emma Thompson",
  "Lucas Wilson",
  "Mia Robinson",
];
const scores = [
  [92, 88, 85, 79, 90, 95],
  [85, 91, 94, 88, 82, 90],
  [76, 82, 80, 73, 85, 88],
  [95, 93, 90, 88, 91, 97],
  [68, 75, 72, 80, 77, 82],
  [88, 85, 96, 92, 89, 86],
  [82, 79, 84, 76, 80, 91],
  [91, 96, 89, 85, 94, 92],
  [78, 84, 81, 87],
  [87, 90, 92],
  [73, 78],
  [],
];
const students: Student[] = names.map((name, i) => ({
  id: String(i + 1).padStart(3, "0"),
  name,
  subjectIds: subjects.map((s) => s.id),
  marks: Object.fromEntries(
    (scores[i] ?? []).map((score, j) => [subjects[j]?.id ?? "math", score]),
  ),
  addedAt: `2026-12-${String(i < 8 ? 1 : i - 4).padStart(2, "0")}T09:00:00Z`,
}));
export function createDemoData(): GradebookData {
  return structuredClone({ students, subjects });
}
