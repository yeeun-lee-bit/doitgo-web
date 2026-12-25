// 테스트용 정적 서버와 브라우저. 운영과 같은 보안 헤더(CSP)를 붙입니다.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain' }
const headerFile = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
export const CSP = headerFile.match(/Content-Security-Policy: (.+)/)[1].trim()

export function serve(roots, port = 0, handler = null) {
  const server = createServer((request, response) => {
    if (handler?.(request, response)) return
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
    for (const root of roots) {
      let file = join(root, path)
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
      if (existsSync(file) && statSync(file).isFile()) {
        response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store' })
        return response.end(readFileSync(file))
      }
    }
    response.writeHead(404).end('not found')
  })
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ port: server.address().port, close: () => server.close() })))
}
