import type { MetadataRoute } from 'next';

/** What a phone needs to put the shop on its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Brand',
    short_name: 'Brand',
    description: 'Shoes, clothes and accessories, delivered in Addis Ababa.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0672bb',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
