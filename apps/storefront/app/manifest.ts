import type { MetadataRoute } from 'next';

/** What a phone needs to put the shop on its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Brand',
    // biome-ignore-start lint/style/useNamingConvention: the web app manifest standard fixes these names
    short_name: 'Brand',
    description: 'Shoes, clothes and accessories, delivered in Addis Ababa.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0672bb',
    // biome-ignore-end lint/style/useNamingConvention: only the manifest names above
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
