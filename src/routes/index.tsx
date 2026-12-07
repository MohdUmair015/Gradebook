import { createFileRoute } from "@tanstack/react-router";
import { Overview } from "@/components/gradebook/overview";
import { pageHead } from "@/lib/gradebook/metadata";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Overview",
      "Your Gradebook classroom at a glance: students, subjects, recorded marks and meaningful academic progress.",
    ),
  component: Overview,
});
