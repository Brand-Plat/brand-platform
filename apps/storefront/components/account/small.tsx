'use client';

import { useSiteCopy } from '@/components/site/site-copy';
import { showToast } from '@/lib/client/toast';
import { useBrowserValue } from '@/lib/hooks/use-browser-value';
import { Go, Nothing } from './pieces';

/** Your notifications: order news goes out by SMS, so there is nothing to list here yet. */
export function Notifications() {
  const site = useSiteCopy();
  return (
    <Nothing
      first="All quiet"
      second="for now"
      action={
        <Go href="/women-home" className="pill--key">
          Continue shopping
        </Go>
      }
    >
      {site.notificationsMenu.emptyText}
    </Nothing>
  );
}

const RECOMMENDATIONS_KEY = 'recommendations';

/** "Profile information": whether recommendations may use it. Each change is confirmed. */
export function ProfileSwitch({ saved }: { saved: string }) {
  const [on, setOn] = useBrowserValue(() => {
    try {
      return localStorage.getItem(RECOMMENDATIONS_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  return (
    <div className="account-card account-card--switch">
      <h2>
        <label htmlFor="RecommendationPreferencesSwitch">Profile information</label>
      </h2>
      <p>Let us use what you like, buy and look at to suggest things you may love.</p>
      <input
        type="checkbox"
        // biome-ignore lint/a11y/useAriaPropsForRole: a native checkbox gives its own state, and ARIA in HTML says not to add aria-checked to it
        role="switch"
        className="switch"
        id="RecommendationPreferencesSwitch"
        checked={on ?? true}
        onChange={(event) => {
          setOn(event.target.checked);
          try {
            localStorage.setItem(RECOMMENDATIONS_KEY, event.target.checked ? 'on' : 'off');
          } catch {}
          showToast(saved);
        }}
      />
    </div>
  );
}
