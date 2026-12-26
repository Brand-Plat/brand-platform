type DemoContent = { seedFolder: boolean; mediaOrigins?: string | undefined; allowed?: string | undefined };

/** Why a production build or server must not start here, or null. The demo content belongs to other companies (docs/product/tasks/T0-017.yaml). */
export function demoContentProblem({ seedFolder, mediaOrigins, allowed }: DemoContent): string | null {
  if (allowed === '1') return null;
  const found = [seedFolder && 'the seed folder', mediaOrigins && 'SEED_MEDIA_ORIGINS'].filter(Boolean).join(' and ');
  if (!found) return null;
  return `Demo content found (${found}). It belongs to other companies and must not be deployed. Remove it, or set DEMO_CONTENT=1 for a private demo.`;
}

/** Sent with pages, files and our own routes, not with trailing-slash redirects or API answers passed on (docs/security/SECURITY_TESTING.md section 5). T0-025 adds the policy for scripts, styles and pictures. */
export const SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  {
    key: 'Content-Security-Policy',
    value: "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), payment=(), geolocation=(self)' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];
