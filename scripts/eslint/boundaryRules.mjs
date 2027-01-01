const DOMAIN_BASE_PATHS = [
  {
    name: 'pg',
    message: 'Domains must stay DB-driver agnostic and use #generic/db.js (DbClient/DbPool).',
  },
];

const DEEP_RELATIVE_PATTERN = {
  group: ['../../../*'],
  message:
    'Deep relative imports (../../..*) are forbidden; use Node subpath imports (#generic/*, #product/*, #inventory, #listings, #negotiation).',
};

const DOMAIN_BASE_PATTERNS = [
  DEEP_RELATIVE_PATTERN,
  {
    group: ['**/shared/src/generic/env*', '**/shared/src/env*', '#generic/env*'],
    message: 'Domains must stay pure and receive configuration via parameters (no env access).',
  },
];

const INVENTORY_BARREL_ONLY_PATTERN = {
  group: ['**/inventory/src/*', '!**/inventory/src/index.js'],
  message: 'Cross-domain imports into inventory must use its public barrel (#inventory).',
};

function domainBoundaryRule(domain, extraPatterns) {
  return {
    files: [`domains/${domain}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: DOMAIN_BASE_PATHS,
          patterns: [...DOMAIN_BASE_PATTERNS, ...extraPatterns],
        },
      ],
    },
  };
}

export const boundaryConfigs = [
  // Strict domain-first modular-monolith dependency DAG and three-tier hoisting:
  // 0a. `shared/src/generic/` MUST stay 100% product-agnostic (never imports `product/`, `domains/`, or `apps/`).
  {
    files: ['shared/src/generic/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/product/**',
                '#product/*',
                '**/domains/**',
                '**/apps/**',
                '#inventory',
                '#listings',
                '#negotiation',
                '#channels*',
              ],
              message: 'shared/src/generic must remain 100% product-agnostic.',
            },
          ],
        },
      ],
    },
  },
  // 0b. `shared/` MUST stay 100% independent of `domains/` and `apps/`.
  {
    files: ['shared/src/product/**/*.ts', 'shared/src/index.ts', 'shared/test/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/domains/**',
                '**/apps/**',
                '#inventory',
                '#listings',
                '#negotiation',
                '#channels*',
              ],
              message: 'shared primitives must remain independent of domains and apps.',
            },
          ],
        },
      ],
    },
  },
  // 1. `domains/inventory`: independent of all downstream marketplace domains.
  domainBoundaryRule('inventory', [
    {
      group: [
        '**/domains/listings/**',
        '**/domains/negotiation/**',
        '**/domains/channels/**',
        '**/listings/**',
        '**/negotiation/**',
        '**/channels/**',
        '#listings',
        '#negotiation',
        '#channels*',
      ],
      message: 'inventory domain must remain independent of downstream marketplace domains.',
    },
  ]),
  // 2. `domains/channels`: pure edge ACL independent of all other domains.
  domainBoundaryRule('channels', [
    {
      group: [
        '**/inventory/**',
        '**/listings/**',
        '**/negotiation/**',
        '#inventory',
        '#listings',
        '#negotiation',
      ],
      message: 'channels ACL adapters must stay pure edge adapters independent of other domains.',
    },
  ]),
  // 3. `domains/listings`: decoupled from negotiation & channels; barrel-only into inventory.
  domainBoundaryRule('listings', [
    {
      group: ['**/negotiation/**', '**/channels/**', '#negotiation', '#channels*'],
      message:
        'listings domain must stay decoupled from negotiation and channels (use #product/channelCatalog.js).',
    },
    INVENTORY_BARREL_ONLY_PATTERN,
  ]),
  // 4. `domains/negotiation`: decoupled from listings & channels; barrel-only into inventory.
  domainBoundaryRule('negotiation', [
    {
      group: ['**/listings/**', '**/channels/**', '#listings', '#channels*'],
      message:
        'negotiation domain must stay decoupled from listings and channels (use #product/channelCatalog.js).',
    },
    INVENTORY_BARREL_ONLY_PATTERN,
  ]),
  // 5. `apps/worker`, `apps/migrate`, and `apps/doctor` compose domains strictly via public barrels.
  {
    files: ['apps/worker/**/*.ts', 'apps/migrate/**/*.ts', 'apps/doctor/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            DEEP_RELATIVE_PATTERN,
            {
              group: [
                '**/inventory/src/*',
                '!**/inventory/src/index.js',
                '**/listings/src/*',
                '!**/listings/src/index.js',
                '**/negotiation/src/*',
                '!**/negotiation/src/index.js',
                '**/channels/src/*',
                '!**/channels/src/index.js',
              ],
              message:
                'App entrypoints must import domain functionality via each domain public barrel (#inventory, #listings, #negotiation).',
            },
          ],
        },
      ],
    },
  },
  // 6. `apps/webhook-ingress` MUST stay isolated from credentials, adapters, and core domains.
  {
    files: ['apps/webhook-ingress/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            DEEP_RELATIVE_PATTERN,
            {
              group: [
                '**/inventory/**',
                '**/listings/**',
                '**/negotiation/**',
                '**/oauthCredentialStore*',
                '**/adapters/**',
                '**/automation/**',
                '#inventory',
                '#listings',
                '#negotiation',
              ],
              message: 'Public webhook ingress server must stay isolated from credentials and core domains.',
            },
          ],
        },
      ],
    },
  },
];
