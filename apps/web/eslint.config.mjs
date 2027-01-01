// @ts-check
/**
 * The repo's lint rules plus the react-frontend stack pack (server state, client state, theme tokens).
 * The pack's boundaries rules need src/features/<domain>, which the layout pack's depth limit rules out here. ESLint 10 picks this file up for everything under apps/web, so it restates the root
 * config with `basePath` pointing back at the repo root.
 */
import { plugin as shadcn } from '@shadcn/lint';
import boundaries from 'eslint-plugin-boundaries';

import rootConfig from '../../eslint.config.mjs';

const SOURCE_FILES = ['src/**/*.{ts,tsx}'];
const TEST_FILES = ['**/*.test.{ts,tsx}', 'src/testing/**'];
const API_FOLDERS = ['src/api/**', ...TEST_FILES];

// WHY: the first matching element wins, so the shell component is listed before the shared components folder.
const ELEMENTS = [
  { type: 'app', pattern: 'src/{App,main}.tsx', mode: 'full' },
  { type: 'app', pattern: 'src/components/AppShell.tsx', mode: 'full' },
  { type: 'app', pattern: 'src/{pages,shell}' },
  { type: 'feature', pattern: 'src/(capture|channels|intake|offers|queue|tasks)', capture: ['feature'] },
  { type: 'shared', pattern: 'src/{api,ui,components,tier1,tier2}' },
];
const element = (type) => ({ element: { type } });

const STORE_MESSAGE = 'Use a Zustand store in the feature folder. Try props, URL params and context first.';
const API_MESSAGE = 'Call the server from src/api and use a TanStack Query hook.';
const storePaths = ['redux', '@reduxjs/toolkit', 'react-redux', 'jotai', 'recoil', 'mobx', 'mobx-react'].map(
  (name) => ({ name, message: STORE_MESSAGE }),
);

export default [
  ...rootConfig.map((config) => ({ ...config, basePath: '../..' })),
  {
    files: SOURCE_FILES,
    ignores: [...TEST_FILES, 'src/testSetup.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { project: `${import.meta.dirname}/tsconfig.json` } },
      'boundaries/root-path': import.meta.dirname,
      'boundaries/elements': ELEMENTS,
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      // app may use everything. A feature may use shared only. shared uses nothing above it.
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: element('app'), allow: { to: element(['app', 'feature', 'shared']) } },
            { from: element(['feature', 'shared']), allow: { to: element('shared') } },
          ],
        },
      ],
      // Other code reaches a feature only through its index file.
      'boundaries/entry-point': [
        'error',
        {
          default: 'disallow',
          policies: [
            { target: element('feature'), allow: 'index.ts' },
            { target: element(['app', 'shared']), allow: '**' },
          ],
        },
      ],
    },
  },
  { files: SOURCE_FILES, rules: { 'no-restricted-imports': ['error', { paths: storePaths }] } },
  {
    files: SOURCE_FILES,
    ignores: API_FOLDERS,
    rules: {
      'no-restricted-imports': ['error', { paths: [...storePaths, { name: 'axios', message: API_MESSAGE }] }],
      'no-restricted-globals': ['error', { name: 'fetch', message: API_MESSAGE }],
    },
  },
  // Screens are built from the shadcn components in src/ui. A plain HTML control goes there or nowhere.
  {
    files: ['src/**/*.tsx'],
    ignores: [...TEST_FILES, 'src/ui/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXOpeningElement[name.name=/^(button|input|select|textarea|label|option|optgroup|dialog|progress|table)$/]',
          message: 'Use the shadcn component from @/ui. If it is missing, add it with `npx shadcn@latest add`.',
        },
      ],
    },
  },
  {
    files: SOURCE_FILES,
    ignores: TEST_FILES,
    plugins: { shadcn },
    rules: {
      'shadcn/no-restyle': ['error', { allow: ['layout'] }],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': 'error',
      'shadcn/no-inline-styles': 'error',
      'shadcn/no-unknown-classes': 'error',
    },
  },
];
