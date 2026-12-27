import { Icon, type IconName } from '@/components/icons/icon';

type MenuRowProps = { id: string; icon: IconName; label: string; onClick: () => void };

export function MenuRow({ id, icon, label, onClick }: MenuRowProps) {
  return (
    <button className="menu-row" type="button" id={id} onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
      <Icon name="chevronRight" />
    </button>
  );
}

export const goTo = (href: string) => {
  window.location.href = href;
};
