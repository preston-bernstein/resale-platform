/**
 * Conventional Commits + Domain-First Scope Enforcement + Kent Beck "Tidy First?" Separation
 *
 * Examples:
 *   feat(negotiation): add Mercari counter-offer band
 *   refactor(channels): extract shared HTTP retry helper   (structural tidying stays in its own commit)
 *   fix(listings): guard null remote price during reconcile
 *   chore(deps): bump decimal.js to 10.6.0
 */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  // WHY: Dependabot writes the package and both versions into the header, which runs past 72 characters.
  ignores: [(message) => /^(chore|ci|build)\((deps|web-deps)[^)]*\): bump .+ from .+ to /.test(message)],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'style', 'refactor', 'perf', 'test', 'docs', 'build', 'ci', 'chore', 'revert'],
    ],
    'scope-enum': [
      2,
      'always',
      [
        'inventory',
        'listings',
        'negotiation',
        'channels',
        'shared',
        'worker',
        'webhook-ingress',
        'migrate',
        'docker',
        'ci',
        'deps',
        'web-deps',
        'main',
        'repo',
      ],
    ],
    'scope-empty': [2, 'never'],
    'subject-case': [2, 'always', ['lower-case']],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 72],
  },
};
