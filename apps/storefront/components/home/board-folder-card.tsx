import { useId } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';

const FOLDER_PATH =
  'M-2,163 a28,28 0 0 1 28,-28 h235 ' +
  'c34,0 44,52 78,52 ' +
  'h151 a28,28 0 0 1 28,28 v379 ' +
  'a28,28 0 0 1 -28,28 h-464 a28,28 0 0 1 -28,-28 Z';

const AURORA_GRADIENT = [
  'radial-gradient(58% 76% at 76% 114%, rgba(246,238,255,.8) 0%, rgba(208,154,255,.42) 34%, rgba(0,0,0,0) 72%)',
  'radial-gradient(105% 95% at 28% 136%, rgba(167,90,247,.72) 0%, rgba(109,40,217,.38) 46%, rgba(0,0,0,0) 80%)',
  'linear-gradient(172deg, #140726 0%, #29104f 40%, #4a1c8f 74%, #6d28d9 100%)',
].join(',');

export interface BoardFolderCardProps {
  href: string;
  entityId?: string;
  title: string;
  subtitle?: string | null;
  count: string;
  countLabel: string;
  meta: string;
  cover?: string;
  coverAlt?: string;
}

export default function BoardFolderCard({
  href,
  entityId,
  title,
  subtitle,
  count,
  countLabel,
  meta,
  cover,
  coverAlt = '',
}: BoardFolderCardProps) {
  const gradientId = `folder-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <a href={href} data-entity-id={entityId} className="brand-folder-card" data-card-type="media">
      <div className="brand-folder-card__inner">
        <div className="brand-folder-card__cover-wrap">
          <div className="brand-folder-card__cover-scale">
            <div className="brand-folder-card__scrim" aria-hidden="true" />
            {cover ? (
              <img src={cover} alt={coverAlt} loading="lazy" draggable={false} className="brand-folder-card__img" />
            ) : (
              <div aria-hidden="true" className="brand-folder-card__img" style={{ background: AURORA_GRADIENT }} />
            )}
          </div>
          <span className="brand-folder-card__plus" aria-hidden="true">
            <Icon name="plus" />
          </span>
        </div>

        <div className="brand-folder-card__panel-clip">
          <div className="brand-folder-card__panel">
            <svg
              aria-hidden="true"
              viewBox="0 133 516 320"
              preserveAspectRatio="none"
              className="brand-folder-card__svg"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--folder-panel-from, #f3f3ea)" />
                  <stop offset="1" stopColor="var(--folder-panel-to, #f3f3ea)" />
                </linearGradient>
              </defs>
              <path d={FOLDER_PATH} fill={`url(#${gradientId})`} stroke={`url(#${gradientId})`} strokeWidth="2" />
            </svg>

            <div className="brand-folder-card__tab-copy">
              <h3 className="brand-folder-card__title">{title}</h3>
              {subtitle ? <p className="brand-folder-card__subtitle">{subtitle}</p> : null}
            </div>
          </div>
        </div>

        <div className="brand-folder-card__footer">
          <p className="brand-folder-card__stat">
            <span className="brand-folder-card__count">{count}</span>
            <span className="brand-folder-card__count-label">{countLabel}</span>
          </p>
          <p className="brand-folder-card__meta">
            <span>{meta}</span>
            <ArrowRightIcon className="brand-folder-card__arrow" />
          </p>
        </div>
      </div>
    </a>
  );
}
