import { createFileRoute } from "@tanstack/react-router";
import { Students } from "@/components/gradebook/students";
import { pageHead } from "@/lib/gradebook/metadata";
export const Route = createFileRoute("/students")({
  head: () =>
    pageHead(
      "Students",
      "Manage your student directory, profiles and subject enrollments in Gradebook.",
    ),
  component: Students,
});
