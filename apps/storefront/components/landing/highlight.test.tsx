import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Highlight from './highlight';

const pictureLink = (cta: { text: string; href: string } | null) => {
  const html = renderToStaticMarkup(
    <Highlight
      block={{
        type: 'highlight',
        frame: { id: null, entityId: 'one', hints: '' },
        href: '/coats/',
        image: { src: '/coat.jpg', alt: '' },
        video: null,
        title: 'Warm coats',
        subtitle: null,
        description: null,
        cta,
        products: [],
      }}
    />,
  );
  return html.match(/<a [^>]*>(?=<img)/)?.[0];
};

describe('the picture of a highlight', () => {
  it.each([{ cta: null }, { cta: { text: 'Shop coats', href: '/coats/' } }])(
    'is for the mouse only while the link beside it leads to the same address',
    ({ cta }) => {
      expect(pictureLink(cta)).toBe('<a href="/coats/" tabindex="-1" aria-hidden="true">');
    },
  );

  it('can be reached, by its name, when it leads somewhere else', () => {
    expect(pictureLink({ text: 'Read more', href: '/journal/' })).toBe('<a href="/coats/" aria-label="Warm coats">');
  });
});
