'use client';

import { Icon } from '@/components/icons/icon';

export default function LookBackButton({ label, target }: { label: string; target: string | null }) {
  return (
    <button
      className="look__back"
      type="button"
      onClick={() => {
        if (target) window.location.href = target;
        else window.history.back();
      }}
    >
      <Icon name="arrowLeft" />
      <span>{label}</span>
    </button>
  );
}
