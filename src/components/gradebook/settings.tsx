import { useState } from "react";
import { Sun, Moon, Monitor, Download, RotateCcw, BookOpenCheck, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import { resultsCsv, downloadFile } from "@/lib/gradebook/export";
import { PageHeading, LoadingIndicator } from "./shared";
import { ConfirmDialog } from "./dialogs";
export function Settings() {
  const {
    data,
    analytics,
    appMode,
    databaseMode,
    mutationBlocked,
    appearance,
    setAppearance,
    mutate,
  } = useGradebook();
  const [reset, setReset] = useState(false);
  const workspaceLabel =
    appMode === "mock"
      ? "Browser-only demo"
      : databaseMode === "demo"
        ? "Persistent Python demo"
        : "Persistent standard workspace";
  const canResetDemo = appMode === "mock" || databaseMode === "demo";
  return (
    <>
      <LoadingIndicator />
      <PageHeading title="Settings" description="Make a little room for your preferences." />
      <div className="settings-content">
        <section className="settings-section">
          <div>
            <h2>Your workspace</h2>
            <p>A home for your classroom’s progress.</p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-sm">
              <span>Workspace</span>
              <strong>{workspaceLabel}</strong>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Academic year</span>
              <span className="text-muted-foreground">2026–27</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Version</span>
              <span className="pill tone-lavender">
                {appMode === "api" ? "1.0 · Python + SQLite" : "1.0 · Browser-only demo"}
              </span>
            </div>
          </div>
        </section>
        <section className="settings-section">
          <div>
            <h2>Appearance</h2>
            <p>A workspace that feels right for you.</p>
          </div>
          <div className="appearance-options" role="group" aria-label="Workspace appearance">
            {(
              [
                { label: "Light", value: "light", icon: Sun },
                { label: "Dark", value: "dark", icon: Moon },
                { label: "System", value: "system", icon: Monitor },
              ] as const
            ).map((theme) => (
              <Button
                key={theme.label}
                variant="ghost"
                className={`appearance-option ${appearance === theme.value ? "selected" : ""}`}
                aria-pressed={appearance === theme.value}
                onClick={() => setAppearance(theme.value)}
              >
                <span className={`theme-preview ${theme.value}-preview`}>
                  <span className="preview-sidebar" />
                  <span className="preview-main">
                    <span />
                    <span />
                  </span>
                </span>
                <span className="flex items-center gap-2 text-xs">
                  <theme.icon size={14} />
                  {theme.label}
                  {appearance === theme.value && <Check size={14} className="text-primary" />}
                </span>
              </Button>
            ))}
          </div>
        </section>
        <section className="settings-section">
          <div>
            <h2>Export your data</h2>
            <p>Take your classroom records with you.</p>
          </div>
          <div>
            <div className="settings-buttons">
              <Button
                variant="outline"
                onClick={() => {
                  downloadFile(resultsCsv(data, analytics.studentResults), "gradebook-results.csv");
                  toast.success("Results exported");
                }}
              >
                <Download />
                Results CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  downloadFile(
                    JSON.stringify(data, null, 2),
                    "gradebook-data.json",
                    "application/json",
                  );
                  toast.success("All data exported");
                }}
              >
                <Download />
                All data (JSON)
              </Button>
            </div>
            <p className="form-hint mt-3">
              JSON includes all students, subjects, assignments and marks.
            </p>
          </div>
        </section>
        {canResetDemo && (
          <section className="settings-section">
            <div>
              <h2>Demo data</h2>
              <p>A fresh start, whenever you need one.</p>
            </div>
            <div>
              <Button disabled={mutationBlocked} variant="outline" onClick={() => setReset(true)}>
                <RotateCcw />
                Reset demo data
              </Button>
              <p className="form-hint mt-3">
                Restore the original 12 students, 6 subjects and academic records.
                <br />
                Your current changes will be replaced.
              </p>
            </div>
          </section>
        )}
        <section className="settings-section">
          <div>
            <h2>About Gradebook</h2>
            <p>Every student. Every step forward.</p>
          </div>
          <div>
            <div className="about-box">
              <span className="brand-mark">
                <BookOpenCheck size={24} />
              </span>
              <div>
                <h3 className="text-lg font-bold">
                  Gradebook<span className="brand-dot">.</span>
                </h3>
                <p>Your friendly academic companion.</p>
              </div>
            </div>
            <p className="mt-4">
              Designed for teachers and academic administrators, with a little more clarity and a
              little less paperwork.
            </p>
            <p className="mt-3">
              {appMode === "mock"
                ? "This browser-only demo uses fictional records. Changes are temporary and reset when the page is reloaded. Export your data before leaving."
                : databaseMode === "demo"
                  ? "Connected to a persistent Python and SQLite demo database with fictional records. Changes survive page reloads and server restarts until you reset demo data."
                  : "Connected to a persistent Python and SQLite database. Changes are saved automatically and survive page reloads and server restarts."}
            </p>
          </div>
        </section>
      </div>
      {reset && (
        <ConfirmDialog
          title="Reset the demo workspace?"
          description="All current changes will be lost. Gradebook will restore its original 12 students, 6 subjects, and sample marks. Export your data first if you want to keep it."
          label="Reset demo data"
          onClose={() => setReset(false)}
          onConfirm={async () => {
            if (await mutate(() => gradebookService.reset(), "Demo data restored")) setReset(false);
          }}
        />
      )}
    </>
  );
}
