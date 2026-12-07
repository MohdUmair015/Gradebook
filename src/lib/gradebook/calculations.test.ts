import { describe, expect, it } from "vitest";
import {
  studentResult,
  validateStudent,
  validateMarks,
  validateSubject,
  overallAverage,
} from "./calculations";
import { createDemoData } from "./mock-data";
import { gradebookService } from "./service";
import type { Student } from "./types";
const student: Student = {
  id: "001",
  name: "Test Student",
  subjectIds: ["math", "science", "english"],
  marks: { math: 0, science: 80 },
  addedAt: "2026-12-01",
};
describe("Academic rules", () => {
  it("averages only recorded subjects with equal weighting, not missing marks", () => {
    expect(studentResult(student)).toEqual({
      recorded: 2,
      enrolled: 3,
      total: 80,
      average: 40,
      complete: false,
    });
  });
  it("keeps zero different from no recorded marks", () => {
    expect(studentResult({ ...student, marks: { math: 0 } }).average).toBe(0);
    expect(studentResult({ ...student, marks: {} }).average).toBeNull();
  });
  it("marks incomplete results until every enrolled subject is recorded", () => {
    expect(studentResult(student).complete).toBe(false);
    expect(
      studentResult({ ...student, marks: { math: 0, science: 80, english: 90 } }).complete,
    ).toBe(true);
  });
  it("accepts only marks between 0 and 100 inclusive", () => {
    expect(validateMarks("0")).toBeNull();
    expect(validateMarks("100")).toBeNull();
    expect(validateMarks("81.5")).toBeNull();
    expect(validateMarks("-1")).not.toBeNull();
    expect(validateMarks("101")).not.toBeNull();
    expect(validateMarks("abc")).not.toBeNull();
    expect(validateMarks("")).not.toBeNull();
  });
  it("requires digit-only unique string student IDs and a name", () => {
    expect(validateStudent("001", "Ada", [student])).not.toBeNull();
    expect(validateStudent("001", "Ada", [student], "001")).toBeNull();
    expect(validateStudent("00a", "Ada", [])).not.toBeNull();
    expect(validateStudent("002", "", [])).not.toBeNull();
    expect(validateStudent("002", "Ada", [])).toBeNull();
  });
  it("prevents duplicate subject names regardless of case", () => {
    expect(validateSubject("mathematics", createDemoData())).not.toBeNull();
    expect(validateSubject("Mathematics", createDemoData(), "math")).toBeNull();
  });
  it("calculates overall average from recorded marks including zeros", () => {
    expect(overallAverage({ students: [student], subjects: [] })).toBe(40);
  });
  it("preserves leading zeros in student IDs through data service", async () => {
    await gradebookService.reset();
    const data = await gradebookService.saveStudent({ id: "00013", name: "New Student" });
    expect(data.students.find((s) => s.name === "New Student")?.id).toBe("00013");
    await gradebookService.reset();
  });
  it("removes subject records when assignments are removed", async () => {
    await gradebookService.reset();
    const data = await gradebookService.assignSubjects("001", ["science"]);
    expect(data.students.find((s) => s.id === "001")?.marks).toEqual({ science: 88 });
    await gradebookService.reset();
  });
});
