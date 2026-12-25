import { Suspense } from 'react'
import type { Metadata } from 'next'
import { EditorView } from '@/components/editor/editor-view'

export const metadata: Metadata = {
  title: 'PDF 편집',
  description:
    'PDF 페이지 순서를 바꾸고, 텍스트와 서명을 문서 위에 배치합니다. 모든 편집은 브라우저 안에서 실행됩니다.',
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
          편집기를 준비하는 중
        </div>
      }
    >
      <EditorView />
    </Suspense>
  )
}
