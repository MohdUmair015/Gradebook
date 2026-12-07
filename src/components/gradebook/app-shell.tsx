import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpenCheck,
  LayoutDashboard,
  UsersRound,
  BookOpen,
  ClipboardPenLine,
  ChartNoAxesCombined,
  Settings,
  Menu,
  X,
  GraduationCap,
  ArrowUpRight,
  CircleHelp,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useGradebook } from "@/lib/gradebook/context";
const navigation = [
  { to: "/" as const, label: "Overview", icon: LayoutDashboard },
  { to: "/students" as const, label: "Students", icon: UsersRound },
  { to: "/subjects" as const, label: "Subjects", icon: BookOpen },
  { to: "/marks" as const, label: "Marks", icon: ClipboardPenLine },
  { to: "/results" as const, label: "Results", icon: ChartNoAxesCombined },
];
const workspaceHelp = {
  "Browser-only demo":
    "This browser-only demo uses fictional records. Changes stay available while the app is open and are not saved after a reload. Export your records from Settings before leaving.",
  "Connecting…": "Gradebook is contacting the server to load your workspace.",
  "Server unavailable":
    "Gradebook could not load your workspace. When the server is available, select Retry.",
  "Recovery required":
    "The displayed records may be stale. Confirm that the interrupted server operation has finished, then select Retry to load the saved records and resume editing.",
  "Persistent Python demo":
    "Connected to a persistent Python and SQLite demo database with fictional records. Changes persist across reloads and server restarts until you reset demo data.",
  "Persistent standard workspace":
    "Connected to a persistent Python and SQLite workspace. Changes are saved automatically across reloads and server restarts.",
};

function getWorkspaceLabel({
  appMode,
  databaseMode,
  loading,
  reconciliationRequired,
}: ReturnType<typeof useGradebook>): keyof typeof workspaceHelp {
  if (appMode === "mock") return "Browser-only demo";
  if (databaseMode === null) return loading ? "Connecting…" : "Server unavailable";
  if (reconciliationRequired) return "Recovery required";
  return databaseMode === "demo" ? "Persistent Python demo" : "Persistent standard workspace";
}

export function AppShell({ children }: { children: ReactNode }) {
  const gradebook = useGradebook();
  const { appMode, ready, loading, busy, error, reconciliationRequired, refresh } = gradebook;
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/+$/, "") || "/" });
  const workspaceLabel = getWorkspaceLabel(gradebook);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [help, setHelp] = useState(false);
  const [mobile, setMobile] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px)");
    const update = () => {
      setMobile(query.matches);
      if (!query.matches) setOpen(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!open || !mobile) return;
    const opener = menuRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])") ?? [],
      );
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [open, mobile]);
  const current = navigation.find((n) => n.to === path)?.label ?? "Settings";
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      {open && <div className="drawer-backdrop" onClick={() => setOpen(false)} />}
      <aside
        ref={sidebarRef}
        id="workspace-sidebar"
        className={`sidebar ${open ? "is-open" : ""}`}
        aria-label="Main navigation"
        role={mobile && open ? "dialog" : undefined}
        aria-modal={mobile && open ? true : undefined}
        inert={mobile && !open}
      >
        <Link
          to="/"
          className="brand"
          aria-label="Gradebook overview"
          title="Gradebook overview"
          onClick={() => setOpen(false)}
        >
          <span className="brand-mark">
            <BookOpenCheck size={23} />
          </span>
          <span>
            Gradebook<span className="brand-dot">.</span>
          </span>
        </Link>
        <Button
          className="drawer-close"
          variant="ghost"
          size="icon"
          title="Close navigation"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        >
          <X />
        </Button>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav>
          {navigation.map((n) => (
            <Button
              key={n.to}
              variant="ghost"
              asChild
              className={`nav-item ${path === n.to ? "active" : ""}`}
            >
              <Link
                to={n.to}
                aria-label={n.label}
                title={collapsed ? n.label : undefined}
                onClick={() => setOpen(false)}
              >
                <n.icon size={20} />
                <span>{n.label}</span>
                {path === n.to && <span className="active-dot" />}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="note-icon">
              <GraduationCap size={25} />
            </span>
            <h3>
              A little progress,
              <br />
              every day.
            </h3>
            <p>Every student. Every step forward.</p>
            <Link to="/results" onClick={() => setOpen(false)}>
              See your class progress <ArrowUpRight size={14} />
            </Link>
          </div>
          <Button
            variant="ghost"
            asChild
            className={`nav-item ${path === "/settings" ? "active" : ""}`}
          >
            <Link
              to="/settings"
              aria-label="Settings"
              title={collapsed ? "Settings" : undefined}
              onClick={() => setOpen(false)}
            >
              <Settings size={20} />
              <span>Settings</span>
            </Link>
          </Button>
          <div className="sidebar-footer">
            <span className="demo-dot" /> {workspaceLabel} <span>v1.0</span>
          </div>
        </div>
      </aside>
      <div className="app-main" inert={mobile && open}>
        <header className="topbar">
          <div className="breadcrumb">
            <Button
              ref={menuRef}
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-controls="workspace-sidebar"
              title="Open navigation"
              aria-label="Open navigation"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Menu />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="desktop-menu"
              aria-controls="workspace-sidebar"
              aria-expanded={!collapsed}
              title={toggleLabel}
              aria-label={toggleLabel}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <span className="breadcrumb-home">Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{current}</strong>
          </div>
          <div className="topbar-right">
            <span className="term">
              <span className="demo-dot" />
              Academic year 2026–27
            </span>
            <Button
              size="icon"
              variant="ghost"
              title="About this workspace"
              aria-label="About this workspace"
              onClick={() => setHelp(true)}
            >
              <CircleHelp size={19} />
            </Button>
            <span className="topbar-separator" />
            <Link
              to="/settings"
              className="user-avatar"
              title="Open workspace settings"
              aria-label="Open workspace settings"
            >
              GB
            </Link>
          </div>
        </header>
        <main className="page-content">
          {appMode === "api" && !ready ? (
            <section className="panel">
              {loading && (
                <div className="loading-strip" role="progressbar" aria-label="Loading records" />
              )}
              <div className="empty-state">
                <h3>{loading ? "Loading Gradebook…" : "Unable to connect to Gradebook"}</h3>
                <p>
                  {loading
                    ? "Connecting to the Gradebook server and verifying your workspace."
                    : (error ?? "Unable to communicate with Gradebook's server.")}
                </p>
                {!loading && (
                  <Button disabled={loading || busy} onClick={() => void refresh()}>
                    Retry
                  </Button>
                )}
              </div>
            </section>
          ) : (
            <>
              {reconciliationRequired && (
                <section className="panel mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-destructive">
                    {error ??
                      "Save outcome could not be confirmed. Refresh before making further changes."}
                  </p>
                  <Button
                    variant="outline"
                    disabled={loading || busy}
                    onClick={() => void refresh()}
                  >
                    Retry
                  </Button>
                </section>
              )}
              {children}
            </>
          )}
        </main>
        <footer className="page-footer">
          <span>Made for meaningful progress.</span>
          <span>
            Gradebook <span className="brand-dot">♥</span>
          </span>
        </footer>
      </div>
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
          <DialogTitle>Your Gradebook workspace</DialogTitle>
          <DialogDescription>A friendly place for every student’s progress.</DialogDescription>
          <p className="text-sm text-muted-foreground">{workspaceHelp[workspaceLabel]}</p>
          <Button onClick={() => setHelp(false)}>Got it</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
