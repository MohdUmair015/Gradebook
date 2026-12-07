// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createApiGradebookService,
  parseGradebookResponse,
  resolveGradebookConfig,
} from "./api";
import { GradebookProvider, useGradebook } from "./context";
import { resultsCsv } from "./export";
import { Settings } from "@/components/gradebook/settings";
import { Results } from "@/components/gradebook/results";
import type { GradebookResponse, GradebookService } from "./types";

function makeSnapshot(overrides: Partial<GradebookResponse> = {}): GradebookResponse {
  return {
    data: {
      subjects: [{ id: "math", name: "Mathematics", area: "Academic subject", color: "lavender" }],
      students: [
        {
          id: "001",
          name: "Aarav Sharma",
          subjectIds: ["math"],
          marks: { math: 80 },
          addedAt: "2026-12-01T09:00:00Z",
        },
      ],
    },
    analytics: {
      totalStudents: 1,
      totalSubjects: 1,
      overallAverage: 80,
      studentsWithMarks: 1,
      recordedMarks: 1,
      completeResults: 1,
      studentResults: {
        "001": {
          recorded: 1,
          enrolled: 1,
          total: 80,
          average: 80,
          complete: true,
        },
      },
      subjectAverages: { math: 80 },
      distribution: [
        { name: "0–39", students: 0 },
        { name: "40–59", students: 0 },
        { name: "60–79", students: 0 },
        { name: "80–100", students: 1 },
      ],
    },
    mode: "standard",
    ...overrides,
  };
}

describe("API config and response schema validation", () => {
  it("resolves mock and api configurations strictly", () => {
    expect(resolveGradebookConfig({})).toEqual({ mode: "mock" });
    expect(resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "mock" })).toEqual({ mode: "mock" });
    expect(
      resolveGradebookConfig({
        VITE_GRADEBOOK_MODE: "api",
        VITE_API_BASE_URL: "http://127.0.0.1:5000///",
      }),
    ).toEqual({ mode: "api", apiBaseUrl: "http://127.0.0.1:5000" });

    expect(() => resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "invalid" })).toThrow();
    expect(() => resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "api" })).toThrow();
    expect(() =>
      resolveGradebookConfig({
        VITE_GRADEBOOK_MODE: "api",
        VITE_API_BASE_URL: "ftp://127.0.0.1:5000",
      }),
    ).toThrow();
  });

  it("rejects malformed successful responses as protocol_error", () => {
    const valid = makeSnapshot();
    expect(parseGradebookResponse(valid)).toEqual(valid);

    expect(() => parseGradebookResponse({ data: {}, analytics: {}, mode: "demo" })).toThrow(
      ApiError,
    );
    try {
      parseGradebookResponse({ data: { students: [], subjects: [] } });
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("protocol_error");
    }
  });
});

describe("API service HTTP mapping", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps every operation to the expected method, encoded URL, and JSON body", async () => {
    const snapshot = makeSnapshot({ mode: "demo" });
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => snapshot,
    }));
    vi.stubGlobal("fetch", fetchMock);

    const api = createApiGradebookService("http://127.0.0.1:5000/");

    await api.list();
    await api.saveStudent({ id: "001", name: "Aarav" });
    await api.saveStudent({ id: "002", name: "Aarav" }, "001/a");
    await api.deleteStudent("002");
    await api.saveSubject("Math");
    await api.saveSubject("Math 2", "sub/1");
    await api.deleteSubject("sub/1");
    await api.assignSubjects("001", ["math"]);
    await api.assignStudentsToSubject("math", ["001", "002"]);
    await api.saveMark("001", "math", "85");
    await api.saveMarks("001", { math: "90" });
    await api.deleteMark("001", "math");
    await api.reset();

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: init?.method,
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    }));

    expect(calls).toEqual([
      { url: "http://127.0.0.1:5000/api/v1/gradebook", method: "GET", body: undefined },
      {
        url: "http://127.0.0.1:5000/api/v1/students",
        method: "POST",
        body: { id: "001", name: "Aarav" },
      },
      {
        url: "http://127.0.0.1:5000/api/v1/students/001%2Fa",
        method: "PUT",
        body: { id: "002", name: "Aarav" },
      },
      { url: "http://127.0.0.1:5000/api/v1/students/002", method: "DELETE", body: undefined },
      { url: "http://127.0.0.1:5000/api/v1/subjects", method: "POST", body: { name: "Math" } },
      {
        url: "http://127.0.0.1:5000/api/v1/subjects/sub%2F1",
        method: "PUT",
        body: { name: "Math 2" },
      },
      { url: "http://127.0.0.1:5000/api/v1/subjects/sub%2F1", method: "DELETE", body: undefined },
      {
        url: "http://127.0.0.1:5000/api/v1/students/001/subjects",
        method: "PUT",
        body: { subjectIds: ["math"] },
      },
      {
        url: "http://127.0.0.1:5000/api/v1/subjects/math/students",
        method: "PUT",
        body: { studentIds: ["001", "002"] },
      },
      {
        url: "http://127.0.0.1:5000/api/v1/students/001/marks/math",
        method: "PUT",
        body: { value: "85" },
      },
      {
        url: "http://127.0.0.1:5000/api/v1/students/001/marks",
        method: "PATCH",
        body: { marks: { math: "90" } },
      },
      {
        url: "http://127.0.0.1:5000/api/v1/students/001/marks/math",
        method: "DELETE",
        body: undefined,
      },
      { url: "http://127.0.0.1:5000/api/v1/demo/reset", method: "POST", body: undefined },
    ]);
  });
});

function Probe({
  onMutate,
}: {
  onMutate?: (mutate: ReturnType<typeof useGradebook>["mutate"]) => void;
}) {
  const gb = useGradebook();
  return (
    <div>
      <span data-testid="ready">{String(gb.ready)}</span>
      <span data-testid="error">{gb.error ?? ""}</span>
      <span data-testid="reconcile">{String(gb.reconciliationRequired)}</span>
      <span data-testid="avg">{String(gb.analytics.overallAverage)}</span>
      <span data-testid="students">{gb.data.students.map((s) => s.id).join(",")}</span>
      <button type="button" onClick={() => void gb.refresh()}>
        Retry
      </button>
      <button
        type="button"
        onClick={() =>
          onMutate
            ? onMutate(gb.mutate)
            : void gb.mutate(
                () => Promise.reject(new ApiError(400, "bad", "Invalid input")),
                "Saved",
              )
        }
      >
        Mutate
      </button>
    </div>
  );
}

describe("GradebookProvider state transitions", () => {
  it("does not fall back to mock data on load failure and recovers on Retry", async () => {
    const snapshot = makeSnapshot();
    const listMock = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(0, "connection_error", "Server offline"))
      .mockResolvedValueOnce(snapshot);
    const service = { list: listMock } as unknown as GradebookService;

    render(
      <GradebookProvider mode="api" service={service}>
        <Probe />
      </GradebookProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("error")).toHaveTextContent("Server offline"));
    expect(screen.getByTestId("ready")).toHaveTextContent("false");
    expect(screen.getByTestId("students")).toHaveTextContent("");

    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(screen.getByTestId("ready")).toHaveTextContent("true"));
    expect(screen.getByTestId("students")).toHaveTextContent("001");
  });

  it("preserves snapshot on definitive 4xx failure and deduplicates concurrent mutations", async () => {
    const initial = makeSnapshot();
    const updated = makeSnapshot({
      analytics: { ...makeSnapshot().analytics, overallAverage: 91.5 },
    });
    let resolveMutation!: (value: GradebookResponse) => void;
    const slowMutation = vi.fn(
      () =>
        new Promise<GradebookResponse>((resolve) => {
          resolveMutation = resolve;
        }),
    );
    const service = {
      list: vi.fn().mockResolvedValue(initial),
    } as unknown as GradebookService;

    let capturedMutate!: ReturnType<typeof useGradebook>["mutate"];
    render(
      <GradebookProvider mode="api" service={service}>
        <Probe
          onMutate={(m) => {
            capturedMutate = m;
          }}
        />
      </GradebookProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("ready")).toHaveTextContent("true"));
    fireEvent.click(screen.getByText("Mutate"));

    // Start one in-flight mutation and verify a second concurrent call is blocked
    let firstPromise!: Promise<boolean>;
    let secondResult!: boolean;
    await act(async () => {
      firstPromise = capturedMutate(slowMutation, "Updated");
      secondResult = await capturedMutate(slowMutation, "Duplicate");
    });
    expect(secondResult).toBe(false);
    expect(slowMutation).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveMutation(updated);
      await firstPromise;
    });
    expect(screen.getByTestId("avg")).toHaveTextContent("91.5");

    // Definitive 400 error preserves 91.5 snapshot
    let failedResult = true;
    await act(async () => {
      failedResult = await capturedMutate(
        () => Promise.reject(new ApiError(400, "validation_error", "Bad mark")),
        "Should fail",
      );
    });
    expect(failedResult).toBe(false);
    expect(screen.getByTestId("avg")).toHaveTextContent("91.5");
  });

  it("reconciles via GET on timeout and disables mutations if reconciliation fails", async () => {
    const initial = makeSnapshot();
    const reconciled = makeSnapshot({
      analytics: { ...makeSnapshot().analytics, overallAverage: 77 },
    });
    const listMock = vi
      .fn()
      .mockResolvedValueOnce(initial)
      .mockRejectedValueOnce(new ApiError(0, "connection_error", "Still offline"))
      .mockResolvedValueOnce(reconciled);
    const service = { list: listMock } as unknown as GradebookService;

    let capturedMutate!: ReturnType<typeof useGradebook>["mutate"];
    render(
      <GradebookProvider mode="api" service={service}>
        <Probe
          onMutate={(m) => {
            capturedMutate = m;
          }}
        />
      </GradebookProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("ready")).toHaveTextContent("true"));
    fireEvent.click(screen.getByText("Mutate"));

    // Ambiguous timeout where reconciliation GET also fails -> reconciliationRequired = true
    await act(async () => {
      await capturedMutate(
        () => Promise.reject(new ApiError(0, "request_timeout", "Timed out")),
        "Save",
      );
    });
    expect(screen.getByTestId("reconcile")).toHaveTextContent("true");

    // Further mutations are blocked until Retry succeeds
    const extraCall = vi.fn();
    let blocked = true;
    await act(async () => {
      blocked = await capturedMutate(extraCall, "Blocked");
    });
    expect(blocked).toBe(false);
    expect(extraCall).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(screen.getByTestId("reconcile")).toHaveTextContent("false"));
    expect(screen.getByTestId("avg")).toHaveTextContent("77");
  });

  it("protects CSV export against spreadsheet formula injection and uses authoritative analytics", () => {
    const data = makeSnapshot({
      data: {
        subjects: [{ id: "math", name: "Math", area: "Area", color: "lavender" }],
        students: [
          {
            id: "001",
            name: "=CMD()",
            subjectIds: ["math"],
            marks: { math: 80 },
            addedAt: "2026-12-01T09:00:00Z",
          },
        ],
      },
    }).data;

    const authoritative = {
      "001": {
        recorded: 3,
        enrolled: 4,
        total: 170,
        average: 170 / 3,
        complete: false,
      },
    };

    const csv = resultsCsv(data, authoritative);
    expect(csv).toContain(`"'=CMD()"`);
    expect(csv).toContain(`"56.67"`);
    expect(csv).toContain(`"Incomplete"`);
  });

  it("hides demo reset in standard database mode and consumes backend analytics", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // Provide intentionally distinct backend analytics to verify components read analytics rather than recomputing
    const snapshot = makeSnapshot({
      mode: "standard",
      analytics: {
        totalStudents: 1,
        totalSubjects: 1,
        overallAverage: 56.6666667,
        studentsWithMarks: 1,
        recordedMarks: 3,
        completeResults: 0,
        studentResults: {
          "001": {
            recorded: 3,
            enrolled: 4,
            total: 170,
            average: 170 / 3,
            complete: false,
          },
        },
        subjectAverages: { math: 56.6666667 },
        distribution: [
          { name: "0–39", students: 0 },
          { name: "40–59", students: 1 },
          { name: "60–79", students: 0 },
          { name: "80–100", students: 0 },
        ],
      },
    });
    const service = {
      list: vi.fn().mockResolvedValue(snapshot),
    } as unknown as GradebookService;

    const { unmount } = render(
      <GradebookProvider mode="api" service={service}>
        <Settings />
      </GradebookProvider>,
    );

    await waitFor(() =>
      expect(screen.getByText("Persistent standard workspace")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Reset demo data")).not.toBeInTheDocument();
    unmount();

    render(
      <GradebookProvider mode="api" service={service}>
        <Results />
      </GradebookProvider>,
    );

    await waitFor(() => expect(screen.getAllByText("56.7%").length).toBeGreaterThan(0));
    expect(screen.getByText("3 of 4")).toBeInTheDocument();
  });
});
