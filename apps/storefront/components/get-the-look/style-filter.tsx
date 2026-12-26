'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function StyleFilter({
  styles,
  selected,
}: {
  styles: { value: string; label: string; picture: string }[];
  selected: string;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(selected);
  useEffect(() => setChecked(selected), [selected]);

  return (
    <div data-testid="outfit-catalog-filter-bar" role="radiogroup" aria-label="Style" className="looks__styles">
      {styles.map((style) => (
        <label key={style.value} className="look-style">
          <input
            type="radio"
            name="gtl-style-filter"
            value={style.value}
            checked={checked === style.value}
            onChange={() => {
              setChecked(style.value);
              router.push(`?style=${style.value}`, { scroll: false });
            }}
          />
          <span className="look-style__picture">
            <img src={style.picture} alt="" draggable={false} />
          </span>
          <span className="look-style__name">{style.label}</span>
        </label>
      ))}
    </div>
  );
}
