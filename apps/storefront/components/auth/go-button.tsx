import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';

/** A sign-in form's main button. */
export default function GoButton({ children, testId }: { children: string; testId: string }) {
  return (
    <button type="submit" className="pill pill--wide" data-testid={testId}>
      <PillText>{children}</PillText>
      <span className="pill__arrow">
        <ArrowRightIcon className="" />
      </span>
    </button>
  );
}
