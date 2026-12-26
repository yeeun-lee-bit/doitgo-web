import type { QpdfInstance } from '@neslinesli93/qpdf-wasm'

/** qpdf(Apache-2.0) WASM. 구조 검사, 손상된 목차 복구, 비밀번호 해제에 씁니다. */
type Factory = (options: { locateFile: () => string; noInitialRun: boolean }) => Promise<
  QpdfInstance & { FS: { writeFile(path: string, data: Uint8Array): void } }
>

/** 종료 코드: 0 정상, 2 오류, 3 경고 */
export type QpdfResult = { code: number; output: Uint8Array | null }

async function run(input: Uint8Array, args: string[], wantsOutput = true): Promise<QpdfResult> {
  const { default: create } = (await import('@neslinesli93/qpdf-wasm')) as unknown as { default: Factory }
  const qpdf = await create({ locateFile: () => '/engines/qpdf.wasm', noInitialRun: true })
  qpdf.FS.writeFile('/in.pdf', input)
  let code: number
  try {
    code = qpdf.callMain([...args, '/in.pdf', ...(wantsOutput ? ['/out'] : [])])
  } catch (error) {
    code = typeof (error as { status?: number }).status === 'number' ? (error as { status: number }).status : 2
  }
  let output: Uint8Array | null = null
  if (wantsOutput && (code === 0 || code === 3)) {
    try {
      output = new Uint8Array(qpdf.FS.readFile('/out'))
    } catch {
      output = null
    }
  }
  return { code, output }
}

/** 파일 구조가 표준에 맞는지 검사합니다. */
export const checkStructure = (bytes: Uint8Array) => run(bytes, ['--check'], false)

/** 깨진 상호 참조표를 다시 만들어 새 파일로 돌려줍니다. */
export const rebuildPdf = (bytes: Uint8Array) => run(bytes, ['--object-streams=generate'])

export type Permission = { role: 'user' | 'owner' | 'none' }

/** 입력한 비밀번호가 열기용인지, 편집 권한까지 있는지 확인합니다. 확인할 수 없으면 권한이 없는 것으로 봅니다. */
export async function checkPassword(bytes: Uint8Array, password: string): Promise<Permission> {
  const { code, output } = await run(bytes, [`--password=${password}`, '--json', '--json-key=encrypt'])
  if (code === 2 || !output) return { role: 'none' }
  try {
    const { encrypt } = JSON.parse(new TextDecoder().decode(output)) as {
      encrypt: { ownerpasswordmatched?: boolean; capabilities?: Record<string, boolean> }
    }
    const allowed = encrypt.capabilities && Object.values(encrypt.capabilities).every((value) => value === true)
    return { role: encrypt.ownerpasswordmatched === true || allowed ? 'owner' : 'user' }
  } catch {
    return { role: 'user' }
  }
}

export const decryptPdf = (bytes: Uint8Array, password: string) => run(bytes, ['--decrypt', `--password=${password}`])

export const encryptPdf = (bytes: Uint8Array, password: string) => run(bytes, ['--encrypt', password, password, '256', '--'])
