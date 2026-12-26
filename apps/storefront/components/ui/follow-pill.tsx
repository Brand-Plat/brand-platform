import FollowButton, { FollowIcon } from '@/components/ui/follow-button';
import PillText from '@/components/ui/pill-text';

/** The Follow button as a pill: black, with a plus (a tick once followed) in a white circle. */
export default function FollowPill({
  name,
  kind,
  className = '',
  testId,
}: {
  name: string;
  kind?: 'creator' | 'brand';
  className?: string;
  testId?: string;
}) {
  return (
    <FollowButton
      name={name}
      kind={kind}
      className={`pill ${className}`}
      aria-label={`Follow ${name}`}
      data-testid={testId}
    >
      <PillText>Follow</PillText>
      <span className="pill__arrow">
        <FollowIcon />
      </span>
    </FollowButton>
  );
}
