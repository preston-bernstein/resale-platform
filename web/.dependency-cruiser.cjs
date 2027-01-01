// Dependency contract for the operator PWA (core-logic pack). Run it from this folder: `npx depcruise src`.
// Layers, outermost first: app (screens and shell) -> features -> shared.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "cl-deps-inward",
      comment: "Shared code imports no screen and no feature.",
      severity: "error",
      from: { path: "^src/shared/" },
      to: { path: "^src/(app|features)/" },
    },
    {
      name: "cl-deps-inward-pages",
      comment: "Features never reach back up to the app.",
      severity: "error",
      from: { path: "^src/features/" },
      to: { path: "^src/app/" },
    },
    {
      name: "cl-feature-independence",
      comment: "A feature imports no other feature. Share through src/shared, or compose both in the app.",
      severity: "error",
      from: { path: "^src/features/([^/]+)/" },
      to: { path: "^src/features/", pathNot: "^src/features/$1/" },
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
    exclude: { path: "(^|/)(dist|build|coverage)/|\\.(test|spec)\\.[cm]?[jt]sx?$|^src/shared/testing/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
  },
};
