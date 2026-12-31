import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import sonarjs from 'eslint-plugin-sonarjs';
import tsdoc from 'eslint-plugin-tsdoc';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

const ALLOWED_COMMENT_RE =
  /^\s*(WHY:|SAFETY:|INVARIANT:|NOTE:|eslint-disable|biome-ignore|@ts-expect-error|@ts-ignore|@ts-nocheck|@generated|v8 ignore|c8 ignore|Stryker disable)/;

const MAX_TSDOC_LINES = 15;
const MAX_COMMENT_RATIO = 0.35;

const pricklesPlugin = {
  rules: {
    'why-only-comments': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          Program() {
            for (const comment of context.sourceCode.getAllComments()) {
              if (comment.type === 'Block' && comment.value.startsWith('*')) continue;
              if (!ALLOWED_COMMENT_RE.test(comment.value)) {
                context.report({
                  loc: comment.loc,
                  message:
                    'Prickles F5: inline // and non-TSDoc /* */ comments must explain WHY (prefix with "WHY:", "SAFETY:", "INVARIANT:", or "NOTE:") or be removed so the code speaks for itself.',
                });
              }
            }
          },
        };
      },
    },
    'max-comment-bloat': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          Program() {
            const comments = context.sourceCode.getAllComments();
            let commentLines = 0;
            for (const comment of comments) {
              const span = comment.loc.end.line - comment.loc.start.line + 1;
              commentLines += span;
              if (comment.type === 'Block' && comment.value.startsWith('*') && span > MAX_TSDOC_LINES) {
                context.report({
                  loc: comment.loc,
                  message: `Prickles F5: TSDoc block is ${span} lines (max ${MAX_TSDOC_LINES}). Keep docblocks concise; move rationale into ADRs.`,
                });
              }
            }
            const nonBlankLines = context.sourceCode.lines.filter((l) => l.trim().length > 0).length;
            if (nonBlankLines >= 20 && commentLines / nonBlankLines > MAX_COMMENT_RATIO) {
              const pct = Math.round((commentLines / nonBlankLines) * 100);
              context.report({
                loc: { line: 1, column: 0 },
                message: `Prickles F5: comment lines are ${pct}% of file (max ${Math.round(MAX_COMMENT_RATIO * 100)}%). Trim redundant comments so code stays concise.`,
              });
            }
          },
        };
      },
    },
  },
};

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

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', 'apps/web/src/api/openapiTypes.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { sonarjs, tsdoc, jsdoc, unicorn, prickles: pricklesPlugin },
    rules: {
      // Prickles TA1 — Linter as Law (every rule is a hard error, never a warning)
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { minimumDescriptionLength: 10 }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/return-await': ['error', 'in-try-catch'],
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'error',
      '@typescript-eslint/no-redundant-type-constituents': 'error',
      '@typescript-eslint/no-useless-empty-export': 'error',
      'no-console': 'error',
      'no-unreachable': 'error',
      'no-nested-ternary': 'error',
      'no-else-return': 'error',
      'no-useless-return': 'error',
      'no-lone-blocks': 'error',
      'object-shorthand': 'error',
      'no-warning-comments': [
        'error',
        { terms: ['todo', 'fixme', 'xxx', 'hack'], location: 'anywhere' },
      ],
      'tsdoc/syntax': 'error',
      'jsdoc/no-types': 'error',
      'jsdoc/no-defaults': 'error',
      'jsdoc/no-blank-blocks': 'error',
      'jsdoc/check-alignment': 'error',
      'jsdoc/informative-docs': 'error',
      eqeqeq: ['error', 'always'],
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
      'no-shadow': 'error',
      'no-new-func': 'error',
      'no-cond-assign': ['error', 'always'],
      'no-return-assign': 'error',
      'array-callback-return': 'error',
      'no-template-curly-in-string': 'error',
      'max-depth': ['error', 3],
      complexity: ['error', 10],
      'sonarjs/cognitive-complexity': ['error', 8],
      'sonarjs/no-commented-code': 'error',
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-duplicated-branches': 'error',
      'sonarjs/no-collapsible-if': 'error',
      'sonarjs/no-redundant-boolean': 'error',
      'sonarjs/no-redundant-jump': 'error',
      'sonarjs/no-unused-collection': 'error',
      'sonarjs/prefer-immediate-return': 'error',
      'sonarjs/no-gratuitous-expressions': 'error',
      'unicorn/prefer-array-flat-map': 'error',
      'unicorn/prefer-set-has': 'error',
      'unicorn/no-useless-undefined': 'error',
      'unicorn/no-useless-spread': 'error',
      'unicorn/no-lonely-if': 'error',
      'unicorn/no-useless-fallback-in-spread': 'error',
      'unicorn/no-useless-length-check': 'error',
      'unicorn/no-useless-promise-resolve-reject': 'error',
      'unicorn/prefer-array-some': 'error',
      'unicorn/prefer-includes': 'error',
      'unicorn/prefer-string-replace-all': 'error',
      'unicorn/prefer-node-protocol': 'error',
    },
  },
  // Prickles TA1 + Thoughtworks Fitness Functions — ultra-strict production caps, readability & constant hygiene
  {
    files: ['shared/src/**/*.ts', 'domains/*/src/**/*.ts', 'apps/*/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 150, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 35, skipBlankLines: true, skipComments: false }],
      'max-params': ['error', 4],
      'prickles/why-only-comments': 'error',
      'prickles/max-comment-bloat': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      // WHY: this preset rule asks for the `!` that the line above bans in production code.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-magic-numbers': [
        'error',
        {
          ignore: [-1, 0, 1, 2, 10, 100],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: false,
          ignoreNumericLiteralTypes: true,
          ignoreEnums: true,
          ignoreReadonlyClassProperties: true,
          enforceConst: true,
          detectObjects: false,
        },
      ],
    },
  },
  // Relax strict test-stub ergonomics on test files while keeping all security/promise rules active
  {
    files: ['**/*.test.{ts,tsx}', 'shared/test/**/*.ts'],
    rules: {
      'sonarjs/cognitive-complexity': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  // Enforce canonical DB_ROLES & PG_ERROR_CODES constants (ban raw role/PG-code string literals)
  {
    files: ['shared/src/**/*.ts', 'domains/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
    ignores: ['**/*.test.ts', 'shared/src/product/coreTypes.ts', 'shared/src/generic/dbCore.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Literal[value=/^(resale_app|resale_worker_dispatcher|webhook_ingestor|resale_migrator|23505)$/]',
          message:
            'Use DB_ROLES (#product/coreTypes.js) or PG_ERROR_CODES (#generic/db.js) instead of raw string literals.',
        },
      ],
    },
  },
  // Ban untyped raw `throw new Error(...)` in domain code — require typed DomainError subclasses
  {
    files: ['domains/*/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Literal[value=/^(resale_app|resale_worker_dispatcher|webhook_ingestor|resale_migrator|23505)$/]',
          message:
            'Use DB_ROLES (#product/coreTypes.js) or PG_ERROR_CODES (#generic/db.js) instead of raw string literals.',
        },
        {
          selector: 'ThrowStatement > NewExpression[callee.name="Error"]',
          message:
            'Do not throw untyped raw Error in domain code; throw a typed DomainError subclass from #generic/errors.js or domain core/errors.ts.',
        },
      ],
    },
  },
  // Strict domain-first modular-monolith dependency DAG + Prickles A2/A3 Three-Tier Hoisting:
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
              message: 'shared/src/generic must remain 100% product-agnostic (Prickles A2/A3).',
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
  // 7. Tool configs and scripts at the repo root sit outside every tsconfig project, so they get no type-aware rules.
  {
    files: ['*.{cjs,mjs,js,ts}', 'scripts/**/*.mjs', 'apps/web/*.{cjs,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { process: 'readonly' } },
  },
  // WHY: these JS config files type themselves with JSDoc `@type {import()}`, which is not TSDoc.
  { files: ['apps/web/*.cjs'], rules: { 'tsdoc/syntax': 'off' } },
  {
    files: ['*.cjs', 'apps/web/*.cjs'],
    languageOptions: { globals: { module: 'writable' } },
  },
);
