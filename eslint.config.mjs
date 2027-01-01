import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import jsdoc from 'eslint-plugin-jsdoc';
import sonarjs from 'eslint-plugin-sonarjs';
import testSignal from 'eslint-plugin-test-signal';
import tsdoc from 'eslint-plugin-tsdoc';
import unicorn from 'eslint-plugin-unicorn';
import tseslint from 'typescript-eslint';

import { boundaryConfigs } from './scripts/eslint/boundaryRules.mjs';
import { pricklesPlugin } from './scripts/eslint/commentRules.mjs';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', 'web/src/shared/api/openapiTypes.ts'] },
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
      // WHY: the linter is law, so every rule is a hard error and never a warning.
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
      '@typescript-eslint/require-await': 'error',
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
      'no-eval': 'error',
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
  // WHY: production code gets tighter size, readability and constant caps than tests.
  {
    files: ['shared/src/**/*.ts', 'domains/*/src/**/*.ts', 'apps/*/src/**/*.{ts,tsx}', 'web/src/**/*.{ts,tsx}'],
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
  // Test quality: every test asserts something, and no assertion can be skipped or is vacuous.
  {
    files: ['**/*.test.{ts,tsx}'],
    plugins: { vitest, 'test-signal': testSignal },
    rules: {
      // WHY: `expect*` helpers and `fc.assert` hold the assertions of the flow and property tests.
      'vitest/expect-expect': [
        'error',
        { assertFunctionNames: ['expect', 'expect*', 'fc.assert'] },
      ],
      'vitest/no-conditional-expect': 'error',
      'vitest/valid-expect': 'error',
      'test-signal/no-constant-assertions': 'error',
      'test-signal/no-identical-expected-actual': 'error',
      'test-signal/no-tautological-length-assertions': 'error',
      'test-signal/no-snapshot-only-tests': 'error',
      'test-signal/no-mock-call-only-tests': 'error',
    },
  },
  // Enforce canonical DB_ROLES & PG_ERROR_CODES constants (ban raw role/PG-code string literals)
  {
    files: ['shared/src/**/*.ts', 'domains/*/src/**/*.ts', 'apps/*/src/**/*.ts', 'web/src/**/*.ts'],
    ignores: ['**/*.test.ts', 'shared/src/product/coreTypes.ts', 'shared/src/generic/dbCore.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='query'][callee.object.name!=/^(pgPool|client)$/] > TSTypeParameterInstantiation",
          message: 'Parse rows with queryRows or queryRow from #product/dbRows.js.',
        },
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
            "CallExpression[callee.property.name='query'][callee.object.name!=/^(pgPool|client)$/] > TSTypeParameterInstantiation",
          message: 'Parse rows with queryRows or queryRow from #product/dbRows.js.',
        },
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
  ...boundaryConfigs,
  // 7. Tool configs and scripts at the repo root sit outside every tsconfig project, so they get no type-aware rules.
  {
    files: ['*.{cjs,mjs,js,ts}', 'scripts/**/*.mjs', 'web/*.{cjs,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { process: 'readonly' } },
  },
  // WHY: these JS config files type themselves with JSDoc `@type {import()}`, which is not TSDoc.
  { files: ['web/*.cjs'], rules: { 'tsdoc/syntax': 'off' } },
  {
    files: ['*.cjs', 'web/*.cjs'],
    languageOptions: { globals: { module: 'writable' } },
  },
);
