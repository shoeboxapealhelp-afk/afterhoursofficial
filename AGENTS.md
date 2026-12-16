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

## AfterHours architecture

- Keep the imported AfterHours screens in their existing route and component files; leave generated Lovable Auth and Cloud integration files unchanged.
- Lovable Auth owns identity and hosted credential steps. The custom auth screen collects only method, email and profile pre-fill; `profiles.id` is a plain Lovable Auth user UUID.
- Issue developer sessions only after a signed-in `admin` role check. Permanent account deletion uses the server-only Identity API client, never browser credentials or the former shared developer login.
- The source omitted its base table migrations, so the reconstructed core and later source updates live in the AfterHours migration series. Keep their archived SQL under `.lovable/migrate-external-project/sql/` for provenance.
- Keep the AfterHours Helper on streaming `openai/gpt-6-astra` calls without client-side generation deadlines. GIF search remains server-side and reads `GIPHY_API_KEY` only when configured.
- Storage buckets enforce media size and MIME limits; upload policies enforce ownership and boost/membership rules without duplicating checks against potentially absent upload metadata.
- AfterHours gamble coins remain website-only play money with AfterHours-only branding; winning cash-out credits `chip_wallets` directly and never creates a staff ticket.
- Chat images and coin gifts go through `src/lib/chat.functions.ts`; database functions enforce membership and atomic debit/claim rules, while direct table inserts stay limited to text/GIF messages.
- Private chat media paths start with `dm/` or `group/`, then the destination and uploader IDs; storage policies use those segments for participant/member access.
- Developer (/dev) and moderator (/mod) sessions are server-checked per call against the signed-in user's role (root admin for /dev) with a 10-minute idle limit; the signed-out Patch dialog hands off to managed sign-in and never accepts or stores developer credentials.
- Forwarding copies only text and GIFs; image messages and coin gifts are not forwardable because private chat media is scoped to its original chat.
