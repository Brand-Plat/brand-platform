'use client';

import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';

const END = 160;

export default function BackToTop() {
  const [visible, setVisible] = useState(false);
  const animation = useRef(0);
  useEffect(() => {
    const update = () => {
      const left = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      setVisible(window.scrollY > 250 && left > END);
    };
    const cancel = () => cancelAnimationFrame(animation.current);
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    return () => {
      cancel();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
    };
  }, []);

  function scrollToTop(event: MouseEvent<HTMLAnchorElement>) {
    cancelAnimationFrame(animation.current);
    event.preventDefault();
    const distance = window.scrollY;
    let start: number | undefined;
    function step(now: number) {
      start ??= now;
      const remaining = 1 - Math.min((now - start) / 250, 1);
      window.scrollTo(0, distance * remaining ** 3);
      if (window.scrollY > 0) animation.current = requestAnimationFrame(step);
      else document.getElementById('top')?.focus({ preventScroll: true });
    }
    animation.current = requestAnimationFrame(step);
  }

  return (
    // biome-ignore lint/a11y/useValidAnchor: it leads to #top by itself; the script only makes it smooth.
    <a
      data-testid="back-to-top-button"
      href="#top"
      onClick={scrollToTop}
      className="to-top"
      data-visible={visible || undefined}
    >
      <span>Go to top</span>
      <span className="to-top__arrow">
        <Icon name="arrowLeft" />
      </span>
    </a>
  );
}
