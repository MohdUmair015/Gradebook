<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Gradebook supports two explicitly configured data modes via `VITE_GRADEBOOK_MODE` (`mock` default for Lovable/GitHub Pages, or `api` with `VITE_API_BASE_URL` pointing to the Flask + SQLite backend in `backend/`).
- Typed records, Zod-validated HTTP transport (`src/lib/gradebook/api.ts`), and the dual-mode `gradebookService` (`src/lib/gradebook/service.ts`) live in `src/lib/gradebook`; `GradebookProvider` synchronizes `data`, authoritative `analytics`, and `mode` across all pages without falling back to mock data in `api` mode.
- Centralize validation and academic calculations in `calculations.ts` (and `backend/calculations.py` / `backend/validation.py`), with concrete rule tests next to them, so results consistently exclude missing marks and preserve zero scores.
- Use separate TanStack leaf routes for each workspace page; keep the shared navigation and provider in the root shell so records survive client-side navigation.
- Define semantic visual tokens and responsive styles in `src/styles.css`; use the shared Button and Radix dialogs for consistent accessible interactions.
