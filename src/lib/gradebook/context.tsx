import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createDemoData } from "./mock-data";
import { gradebookService } from "./service";
import type { GradebookData } from "./types";
type Appearance = "light" | "dark" | "system";
const appearanceKey = "gradebook.appearance";
interface GradebookContextValue {
  data: GradebookData;
  loading: boolean;
  busy: boolean;
  dark: boolean;
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
  mutate: (action: () => Promise<GradebookData>, message: string) => Promise<boolean>;
}
const Context = createContext<GradebookContextValue | null>(null);
export function GradebookProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(createDemoData);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [appearance, selectAppearance] = useState<Appearance>("light");
  const [systemDark, setSystemDark] = useState(false);
  const dark = appearance === "dark" || (appearance === "system" && systemDark);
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
  useEffect(() => {
    let active = true;
    gradebookService.list().then((result) => {
      if (active) {
        setData(result);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  async function mutate(action: () => Promise<GradebookData>, message: string) {
    setBusy(true);
    try {
      setData(await action());
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider value={{ data, loading, busy, dark, appearance, setAppearance, mutate }}>
      {children}
    </Context.Provider>
  );
}
export function useGradebook() {
  const value = useContext(Context);
  if (!value) throw new Error("Gradebook provider is missing");
  return value;
}
