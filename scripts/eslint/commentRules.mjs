const ALLOWED_COMMENT_RE =
  /^\s*(WHY:|SAFETY:|INVARIANT:|NOTE:|eslint-disable|biome-ignore|@ts-expect-error|@ts-ignore|@ts-nocheck|@generated|v8 ignore|c8 ignore|Stryker disable)/;

const MAX_TSDOC_LINES = 15;
const MAX_COMMENT_RATIO = 0.35;

export const pricklesPlugin = {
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
                    'Inline // and non-TSDoc /* */ comments must explain WHY (prefix with "WHY:", "SAFETY:", "INVARIANT:", or "NOTE:") or be removed so the code speaks for itself.',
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
                  message: `TSDoc block is ${span} lines (max ${MAX_TSDOC_LINES}). Keep docblocks concise; move rationale into ADRs.`,
                });
              }
            }
            const nonBlankLines = context.sourceCode.lines.filter((l) => l.trim().length > 0).length;
            if (nonBlankLines >= 20 && commentLines / nonBlankLines > MAX_COMMENT_RATIO) {
              const pct = Math.round((commentLines / nonBlankLines) * 100);
              context.report({
                loc: { line: 1, column: 0 },
                message: `Comment lines are ${pct}% of file (max ${Math.round(MAX_COMMENT_RATIO * 100)}%). Trim redundant comments so code stays concise.`,
              });
            }
          },
        };
      },
    },
  },
};
