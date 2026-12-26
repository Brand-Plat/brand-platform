'use client';

import { Icon } from '@/components/icons/icon';
import { useSiteCopy } from '@/components/site/site-copy';
import HeaderPop, { useHeaderPop } from './header-pop';
import PopEmpty from './pop-empty';

/** The bell, for signed-in visitors: the way to their notifications. Order news goes out by SMS, so its panel has nothing to list yet. */
export default function NotificationsMenu() {
  const { title, href, empty, emptyText, cta } = useSiteCopy().notificationsMenu;
  const pop = useHeaderPop();
  return (
    <HeaderPop
      pop={pop}
      id="notifications-panel"
      href={href}
      label={title}
      icon={<Icon name="bell" size="m" />}
      width={340}
      testId="notification-centre-icon"
    >
      <PopEmpty icon="bell" lines={empty} text={emptyText}>
        <a className="pop-link" href={cta.href}>
          {cta.label}
        </a>
      </PopEmpty>
    </HeaderPop>
  );
}
