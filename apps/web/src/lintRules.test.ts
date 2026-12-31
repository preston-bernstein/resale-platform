// @vitest-environment node
import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

const LINT_TIMEOUT_MS = 60_000;

/** The boundary and server-state rules that fire when `code` stands in for the file at `filePath`. */
async function rulesBroken(filePath: string, code: string): Promise<string[]> {
  const [result] = await new ESLint().lintText(code, { filePath });
  const ids = (result?.messages ?? []).map((message) => message.ruleId ?? message.message);
  return [...new Set(ids.filter((id) => /^boundaries\/|^no-restricted-/.test(id)))].sort();
}

it.each([
  ['a feature importing another feature', 'src/tasks/TaskCard.tsx', "import '../offers';", ['boundaries/element-types']],
  ['shared code importing a feature', 'src/api/format.ts', "import '../offers';", ['boundaries/element-types']],
  ['shared code importing the app, by alias', 'src/ui/button.tsx', "import '@/pages/OffersPage';", ['boundaries/element-types']],
  ['reaching past a feature index', 'src/pages/OffersPage.tsx', "import '../offers/OfferCard';", ['boundaries/entry-point']],
  ['fetch outside the api layer', 'src/tasks/TaskCard.tsx', "void fetch('/api/items');", ['no-restricted-globals']],
  ['a store library', 'src/tasks/TaskCard.tsx', "import 'redux';", ['no-restricted-imports']],
  ['a page using a feature index', 'src/pages/OffersPage.tsx', "import '../offers';", []],
])(
  'lint judges %s',
  async (_case, filePath, code, expected) => {
    expect(await rulesBroken(filePath, code)).toEqual(expected);
  },
  LINT_TIMEOUT_MS,
);
