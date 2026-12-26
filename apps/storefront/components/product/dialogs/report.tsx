import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';

/** Something wrong with a product, board or review: how to tell us. */
export function Report({ about }: { about: 'item' | 'board' | 'review' }) {
  return (
    <div className="plain-dialog">
      <h2>Report a problem</h2>
      <p>
        Is something about this {about} wrong, unsafe, or not allowed? Tell us what you saw and we’ll look into it. If
        it breaks our rules or the law, we take it down.
      </p>
      <a className="pill" href="/myaccount/support/">
        <PillText>Tell us</PillText>
        <span className="pill__arrow">
          <ArrowRightIcon className="" />
        </span>
      </a>
    </div>
  );
}
