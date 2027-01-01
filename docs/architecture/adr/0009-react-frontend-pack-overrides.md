---
id: "0009"
status: superseded
superseded_by: "0019"
tool: React frontend layout
reason: The react-frontend layout rules need folders deeper than the layout pack allows under apps/web.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/web/eslint.config.mjs
recheck: 2027-06-01
---
# 0009: React Pack Rules Not Adopted in `apps/web`

Superseded by [ADR 0019](./0019-react-feature-folders.md). The app now lives in `web/`.

| Pack rule | What the app does instead | Why not now |
|---|---|---|
| `layout-domain-first`: the `src/features/` path | The five feature folders sit directly in `src/`. | `apps/web/src/features/<domain>/<file>` is six levels deep, and the `layout` pack allows five. |

The other pack rules apply. `apps/web/eslint.config.mjs` enforces them:

- A feature imports shared code only. Shared code is `api`, `ui`, `components`, `tier1` and `tier2`.
- Code outside a feature reaches it through its `index.ts`.
- Theme token, server state and client state rules.

shadcn/ui components live in `src/ui/`, one level above the shadcn default, for the same depth limit.

## Override: `fetch` in the API layer

Server data goes through TanStack Query. The only `fetch` is in `src/api/request.ts`, which is the API layer. The pack allows it in `features/<x>/api`; here `src/api/` is that folder. No component calls `fetch`.

Revisit when either pack changes its limit.
