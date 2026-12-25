export const APP_VERSION = '0.1.0'

export const MAX_FILE_SIZE = 50 * 1024 * 1024
export const MAX_MERGE_TOTAL_SIZE = 100 * 1024 * 1024
export const MAX_IMAGE_COUNT = 60

export function hasExceededLimit(file: File, limit = MAX_FILE_SIZE): boolean {
  return file.size > limit
}
