import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import company from '@/content/company.json';

export default function AppCard() {
  return (
    <a href={company.app} className="app-card">
      <span className="app-card__code">
        <img src="/app-qr.svg" alt="QR code that opens the page of our app" width={300} height={300} />
      </span>
      <span className="app-card__panel">
        <span className="app-card__name">Style in your pocket</span>
        <span className="app-card__top">The Brand app</span>
        <span className="app-card__sub">For Android and iPhone</span>
        <span className="pill pill--small">
          <PillText>Get the app</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon />
          </span>
        </span>
      </span>
    </a>
  );
}
