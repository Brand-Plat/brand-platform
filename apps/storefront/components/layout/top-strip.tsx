import { getSlot } from '@/lib/data/content-pages';

const LINKS = [
  { text: 'Help and contact', href: '/faq/' },
  { text: 'Free delivery from Br 8,000*', href: '/faq/Delivery/what-does-standard-delivery-include.html' },
  { text: '14-day return policy', href: '/faq/Returns-and-Refunds/what-is-your-return-policy.html' },
  { text: 'Gift Cards', href: '/giftvouchers/' },
];

export default async function TopStrip() {
  const campaign = await getSlot('home-strip');
  return (
    <ul className="top-strip" data-testid="top-strip">
      {campaign && (
        <li className="top-strip__campaign">
          <a href={`/p/${campaign.slug}/`}>{campaign.title}</a>
        </li>
      )}
      {LINKS.map((link) => (
        <li key={link.text}>
          <a href={link.href}>{link.text}</a>
        </li>
      ))}
    </ul>
  );
}
