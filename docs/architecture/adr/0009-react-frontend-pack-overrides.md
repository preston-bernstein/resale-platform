---
id: "0009"
status: accepted
tool: React frontend layout
reason: The react-frontend layout rules need folders deeper than the layout pack allows under apps/web.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/apps/web/eslint.config.mjs
recheck: 2027-06-01
---
# 0009: React Pack Rules Not Adopted in `apps/web`

| Pack rule | What the app does instead | Why not now |
|---|---|---|
| `layout-domain-first`: `src/features/` | Feature folders sit directly in `src/`. `dependency-cruiser` keeps them independent. | `apps/web/src/features/<domain>/<file>` is six levels deep, and the `layout` pack allows five. |
| `layout-public-api`: `index.ts` barrels | Pages import feature files directly. | The rule applies to feature folders, which the row above rules out. |

The other pack rules apply. shadcn/ui components live in `src/ui/`, one level above the shadcn default, for the same depth limit.
`apps/web/eslint.config.mjs` enforces the theme token, server state and client state rules.

## Override: `fetch` in the API layer

Server data goes through TanStack Query. The only `fetch` is in `src/api/request.ts`, which is the API layer. The pack allows it in `features/<x>/api`; here `src/api/` is that folder. No component calls `fetch`.

Revisit when either pack changes its limit.
