/** 받은 것이 안내 화면(HTML)이 아니라 파일인지 봅니다. 앱에서는 없는 파일에 첫 화면을 돌려주기도 합니다. */
const isFile = (response: Response) => response.ok && !(response.headers.get('content-type') ?? '').includes('text/html')

/**
 * 압축해 둔 큰 파일(.gz)을 받습니다.
 * Android 앱을 묶을 때 빌드 도구가 .gz를 풀어 이름에서 .gz를 떼므로, 없으면 뗀 이름으로 다시 찾습니다.
 */
export async function fetchPacked(url: string): Promise<Uint8Array> {
  let response = await fetch(url)
  if (!isFile(response)) response = await fetch(url.replace(/\.gz$/, ''))
  if (!isFile(response)) throw new Error(`${url} ${response.status}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  // 서버가 압축을 이미 풀어서 준 경우도 처리합니다.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  return (await import('fflate')).gunzipSync(bytes)
}

/** 압축본이 그대로 있는지 확인합니다. */
export async function hasPacked(url: string): Promise<boolean> {
  return isFile(await fetch(url, { method: 'HEAD' }).catch(() => new Response(null, { status: 404 })))
}
