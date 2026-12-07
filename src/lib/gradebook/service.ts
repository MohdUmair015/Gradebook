import { createDemoData } from "./mock-data";
import {
  academicSummary,
  validateStudent,
  validateSubject,
  validateMarks,
  bulkMarksDraft,
} from "./calculations";
import { createApiGradebookService, resolveGradebookConfig } from "./api";
import type { GradebookResponse, GradebookService, Student, Subject } from "./types";

export function createMockGradebookService(): GradebookService {
  let data = createDemoData();

  const respond = async (): Promise<GradebookResponse> => {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const snapshot = structuredClone(data);
    return {
      data: snapshot,
      analytics: academicSummary(snapshot),
      mode: "demo",
    };
  };

  return {
    list: respond,
    async saveStudent(input: Pick<Student, "id" | "name">, originalId?: string) {
      const error = validateStudent(input.id, input.name, data.students, originalId);
      if (error) throw new Error(error);
      const old = data.students.find((s) => s.id === originalId);
      const student: Student = old
        ? { ...old, ...input, name: input.name.trim() }
        : {
            ...input,
            name: input.name.trim(),
            subjectIds: [],
            marks: {},
            addedAt: new Date().toISOString(),
          };
      data.students = old
        ? data.students.map((s) => (s.id === originalId ? student : s))
        : [...data.students, student];
      return respond();
    },
    async deleteStudent(id: string) {
      data.students = data.students.filter((s) => s.id !== id);
      return respond();
    },
    async saveSubject(name: string, originalId?: string) {
      const error = validateSubject(name, data, originalId);
      if (error) throw new Error(error);
      if (originalId)
        data.subjects = data.subjects.map((s) =>
          s.id === originalId ? { ...s, name: name.trim() } : s,
        );
      else {
        const subject: Subject = {
          id: crypto.randomUUID(),
          name: name.trim(),
          area: "Academic subject",
          color: "lavender",
        };
        data.subjects.push(subject);
      }
      return respond();
    },
    async deleteSubject(id: string) {
      data.subjects = data.subjects.filter((s) => s.id !== id);
      data.students = data.students.map((s) => {
        const marks = { ...s.marks };
        delete marks[id];
        return { ...s, subjectIds: s.subjectIds.filter((x) => x !== id), marks };
      });
      return respond();
    },
    async assignSubjects(studentId: string, ids: string[]) {
      data.students = data.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              subjectIds: ids,
              marks: Object.fromEntries(Object.entries(s.marks).filter(([id]) => ids.includes(id))),
            }
          : s,
      );
      return respond();
    },
    async assignStudentsToSubject(subjectId: string, ids: string[]) {
      if (!data.subjects.some((s) => s.id === subjectId)) {
        throw new Error("Subject not found.");
      }
      const desired = new Set<string>();
      for (const id of ids) {
        if (!data.students.some((s) => s.id === id)) {
          throw new Error("Student not found.");
        }
        if (desired.has(id)) {
          throw new Error("Duplicate student assignment.");
        }
        desired.add(id);
      }
      data.students = data.students.map((s) => {
        const enrolled = s.subjectIds.includes(subjectId);
        const shouldBeEnrolled = desired.has(s.id);
        if (enrolled === shouldBeEnrolled) return s;
        if (shouldBeEnrolled) {
          return { ...s, subjectIds: [...s.subjectIds, subjectId] };
        }
        const marks = { ...s.marks };
        delete marks[subjectId];
        return {
          ...s,
          subjectIds: s.subjectIds.filter((id) => id !== subjectId),
          marks,
        };
      });
      return respond();
    },
    async saveMark(studentId: string, subjectId: string, value: string) {
      const error = validateMarks(value);
      if (error) throw new Error(error);
      const student = data.students.find((s) => s.id === studentId);
      if (!student?.subjectIds.includes(subjectId)) {
        throw new Error("Select an enrolled subject.");
      }
      data.students = data.students.map((s) =>
        s.id === studentId ? { ...s, marks: { ...s.marks, [subjectId]: Number(value) } } : s,
      );
      return respond();
    },
    async saveMarks(studentId: string, draft: Record<string, string>) {
      const student = data.students.find((s) => s.id === studentId);
      if (!student) throw new Error("Select a student.");
      const { updates, errors } = bulkMarksDraft(student, draft);
      const error = Object.values(errors)[0];
      if (error) throw new Error(error);
      data.students = data.students.map((s) =>
        s.id === studentId ? { ...s, marks: { ...s.marks, ...updates } } : s,
      );
      return respond();
    },
    async deleteMark(studentId: string, subjectId: string) {
      data.students = data.students.map((s) => {
        if (s.id !== studentId) return s;
        const marks = { ...s.marks };
        delete marks[subjectId];
        return { ...s, marks };
      });
      return respond();
    },
    async reset() {
      data = createDemoData();
      return respond();
    },
  };
}

const config = resolveGradebookConfig();

export const gradebookAppMode = config.mode;

export const gradebookService: GradebookService =
  config.mode === "api"
    ? createApiGradebookService(config.apiBaseUrl!)
    : createMockGradebookService();
