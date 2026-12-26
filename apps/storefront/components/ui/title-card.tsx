import type { ReactNode } from 'react';
import '@/styles/title-card.css';

export default function TitleCard({
  title,
  second,
  line,
  text,
  pictures = [],
  aside,
  action,
  // biome-ignore lint/style/useNamingConvention: JSX takes a name with a small first letter for an HTML element.
  level: Title = 'h1',
}: {
  title: string;
  second?: string | null | undefined;
  line?: ReactNode;
  text?: string | null | undefined;
  pictures?: string[];
  aside?: ReactNode;
  action?: ReactNode;
  level?: 'h1' | 'h2';
}) {
  return (
    <header className={`title-card bitten${pictures.length || aside ? '' : ' title-card--plain'}`}>
      <div className="title-card__words">
        <Title className="title-card__title">
          {title}
          {second && <span>{second}</span>}
        </Title>
        {line && <p className="title-card__line">{line}</p>}
        {text && <p>{text}</p>}
      </div>
      {pictures.length > 0 && (
        <div className="title-card__pictures" aria-hidden="true">
          {pictures.map((src) => (
            <img key={src} src={src} alt="" draggable={false} />
          ))}
        </div>
      )}
      {aside}
      {action && <div className="bite">{action}</div>}
    </header>
  );
}
