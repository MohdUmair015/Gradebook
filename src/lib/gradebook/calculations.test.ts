import { describe, expect, it } from "vitest";
import {
  studentResult,
  bulkMarksDraft,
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
    expect(validateMarks("0x10")).not.toBeNull();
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
    const { data } = await gradebookService.saveStudent({ id: "00013", name: "New Student" });
    expect(data.students.find((s) => s.name === "New Student")?.id).toBe("00013");
    await gradebookService.reset();
  });
  it("removes subject records when assignments are removed", async () => {
    await gradebookService.reset();
    const { data } = await gradebookService.assignSubjects("001", ["science"]);
    expect(data.students.find((s) => s.id === "001")?.marks).toEqual({ science: 88 });
    await gradebookService.reset();
  });
});

describe("Bulk marks", () => {
  it("previews zero, decimals and blank fields using the saved scores", () => {
    const draft = bulkMarksDraft(student, { math: " ", science: "0", english: "80.5" });
    expect(draft.errors).toEqual({});
    expect(draft.updates).toEqual({ science: 0, english: 80.5 });
    expect(draft.result).toMatchObject({ recorded: 3, total: 80.5, complete: true });
    expect(student.marks).toEqual({ math: 0, science: 80 });
  });
  it("keeps missing scores missing and ignores unchanged fields", () => {
    const draft = bulkMarksDraft(student, { english: "", science: "80", math: "0" });
    expect(draft.updates).toEqual({});
    expect(draft.result.average).toBe(40);
  });
  it("rejects invalid batches atomically, including unenrolled subjects", async () => {
    const before = await gradebookService.reset();
    for (const draft of [
      { math: "0", science: "101" },
      { math: "0", other: "10" },
    ]) {
      await expect(
        gradebookService.saveMarks("001", draft as Record<string, string>),
      ).rejects.toThrow();
      expect(await gradebookService.list()).toEqual(before);
    }
  });
  it("saves multiple changes while preserving blank and unedited marks", async () => {
    await gradebookService.reset();
    const { data } = await gradebookService.saveMarks("011", {
      math: "",
      english: "0",
      history: "100",
    });
    expect(data.students.find((s) => s.id === "011")?.marks).toEqual({
      math: 73,
      science: 78,
      english: 0,
      history: 100,
    });
    await gradebookService.reset();
  });
});
