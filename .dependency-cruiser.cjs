// WHY: this object is a dependency-cruiser IConfiguration; a .cjs file has no type check to say so.
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies break domain modularity and make modules impossible to extract.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment: 'Every source module must be reachable from an app entrypoint, domain barrel, or test.',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$',
          '^[^/]+\\.config\\.[cm]?[jt]s$', // root tool configs (commitlint, eslint, vitest): the tool loads them, no module imports them
          '\\.d\\.ts$',
          '(^|/)index\\.ts$',
          '\\.test\\.ts$',
          '^apps/migrate/src/.*\\.ts$',
          '^apps/doctor/src/.*\\.ts$',
          '^apps/worker/src/worker\\.ts$',
          '^apps/webhook-ingress/src/webhookIngressServer\\.ts$',
        ],
      },
      to: {},
    },
    {
      name: 'generic-cannot-import-product',
      severity: 'error',
      comment: 'Product-agnostic shared/src/generic must never depend on shared/src/product.',
      from: { path: '^shared/src/generic/' },
      to: { path: '^shared/src/product/' },
    },
    {
      name: 'shared-is-independent',
      severity: 'error',
      from: { path: '^shared/src/' },
      to: { path: '^(domains|apps)/' },
    },
    {
      name: 'domains-no-concrete-pg-or-env',
      severity: 'error',
      from: { path: '^domains/[^/]+/src/' },
      to: { path: '(^node_modules/pg/|^shared/src/generic/env\\.ts$)' },
    },
    {
      name: 'inventory-is-independent',
      severity: 'error',
      from: { path: '^domains/inventory/' },
      to: { path: '^domains/(listings|negotiation|channels)/' },
    },
    {
      name: 'channels-is-pure-edge',
      severity: 'error',
      from: { path: '^domains/channels/' },
      to: { path: '^domains/(inventory|listings|negotiation)/' },
    },
    {
      name: 'listings-domain-dag',
      severity: 'error',
      from: { path: '^domains/listings/' },
      to: { path: '^domains/(negotiation|channels)/' },
    },
    {
      name: 'negotiation-domain-dag',
      severity: 'error',
      from: { path: '^domains/negotiation/' },
      to: { path: '^domains/(listings|channels)/' },
    },
    {
      name: 'cross-domain-barrel-only',
      severity: 'error',
      comment: 'Cross-domain imports into another domain must go through its public barrel (src/index.ts).',
      from: { path: '^domains/([^/]+)/' },
      to: {
        path: '^domains/[^/]+/src/(?!index\\.ts$).+\\.ts$',
        pathNot: '^domains/$1/',
      },
    },
    {
      name: 'apps-domain-barrel-only',
      severity: 'error',
      comment: 'App shells (worker, migrate, doctor) must import domains via each domain public barrel (src/index.ts).',
      from: { path: '^apps/(worker|migrate|doctor)/' },
      to: {
        path: '^domains/[^/]+/src/(?!index\\.ts$).+\\.ts$',
      },
    },
    {
      name: 'domain-core-is-pure',
      severity: 'error',
      comment:
        'Functional Core: domains/*/src/core/** must remain 100% pure (zero DB, HTTP, fs, ntfy, repo, adapters, or services).',
      from: { path: '^domains/[^/]+/src/core/', pathNot: '\\.test\\.ts$' },
      to: {
        path: '(^domains/[^/]+/src/(repo|services|adapters|automation)/|^shared/src/generic/(db|dbCore|dbPool|http/http|http/httpClient|http/httpPlugins|http/httpErrorHandler|ntfy|imageStorage|imageSanitizer|security/oauth|env|migrations/migrate)\\.ts$|^node_modules/(pg|fastify|ky|@aws-sdk)/|^node:fs)',
      },
    },
    {
      name: 'cl-core-no-io',
      severity: 'error',
      comment: 'The core imports no I/O, framework or SDK module; only the pure libraries listed here.',
      from: { path: '^domains/[^/]+/src/core/', pathNot: '\\.test\\.ts$' },
      to: {
        dependencyTypesNot: ['local', 'localmodule', 'aliased', 'aliased-subpath-import', 'aliased-workspace'],
        pathNot: [
          '^(node:)?crypto$',
          '(^|/)node_modules/(zod|safe-stable-stringify|csv-stringify|csv-parse|isbn3)(/|$)',
        ],
      },
    },
    {
      name: 'domain-repo-is-persistence-only',
      severity: 'error',
      comment: 'Repository layer: domains/*/src/repo/** may only handle PostgreSQL persistence (no services, adapters, HTTP, or ntfy).',
      from: { path: '^domains/[^/]+/src/repo/', pathNot: '\\.test\\.ts$' },
      to: {
        path: '(^domains/[^/]+/src/(services|adapters|automation)/|^shared/src/generic/(http/http|http/httpClient|http/httpPlugins|http/httpErrorHandler|ntfy|security/oauth|env)\\.ts$)',
      },
    },
    {
      name: 'domain-adapters-no-repo-or-services',
      severity: 'error',
      comment: 'External adapters must not depend on persistence repos or orchestration services.',
      from: { path: '^domains/[^/]+/src/(adapters|automation)/', pathNot: '\\.test\\.ts$' },
      to: {
        path: '^domains/[^/]+/src/(repo|services)/',
      },
    },
    {
      name: 'webhook-ingress-isolated',
      severity: 'error',
      from: { path: '^apps/webhook-ingress/' },
      to: {
        path: '(^domains/(inventory|listings|negotiation)/|^domains/channels/src/(services/oauth|adapters/|automation/))',
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(web|dist|coverage)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['development', 'import', 'require', 'node', 'default'],
    },
  },
};
