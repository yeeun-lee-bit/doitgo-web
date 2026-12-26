// 검색엔진이 JavaScript 없이 읽는 HTML을 검사합니다. 먼저 pnpm build.
//   node tests/seo.mjs                     빌드 결과(out/)의 내용·canonical·hreflang·구조화 데이터·링크
//   node tests/seo.mjs http <주소>          배포된 사이트의 상태 코드와 크롤러 이름별 응답
//   크롤러 이름만 흉내 낸 요청입니다. 실제 크롤러의 방문은 Search Console, Bing 웹마스터 도구에서만 확인할 수 있습니다.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://doitgo.pages.dev').replace(/\/$/, '')
let passed = 0
const failures = []
const check = (name, bad) => {
  const list = [bad].flat().filter(Boolean)
  if (list.length) failures.push(name)
  else passed++
  console.log(`${list.length ? '실패' : '통과'}  ${name}${list.length ? `\n      ${list.slice(0, 8).join('\n      ')}${list.length > 8 ? `\n      외 ${list.length - 8}건` : ''}` : ''}`)
}
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
const finish = () => {
  console.log(`${passed}/${passed + failures.length} 통과`)
  process.exit(failures.length ? 1 : 0)
}

if (process.argv[2] === 'http') await http(process.argv[3].replace(/\/$/, ''))
else local()
finish()

function local() {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
  const decode = (text) => text.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  const attr = (html, pattern) => { const m = html.match(pattern); return m ? decode(m[1]) : null }
  const all = walk('out').filter((f) => f.endsWith('index.html')).map((file) => {
    const html = readFileSync(file, 'utf8')
    const body = html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<template[\s\S]*?<\/template>/g, '')
    const main = body.match(/<main[\s\S]*<\/main>/)?.[0] ?? ''
    return {
      path: `/${file.slice(4, -10)}`.replace(/\\/g, '/'), html, body,
      text: decode(main.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(),
      title: attr(html, /<title>([^<]*)<\/title>/), description: attr(html, /<meta name="description" content="([^"]*)"/),
      canonical: attr(html, /<link rel="canonical" href="([^"]*)"/), robots: attr(html, /<meta name="robots" content="([^"]*)"/), lang: attr(html, /<html lang="([^"]*)"/),
      languages: Object.fromEntries([...html.matchAll(/<link rel="alternate" hrefLang="([^"]*)" href="([^"]*)"/gi)].map((m) => [m[1], m[2]])),
      h1: [...body.matchAll(/<h1[\s\S]*?<\/h1>/g)].map((m) => decode(m[0].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()),
      data: [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]),
      links: [...body.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => decode(m[1])),
    }
  }).filter((p) => !/^\/(404|_not-found)/.test(p.path))
  const isApp = (path) => /^\/(app|editor)\//.test(path)
  const pages = all.filter((p) => !isApp(p.path))
  const apps = all.filter((p) => isApp(p.path))
  const urls = new Map(pages.map((p) => [SITE + p.path, p]))
  const sitemap = readFileSync('out/sitemap.xml', 'utf8')
  const each = (list, test) => list.map((p) => { const bad = test(p); return bad ? `${p.path} ${bad}` : null })
  const duplicates = (key) => { const seen = new Map(); for (const p of pages) seen.set(p[key], [...(seen.get(p[key]) ?? []), p.path]); return [...seen].filter(([, v]) => v.length > 1).map(([k, v]) => `${v.join(', ')} "${k}"`) }

  console.log(`소개 페이지 ${pages.length}개, 작업 화면 ${apps.length}개`)
  check('JavaScript 없이 본문을 읽을 수 있음 (200자 이상, h1 하나)', each(pages, (p) => (p.text.length < 200 ? `본문 ${p.text.length}자` : p.h1.length !== 1 ? `h1 ${p.h1.length}개` : null)))
  check('제목과 설명이 있고 페이지마다 다름', [...each(pages, (p) => (!p.title ? '제목 없음' : !p.description ? '설명 없음' : null)), ...duplicates('title'), ...duplicates('description')])
  check('canonical이 자기 주소와 같음', each(pages, (p) => (p.canonical !== SITE + p.path ? `${p.canonical}` : null)))
  check('hreflang(ko·en·x-default)이 서로를 가리키고 언어가 맞음', each(pages, (p) => {
    if (!p.languages.ko || !p.languages.en || !p.languages['x-default']) return '누락'
    if (p.languages[p.lang] !== p.canonical) return `자기 언어 주소가 다름 ${p.lang}`
    return ['ko', 'en'].map((l) => urls.get(p.languages[l])).some((o) => !o || o.languages.ko !== p.languages.ko || o.languages.en !== p.languages.en) ? '상대 페이지가 없거나 되돌아오지 않음' : null
  }))
  check('sitemap과 실제 소개 페이지가 같음', [...locs(sitemap).filter((u) => !urls.has(u)).map((u) => `페이지 없음 ${u}`), ...[...urls.keys()].filter((u) => !locs(sitemap).includes(u)).map((u) => `sitemap에 없음 ${u}`)])
  check('작업 화면은 noindex, 소개 페이지는 색인 허용', [...each(apps, (p) => (/noindex/.test(p.robots ?? '') ? null : 'noindex 없음')), ...each(pages, (p) => (/noindex/.test(p.robots ?? '') ? 'noindex' : null))])
  check('robots.txt가 크롤러를 막지 않고 sitemap을 알림', [/^Disallow: *\S/m.test(readFileSync('out/robots.txt', 'utf8')) && 'Disallow 있음', !readFileSync('out/robots.txt', 'utf8').includes(`${SITE}/sitemap.xml`) && 'sitemap 없음'])

  const required = { Organization: ['name', 'url', 'logo'], WebSite: ['name', 'url'], WebApplication: ['name', 'offers', 'applicationCategory', 'operatingSystem'], BreadcrumbList: ['itemListElement'], FAQPage: ['mainEntity'], TechArticle: ['headline', 'datePublished', 'dateModified', 'author', 'image'], HowTo: ['name', 'step'] }
  check('구조화 데이터 문법과 필수 항목, 화면에 없는 별점·후기 없음', each(pages, (p) => {
    if (/^\/(en\/)?(beta|privacy|terms)\/$/.test(p.path)) return null
    if (!p.data.length) return '없음'
    for (const raw of p.data) {
      if (/aggregateRating|"review"|ratingValue/.test(raw)) return '별점 또는 후기'
      const parsed = JSON.parse(raw)
      const ids = new Set(parsed['@graph'].map((n) => n['@id']).filter(Boolean))
      for (const node of parsed['@graph']) {
        const missing = (required[node['@type']] ?? []).filter((k) => node[k] == null)
        if (missing.length) return `${node['@type']} ${missing}`
        for (const k of ['publisher', 'author', 'isPartOf', 'about']) if (node[k]?.['@id'] && !ids.has(node[k]['@id'])) return `${node['@type']}.${k} 연결 끊김`
        if (node['@type'] === 'FAQPage') for (const q of node.mainEntity) for (const t of [q.name, q.acceptedAnswer.text]) if (!p.text.includes(t.replace(/\s+/g, ' '))) return `화면에 없는 질문·답: ${t.slice(0, 40)}`
        if (node['@type'] === 'BreadcrumbList') for (const item of node.itemListElement) if (!urls.has(item.item)) return `이동 경로 주소 없음 ${item.item}`
        if (node.image && typeof node.image === 'string' && !existsSync(`out${node.image.replace(SITE, '')}`)) return `그림 없음 ${node.image}`
        if (node.screenshot && !existsSync(`out${node.screenshot.replace(SITE, '')}`)) return `그림 없음 ${node.screenshot}`
      }
    }
    return null
  }))
  const exists = (href) => { const f = `out${decodeURIComponent(href.split(/[?#]/)[0])}`; return existsSync(f) && (statSync(f).isFile() || existsSync(join(f, 'index.html'))) }
  check('내부 링크가 모두 있는 주소', each(pages, (p) => p.links.filter((h) => h.startsWith('/') && !exists(h))[0]))
  const linked = new Set(pages.flatMap((p) => p.links.filter((h) => h.startsWith('/')).map((h) => ({ from: p.path, to: h.split(/[?#]/)[0].replace(/\/?$/, '/') })).filter((l) => l.from !== l.to).map((l) => l.to)))
  check('다른 페이지에서 링크되지 않은 소개 페이지 없음', pages.filter((p) => !linked.has(p.path)).map((p) => p.path))
  const llms = readFileSync('out/llms.txt', 'utf8')
  check('llms.txt의 주소가 모두 실제 페이지', [...llms.matchAll(/\((https:\/\/doitgo[^)]+)\)/g)].map((m) => m[1]).filter((u) => !urls.has(u)))
  // 같은 틀에 낱말만 바꾼 페이지가 생기지 않도록, 페이지끼리 같은 문장의 비율을 봅니다.
  const sentences = (p) => new Set(p.text.split(/(?<=[.?!요다]) /).map((s) => s.trim()).filter((s) => s.length > 15))
  for (const lang of ['ko', 'en']) {
    const list = pages.filter((p) => p.lang === lang && /\/(features|guide|for)\/[^/]+\/$/.test(p.path)).map((p) => [p, sentences(p)])
    const near = []
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const [a, b] = [list[i][1], list[j][1]]; const same = [...a].filter((s) => b.has(s)).length / Math.min(a.size, b.size); if (same > 0.4) near.push(`${list[i][0].path} · ${list[j][0].path} ${Math.round(same * 100)}%`) }
    check(`내용이 40% 넘게 겹치는 페이지 없음 (${lang})`, near)
  }
}

async function http(base) {
  const agents = {
    'OAI-SearchBot': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot',
    'ChatGPT-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    Googlebot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/131.0.0.0 Safari/537.36',
    Bingbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/131.0.0.0 Safari/537.36',
    PerplexityBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
    Yeti: 'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
  }
  const get = async (path, headers = {}) => { const r = await fetch(base + path, { headers, redirect: 'manual' }); return { status: r.status, headers: r.headers, text: await r.text() } }
  const sitemap = await get('/sitemap.xml')
  const paths = locs(sitemap.text).map((u) => u.replace(SITE, ''))
  const bad = []
  for (const path of paths) { const r = await get(path); if (r.status !== 200) bad.push(`${path} ${r.status}`) }
  check(`sitemap의 ${paths.length}개 주소가 모두 200`, paths.length ? bad : 'sitemap이 비어 있음')
  const samples = ['/', '/en/', '/features/edit-pdf/', '/faq/', '/robots.txt', '/sitemap.xml', ...paths.filter((p) => /\/(guide|for|how-it-works)\/./.test(p)).slice(0, 3)]
  for (const [name, agent] of Object.entries(agents)) {
    const wrong = []
    for (const path of samples) { const r = await get(path, { 'User-Agent': agent }); if (r.status !== 200 || /cf-mitigated|Just a moment/i.test(r.text.slice(0, 4000)) || r.headers.get('cf-mitigated')) wrong.push(`${path} ${r.status} ${r.headers.get('cf-mitigated') ?? ''}`) }
    check(`${name} 이름으로 요청해도 차단·확인 화면 없음 (${samples.length}개)`, wrong)
  }
  for (const [path, type] of [['/robots.txt', 'text/plain'], ['/sitemap.xml', 'xml'], ['/llms.txt', 'text/plain'], ['/', 'text/html']]) { const r = await get(path); check(`${path} 200, ${type}`, (r.status !== 200 || !r.headers.get('content-type')?.includes(type)) && `${r.status} ${r.headers.get('content-type')}`) }
  const missing = await get('/no-such-page-for-test/')
  check('없는 주소는 404', missing.status !== 404 && String(missing.status))
  const slash = await get('/faq')
  check('끝 빗금이 없는 주소는 정식 주소로 이동', !([301, 307, 308].includes(slash.status) && slash.headers.get('location')?.endsWith('/faq/')) && `${slash.status} ${slash.headers.get('location')}`)
  const injected = []
  for (const path of ['/', '/editor/', '/app/']) { const r = await get(path, { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36' }); if (r.text.includes('static.cloudflareinsights.com')) injected.push(`${path}${/connect-src[^;]*cloudflareinsights/.test(r.headers.get('content-security-policy') ?? '') ? '' : ' (보안 정책이 막아 집계되지 않음)'}`) }
  console.log(`Cloudflare 통계 코드: ${injected.length ? injected.join(', ') : '없음'}`)
  const home = await get('/')
  const tag = home.headers.get('x-robots-tag') ?? '없음'
  console.log(`X-Robots-Tag: ${tag}`)
  if (base === SITE) check('운영 주소에 색인을 막는 헤더 없음', /noindex/.test(tag) && tag)
  else check('미리보기 주소는 색인되지 않음', !/noindex/.test(tag) && tag)
}
