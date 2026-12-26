import { Icon } from '@/components/icons/icon';
import NewsletterSignup from '@/components/ui/newsletter-signup';
import company from '@/content/company.json';
import footer from '@/content/footer.json';
import CookieSettings from './cookie-settings';
import FooterSection from './footer-section';

const Plus = () => (
  <span className="foot__plus" aria-hidden="true">
    <Icon name="plus" />
  </span>
);

/**
 * The footer, white throughout: the newsletter, contact and app beside three
 * columns of links whose sections share rows, the name across the full width,
 * and the copyright and legal links.
 */
export default function Footer() {
  return (
    <footer className="foot">
      <NewsletterSignup />
      <div className="foot__columns">
        <div className="foot__contact">
          <Plus />
          <a className="foot__phone" href={`tel:${company.phone.replaceAll(' ', '')}`}>
            {company.phone}
          </a>
          <a className="foot__email" href={`mailto:${company.email}`}>
            <span aria-hidden="true">
              <Icon name="plus" />
            </span>
            <strong>{company.email}</strong>
          </a>
          <div className="foot__app">
            <img src="/app-qr.svg" alt="QR code for our app" width={96} height={96} />
            <a href={company.app} aria-label="Our app for iPhone">
              <img src="/images/footer/app-store-ios.svg" alt="" width={132} height={44} />
            </a>
            <a href={company.app} aria-label="Our app for Android">
              <img src="/images/footer/app-store-android.svg" alt="" width={149} height={44} />
            </a>
          </div>
        </div>
        {footer.columns.map((sections) => (
          <div key={sections[0]!.title} className="foot__column">
            <Plus />
            {sections.map((section) => (
              <FooterSection key={section.title} {...section} />
            ))}
          </div>
        ))}
      </div>
      <p className="foot__name">
        <span>{company.name.toLowerCase()}®</span>
      </p>
      <div className="foot__end">
        <p>© 2026 {company.name}. All rights reserved.</p>
        <ul>
          {footer.legal.map(({ name, href }) => (
            <li key={name}>
              <a href={href}>{name}</a>
            </li>
          ))}
          <li>
            <CookieSettings>Cookie settings</CookieSettings>
          </li>
        </ul>
      </div>
    </footer>
  );
}
