/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  // 없는 주소에서도 언어 표시와 머리글이 있는 화면을 씁니다(app/global-not-found.tsx).
  experimental: { globalNotFound: true },
  turbopack: {
    resolveAlias: Object.fromEntries(['fs', 'path', 'crypto'].map((name) => [name, { browser: './lib/shims/empty.ts' }])),
  },
}

export default nextConfig
