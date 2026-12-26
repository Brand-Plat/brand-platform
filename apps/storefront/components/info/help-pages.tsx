import type { ReactNode } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import ChevronRightIcon from '@/components/icons/chevron-right-icon';
import TitleCard from '@/components/ui/title-card';
import topics from '@/content/help.json';
import type { HelpTopic, HelpView } from '@/lib/data/info-types';
import Blocks from './blocks';
import SignInPill from './sign-in-pill';

type View<K extends HelpView['kind']> = Extract<HelpView, { kind: K }>;

const SignInPanel = () => (
  <section className="sky-panel bitten call-panel">
    <div className="sky-panel__words">
      <h2 className="display">
        <span>Got a specific</span> <span>question?</span>
      </h2>
      <p>We can help you better if we know who you are. Sign in to get help with your orders and parcels.</p>
    </div>
    <div className="bite bite--left">
      <SignInPill />
    </div>
  </section>
);

export function HelpHome() {
  return (
    <main id="main-content" className="help-home" tabIndex={-1}>
      <div className="page-title">
        <TitleCard title="How can" second="we help?" line="Pick a topic to find your answer" />
      </div>
      <ul className="help-topics" role="list">
        {topics.map((topic, i) => (
          <li key={topic.href}>
            <a className="bitten" href={topic.href}>
              <span className="help-topics__number">{String(i + 1).padStart(2, '0')}</span>
              <span className="help-topics__name">{topic.name}</span>
              <span className="bite">
                <span className="round">
                  <ArrowRightIcon className="" />
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <SignInPanel />
    </main>
  );
}

function HelpFrame({ topic, here, children }: { topic: HelpTopic | null; here: string; children: ReactNode }) {
  const crumbs = [
    { text: 'Help', href: '/faq/' },
    ...(topic && topic.name !== here ? [{ text: topic.name, href: topic.href }] : []),
  ];
  return (
    <>
      <main id="main-content" className="info-page" tabIndex={-1}>
        <nav className="info-crumbs" aria-label="Breadcrumbs">
          {crumbs.map((c) => (
            <span key={c.href}>
              <a href={c.href}>{c.text}</a>
              <ChevronRightIcon className="" />
            </span>
          ))}
          <span aria-current="page">{here}</span>
        </nav>
        <div className="info-columns">
          <nav className="info-side" aria-label="Help topics">
            <p>Topics</p>
            <ul role="list">
              {topics.map((t) => (
                <li key={t.key}>
                  <a href={t.href} aria-current={t.key === topic?.key ? 'page' : undefined}>
                    {t.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <article>{children}</article>
        </div>
      </main>
      <SignInPanel />
    </>
  );
}

export function HelpList({ view }: { view: View<'help-list'> }) {
  return (
    <HelpFrame topic={view.topic} here={view.title}>
      <h1 className="page-hero__title">{view.title}</h1>
      <ul className="help-questions" role="list">
        {view.items.map((item) => (
          <li key={item.href}>
            <a href={item.href}>
              <span>
                <span className="help-questions__title">{item.title}</span>
                {item.text && <span className="help-questions__line">{item.text}</span>}
              </span>
              <ChevronRightIcon className="" />
            </a>
          </li>
        ))}
      </ul>
    </HelpFrame>
  );
}

export function HelpArticle({ view }: { view: View<'help-article'> }) {
  return (
    <HelpFrame topic={view.topic} here={view.title}>
      <h1 className="info-title">{view.title}</h1>
      <div className="prose">
        <Blocks blocks={view.page.blocks} />
      </div>
    </HelpFrame>
  );
}
