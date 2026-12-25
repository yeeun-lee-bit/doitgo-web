/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  turbopack: {
    resolveAlias: Object.fromEntries(['fs', 'path', 'crypto'].map((name) => [name, { browser: './lib/shims/empty.ts' }])),
  },
}

export default nextConfig
