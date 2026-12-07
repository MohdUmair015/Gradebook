import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "@/components/gradebook/settings";
import { pageHead } from "@/lib/gradebook/metadata";
export const Route = createFileRoute("/settings")({
  head: () =>
    pageHead(
      "Settings",
      "Personalize Gradebook’s appearance, export academic records and manage your demo workspace.",
    ),
  component: Settings,
});
