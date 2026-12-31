// @ts-check
/**
 * The repo's lint rules plus the react-frontend stack pack (server state, client state, theme tokens).
 * The pack's boundaries rules need src/features/<domain>, which the layout pack's depth limit rules out here. ESLint 10 picks this file up for everything under apps/web, so it restates the root
 * config with `basePath` pointing back at the repo root.
 */
import { plugin as shadcn } from '@shadcn/lint';

import rootConfig from '../../eslint.config.mjs';

const SOURCE_FILES = ['src/**/*.{ts,tsx}'];
const TEST_FILES = ['**/*.test.{ts,tsx}', 'src/testing/**'];
const API_FOLDERS = ['src/api/**', ...TEST_FILES];

const STORE_MESSAGE = 'Use a Zustand store in the feature folder. Try props, URL params and context first.';
const API_MESSAGE = 'Call the server from src/api and use a TanStack Query hook.';
const storePaths = ['redux', '@reduxjs/toolkit', 'react-redux', 'jotai', 'recoil', 'mobx', 'mobx-react'].map(
  (name) => ({ name, message: STORE_MESSAGE }),
);

export default [
  ...rootConfig.map((config) => ({ ...config, basePath: '../..' })),
  { files: SOURCE_FILES, rules: { 'no-restricted-imports': ['error', { paths: storePaths }] } },
  {
    files: SOURCE_FILES,
    ignores: API_FOLDERS,
    rules: {
      'no-restricted-imports': ['error', { paths: [...storePaths, { name: 'axios', message: API_MESSAGE }] }],
      'no-restricted-globals': ['error', { name: 'fetch', message: API_MESSAGE }],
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
