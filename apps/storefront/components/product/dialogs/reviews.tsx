'use client';

import { useState } from 'react';
import { Icon } from '@/components/icons/icon';
import type { ProductReviews } from '@/components/product/types';

const DAY = 86_400_000;
const STARS = [1, 2, 3, 4, 5];
const AGES = [
  ['year', 365],
  ['month', 30],
  ['day', 1],
] as const;
const age = new Intl.RelativeTimeFormat('en');
const languages = new Intl.DisplayNames('en', { type: 'language' });

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function ago(date: string, now: number): string {
  const days = Math.round((now - Date.parse(date)) / DAY);
  const unit = AGES.find(([, length]) => days >= length);
  return unit ? age.format(-Math.round(days / unit[1]), unit[0]) : 'Today';
}

function Distribution({ counts, total }: { counts: number[]; total: number }) {
  return (
    <ol className="reviews__bars" role="list">
      {counts.map((given, i) => {
        const stars = counts.length - i;
        const share = `${total ? Math.round((given / total) * 100) : 0}%`;
        return (
          <li key={stars}>
            <span role="img" aria-label={count(stars, 'Star')}>
              {stars}
            </span>
            <Icon name="starFull" />
            <span className="reviews__bar">
              <span style={{ width: share }} />
            </span>
            <small>{share}</small>
          </li>
        );
      })}
    </ol>
  );
}

function Review({ review, now }: { review: ProductReviews['reviews'][number]; now: number }) {
  const { stars, title, text, locale, author, published } = review;
  const foreign = locale && !locale.startsWith('en') ? languages.of(locale.split('_')[0]!) : null;
  return (
    <article className="review">
      <div className="review__top">
        <span className="review__stars" role="img" aria-label={`Rated ${stars} out of 5`}>
          {STARS.map((n) => (
            <Icon key={n} name={n <= stars ? 'starFull' : 'star'} size="s" />
          ))}
        </span>
        <time dateTime={published}>{ago(published, now)}</time>
      </div>
      <p className="review__note">
        <Icon name="tick" size="s" /> Verified purchase
      </p>
      {title && <h3>{title}</h3>}
      <p>{text}</p>
      <p>
        <span className="brand-sr-only">Reviewed by </span>
        <strong>{author}</strong>
      </p>
      {foreign && (
        <p className="review__note review__note--quiet">
          <Icon name="globe" size="s" /> Original language: {foreign}
        </p>
      )}
      <button
        className="product-link product-link--quiet"
        type="button"
        aria-haspopup="dialog"
        data-dialog="report-review"
      >
        Report
      </button>
    </article>
  );
}

/** All reviews. A product can have ratings we have no numbers for: then only the notes show. */
export function Reviews({ data }: { data: ProductReviews | null }) {
  const [now] = useState(() => Date.now());
  return (
    <div className="reviews">
      <div className="reviews__head">
        <h2 className="product-title">All reviews</h2>
        {data && (
          <>
            <p>{count(data.ratings, 'Rating')}</p>
            <Distribution counts={data.distribution} total={data.ratings} />
          </>
        )}
        <p className="reviews__note">
          Only people who bought this item here can review it.
          <button className="product-link" type="button" aria-haspopup="dialog" data-dialog="ratings">
            About ratings and reviews
          </button>
        </p>
      </div>
      {data && (
        <>
          <p className="reviews__total">{count(data.total, 'Review')}</p>
          <ul role="list">
            {data.reviews.map((review) => (
              <li key={`${review.author} ${review.published} ${review.title}`}>
                <Review review={review} now={now} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
