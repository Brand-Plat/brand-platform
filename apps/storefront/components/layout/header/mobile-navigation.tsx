'use client';

import { type KeyboardEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/icons/icon';
import RoundButton from '@/components/ui/round-button';
import SoftLink, { isSoft } from '@/components/ui/soft-link';
import { useModal } from '@/lib/hooks/use-modal';
import { usePresence } from '@/lib/hooks/use-presence';
import type { Group, MobileMenu, PhoneCategory } from './menu-types';

/**
 * The phone's menu: a sheet from the left with a tab for each shop over its
 * categories, and a category's links one level down. It opens on
 * `initialGroup`, the shop the visitor is in.
 */
export default function MobileNavigation({
  navigation,
  initialGroup,
}: {
  navigation: MobileMenu;
  initialGroup: Group;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(initialGroup);
  const [category, setCategory] = useState<PhoneCategory | null>(null);
  const { mounted, shown } = usePresence(open, 300);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useModal(panel, mounted && open, close);

  function show(next: PhoneCategory | null) {
    setCategory(next);
    body.current?.scrollTo(0, 0);
    panel.current?.focus({ preventScroll: true });
  }

  return (
    <nav aria-label="Main" className="phone-menu-button">
      <button
        type="button"
        className="header-icon"
        aria-label="Menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setGroup(initialGroup);
          setCategory(null);
          setOpen(true);
        }}
      >
        <Icon name="menu" size="m" />
      </button>
      {mounted &&
        createPortal(
          <div className="phone-menu" data-shown={shown || undefined}>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: a dimmed page to press; Escape (useModal) and the close button do the same. */}
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: a dimmed page to press; Escape (useModal) and the close button do the same. */}
            <div className="dialog__dim" onClick={close} />
            <div
              ref={panel}
              className="phone-menu__panel"
              role="dialog"
              aria-modal="true"
              aria-label={category?.name ?? navigation.title}
              tabIndex={-1}
            >
              <div className="phone-menu__head">
                {category ? (
                  <button type="button" aria-label={`Back, ${category.name}`} onClick={() => show(null)}>
                    <Icon name="arrowLeft" size="m" />
                    {category.name}
                  </button>
                ) : (
                  <h2>{navigation.title}</h2>
                )}
                <RoundButton icon="close" label={navigation.close} onClick={close} />
              </div>
              <div ref={body} className="phone-menu__body">
                {category ? (
                  <Links category={category} onFollow={close} />
                ) : (
                  <>
                    <Tabs group={group} groups={Object.keys(navigation.groups) as Group[]} onChoose={setGroup} />
                    <div role="tabpanel" id="phone-menu-shop" aria-label={group}>
                      <ul role="list" className="phone-menu__categories">
                        {navigation.groups[group].map((entry) => (
                          <li key={entry.name}>
                            <button type="button" onClick={() => show(entry)}>
                              <img src={entry.image} alt="" />
                              {entry.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <ul role="list" className="phone-menu__links">
                      {navigation.links.map((link) => (
                        <li key={link.id}>
                          <SoftLink soft={isSoft(link)} href={link.href} onClick={close}>
                            <span>{link.name}</span>
                            <Icon name="chevronRight" size="m" />
                          </SoftLink>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </nav>
  );
}

function Tabs({ group, groups, onChoose }: { group: Group; groups: Group[]; onChoose: (group: Group) => void }) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const at = (groups.indexOf(group) + step + groups.length) % groups.length;
    onChoose(groups[at]!);
    e.currentTarget.querySelectorAll('button')[at]?.focus();
  }
  return (
    <div role="tablist" className="phone-menu__tabs" onKeyDown={onKeyDown}>
      {groups.map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          aria-selected={name === group}
          aria-controls="phone-menu-shop"
          tabIndex={name === group ? 0 : -1}
          onClick={() => onChoose(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function Links({ category, onFollow }: { category: PhoneCategory; onFollow: () => void }) {
  return (
    <>
      <img src={category.image} alt="" className="phone-menu__band" />
      {category.sections.map((section) => (
        <section key={section.title}>
          <h3>{section.title}</h3>
          <ul role="list" className="phone-menu__links">
            {section.items.map((item) => (
              <li key={item.name + item.href}>
                <SoftLink soft={isSoft(item)} href={item.href} onClick={onFollow}>
                  {item.icon && <Icon name={item.icon} size="m" />}
                  <span>{item.name}</span>
                  {item.isNew && <small>New</small>}
                </SoftLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
