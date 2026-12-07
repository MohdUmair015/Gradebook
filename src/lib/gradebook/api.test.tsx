// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { StrictMode, type ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  createApiGradebookService,
  parseGradebookResponse,
  resolveGradebookConfig,
} from "./api";
import { GradebookProvider, useGradebook } from "./context";
import { resultsCsv } from "./export";
import { AppShell } from "@/components/gradebook/app-shell";
import { Overview } from "@/components/gradebook/overview";
import { Results } from "@/components/gradebook/results";
import { Settings } from "@/components/gradebook/settings";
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

function renderWithRouter(ui: ReactNode) {
  const rootRoute = createRootRoute({
    component: () => <>{ui}</>,
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => null,
  });
  const studentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/students",
    component: () => null,
  });
  const subjectsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/subjects",
    component: () => null,
  });
  const marksRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/marks",
    component: () => null,
  });
  const resultsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/results",
    component: () => null,
  });
  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings",
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      indexRoute,
      studentsRoute,
      subjectsRoute,
      marksRoute,
      resultsRoute,
      settingsRoute,
    ]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(<RouterProvider router={router} />);
}

async function checkWorkspaceMessage(label: string, description: RegExp) {
  await waitFor(() =>
    expect(screen.getByRole("complementary", { name: "Main navigation" })).toHaveTextContent(label),
  );
  fireEvent.click(screen.getByRole("button", { name: "About this workspace" }));
  expect(screen.getByRole("dialog")).toHaveTextContent(description);
  fireEvent.click(screen.getByRole("button", { name: "Got it" }));
}

describe("API config and response schema validation", () => {
  it("resolves mock and api configurations strictly", () => {
    expect(resolveGradebookConfig({})).toEqual({ mode: "mock" });
    expect(resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "mock" })).toEqual({ mode: "mock" });
    expect(
      resolveGradebookConfig({
        VITE_GRADEBOOK_MODE: "api",
        VITE_API_BASE_URL: "http://127.0.0.1:5055///",
      }),
    ).toEqual({ mode: "api", apiBaseUrl: "http://127.0.0.1:5055" });

    expect(() => resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "invalid" })).toThrow();
    expect(() => resolveGradebookConfig({ VITE_GRADEBOOK_MODE: "api" })).toThrow();
    expect(() =>
      resolveGradebookConfig({
        VITE_GRADEBOOK_MODE: "api",
        VITE_API_BASE_URL: "ftp://127.0.0.1:5055",
      }),
    ).toThrow();
  });

  it("rejects malformed or relationally inconsistent snapshots as protocol_error", () => {
    const valid = makeSnapshot();
    expect(parseGradebookResponse(valid)).toEqual(valid);

    // Zero marks and null averages remain valid
    const zeroAndNull = makeSnapshot({
      data: {
        subjects: [
          { id: "math", name: "Math", area: "Area", color: "lavender" },
          { id: "sci", name: "Science", area: "Area", color: "mint" },
        ],
        students: [
          {
            id: "001",
            name: "Aarav",
            subjectIds: ["math"],
            marks: { math: 0 },
            addedAt: "2026-12-01T09:00:00Z",
          },
          {
            id: "002",
            name: "Olivia",
            subjectIds: ["sci"],
            marks: {},
            addedAt: "2026-12-01T09:00:00Z",
          },
        ],
      },
      analytics: {
        totalStudents: 2,
        totalSubjects: 2,
        overallAverage: 0,
        studentsWithMarks: 1,
        recordedMarks: 1,
        completeResults: 1,
        studentResults: {
          "001": { recorded: 1, enrolled: 1, total: 0, average: 0, complete: true },
          "002": { recorded: 0, enrolled: 1, total: 0, average: null, complete: false },
        },
        subjectAverages: { math: 0, sci: null },
        distribution: [
          { name: "0–39", students: 1 },
          { name: "40–59", students: 0 },
          { name: "60–79", students: 0 },
          { name: "80–100", students: 0 },
        ],
      },
    });
    expect(parseGradebookResponse(zeroAndNull)).toEqual(zeroAndNull);

    const invalidPayloads: unknown[] = [
      // Duplicate student ID
      {
        ...valid,
        data: {
          ...valid.data,
          students: [valid.data.students[0]!, valid.data.students[0]!],
        },
        analytics: { ...valid.analytics, totalStudents: 2 },
      },
      // Duplicate subject ID
      {
        ...valid,
        data: {
          ...valid.data,
          subjects: [valid.data.subjects[0]!, valid.data.subjects[0]!],
        },
        analytics: { ...valid.analytics, totalSubjects: 2 },
      },
      // Duplicate enrollment
      {
        ...valid,
        data: {
          ...valid.data,
          students: [{ ...valid.data.students[0]!, subjectIds: ["math", "math"] }],
        },
      },
      // Enrollment referencing nonexistent subject
      {
        ...valid,
        data: {
          ...valid.data,
          students: [{ ...valid.data.students[0]!, subjectIds: ["ghost"], marks: {} }],
        },
      },
      // Mark for non-enrolled subject
      {
        ...valid,
        data: {
          ...valid.data,
          students: [{ ...valid.data.students[0]!, subjectIds: [], marks: { math: 50 } }],
        },
      },
      // Missing studentResults key
      {
        ...valid,
        analytics: { ...valid.analytics, studentResults: {} },
      },
      // Unexpected subjectAverages key
      {
        ...valid,
        analytics: { ...valid.analytics, subjectAverages: { math: 80, extra: 90 } },
      },
      // Inconsistent totalStudents
      {
        ...valid,
        analytics: { ...valid.analytics, totalStudents: 99 },
      },
      // Impossible recorded count
      {
        ...valid,
        analytics: {
          ...valid.analytics,
          studentResults: {
            "001": { recorded: 2, enrolled: 1, total: 80, average: 80, complete: true },
          },
        },
      },
      // Invalid distribution categories
      {
        ...valid,
        analytics: {
          ...valid.analytics,
          distribution: [{ name: "0–50", students: 1 }],
        },
      },
    ];

    for (const bad of invalidPayloads) {
      expect(() => parseGradebookResponse(bad)).toThrow(ApiError);
      try {
        parseGradebookResponse(bad);
      } catch (err) {
        expect((err as ApiError).code).toBe("protocol_error");
      }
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

    const api = createApiGradebookService("http://127.0.0.1:5055/");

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
      { url: "http://127.0.0.1:5055/api/v1/gradebook", method: "GET", body: undefined },
      {
        url: "http://127.0.0.1:5055/api/v1/students",
        method: "POST",
        body: { id: "001", name: "Aarav" },
      },
      {
        url: "http://127.0.0.1:5055/api/v1/students/001%2Fa",
        method: "PUT",
        body: { id: "002", name: "Aarav" },
      },
      { url: "http://127.0.0.1:5055/api/v1/students/002", method: "DELETE", body: undefined },
      { url: "http://127.0.0.1:5055/api/v1/subjects", method: "POST", body: { name: "Math" } },
      {
        url: "http://127.0.0.1:5055/api/v1/subjects/sub%2F1",
        method: "PUT",
        body: { name: "Math 2" },
      },
      { url: "http://127.0.0.1:5055/api/v1/subjects/sub%2F1", method: "DELETE", body: undefined },
      {
        url: "http://127.0.0.1:5055/api/v1/students/001/subjects",
        method: "PUT",
        body: { subjectIds: ["math"] },
      },
      {
        url: "http://127.0.0.1:5055/api/v1/subjects/math/students",
        method: "PUT",
        body: { studentIds: ["001", "002"] },
      },
      {
        url: "http://127.0.0.1:5055/api/v1/students/001/marks/math",
        method: "PUT",
        body: { value: "85" },
      },
      {
        url: "http://127.0.0.1:5055/api/v1/students/001/marks",
        method: "PATCH",
        body: { marks: { math: "90" } },
      },
      {
        url: "http://127.0.0.1:5055/api/v1/students/001/marks/math",
        method: "DELETE",
        body: undefined,
      },
      { url: "http://127.0.0.1:5055/api/v1/demo/reset", method: "POST", body: undefined },
    ]);
  });
});

function Probe({ onContext }: { onContext?: (ctx: ReturnType<typeof useGradebook>) => void }) {
  const gb = useGradebook();
  onContext?.(gb);
  return (
    <div>
      <span data-testid="ready">{String(gb.ready)}</span>
      <span data-testid="loading">{String(gb.loading)}</span>
      <span data-testid="busy">{String(gb.busy)}</span>
      <span data-testid="blocked">{String(gb.mutationBlocked)}</span>
      <span data-testid="error">{gb.error ?? ""}</span>
      <span data-testid="reconcile">{String(gb.reconciliationRequired)}</span>
      <span data-testid="avg">{String(gb.analytics.overallAverage)}</span>
      <span data-testid="students">{gb.data.students.map((s) => s.id).join(",")}</span>
      <button type="button" onClick={() => void gb.refresh()}>
        Retry
      </button>
    </div>
  );
}

describe("GradebookProvider synchronization and ambiguous handling", () => {
  it("prevents overlapping refresh and mutation operations and cleans up loading/busy", async () => {
    const initial = makeSnapshot();
    const refreshed = makeSnapshot({
      analytics: { ...makeSnapshot().analytics, overallAverage: 84 },
    });
    const mutated = makeSnapshot({
      analytics: { ...makeSnapshot().analytics, overallAverage: 92 },
    });

    let resolveInitial!: (v: GradebookResponse) => void;
    let resolveSecondRefresh!: (v: GradebookResponse) => void;
    const listMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<GradebookResponse>((resolve) => {
            resolveInitial = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<GradebookResponse>((resolve) => {
            resolveSecondRefresh = resolve;
          }),
      );

    let resolveMutation!: (v: GradebookResponse) => void;
    const mutationAction = vi.fn(
      () =>
        new Promise<GradebookResponse>((resolve) => {
          resolveMutation = resolve;
        }),
    );

    const service = { list: listMock } as unknown as GradebookService;
    let latestCtx!: ReturnType<typeof useGradebook>;

    render(
      <GradebookProvider mode="api" service={service}>
        <Probe
          onContext={(ctx) => {
            latestCtx = ctx;
          }}
        />
      </GradebookProvider>,
    );

    // While initial refresh is in-flight, duplicate refresh and mutation are both blocked
    expect(screen.getByTestId("loading")).toHaveTextContent("true");
    expect(screen.getByTestId("blocked")).toHaveTextContent("true");

    let overlapRefresh = true;
    let overlapMutate = true;
    await act(async () => {
      overlapRefresh = await latestCtx.refresh();
      overlapMutate = await latestCtx.mutate(mutationAction, "Blocked");
    });
    expect(overlapRefresh).toBe(false);
    expect(overlapMutate).toBe(false);
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(mutationAction).not.toHaveBeenCalled();

    await act(async () => {
      resolveInitial(initial);
    });
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("ready")).toHaveTextContent("true");
    expect(screen.getByTestId("blocked")).toHaveTextContent("false");

    // Start mutation; overlapping refresh is blocked until mutation settles
    let mutatePromise!: Promise<boolean>;
    await act(async () => {
      mutatePromise = latestCtx.mutate(mutationAction, "Saved");
    });
    expect(screen.getByTestId("busy")).toHaveTextContent("true");

    let blockedRefresh = true;
    await act(async () => {
      blockedRefresh = await latestCtx.refresh();
    });
    expect(blockedRefresh).toBe(false);
    expect(listMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveMutation(mutated);
      await mutatePromise;
    });
    expect(screen.getByTestId("busy")).toHaveTextContent("false");
    expect(screen.getByTestId("avg")).toHaveTextContent("92");

    // Subsequent refresh now acquires cleanly
    let refreshPromise!: Promise<boolean>;
    await act(async () => {
      refreshPromise = latestCtx.refresh();
    });
    await act(async () => {
      resolveSecondRefresh(refreshed);
      await refreshPromise;
    });
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("avg")).toHaveTextContent("84");
  });

  it("keeps the current Strict Mode refresh locked when the obsolete refresh settles", async () => {
    let resolveObsolete!: (value: GradebookResponse) => void;
    let resolveCurrent!: (value: GradebookResponse) => void;
    const obsolete = new Promise<GradebookResponse>((resolve) => {
      resolveObsolete = resolve;
    });
    const current = new Promise<GradebookResponse>((resolve) => {
      resolveCurrent = resolve;
    });
    const latest = makeSnapshot({ mode: "standard" });
    const subsequent = makeSnapshot({ mode: "demo" });
    const list = vi
      .fn()
      .mockResolvedValueOnce(obsolete)
      .mockResolvedValueOnce(current)
      .mockResolvedValue(subsequent);
    let context!: ReturnType<typeof useGradebook>;
    render(
      <StrictMode>
        <GradebookProvider
          mode="api"
          service={{ ...createApiGradebookService("http://127.0.0.1:5055"), list }}
        >
          <Probe
            onContext={(value) => {
              context = value;
            }}
          />
        </GradebookProvider>
      </StrictMode>,
    );
    expect(list).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolveObsolete(makeSnapshot({ mode: "demo" }));
    });
    expect(context.snapshot).toBeNull();
    expect(context.loading).toBe(true);
    await act(async () => {
      expect(await context.refresh()).toBe(false);
    });
    expect(list).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolveCurrent(latest);
    });
    expect(context.snapshot).toBe(latest);
    expect(context.loading).toBe(false);
    expect(context.canMutate).toBe(true);
    await act(async () => {
      expect(await context.refresh()).toBe(true);
    });
    expect(list).toHaveBeenCalledTimes(3);
    expect(context.snapshot).toBe(subsequent);
  });

  it("loads cleanly under React StrictMode double-invocation", async () => {
    const snapshot = makeSnapshot();
    const service = {
      list: vi.fn().mockResolvedValue(snapshot),
    } as unknown as GradebookService;

    render(
      <StrictMode>
        <GradebookProvider mode="api" service={service}>
          <Probe />
        </GradebookProvider>
      </StrictMode>,
    );

    await waitFor(() => expect(screen.getByTestId("ready")).toHaveTextContent("true"));
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("students")).toHaveTextContent("001");
  });

  it("keeps mutations locked after an ambiguous mutation even when informational GET succeeds", async () => {
    const initial = makeSnapshot();
    // Commit happens AFTER the initial informational GET
    const postCommit = makeSnapshot({
      analytics: { ...makeSnapshot().analytics, overallAverage: 95 },
    });
    const listMock = vi
      .fn()
      .mockResolvedValueOnce(initial)
      .mockResolvedValueOnce(initial) // informational GET sees pre-commit state
      .mockResolvedValueOnce(postCommit); // explicit recovery refresh sees committed state
    const service = { list: listMock } as unknown as GradebookService;

    let latestCtx!: ReturnType<typeof useGradebook>;
    render(
      <GradebookProvider mode="api" service={service}>
        <Probe
          onContext={(ctx) => {
            latestCtx = ctx;
          }}
        />
      </GradebookProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("ready")).toHaveTextContent("true"));

    // Ambiguous 408 / timeout triggers informational GET, but keeps reconciliationRequired = true
    await act(async () => {
      await latestCtx.mutate(
        () => Promise.reject(new ApiError(408, "request_timeout", "Timed out")),
        "Save",
      );
    });
    expect(screen.getByTestId("reconcile")).toHaveTextContent("true");
    expect(screen.getByTestId("blocked")).toHaveTextContent("true");
    expect(screen.getByTestId("error")).toHaveTextContent("may still be applied");

    const blockedCall = vi.fn();
    let allowed = true;
    await act(async () => {
      allowed = await latestCtx.mutate(blockedCall, "Blocked");
    });
    expect(allowed).toBe(false);
    expect(blockedCall).not.toHaveBeenCalled();

    // Explicit Retry recovers and unlocks editing
    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(screen.getByTestId("reconcile")).toHaveTextContent("false"));
    expect(screen.getByTestId("blocked")).toHaveTextContent("false");
    expect(screen.getByTestId("avg")).toHaveTextContent("95");
  });

  it.each([
    ["mock", "Browser-only demo", /browser-only demo uses fictional records/i],
    ["api", "Persistent Python demo", /persistent Python and SQLite demo database/i],
  ] as const)("identifies the %s demo in the sidebar and help", async (mode, label, help) => {
    const service = {
      ...createApiGradebookService("http://127.0.0.1:5055"),
      list: vi.fn().mockResolvedValue(makeSnapshot({ mode: "demo" })),
    };
    renderWithRouter(
      <GradebookProvider mode={mode} service={service}>
        <AppShell>
          <span>Workspace</span>
        </AppShell>
      </GradebookProvider>,
    );
    await checkWorkspaceMessage(label, help);
  });

  it("renders AppShell connection error with no mock records, recovers on Retry, and disables mutation controls when blocked", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );

    const snapshot = makeSnapshot({
      mode: "standard",
      data: {
        subjects: [
          { id: "math", name: "Mathematics", area: "Area", color: "lavender" },
          { id: "sci", name: "Science", area: "Area", color: "mint" },
          { id: "eng", name: "English", area: "Area", color: "pink" },
          { id: "hist", name: "History", area: "Area", color: "peach" },
        ],
        students: [
          {
            id: "001",
            name: "Aarav Sharma",
            subjectIds: ["math", "sci", "eng", "hist"],
            marks: { math: 70, sci: 0, eng: 100 },
            addedAt: "2026-12-01T09:00:00Z",
          },
        ],
      },
      analytics: {
        totalStudents: 1,
        totalSubjects: 4,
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
        subjectAverages: { math: 70, sci: 0, eng: 100, hist: null },
        distribution: [
          { name: "0–39", students: 0 },
          { name: "40–59", students: 1 },
          { name: "60–79", students: 0 },
          { name: "80–100", students: 0 },
        ],
      },
    });

    let failInitial!: (error: Error) => void;
    const initial = new Promise<GradebookResponse>((_, reject) => {
      failInitial = reject;
    });
    const listMock = vi
      .fn()
      .mockReturnValueOnce(initial)
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValue(snapshot);

    let latestCtx!: ReturnType<typeof useGradebook>;
    function OverviewWithContext() {
      latestCtx = useGradebook();
      return <Overview />;
    }

    const service = { list: listMock } as unknown as GradebookService;

    renderWithRouter(
      <GradebookProvider mode="api" service={service}>
        <AppShell>
          <OverviewWithContext />
        </AppShell>
      </GradebookProvider>,
    );

    await checkWorkspaceMessage("Connecting…", /contacting the server/i);
    await act(async () => {
      failInitial(new ApiError(0, "connection_error", "Backend offline"));
    });
    await checkWorkspaceMessage("Server unavailable", /could not load your workspace.*Retry/i);

    // Initial API failure shows AppShell error and NO mock records
    await waitFor(() =>
      expect(screen.getByText("Unable to connect to Gradebook")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Olivia Bennett")).not.toBeInTheDocument();

    // Retry recovers in API mode
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument(),
    );
    expect(screen.getAllByText("56.7%").length).toBeGreaterThan(0);

    await checkWorkspaceMessage(
      "Persistent standard workspace",
      /persistent Python and SQLite workspace/i,
    );

    // Trigger ambiguous 500 error -> Add student button becomes visibly disabled
    await act(async () => {
      await latestCtx.mutate(
        () => Promise.reject(new ApiError(500, "internal_error", "Server error")),
        "Save",
      );
    });
    expect(screen.getByRole("button", { name: "Add student" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    await checkWorkspaceMessage(
      "Recovery required",
      /records may be stale.*operation has finished.*Retry.*resume editing/i,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await checkWorkspaceMessage(
      "Persistent standard workspace",
      /persistent Python and SQLite workspace/i,
    );
  });

  it("hides demo reset in standard database mode, consumes authoritative analytics, and sanitizes CSV", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );

    const snapshot = makeSnapshot({
      mode: "standard",
      data: {
        subjects: [
          { id: "math", name: "Mathematics", area: "Area", color: "lavender" },
          { id: "sci", name: "Science", area: "Area", color: "mint" },
          { id: "eng", name: "English", area: "Area", color: "pink" },
          { id: "hist", name: "History", area: "Area", color: "peach" },
        ],
        students: [
          {
            id: "001",
            name: "=CMD()",
            subjectIds: ["math", "sci", "eng", "hist"],
            marks: { math: 70, sci: 0, eng: 100 },
            addedAt: "2026-12-01T09:00:00Z",
          },
        ],
      },
      analytics: {
        totalStudents: 1,
        totalSubjects: 4,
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
        subjectAverages: { math: 70, sci: 0, eng: 100, hist: null },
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

    const csv = resultsCsv(snapshot.data, snapshot.analytics.studentResults);
    expect(csv).toContain(`"'=CMD()"`);
    expect(csv).toContain(`"56.67"`);
    expect(csv).toContain(`"Incomplete"`);
  });
});
