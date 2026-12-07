import { createFileRoute } from "@tanstack/react-router";
import { Marks } from "@/components/gradebook/marks";
import { pageHead } from "@/lib/gradebook/metadata";
export const Route = createFileRoute("/marks")({
  head: () =>
    pageHead("Marks", "Record and update student marks with a focused academic entry workspace."),
  component: Marks,
});
