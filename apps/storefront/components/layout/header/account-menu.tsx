'use client';

import { Go } from '@/components/account/pieces';
import ChevronRightIcon from '@/components/icons/chevron-right-icon';
import { Icon, type IconName } from '@/components/icons/icon';
import { useSiteCopy } from '@/components/site/site-copy';
import { loginUrl } from '@/lib/client/login';
import { signOut } from '@/lib/client/session';
import HeaderPop, { useHeaderPop } from './header-pop';

/** Who is signed in: what to call them (empty until they have said) and their picture. */
export type Visitor = { name: string; picture: string | null };

/**
 * The account icon and its menu: signing in or registering first and, once
 * signed in (`visitor`), a hello, a few more links and the way out.
 */
export default function AccountMenu({ accountHref, visitor }: { accountHref: string; visitor: Visitor | null }) {
  const menu = useSiteCopy().accountMenu;
  const pop = useHeaderPop();
  const links = menu.links.flatMap((link) => [
    ...(visitor ? menu.signedInLinks.filter((extra) => extra.before === link.href) : []),
    link,
  ]);
  return (
    <HeaderPop
      pop={pop}
      id="account-panel"
      href={accountHref}
      label="Your account"
      icon={<Icon name="account" size="m" />}
      width={340}
      testId="user-account-icon"
      enterOpens
      className="account-pop"
    >
      {visitor ? (
        <div className="account-pop__hello">
          <span className="account-pop__face" aria-hidden="true">
            {visitor.picture ? <img src={visitor.picture} alt="" /> : <Icon name="account" size="m" />}
          </span>
          <div>
            <h2 className="pop-title">{visitor.name ? menu.hello.replace('{0}', visitor.name) : 'Hi there'}</h2>
            <p>{menu.helloLine}</p>
          </div>
        </div>
      ) : (
        <div className="account-pop__sign-in">
          <h2 className="pop-title">
            {menu.welcome.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </h2>
          <p>{menu.welcomeLine}</p>
          <div className="account-pop__ways">
            <Go onClick={() => window.location.assign(loginUrl())}>{menu.signIn}</Go>
            <a
              className="pop-link"
              href={menu.loginUrl}
              onClick={(e) => {
                e.preventDefault();
                window.location.assign(loginUrl(true));
              }}
            >
              {menu.register}
            </a>
          </div>
        </div>
      )}
      <ul role="list" className="pop-rows">
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href === menu.accountHref ? accountHref : link.href}>
              <Icon name={link.icon as IconName} />
              <span>{link.name}</span>
              <ChevronRightIcon />
            </a>
          </li>
        ))}
      </ul>
      {visitor && (
        <button type="button" className="pop-link account-pop__sign-out" onClick={() => void signOut()}>
          {menu.signOut}
        </button>
      )}
    </HeaderPop>
  );
}
