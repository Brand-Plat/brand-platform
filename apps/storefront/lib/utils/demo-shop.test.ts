import { afterEach, describe, expect, it, vi } from 'vitest';
import CheckoutPayPage from '../../app/(checkout)/checkout/pay/[intentId]/page';
import { codeToShow } from './demo-shop';

const wallet = () => CheckoutPayPage({ params: Promise.resolve({ intentId: 'intent-1' }) });

describe('the screens that stand in for a wallet and an SMS', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(['', '0'])('are off in production with DEMO_CONTENT "%s"', async (allowed) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DEMO_CONTENT', allowed);
    expect(codeToShow({ demoCode: '123456' })).toBeUndefined();
    await expect(wallet()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
  });

  it.each([
    ['production', '1'],
    ['development', ''],
  ])('are on in %s with DEMO_CONTENT "%s"', async (mode, allowed) => {
    vi.stubEnv('NODE_ENV', mode);
    vi.stubEnv('DEMO_CONTENT', allowed);
    expect(codeToShow({ demoCode: '123456' })).toBe('123456');
    await expect(wallet()).rejects.toThrow(/cookies/);
  });
});
