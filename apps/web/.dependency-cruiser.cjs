// Dependency contract for the operator PWA (core-logic pack). Run it from this folder: `npx depcruise src`.
// Layers, outermost first: pages -> feature folders -> components -> tier1, tier2, shell -> api (the server client).
const FEATURES = "(capture|channels|intake|offers|queue|tasks)";
const UI = "(App|main|pages|components|shell|tier1|tier2|capture|channels|intake|offers|queue|tasks)";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "cl-deps-inward",
      comment: "The server client (api) imports no screen, component or feature.",
      severity: "error",
      from: { path: "^src/api/" },
      to: { path: `^src/${UI}(/|\\.)` },
    },
    {
      name: "cl-deps-inward-pages",
      comment: "Only the app root imports a page. Components, features and the shell never reach back up to one.",
      severity: "error",
      from: { path: `^src/(api|components|shell|tier1|tier2|${FEATURES})/` },
      to: { path: "^src/pages/" },
    },
    {
      name: "cl-feature-independence",
      comment: "A feature folder imports no other feature folder. Share through components or api.",
      severity: "error",
      from: { path: `^src/${FEATURES}/` },
      to: { path: `^src/${FEATURES}/`, pathNot: "^src/$1/" },
    },
    {
      name: "cl-no-cycles",
      comment: "No import cycles.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|build|coverage)/|\\.(test|spec)\\.[cm]?[jt]sx?$|^src/testing/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
  },
};
