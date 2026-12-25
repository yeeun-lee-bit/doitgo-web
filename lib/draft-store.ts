import { deleteSetting, getSetting, setSetting } from '@/lib/db'

/**
 * 작성 중인 내용을 IndexedDB에 저장합니다. 새로고침이나 탭 종료 직전에는 IndexedDB 쓰기가 끝까지
 * 실행된다는 보장이 없으므로, 그때만 localStorage에 함께 적어 두고 다음에 열 때 먼저 확인합니다.
 */
const STASH_PREFIX = 'paperly.draft.'

function readStash(key: string): { value: unknown } | null {
  try {
    const raw = localStorage.getItem(STASH_PREFIX + key)
    return raw ? (JSON.parse(raw) as { value: unknown }) : null
  } catch {
    return null
  }
}

function dropStash(key: string): void {
  try {
    localStorage.removeItem(STASH_PREFIX + key)
  } catch {
    // 저장소를 쓸 수 없으면 지울 내용도 없습니다.
  }
}

export async function loadDraftValue<T>(key: string): Promise<T | null> {
  const stash = readStash(key)
  if (!stash) return getSetting<T | null>(key, null)
  await setSetting(key, stash.value).then(
    () => dropStash(key),
    () => {},
  )
  return stash.value as T
}

export async function saveDraftValue(key: string, value: unknown, leaving = false): Promise<void> {
  if (leaving) {
    try {
      localStorage.setItem(STASH_PREFIX + key, JSON.stringify({ value }))
    } catch {
      // 이미지가 많아 용량을 넘으면 IndexedDB 저장에만 의존합니다.
    }
  }
  await setSetting(key, value)
  dropStash(key)
}

export async function deleteDraftValue(key: string): Promise<void> {
  dropStash(key)
  await deleteSetting(key)
}

/** 문서나 전체 데이터를 지울 때 임시로 적어 둔 내용도 함께 지웁니다. */
export function clearDraftStash(match: (key: string) => boolean = () => true): void {
  try {
    for (const name of Object.keys(localStorage)) {
      if (name.startsWith(STASH_PREFIX) && match(name.slice(STASH_PREFIX.length))) localStorage.removeItem(name)
    }
  } catch {
    // 저장소를 쓸 수 없으면 지울 내용도 없습니다.
  }
}
