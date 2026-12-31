---
id: "0009"
status: accepted
tool: React frontend layout and styling
reason: The unmet pack rules need a UI rewrite or change how the app looks, and this work allows neither.
sources:
  - https://github.com/preston-bernstein/resale-platform/blob/main/apps/web/.dependency-cruiser.cjs
recheck: 2027-06-01
---
# 0009: React Pack Rules Not Adopted in `apps/web`

| Pack rule | What the app does instead | Why not now |
|---|---|---|
| `layout-domain-first`: `src/features/` | Feature folders sit directly in `src/`. `dependency-cruiser` keeps them independent. | Moving every file is churn with no user effect. |
| `layout-public-api`: `index.ts` barrels | Pages import feature files directly. | Barrels add files and hide the real import without changing behavior. |
| `ui-shadcn-only` and `shared-components-with-variants` | Buttons and inputs are hand-written with Tailwind classes. | Replacing them is a UI rewrite. |
| `tailwind-theme-tokens` | Raw palette classes and a few arbitrary values. | Mapping them to tokens changes what the screens look like. |

## Override: `fetch` in the API layer

Server data goes through TanStack Query. The only `fetch` is in `src/api/request.ts`, which is the API layer. The pack allows it in `features/<x>/api`; here `src/api/` is that folder. No component calls `fetch`.

Revisit these when the PWA is next redesigned.
