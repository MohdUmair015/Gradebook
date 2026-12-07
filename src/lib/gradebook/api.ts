import { z } from "zod";
import type { GradebookAppMode, GradebookResponse, GradebookService, Student } from "./types";

const subjectColorSchema = z.enum(["lavender", "mint", "pink", "peach", "blue", "yellow"]);

const subjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  area: z.string().min(1),
  color: subjectColorSchema,
});

const markScoreSchema = z.number().finite().min(0).max(100);

const studentSchema = z.object({
  id: z.string().regex(/^\d+$/),
  name: z.string().min(1),
  subjectIds: z.array(z.string().min(1)),
  marks: z.record(z.string().min(1), markScoreSchema),
  addedAt: z.string().min(1),
});

const studentResultSchema = z.object({
  recorded: z.number().int().min(0),
  enrolled: z.number().int().min(0),
  total: z.number().finite().min(0),
  average: z.number().finite().min(0).max(100).nullable(),
  complete: z.boolean(),
});

const distributionEntrySchema = z.object({
  name: z.string().min(1),
  students: z.number().int().min(0),
});

const REQUIRED_DISTRIBUTION_LABELS = ["0–39", "40–59", "60–79", "80–100"] as const;

const gradebookResponseSchema = z
  .object({
    data: z.object({
      students: z.array(studentSchema),
      subjects: z.array(subjectSchema),
    }),
    analytics: z.object({
      totalStudents: z.number().int().min(0),
      totalSubjects: z.number().int().min(0),
      overallAverage: z.number().finite().min(0).max(100).nullable(),
      studentsWithMarks: z.number().int().min(0),
      recordedMarks: z.number().int().min(0),
      completeResults: z.number().int().min(0),
      studentResults: z.record(z.string().min(1), studentResultSchema),
      subjectAverages: z.record(z.string().min(1), z.number().finite().min(0).max(100).nullable()),
      distribution: z.array(distributionEntrySchema),
    }),
    mode: z.enum(["standard", "demo"]),
  })
  .superRefine((val, ctx) => {
    const subjectIds = new Set<string>();
    for (const subject of val.data.subjects) {
      if (subjectIds.has(subject.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate subject ID: ${subject.id}` });
      }
      subjectIds.add(subject.id);
    }

    const studentIds = new Set<string>();
    for (const student of val.data.students) {
      if (studentIds.has(student.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate student ID: ${student.id}` });
      }
      studentIds.add(student.id);

      const enrolledIds = new Set<string>();
      for (const sid of student.subjectIds) {
        if (enrolledIds.has(sid)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate enrollment ${sid} for student ${student.id}`,
          });
        }
        if (!subjectIds.has(sid)) {
          ctx.addIssue({
            code: "custom",
            message: `Enrollment ${sid} references nonexistent subject`,
          });
        }
        enrolledIds.add(sid);
      }

      for (const markSubjectId of Object.keys(student.marks)) {
        if (!enrolledIds.has(markSubjectId)) {
          ctx.addIssue({
            code: "custom",
            message: `Mark recorded for non-enrolled subject ${markSubjectId}`,
          });
        }
      }

      const result = val.analytics.studentResults[student.id];
      if (!result) {
        ctx.addIssue({
          code: "custom",
          message: `Missing studentResults entry for ${student.id}`,
        });
      } else {
        const markCount = Object.keys(student.marks).length;
        if (result.enrolled !== student.subjectIds.length) {
          ctx.addIssue({
            code: "custom",
            message: `Inconsistent enrolled count for ${student.id}`,
          });
        }
        if (result.recorded !== markCount || result.recorded > result.enrolled) {
          ctx.addIssue({
            code: "custom",
            message: `Inconsistent recorded count for ${student.id}`,
          });
        }
        const expectedComplete = result.enrolled > 0 && result.recorded === result.enrolled;
        if (result.complete !== expectedComplete) {
          ctx.addIssue({ code: "custom", message: `Inconsistent complete flag for ${student.id}` });
        }
        if (result.recorded === 0 && result.average !== null) {
          ctx.addIssue({ code: "custom", message: `Expected null average for ${student.id}` });
        }
        if (result.recorded > 0 && result.average === null) {
          ctx.addIssue({ code: "custom", message: `Expected non-null average for ${student.id}` });
        }
      }
    }

    for (const key of Object.keys(val.analytics.studentResults)) {
      if (!studentIds.has(key)) {
        ctx.addIssue({ code: "custom", message: `Unexpected studentResults key: ${key}` });
      }
    }

    if (val.analytics.totalStudents !== val.data.students.length) {
      ctx.addIssue({ code: "custom", message: "totalStudents does not match students.length" });
    }
    if (val.analytics.totalSubjects !== val.data.subjects.length) {
      ctx.addIssue({ code: "custom", message: "totalSubjects does not match subjects.length" });
    }

    for (const sid of subjectIds) {
      if (!(sid in val.analytics.subjectAverages)) {
        ctx.addIssue({ code: "custom", message: `Missing subjectAverages entry for ${sid}` });
      }
    }
    for (const key of Object.keys(val.analytics.subjectAverages)) {
      if (!subjectIds.has(key)) {
        ctx.addIssue({ code: "custom", message: `Unexpected subjectAverages key: ${key}` });
      }
    }

    const distLabels = val.analytics.distribution.map((d) => d.name);
    if (
      distLabels.length !== REQUIRED_DISTRIBUTION_LABELS.length ||
      REQUIRED_DISTRIBUTION_LABELS.some((label, idx) => distLabels[idx] !== label)
    ) {
      ctx.addIssue({ code: "custom", message: "Invalid or missing distribution categories" });
    }
  });

const apiErrorPayloadSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function parseGradebookResponse(payload: unknown): GradebookResponse {
  const result = gradebookResponseSchema.safeParse(payload);
  if (!result.success) {
    throw new ApiError(200, "protocol_error", "The server returned an unexpected response format.");
  }
  return result.data;
}

export interface GradebookRuntimeConfig {
  mode: GradebookAppMode;
  apiBaseUrl?: string;
}

export function resolveGradebookConfig(
  env: Record<string, unknown> = import.meta.env as Record<string, unknown>,
): GradebookRuntimeConfig {
  const rawMode =
    typeof env["VITE_GRADEBOOK_MODE"] === "string" ? env["VITE_GRADEBOOK_MODE"].trim() : "";
  const mode = rawMode === "" ? "mock" : rawMode;

  if (mode === "mock") {
    return { mode: "mock" };
  }

  if (mode !== "api") {
    throw new Error(`Invalid VITE_GRADEBOOK_MODE "${mode}". Expected "mock" or "api".`);
  }

  const rawBaseUrl =
    typeof env["VITE_API_BASE_URL"] === "string" ? env["VITE_API_BASE_URL"].trim() : "";
  if (!rawBaseUrl) {
    throw new Error('VITE_API_BASE_URL is required when VITE_GRADEBOOK_MODE is set to "api".');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new Error(`Invalid VITE_API_BASE_URL "${rawBaseUrl}".`);
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(
      `VITE_API_BASE_URL must be a clean HTTP or HTTPS base URL without credentials, query, or hash.`,
    );
  }

  return {
    mode: "api",
    apiBaseUrl: rawBaseUrl.replace(/\/+$/, ""),
  };
}

export async function request(
  baseUrl: string,
  path: string,
  method = "GET",
  body?: unknown,
): Promise<GradebookResponse> {
  const controller = new AbortController();

  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const parsedError = apiErrorPayloadSchema.safeParse(payload);
      throw new ApiError(
        response.status,
        parsedError.success ? parsedError.data.error.code : "http_error",
        parsedError.success
          ? parsedError.data.error.message
          : "The server could not complete the request.",
      );
    }

    return parseGradebookResponse(payload);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      0,
      controller.signal.aborted ? "request_timeout" : "connection_error",
      controller.signal.aborted
        ? "The server took too long to respond."
        : "Unable to communicate with Gradebook's server.",
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function createApiGradebookService(baseUrl: string): GradebookService {
  const cleanBaseUrl = baseUrl.replace(/\/+$/, "");
  const seg = (value: string) => encodeURIComponent(value);

  return {
    list: () => request(cleanBaseUrl, "/api/v1/gradebook"),
    saveStudent: (input: Pick<Student, "id" | "name">, originalId?: string) =>
      originalId !== undefined
        ? request(cleanBaseUrl, `/api/v1/students/${seg(originalId)}`, "PUT", {
            id: input.id,
            name: input.name,
          })
        : request(cleanBaseUrl, "/api/v1/students", "POST", {
            id: input.id,
            name: input.name,
          }),
    deleteStudent: (id: string) => request(cleanBaseUrl, `/api/v1/students/${seg(id)}`, "DELETE"),
    saveSubject: (name: string, originalId?: string) =>
      originalId !== undefined
        ? request(cleanBaseUrl, `/api/v1/subjects/${seg(originalId)}`, "PUT", { name })
        : request(cleanBaseUrl, "/api/v1/subjects", "POST", { name }),
    deleteSubject: (id: string) => request(cleanBaseUrl, `/api/v1/subjects/${seg(id)}`, "DELETE"),
    assignSubjects: (studentId: string, ids: string[]) =>
      request(cleanBaseUrl, `/api/v1/students/${seg(studentId)}/subjects`, "PUT", {
        subjectIds: ids,
      }),
    assignStudentsToSubject: (subjectId: string, ids: string[]) =>
      request(cleanBaseUrl, `/api/v1/subjects/${seg(subjectId)}/students`, "PUT", {
        studentIds: ids,
      }),
    saveMark: (studentId: string, subjectId: string, value: string) =>
      request(cleanBaseUrl, `/api/v1/students/${seg(studentId)}/marks/${seg(subjectId)}`, "PUT", {
        value,
      }),
    saveMarks: (studentId: string, draft: Record<string, string>) =>
      request(cleanBaseUrl, `/api/v1/students/${seg(studentId)}/marks`, "PATCH", {
        marks: draft,
      }),
    deleteMark: (studentId: string, subjectId: string) =>
      request(cleanBaseUrl, `/api/v1/students/${seg(studentId)}/marks/${seg(subjectId)}`, "DELETE"),
    reset: () => request(cleanBaseUrl, "/api/v1/demo/reset", "POST"),
  };
}
