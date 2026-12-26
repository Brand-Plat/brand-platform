import type { IconName } from '@/components/icons/icon';
import type { Shop } from '@/lib/utils/shop';

type MenuLink = { name: string; href: string; icon?: IconName | '' | null };

/** A category in the wide menu: its columns of links and its pictures. */
export type Category = {
  name: string;
  href: string;
  columns: { title: string; links: MenuLink[] }[];
  promos: { name: string; href: string; src: string }[];
};
export type Categories = Record<`${Shop}-home` | 'general', Category[]>;

export type Group = 'Women' | 'Men' | 'Kids';
/** A category in the phone's menu, with its sections one level down. */
export type PhoneCategory = {
  name: string;
  image: string;
  sale?: boolean;
  sections: { title: string; items: (MenuLink & { isNew?: boolean })[] }[];
};
export type MobileMenu = {
  title: string;
  close: string;
  groups: Record<Group, PhoneCategory[]>;
  links: { name: string; href: string; id: string }[];
};
