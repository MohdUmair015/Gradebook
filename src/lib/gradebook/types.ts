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

export interface GradebookAnalytics {
  totalStudents: number;
  totalSubjects: number;
  overallAverage: number | null;
  studentsWithMarks: number;
  recordedMarks: number;
  completeResults: number;
  studentResults: Record<string, StudentResult>;
  subjectAverages: Record<string, number | null>;
  distribution: {
    name: string;
    students: number;
  }[];
}

export type DatabaseMode = "standard" | "demo";
export type GradebookAppMode = "mock" | "api";

export interface GradebookResponse {
  data: GradebookData;
  analytics: GradebookAnalytics;
  mode: DatabaseMode;
}

export interface GradebookService {
  list: () => Promise<GradebookResponse>;
  saveStudent: (
    input: Pick<Student, "id" | "name">,
    originalId?: string,
  ) => Promise<GradebookResponse>;
  deleteStudent: (id: string) => Promise<GradebookResponse>;
  saveSubject: (name: string, originalId?: string) => Promise<GradebookResponse>;
  deleteSubject: (id: string) => Promise<GradebookResponse>;
  assignSubjects: (studentId: string, ids: string[]) => Promise<GradebookResponse>;
  assignStudentsToSubject: (subjectId: string, ids: string[]) => Promise<GradebookResponse>;
  saveMark: (studentId: string, subjectId: string, value: string) => Promise<GradebookResponse>;
  saveMarks: (studentId: string, draft: Record<string, string>) => Promise<GradebookResponse>;
  deleteMark: (studentId: string, subjectId: string) => Promise<GradebookResponse>;
  reset: () => Promise<GradebookResponse>;
}
