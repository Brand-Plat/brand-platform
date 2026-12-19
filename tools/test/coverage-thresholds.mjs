// Coverage floors by area (ADR-0032 Decision 7), the one file every floor comes from. The root vitest.config.mjs passes
// it to Vitest, which reads coverage only from the root config when projects are used, so no package can bypass it.
// The floors only go up: lowering one needs a written reason in the pull request and founder review (CODEOWNERS).
// Each glob is matched against repository-relative paths; a file counts towards every glob it matches.
import { strictZone } from '../lint/eslint.strict.mjs';

const strict = { lines: 95, branches: 90 };
const domainAndPackages = { lines: 85, branches: 75 };
const appsUiAndGlue = { lines: 70, branches: 60 };

export const coverageThresholds = {
  ...Object.fromEntries(strictZone.map((glob) => [glob, { ...strict }])),
  'packages/**': { ...domainAndPackages },
  'apps/server/src/modules/**': { ...domainAndPackages },
  'apps/**': { ...appsUiAndGlue },
};
