export interface Subject {
  id: string;
  name: string;
  area: string;
  color: "lavender" | "mint" | "pink" | "peach" | "blue" | "yellow";
}
export interface Student {
  id: string;
  name: string;
  subjectIds: string[];
  marks: Record<string, number>;
  addedAt: string;
}
export interface GradebookData {
  students: Student[];
  subjects: Subject[];
}
export interface StudentResult {
  recorded: number;
  enrolled: number;
  total: number;
  average: number | null;
  complete: boolean;
}
