import { Icon } from '@/components/icons/icon';
import type { GlanceAttribute } from './types';

/**
 * "At a glance": what sets the product apart, one row each. A range
 * ("Cushioning") shows its steps as bars, with this product's filled.
 */
export default function ProductGlance({ items }: { items: GlanceAttribute[] }) {
  return (
    <section>
      <h2 className="product-title">At a glance</h2>
      <dl className="glance">
        {items.map((item) => (
          <div key={item.label} className="glance__row">
            <dt>{item.label}</dt>
            {'value' in item ? (
              <dd>{item.value}</dd>
            ) : (
              <dd className="glance__range">
                {item.range.map((step) => (
                  <span key={step.label} aria-current={step.applied || undefined}>
                    {step.label}
                  </span>
                ))}
              </dd>
            )}
            {item.icon && <Icon name={item.icon} size="m" />}
          </div>
        ))}
      </dl>
    </section>
  );
}
