import type { ComponentProps, ReactNode } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';

/** A pill that goes somewhere (href) or does something, with the arrow at its end. */
export function Go({
  href,
  children,
  className = '',
  ...button
}: { href?: string; children: string } & Omit<ComponentProps<'button'>, 'children'>) {
  const inside = (
    <>
      <PillText>{children}</PillText>
      <span className="pill__arrow">
        <ArrowRightIcon className="" />
      </span>
    </>
  );
  return href ? (
    <a className={`pill ${className}`} href={href}>
      {inside}
    </a>
  ) : (
    <button type="button" className={`pill ${className}`} {...button}>
      {inside}
    </button>
  );
}

/** Nothing here yet: two large lines on the sky, what to do about it, and the button for it cut into the corner. */
export function Nothing({
  first,
  second,
  children,
  action,
  heading = 'h2',
}: {
  first: string;
  second: string;
  children?: ReactNode;
  action?: ReactNode;
  heading?: 'h1' | 'h2';
}) {
  // biome-ignore lint/style/useNamingConvention: JSX reads a lower-case name as an HTML tag, so a tag held in a variable needs a capital
  const Heading = heading;
  return (
    <section className={`sky-panel sky-panel--account${action ? ' bitten' : ''}`}>
      <div className="sky-panel__words">
        <Heading className="display">
          <span>{first}</span> <span>{second}</span>
        </Heading>
        {children && <p>{children}</p>}
      </div>
      {action && <div className="bite bite--left">{action}</div>}
    </section>
  );
}

/** Links as large rows: a name, a line about it and an arrow. */
export function Rows({ rows }: { rows: { title: string; line: string; href?: string; onClick?: () => void }[] }) {
  return (
    <ul className="account-rows" role="list">
      {rows.map(({ title, line, href, onClick }) => {
        const inside = (
          <>
            <span>
              <span className="account-rows__title">{title}</span> <span className="account-rows__line">{line}</span>
            </span>
            <ArrowRightIcon className="" />
          </>
        );
        return (
          <li key={title}>
            {href ? (
              <a href={href}>{inside}</a>
            ) : (
              <button type="button" onClick={onClick}>
                {inside}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Something that couldn't be read: why, and a way to try again. */
export function Trouble({ problem, again }: { problem: { status: number; message: string }; again: () => void }) {
  return (
    <div role="alert" data-trouble="">
      <p className="account-lead">
        {problem.status === 404 ? 'We couldn’t find this in your account.' : problem.message}
      </p>
      <button type="button" className="account-link" onClick={again}>
        Try again
      </button>
    </div>
  );
}
