import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DOITGO',
    short_name: 'DOITGO',
    description: '브라우저 안에서 처리하는 문서 작업 도구',
    lang: 'ko',
    start_url: '/app/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0c0c0c',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
