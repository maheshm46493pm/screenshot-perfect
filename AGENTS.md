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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Matching and claim writes go through server functions in `src/lib/detective.functions.ts` (logic in `detective.server.ts`); the browser never writes `matches` or `notifications` rows. Why: they touch other users' data, which RLS hides from the browser.
- Visibility rules for matches (contact details, photos, allowed actions) live in `src/lib/match-rules.ts` and are covered by `src/test/match-rules.test.ts`. Why: one tested place for privacy rules.
- Item photos stay in the private `item-images` bucket under `<user id>/`; show them through signed URLs only. Why: found-item photos can contain personal details.
- The admin role is never assignable from sign-up metadata; the signup trigger only accepts student or faculty. Why: prevents self-promotion.
- AI calls use `streamResponse` with strict JSON schemas, read to the end on the server. Why: buffered calls can outlast the request timeout.
- Signed-in pages live under `src/routes/_authenticated/` and load their data with `useQuery` on the browser client (the layout is `ssr: false`). Why: the session is only available in the browser.
