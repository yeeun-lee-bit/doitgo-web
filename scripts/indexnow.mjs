// 새로 올리거나 고친 주소를 IndexNow(Bing, 네이버 등)에 알립니다. 운영 배포가 끝난 뒤 직접 실행하세요.
// 실행: node scripts/indexnow.mjs [주소...]   주소를 적지 않으면 운영 sitemap의 전체 주소를 보냅니다.  --dry 를 붙이면 보내지 않고 목록만 봅니다.
const KEY = '644247d10f76b1425a41c84964730aa1' // public/644247d10f76b1425a41c84964730aa1.txt 와 같아야 합니다. 비밀값이 아니라 사이트 소유를 확인하는 공개 값입니다.
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://doitgo.pages.dev').replace(/\/$/, '')
const args = process.argv.slice(2)
const dry = args.includes('--dry')
let urls = args.filter((arg) => arg !== '--dry')
if (!urls.length) urls = [...(await (await fetch(`${SITE}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
console.log(urls.join('\n'))
if (!dry) {
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls }),
  })
  console.log(`${urls.length}개 전송, 응답 ${response.status} (200·202면 접수, 색인을 보장하지는 않습니다)`)
  if (!response.ok) process.exit(1)
}
