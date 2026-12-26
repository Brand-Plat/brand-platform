import site from '@/content/site.json';

export function loginUrl(register = false) {
  const target = encodeURIComponent(window.location.pathname + window.location.search);
  return `${site.accountMenu.loginUrl}?target=${target}${register ? '&view=register' : ''}`;
}
