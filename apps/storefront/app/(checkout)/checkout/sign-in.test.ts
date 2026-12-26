import { describe, expect, it, vi } from 'vitest';
import AddressPage from './address/page';
import ConfirmPage from './confirm/page';
import DonePage from './done/page';
import PayPage from './pay/[intentId]/page';
import PaymentPage from './payment/page';

vi.mock('next/headers', () => ({ cookies: async () => new Map() }));

const pay = () => PayPage({ params: Promise.resolve({ intentId: 'intent-1' }) });

describe('a checkout page opened by a visitor who is not signed in', () => {
  it.each([
    ['address', AddressPage, '/checkout/address/'],
    ['payment', PaymentPage, '/checkout/payment/'],
    ['confirm', ConfirmPage, '/checkout/confirm/'],
    ['done', DonePage, '/myaccount/orders/'],
    ['pay', pay, '/checkout/pay/intent-1'],
  ])('sends %s to sign in and back', async (_, page, target) => {
    await expect(page()).rejects.toMatchObject({
      digest: `NEXT_REDIRECT;replace;/login?target=${encodeURIComponent(target)};307;`,
    });
  });
});
