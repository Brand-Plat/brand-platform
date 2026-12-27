import { siteHref } from '@/lib/data/links';
import { keyed } from '@/lib/utils/keyed';
import type { ProductAccordion, ProductPageData } from './types';

/** A detail section's groups: lines of text, tags under their heading, and "Label: value" rows. */
export function Facts({ groups }: Pick<ProductAccordion, 'groups'>) {
  return keyed(groups, (group) => group.label ?? '').map(({ key, item: group }) => {
    const texts = group.rows.flatMap((row) => ('text' in row ? [row.text] : []));
    const tags = group.rows.flatMap((row) => ('tag' in row ? [row.tag] : []));
    const pairs = group.rows.flatMap((row) => ('label' in row ? [row] : []));
    return (
      <div key={key} className="facts">
        {texts.map((text) => (
          <p key={text}>{text}</p>
        ))}
        {tags.length > 0 && (
          <div>
            {group.label && <h3>{group.label}</h3>}
            <ul className="facts__tags" role="list">
              {tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          </div>
        )}
        {pairs.length > 0 && (
          <dl>
            {pairs.map(({ label, value }) => (
              <div key={`${label} ${value}`}>
                <dt>{label}:</dt> <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    );
  });
}

/** What the product's standard means for it, and where to read about the standards. */
export function StandardStory({ standard }: { standard: NonNullable<ProductPageData['standard']> }) {
  const { amount, explanation, verification } = standard;
  return (
    <div className="standard">
      <p>
        This product contains <strong className="standard__amount">{amount}</strong>
      </p>
      {explanation && (
        <div>
          <h3>Good to know about this item</h3>
          <p>{explanation}</p>
        </div>
      )}
      {verification && (
        <div>
          <h3>{verification.label}</h3>
          <p>{verification.value}</p>
        </div>
      )}
      <div className="standard__more">
        <h3>
          Find out more <span>Our product standards</span>
        </h3>
        <p>What we ask of the things we sell, and what the notes on materials and packaging mean.</p>
        <a
          className="product-link"
          href={siteHref('/about-product-standards')}
          rel="noopener noreferrer"
          target="_blank"
        >
          View standards
        </a>
      </div>
    </div>
  );
}
