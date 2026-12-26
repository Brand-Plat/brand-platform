'use client';

import { useState } from 'react';
import { Icon } from '@/components/icons/icon';

type Mark = { name: string; logo?: string };
type Section = { title: string; links?: { name: string; href: string }[]; marks?: Mark[]; href?: string };

/** One titled list of the footer. On phones its title opens and closes it. */
export default function FooterSection({ title, links, marks, href }: Section) {
  const [open, setOpen] = useState(false);
  return (
    <section className="foot__section" data-open={open || undefined}>
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {title}
          <Icon name="chevronDown" />
        </button>
        <span>{title}</span>
      </h2>
      {links && (
        <ul>
          {links.map((link) => (
            <li key={link.name}>
              <a href={link.href}>{link.name}</a>
            </li>
          ))}
        </ul>
      )}
      {marks && (
        <ul className="foot__marks">
          {marks.map((mark) => (
            <li key={mark.name}>
              <a href={href} aria-label={mark.name} title={mark.name}>
                {mark.logo && <img src={mark.logo} alt="" width={48} height={32} />}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
