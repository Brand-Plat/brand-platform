export const WALLETS = [
  { method: 'TELEBIRR', name: 'Telebirr', note: 'Pay from your Telebirr wallet with your PIN' },
  { method: 'CBE_BIRR', name: 'CBE Birr', note: 'Pay from your CBE Birr wallet with your PIN' },
  { method: 'MPESA', name: 'M-PESA', note: 'Pay from your M-PESA wallet with your PIN' },
];
export const walletOf = (method: string | undefined) => WALLETS.find((w) => w.method === method) ?? WALLETS[0];

/** One way to pay, as its own small card. */
export function PaymentLogo({ method }: { method: string }) {
  return (
    <span className="wallet-mark" aria-hidden="true">
      {method === 'GIFT_CARD' ? 'Gift card' : walletOf(method)!.name}
    </span>
  );
}

export default function PaymentLogos() {
  return (
    <div className="payment-logos" data-id="payment-methods">
      <p>We accept</p>
      <ul>
        {WALLETS.map(({ method, name }) => (
          <li key={method} aria-label={name}>
            <PaymentLogo method={method} />
          </li>
        ))}
      </ul>
    </div>
  );
}
