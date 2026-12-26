'use client';

import { useEffect, useId, useRef, useState } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import BubbleTail from '@/components/ui/bubble-tail';
import PillText from '@/components/ui/pill-text';
import RoundButton from '@/components/ui/round-button';
import { cookieChoices } from '@/lib/client/consent';

const NAME = 'Brand Assistant';
const HREF = '/assistant/';
const INTRODUCED = 'ASSISTANT_ONBOARDING_TOOLTIP_SHOWN';
const INTRODUCE_AFTER_MS = 2500;

/**
 * The round button at the lower right that goes to the assistant, with its name
 * in a bubble over it while it is pointed at or has the focus. Once the cookie
 * notice has been answered, a first visit gets an introduction there instead.
 */
export default function FashionAssistant() {
  const id = useId();
  const button = useRef<HTMLAnchorElement>(null);
  const [introducing, setIntroducing] = useState(false);

  useEffect(() => {
    try {
      if (cookieChoices() === null || localStorage.getItem(INTRODUCED)) return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setIntroducing(true);
      try {
        localStorage.setItem(INTRODUCED, 'true');
      } catch {}
    }, INTRODUCE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <aside className="assistant-button" aria-label={NAME} data-testid="assistant">
      <a ref={button} id="brand-assistant-entrypoint" href={HREF} aria-label={NAME}>
        <Icon name="sparkle" />
      </a>
      {introducing ? (
        <div className="assistant-tip pop" role="dialog" aria-labelledby={`${id}-title`}>
          <div className="assistant-tip__top">
            <Icon name="chat" size="l" />
            <Icon name="hanger" size="l" />
            <Icon name="sparkle" size="l" />
            <RoundButton
              icon="close"
              label="Close"
              onClick={() => {
                setIntroducing(false);
                button.current?.focus({ preventScroll: true });
              }}
            />
          </div>
          <h2 id={`${id}-title`}>Not sure what to wear? Ask</h2>
          <p>Our AI assistant has ideas for outfits, shoes, sport and more.</p>
          <a className="pill" href={HREF}>
            <PillText>Chat now</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </a>
          <BubbleTail x={0} />
        </div>
      ) : (
        <div className="assistant-tip assistant-tip--name pop" aria-hidden="true">
          {NAME}
          <BubbleTail x={0} />
        </div>
      )}
    </aside>
  );
}
