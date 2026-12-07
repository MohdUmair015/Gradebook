import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GradebookProvider, useGradebook } from "@/lib/gradebook/context";
import { gradebookService } from "@/lib/gradebook/service";
import { BulkMarks } from "./bulk-marks";
import { Settings } from "./settings";
import { Avatar } from "./shared";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

function StudentEntry({ id }: { id: string }) {
  const { data } = useGradebook();
  const student = data.students.find((s) => s.id === id)!;
  return (
    <BulkMarks
      key={id}
      student={student}
      subjects={data.subjects.filter((s) => student.subjectIds.includes(s.id))}
    />
  );
}

describe("Marks entry and workspace preferences", () => {
  it("validates each field, previews the merged result and replaces the draft on student change", async () => {
    await gradebookService.reset();
    const entry = (id: string) => (
      <GradebookProvider>
        <StudentEntry id={id} />
      </GradebookProvider>
    );
    const view = render(entry("011"));
    expect(screen.getByLabelText("Mathematics")).toHaveValue("73");
    fireEvent.change(screen.getByLabelText("Mathematics"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("English"), { target: { value: "101" } });
    expect(screen.getByLabelText("English")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Save all marks" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("English"), { target: { value: "0" } });
    expect(screen.getByText("50.3%")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save all marks" }));
    await waitFor(() => expect(screen.getByLabelText("Mathematics")).toHaveValue("73"));
    expect(screen.getByLabelText("English")).toHaveValue("0");
    fireEvent.change(screen.getByLabelText("Science"), { target: { value: "99" } });
    view.rerender(entry("012"));
    expect(screen.getByLabelText("Science")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save all marks" })).toBeDisabled();
    await gradebookService.reset();
  });

  it("restores a saved appearance and stores an explicit system selection", () => {
    localStorage.setItem("gradebook.appearance", "dark");
    render(
      <GradebookProvider>
        <Settings />
      </GradebookProvider>,
    );
    expect(screen.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement).toHaveClass("dark");
    fireEvent.click(screen.getByRole("button", { name: "System" }));
    expect(localStorage.getItem("gradebook.appearance")).toBe("system");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("keeps a student's avatar tone across renaming and list reordering", () => {
    const list = (names: string[]) =>
      names.map((id) => (
        <Avatar
          key={id}
          student={{ id, name: id === names[0] ? "First student" : "Second student" }}
        />
      ));
    const { container, rerender } = render(<>{list(["001", "002"])}</>);
    const tone = container.children[0]?.className;
    rerender(<>{list(["002", "001"])}</>);
    expect(container.children[1]?.className).toBe(tone);
  });
});
