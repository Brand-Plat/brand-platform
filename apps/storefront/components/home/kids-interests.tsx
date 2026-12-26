import '@/styles/interests-picker.css';
import KidsInterestsSignIn from '@/components/home/kids-interests-sign-in';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import TickIcon from '@/components/icons/tick-icon';
import PillText from '@/components/ui/pill-text';
import content from '@/seed/home/kids-interests.json';
import TileFrame, { type Frame } from './tile-frame';

type Option = { key: string; label: string; subtitle: string; image: string; alt?: string };

/** What the picker shows: its heading, the options and the Save button's text. */
export type Picker = {
  anchor: string;
  title: string;
  subtitle: string;
  description: string;
  save: string;
  options: Option[];
};

function Card({ option }: { option: Option }) {
  const id = `interest-${option.key.replace(/[^\w-]/g, '')}`;
  return (
    <li className="picker-card">
      <input
        type="checkbox"
        id={id}
        value={option.key}
        aria-label={[option.label, option.subtitle].filter(Boolean).join(', ')}
      />
      <label htmlFor={id} className="photo-card" aria-hidden="true">
        <span className="photo-card__photo bitten">
          <img draggable={false} alt="" src={option.image} loading="lazy" />
          <span className="bite">
            <span className="round">
              <Icon name="plus" />
              <Icon name="tick" className="picker-card__tick" />
            </span>
          </span>
        </span>
        <span className="photo-card__title">{option.label}</span>
        {option.subtitle && <span className="photo-card__line">{option.subtitle}</span>}
      </label>
    </li>
  );
}

export default function KidsInterests() {
  return <InterestsPicker picker={content} />;
}

/** The interests picker: the kids home's age groups, "Choose your sports", "Choose which looks match your style". */
export function InterestsPicker({ picker, frame }: { picker: Picker; frame?: Frame }) {
  return (
    <TileFrame frame={frame}>
      <KidsInterestsSignIn anchor={picker.anchor}>
        <div className="section-heading">
          <div className="section-heading__words">
            <h2 className="section-title">{picker.title}</h2>
            <p className="section-heading__line">{[picker.subtitle, picker.description].filter(Boolean).join('. ')}</p>
          </div>
          <div className="section-heading__side">
            <button
              type="button"
              aria-label="How recommendations work"
              aria-haspopup="dialog"
              className="section-heading__info"
            >
              <InfoIcon />
            </button>
            <button type="button" className="pill pill--small pill--key" data-save>
              <PillText>{picker.save}</PillText>
              <span className="pill__arrow">
                <TickIcon />
              </span>
            </button>
          </div>
        </div>
        <ul className="picker" role="list">
          {picker.options.map((option) => (
            <Card key={option.key} option={option} />
          ))}
        </ul>
      </KidsInterestsSignIn>
    </TileFrame>
  );
}
