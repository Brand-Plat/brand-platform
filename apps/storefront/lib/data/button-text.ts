const SHORT: Record<string, string> = {
  'Explore all Stories': 'Explore',
  'Discover all Brands': 'Discover',
  'Discover more': 'Discover',
  'Discover now': 'Discover',
};

export const buttonText = (text: string) => SHORT[text.trim()] ?? text.trim();
