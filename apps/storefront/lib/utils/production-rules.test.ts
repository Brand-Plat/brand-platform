import { describe, expect, it } from 'vitest';
import { demoContentProblem, SECURITY_HEADERS } from './production-rules';

describe('demo content in production', () => {
  it('is refused when a seed folder or a demo media address is there', () => {
    expect(demoContentProblem({ seedFolder: true })).toMatch(/seed/);
    expect(demoContentProblem({ seedFolder: false, mediaOrigins: 'img=https://pictures.example/' })).toMatch(
      /SEED_MEDIA_ORIGINS/,
    );
  });

  it('is accepted when there is none, or when it is allowed by name', () => {
    expect(demoContentProblem({ seedFolder: false })).toBeNull();
    expect(demoContentProblem({ seedFolder: true, allowed: '1' })).toBeNull();
    expect(demoContentProblem({ seedFolder: true, allowed: '0' })).not.toBeNull();
  });
});

describe('security headers', () => {
  it('are the ones of docs/security/SECURITY_TESTING.md section 5', () => {
    expect(Object.fromEntries(SECURITY_HEADERS.map(({ key, value }) => [key, value]))).toEqual({
      'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), payment=(), geolocation=(self)',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
  });
});
