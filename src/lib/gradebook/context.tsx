import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ApiError } from "./api";
import { academicSummary } from "./calculations";
import { createDemoData } from "./mock-data";
import { gradebookAppMode, gradebookService } from "./service";
import type {
  DatabaseMode,
  GradebookAnalytics,
  GradebookAppMode,
  GradebookData,
  GradebookResponse,
  GradebookService,
} from "./types";

type Appearance = "light" | "dark" | "system";
const appearanceKey = "gradebook.appearance";

const EMPTY_DATA: GradebookData = { students: [], subjects: [] };
const EMPTY_ANALYTICS: GradebookAnalytics = {
  totalStudents: 0,
  totalSubjects: 0,
  overallAverage: null,
  studentsWithMarks: 0,
  recordedMarks: 0,
  completeResults: 0,
  studentResults: {},
  subjectAverages: {},
  distribution: [
    { name: "0–39", students: 0 },
    { name: "40–59", students: 0 },
    { name: "60–79", students: 0 },
    { name: "80–100", students: 0 },
  ],
};

function createInitialMockSnapshot(): GradebookResponse {
  const data = createDemoData();
  return {
    data,
    analytics: academicSummary(data),
    mode: "demo",
  };
}

function isDefinitiveFailure(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status >= 400 && error.status < 500;
  }
  return error instanceof Error;
}

interface GradebookContextValue {
  data: GradebookData;
  analytics: GradebookAnalytics;
  snapshot: GradebookResponse | null;
  ready: boolean;
  appMode: GradebookAppMode;
  databaseMode: DatabaseMode | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  reconciliationRequired: boolean;
  dark: boolean;
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
  refresh: () => Promise<boolean>;
  mutate: (action: () => Promise<GradebookResponse>, message: string) => Promise<boolean>;
}

const Context = createContext<GradebookContextValue | null>(null);

interface GradebookProviderProps {
  children: ReactNode;
  service?: GradebookService;
  mode?: GradebookAppMode;
}

export function GradebookProvider({
  children,
  service = gradebookService,
  mode = gradebookAppMode,
}: GradebookProviderProps) {
  const [snapshot, setSnapshot] = useState<GradebookResponse | null>(() =>
    mode === "mock" ? createInitialMockSnapshot() : null,
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reconciliationRequired, setReconciliationRequired] = useState(false);
  const [appearance, selectAppearance] = useState<Appearance>("light");
  const [systemDark, setSystemDark] = useState(false);

  const inFlightRef = useRef(false);
  const reconciliationRequiredRef = useRef(false);
  const requestGenRef = useRef(0);
  const mountedRef = useRef(true);

  const dark = appearance === "dark" || (appearance === "system" && systemDark);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(appearanceKey);
      if (stored === "dark" || stored === "system") selectAppearance(stored);
    } catch {
      // Appearance still works for this session when storage is unavailable.
    }
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  function setAppearance(value: Appearance) {
    selectAppearance(value);
    try {
      localStorage.setItem(appearanceKey, value);
    } catch {
      // Keep the in-memory selection.
    }
  }

  const refresh = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) return false;
    const generation = ++requestGenRef.current;
    setLoading(true);
    try {
      const result = await service.list();
      if (!mountedRef.current || generation !== requestGenRef.current) return false;
      setSnapshot(result);
      setError(null);
      reconciliationRequiredRef.current = false;
      setReconciliationRequired(false);
      return true;
    } catch (err) {
      if (!mountedRef.current || generation !== requestGenRef.current) return false;
      const message =
        err instanceof Error ? err.message : "Unable to communicate with Gradebook's server.";
      setError(message);
      return false;
    } finally {
      if (mountedRef.current && generation === requestGenRef.current) {
        setLoading(false);
      }
    }
  }, [service]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  async function mutate(
    action: () => Promise<GradebookResponse>,
    message: string,
  ): Promise<boolean> {
    if (
      inFlightRef.current ||
      reconciliationRequiredRef.current ||
      reconciliationRequired ||
      snapshot === null
    ) {
      return false;
    }
    inFlightRef.current = true;
    setBusy(true);
    const generation = ++requestGenRef.current;

    try {
      const nextSnapshot = await action();
      if (!mountedRef.current) return false;
      setSnapshot(nextSnapshot);
      setError(null);
      reconciliationRequiredRef.current = false;
      setReconciliationRequired(false);
      toast.success(message);
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;

      if (isDefinitiveFailure(err)) {
        toast.error(err instanceof Error ? err.message : "Something went wrong.");
        return false;
      }

      reconciliationRequiredRef.current = true;
      setReconciliationRequired(true);
      try {
        const reconciled = await service.list();
        if (!mountedRef.current || generation !== requestGenRef.current) return false;
        setSnapshot(reconciled);
        setError(null);
        reconciliationRequiredRef.current = false;
        setReconciliationRequired(false);
        toast.error("Save outcome could not be confirmed; refreshed latest data from server.");
      } catch (refreshErr) {
        if (!mountedRef.current) return false;
        const refreshMessage =
          refreshErr instanceof Error
            ? refreshErr.message
            : "Unable to communicate with Gradebook's server.";
        setError(refreshMessage);
        toast.error(
          "Save outcome could not be confirmed and refresh failed. Please retry before making further changes.",
        );
      }
      return false;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  return (
    <Context.Provider
      value={{
        data: snapshot?.data ?? EMPTY_DATA,
        analytics: snapshot?.analytics ?? EMPTY_ANALYTICS,
        snapshot,
        ready: snapshot !== null,
        appMode: mode,
        databaseMode: snapshot?.mode ?? null,
        loading,
        busy,
        error,
        reconciliationRequired,
        dark,
        appearance,
        setAppearance,
        refresh,
        mutate,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useGradebook() {
  const value = useContext(Context);
  if (!value) throw new Error("Gradebook provider is missing");
  return value;
}
