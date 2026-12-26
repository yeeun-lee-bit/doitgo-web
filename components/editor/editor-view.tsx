'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Wordmark } from '@/components/doitgo/wordmark'
import { FileDrop } from '@/components/doitgo/file-drop'
import { useToast } from '@/components/doitgo/toast'
import {
  EditorWorkspace,
  ErrorShell,
  LoadingShell,
} from '@/components/editor/editor-workspace'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { useDocuments, useStoredDocument } from '@/lib/data'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { formatRelative } from '@/lib/format'
import { describePdfError } from '@/lib/pdf/pdfjs'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { TOOLS } from '@/lib/tools'
import { tr } from '@/lib/i18n'

function IntakeScreen({ tool }: { tool: string | null }) {
  const router = useRouter()
  const { toast } = useToast()
  const { data: documents } = useDocuments()
  const [busy, setBusy] = useState(false)
  const { element: passwordPrompt, prepare } = usePdfIntake()

  // 메뉴에서 고른 기능(글자 수정, 가림 등)은 파일을 연 뒤에도 이어집니다.
  const suffix = tool ? `&tool=${encodeURIComponent(tool)}` : ''
  const linked = TOOLS.find((item) => item.href === `/editor?tool=${tool}`)
  const recent = (documents ?? [])
    .filter((item) => item.mime === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf'))
    .slice(0, 3)

  const openFile = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast({ title: tr("PDF 파일만 열 수 있습니다"), tone: 'error' })
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: tr("파일이 너무 큽니다"),
        description: tr("50MB 이하의 PDF를 선택해 주세요."),
        tone: 'error',
      })
      return
    }
    setBusy(true)
    try {
      const info = await prepare(file)
      if (!info) return
      const saved = await saveOutputDocument({
        name: file.name,
        blob: await pdfBlobFromBytes(info.bytes),
        kind: 'pdf',
        pageCount: info.pageCount,
        download: false,
        activity: {
          type: 'open',
          title: file.name,
          detail: tr("PDF {0}페이지", [info.pageCount]),
        },
      })
      router.replace(`/editor?doc=${saved.id}${suffix}`)
    } catch (error) {
      console.error('[DOITGO] editor open failed', error)
      toast({
        title: tr("PDF를 열 수 없습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {passwordPrompt}
      
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-5 sm:px-8">
        <Wordmark className="text-[19px]" />
        <nav aria-label={tr("주요 메뉴")} className="flex items-center gap-5 text-[14px]">
          <Link
            href="/app"
            className="tap rounded-[3px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("작업 공간")}
          </Link>
          <Link
            href="/app/documents"
            className="tap rounded-[3px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("내 문서")}
          </Link>
          <Link
            href="/app/settings"
            className="hidden min-h-11 items-center rounded-[3px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:inline-flex"
          >
            {tr("설정 및 개인정보")}
          </Link>
        </nav>
      </header>

      <main className="page-shell grid w-full flex-1 items-center gap-12 py-12 lg:grid-cols-12 lg:gap-16 lg:py-16">
        <div className="lg:col-span-6">
          <h1 className="mt-4 text-balance text-[38px] font-extrabold leading-[1.04] tracking-[-0.045em] sm:text-[52px]">
            {linked ? tr(linked.label) : tr("PDF 편집")}
          </h1>
          <p className="mt-5 max-w-lg text-pretty text-[15px] leading-relaxed text-muted-foreground">
            {linked ? tr("{0}. PDF를 열면 이 도구가 골라진 상태로 시작합니다.", [tr(linked.description)]) : tr("PDF를 열면 페이지 순서 정리와 텍스트·서명 배치를 바로 시작할 수 있습니다. 파일은 서버로 전송되지 않습니다.")}
          </p>

          <div className="mt-8 max-w-xl">
            <FileDrop
              accept="application/pdf,.pdf"
              disabled={busy}
              onFiles={(files) => {
                const file = files[0]
                if (file) void openFile(file)
              }}
              title={busy ? tr("PDF를 확인하는 중…") : tr("PDF 파일을 선택하세요")}
              hint={tr("PDF · 최대 50MB · 끌어다 놓아도 됩니다")}
            />
          </div>

          <p className="mt-6 max-w-xl text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            <Link
              href="/app"
              className="rounded-[2px] text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {tr("문서 작업 홈")}
            </Link>
            {tr("에서 변환·병합·서명 등 다른 도구도 사용할 수 있습니다.")}
          </p>
        </div>

        <div className="lg:col-span-5 lg:col-start-8">
          <div className="border border-border bg-background p-5">
            <p className="eyebrow">{tr("최근 PDF")}</p>
            {recent.length > 0 ? (
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {recent.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/editor?doc=${item.id}${suffix}`}
                      className="flex items-center justify-between gap-3 py-3.5 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
                      <span className="shrink-0 font-mono text-[12px] text-muted-foreground">
                        {item.pageCount ? tr("{0}페이지 · ", [item.pageCount]) : ''}
                        {formatRelative(item.updatedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 border-t border-border pt-5">
                <p className="text-sm font-medium">{tr("아직 저장된 PDF가 없습니다")}</p>
                <p className="mt-1.5 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                  {tr("PDF를 열고 저장하면 여기에 표시되어 다음에 바로 이어서 편집할 수 있습니다.")}
                </p>
              </div>
            )}
            <dl className="mt-6 grid gap-2 border-t border-border pt-4 font-mono text-[12px] text-muted-foreground">
              <div className="flex items-center justify-between gap-3">
                <dt>{tr("처리 위치")}</dt>
                <dd className="text-foreground">{tr("이 브라우저")}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>{tr("지원 도구")}</dt>
                <dd className="text-foreground">{tr("본문 수정 · 텍스트 · 서명 · 양식 · 가림 · 페이지 정리")}</dd>
              </div>
            </dl>
          </div>
        </div>
      </main>
    </div>
  )
}

export function EditorView() {
  const searchParams = useSearchParams()
  const docId = searchParams.get('doc')
  const toolParam = searchParams.get('tool')
  const signatureParam = searchParams.get('sig')
  const { data: doc, isLoading } = useStoredDocument(docId)
  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null)
  const [readError, setReadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!doc) {
      setSourceBytes(null)
      return
    }
    setReadError(null)
    setSourceBytes(null)
    doc.blob
      .arrayBuffer()
      .then((buffer) => {
        if (!cancelled) setSourceBytes(new Uint8Array(buffer))
      })
      .catch(() => {
        if (!cancelled) setReadError(tr("저장된 문서를 읽지 못했습니다."))
      })
    return () => {
      cancelled = true
    }
  }, [doc])

  if (!docId) return <IntakeScreen tool={toolParam} />

  if (isLoading && !doc) return <LoadingShell message={tr("문서를 불러오는 중")} />

  if (!doc) {
    return (
      <ErrorShell
        title={tr("문서를 찾을 수 없습니다")}
        description={tr("이 브라우저에 저장된 문서 중에서 찾지 못했습니다. 내 문서에서 다시 선택하거나 다른 PDF를 열어 주세요.")}
        docId={docId}
      />
    )
  }

  if (readError) {
    return <ErrorShell title={tr("문서를 읽지 못했습니다")} description={readError} docId={docId} />
  }

  if (!sourceBytes) return <LoadingShell message={tr("문서를 불러오는 중")} />

  return (
    <EditorWorkspace
      doc={doc}
      sourceBytes={sourceBytes}
      toolParam={toolParam}
      signatureParam={signatureParam}
    />
  )
}
