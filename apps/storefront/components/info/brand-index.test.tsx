// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { click, find, mount, type } from '@/components/site/mount.testing';
import BrandIndex from './brand-index';

const brand = (name: string) => ({ name, href: `/${name}/` });
const SECTIONS = [
  { letter: 'A', brands: [brand('Ábel test'), brand('Acre test')] },
  { letter: 'B', brands: [brand('Bole test')] },
];
const names = () => [...document.querySelectorAll('.brand-index__letter li > a')].map((link) => link.textContent);
const jumps = () => [...document.querySelectorAll('.brand-index__letters a')].map((link) => link.textContent);
const search = (words: string) => type(find<HTMLInputElement>('#all-brands-search'), words);

describe('the list of brands', () => {
  let page: ReturnType<typeof mount>;
  beforeEach(() => {
    document.cookie = 'signed-in=1';
    page = mount(<BrandIndex sections={SECTIONS} />);
  });
  afterEach(() => {
    page.unmount();
    localStorage.clear();
  });

  it('finds a name without its accents and only jumps to letters that are left', () => {
    search(' abel');
    expect([names(), jumps()]).toEqual([['Ábel test'], ['A']]);
  });

  it('says so when nothing matches', () => {
    search('nothing');
    expect(names()).toEqual([]);
    expect(find('[role="status"]').textContent).toContain('no matches');
  });

  it('shows every brand again once the search is cleared', () => {
    search('nothing');
    click(find('[aria-label="Clear search"]'));
    expect(names()).toHaveLength(3);
    expect(document.querySelector('[aria-label="Clear search"]')).toBeNull();
  });

  it('follows a brand', () => {
    click(find('[aria-label="Follow Bole test"]'));
    expect(find('[aria-label="Unfollow Bole test"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('unfollows a brand', () => {
    click(find('[aria-label="Follow Bole test"]'));
    click(find('[aria-label="Unfollow Bole test"]'));
    expect(find('[aria-label="Follow Bole test"]').getAttribute('aria-pressed')).toBe('false');
  });
});
