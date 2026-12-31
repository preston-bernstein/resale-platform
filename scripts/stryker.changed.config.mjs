// The run on changed files (scripts/mutateChanged.sh). The floor is the core-logic pack's 80; the fixed list keeps 90.
import base from '../stryker.config.json' with { type: 'json' };

export default { ...base, thresholds: { high: 95, low: 80, break: 80 } };
