---
id: "0019"
status: accepted
supersedes: "0009"
tool: eslint-plugin-boundaries
reason: Moving the app to web/ leaves room for the react-frontend layout inside the layout pack depth limit.
sources:
  - https://www.jsboundaries.dev/docs/rules/entry-point/
recheck: 2027-06-01
---
# 0019: Feature Folders in `web/`

The operator PWA moves from `apps/web` to `web/` and adopts the `react-frontend` layout.

| Folder | Holds | May import |
|---|---|---|
| `src/app` | `App`, the shell and the pages | features and shared |
| `src/features/<domain>` | one domain, reached only through its `index.ts` | shared |
| `src/shared` | `api`, `ui`, `components`, `lib` and test helpers | shared |

`web/eslint.config.mjs` enforces the table with `eslint-plugin-boundaries`, and `web/.dependency-cruiser.cjs` repeats it.

## Override: segments are files

The pack names `{api,components,hooks,stores,types}` folders inside a feature. `web/src/features/<domain>/<file>` is already five levels deep, which is the `layout` pack limit. So the segments are files: `api.ts`, `types.ts`, `useX.ts`. shadcn/ui components live in `src/shared/ui`.

## Server data

Each query has a `get<X>QueryOptions` function. A query that one feature uses sits in that feature's `api.ts`. A query that more than one feature reads or refreshes sits beside its calls in `src/shared/api`. The only `fetch` is in `src/shared/api/request.ts`.

A page composes two features when one needs to show the other. The channels page passes the `connect` controls into each channel card.

Revisit when either pack changes its limit.
