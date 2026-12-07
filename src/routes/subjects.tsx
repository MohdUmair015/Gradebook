import { createFileRoute } from "@tanstack/react-router";
import { Subjects } from "@/components/gradebook/subjects";
import { pageHead } from "@/lib/gradebook/metadata";
export const Route = createFileRoute("/subjects")({
  head: () =>
    pageHead(
      "Subjects",
      "Organize your curriculum, assign students and explore subject performance in Gradebook.",
    ),
  component: Subjects,
});
