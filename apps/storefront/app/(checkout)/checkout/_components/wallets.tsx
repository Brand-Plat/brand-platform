import { formatMoney } from '@repo/contracts/money';
import { PaymentLogo, walletOf } from '@/components/checkout/payment-logos';
import type { Session } from '@/lib/client/checkout';

type Method = Session['paymentMethods'][number];

/** The wallets to pay with. One that can't hold this much says so. */
export default function Wallets({
  methods,
  chosen,
  onPick,
}: {
  methods: Method[];
  chosen: string;
  onPick: (method: string) => void;
}) {
  return (
    <div className="choices">
      {methods.map(({ method, name, available, walletLimit }) => (
        <label className="delivery-choice" key={method}>
          <input
            type="radio"
            name="payment"
            value={method}
            checked={chosen === method}
            disabled={!available}
            onChange={() => onPick(method)}
          />
          <span>
            <strong>{name}</strong>
            {available || !walletLimit
              ? walletOf(method)!.note
              : `This is more than one payment can be (${formatMoney(walletLimit)})`}
          </span>
          <PaymentLogo method={method} />
        </label>
      ))}
    </div>
  );
}
