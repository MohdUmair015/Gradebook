import { createFileRoute } from "@tanstack/react-router";
import { Results } from "@/components/gradebook/results";
import { pageHead } from "@/lib/gradebook/metadata";
export const Route = createFileRoute("/results")({
  head: () =>
    pageHead(
      "Results",
      "Explore student results, academic progress and subject comparisons. Export your Gradebook results.",
    ),
  component: Results,
});
