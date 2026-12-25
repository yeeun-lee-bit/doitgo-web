'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  FileSearch,
  FileText,
  LoaderCircle,
} from 'lucide-react'
import { EmptyState } from '@/components/paperly/empty-state'
import { FileDrop } from '@/components/paperly/file-drop'
import { PageHeader } from '@/components/paperly/page-header'
import { StatusMark } from '@/components/paperly/status-mark'
import { useToast } from '@/components/paperly/toast'
import { ACTIVITY_LABEL, DOCUMENT_KIND_LABEL, type StoredDocument } from '@/lib/types'
import { useActivity, useDocuments } from '@/lib/data'
import { saveOutputDocument } from '@/lib/documents'
import { formatBytes, formatRelative } from '@/lib/format'
import { inspectFile, type InspectionResult } from '@/lib/inspect'
import { toolNav } from '@/lib/nav'
import { describePdfError, getPdfPageInfo } from '@/lib/pdf/pdfjs'
import { tr } from '@/lib/i18n'

type IntakeState =
  | { type: 'pdf'; doc: StoredDocument }
  | { type: 'inspect'; result: InspectionResult }

const PDF_ACTIONS = [
  {
    key: 'edit',
    label: tr("PDF 편집"),
    description: tr("텍스트·서명 배치, 페이지 정리"),
    buildHref: (id: string) => `/editor?doc=${id}`,
  },
  {
    key: 'organize',
    label: tr("페이지 정리"),
    description: tr("병합·분할·추출·회전"),
    buildHref: (id: string) => `/app/organize?doc=${id}`,
  },
  {
    key: 'convert',
    label: tr("파일 변환"),
    description: tr("이미지·텍스트로 변환"),
    buildHref: (id: string) => `/app/convert?doc=${id}`,
  },
  {
    key: 'sign',
    label: tr("서명"),
    description: tr("저장한 서명을 문서에 배치"),
    buildHref: (id: string) => `/editor?doc=${id}&tool=signature`,
  },
  {
    key: 'validate',
    label: tr("제출 전 검증"),
    description: tr("누락·개인정보·서명 점검"),
    buildHref: (id: string) => `/app/validate?doc=${id}`,
  },
]

export function HomeView() {
  const { toast } = useToast()
  const { data: documents = [] } = useDocuments()
  const { data: activity = [] } = useActivity(5)
  const [busy, setBusy] = useState(false)
  const [intake, setIntake] = useState<IntakeState | null>(null)

  const recentDocuments = (documents ?? []).slice(0, 4)

  const handleIntake = async (file: File) => {
    setBusy(true)
    try {
      const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
      const isHwp = /\.(hwp|hwpx)$/i.test(file.name)
      if (isPdf) {
        if (file.size > 50 * 1024 * 1024) {
          throw new Error(tr("50MB 이하의 PDF를 선택해 주세요."))
        }
        const buffer = await file.arrayBuffer()
        const info = await getPdfPageInfo(new Uint8Array(buffer.slice(0)))
        const blob =
          file.type === 'application/pdf' ? file : new Blob([buffer], { type: 'application/pdf' })
        const saved = await saveOutputDocument({
          name: file.name,
          blob,
          kind: 'pdf',
          pageCount: info.pageCount,
          download: false,
          activity: {
            type: 'open',
            title: file.name,
            detail: tr("PDF {0}페이지", [info.pageCount]),
          },
        })
        setIntake({ type: 'pdf', doc: saved })
      } else if (isHwp) {
        if (file.size > 100 * 1024 * 1024) {
          throw new Error(tr("100MB 이하의 HWP·HWPX 파일을 검사할 수 있습니다."))
        }
        const result = await inspectFile(file)
        setIntake({ type: 'inspect', result })
      } else {
        toast({
          title: tr("지원하지 않는 형식입니다"),
          description:
            tr("PDF, HWP, HWPX 파일을 열 수 있습니다. 이미지 → PDF 변환은 파일 변환 화면에서 이용하세요."),
          tone: 'error',
        })
      }
    } catch (error) {
      console.error('[PAPERLY] home intake failed', error)
      toast({
        title: tr("파일을 열지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      
      <PageHeader
        eyebrow="Workspace"
        title={tr("오늘의 문서 작업")}
        description={tr("문서를 열면 할 수 있는 작업을 먼저 보여 드립니다. 파일은 서버로 업로드되지 않고 이 브라우저 안에서만 처리됩니다.")}
        actions={
          <Link
            href="/app/documents"
            className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("내 문서")}<ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        }
      />

      <section aria-label={tr("문서 열기")} className="mt-8">
        
        {!intake ? (
          <FileDrop
            disabled={busy}
            accept=".pdf,.hwp,.hwpx"
            onFiles={(files) => {
              const file = files[0]
              if (file) void handleIntake(file)
            }}
            title={busy ? tr("문서를 확인하는 중…") : tr("문서를 끌어다 놓거나 눌러서 여세요")}
            hint={tr("PDF · HWP · HWPX · 최대 50MB (HWP/HWPX 100MB) · PDF는 내 문서에 자동 저장됩니다")}
          />
        ) : null}

        {intake?.type === 'pdf' ? (
          <div className="rounded-[4px] border border-foreground p-4 sm:p-5">
            
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              
              <div className="flex min-w-0 items-center gap-3">
                
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
                  
                  <FileText aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0">
                  
                  <span className="block truncate text-[15px] font-semibold">{intake.doc.name}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">{tr("PDF · {0}페이지 · {1} · 내 문서에 저장됨", [intake.doc.pageCount ?? '?', formatBytes(intake.doc.size)])}</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIntake(null)}
                className="w-fit shrink-0 rounded-[2px] text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {tr("다른 파일 열기")}</button>
            </div>

            <p className="eyebrow mt-6">{tr("이 문서로 할 수 있는 작업")}</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              
              {PDF_ACTIONS.map((action) => {
                const Icon = toolNav.find((tool) => tool.href === `/app/${action.key}`)?.icon ?? FileText
                return (
                  <li key={action.key}>
                    
                    <Link
                      href={action.buildHref(intake.doc.id)}
                      className="group flex h-full items-start gap-3 rounded-[3px] border border-border bg-background p-3 transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      <span className="min-w-0 flex-1">
                        
                        <span className="block text-[13.5px] font-semibold">{tr(action.label)}</span>
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted-foreground">
                          
                          {tr(action.description)}
                        </span>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}

        {intake?.type === 'inspect' ? (
          <div className="rounded-[4px] border border-foreground p-4 sm:p-5">
            
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              
              <div className="flex min-w-0 items-center gap-3">
                
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
                  
                  <FileSearch aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0">
                  
                  <span className="block truncate text-[15px] font-semibold">
                    
                    {intake.result.fileName}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
                    
                    <StatusMark status={intake.result.verdict} showLabel />
                    <span>· {intake.result.detectedLabel}</span>
                  </span>
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                
                <Link
                  href="/app/hwp"
                  className="inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-foreground px-3 text-xs font-semibold text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {tr("호환성 검사에서 자세히 보기")}<ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setIntake(null)}
                  className="rounded-[2px] text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {tr("다른 파일")}</button>
              </div>
            </div>

            <ul className="mt-5 divide-y divide-border border-y border-border">
              
              {intake.result.checks.slice(0, 4).map((check) => (
                <li key={check.id} className="flex items-start gap-3 py-3">
                  
                  <StatusMark status={check.status} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    
                    <p className="text-[13px] font-medium">{check.label}</p>
                    <p className="mt-0.5 text-pretty text-[12px] leading-relaxed text-muted-foreground">
                      
                      {check.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              {tr("검사 결과는 저장되지 않습니다. 전체 검사 항목과 리포트 저장은 HWP 호환성 검사 화면에서 이용할 수 있습니다.")}</p>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="home-tools" className="mt-12">
        
        <div className="flex items-end justify-between gap-4">
          
          <div>
            
            <p className="eyebrow">Tools</p>
            <h2
              id="home-tools"
              className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]"
            >
              {tr("문서 작업 도구")}</h2>
          </div>
          <Link
            href="/#scope"
            className="hidden rounded-[2px] text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground sm:block"
          >
            {tr("지원 범위 보기")}</Link>
        </div>
        <ul className="mt-4 grid border-l border-t border-border sm:grid-cols-2 xl:grid-cols-4">
          
          {toolNav.map((tool) => {
            const Icon = tool.icon
            return (
              <li key={tool.href} className="border-b border-r border-border">
                
                <Link
                  href={tool.href}
                  className="group flex h-full flex-col gap-3 p-4 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  
                  <span className="flex items-center justify-between">
                    
                    <span className="flex size-8 items-center justify-center rounded-[2px] border border-border bg-background">
                      
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                    />
                  </span>
                  <span>
                    
                    <span className="block text-[14px] font-semibold">{tr(tool.label)}</span>
                    <span className="mt-1 block text-pretty text-[12px] leading-relaxed text-muted-foreground">
                      
                      {tr(tool.description)}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-label={tr("최근 문서와 작업")} className="mt-12 grid gap-10 lg:grid-cols-12">
        
        <div className="lg:col-span-7">
          
          <div className="flex items-end justify-between gap-4">
            
            <div>
              
              <p className="eyebrow">Recent</p>
              <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">
                {tr("최근 문서")}</h2>
            </div>
            <Link
              href="/app/documents"
              className="rounded-[2px] text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {tr("모두 보기")}</Link>
          </div>

          {recentDocuments.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={FileText}
              title={tr("아직 저장한 문서가 없습니다")}
              description={tr("위에서 PDF를 열거나, 문서 서식·입사지원서 도구로 첫 문서를 만들어 보세요.")}
            />
          ) : (
            <ul className="mt-4 divide-y divide-border border-y border-border">
              
              {recentDocuments.map((document) => {
                const isApplication = document.kind === 'application'
                return (
                  <li key={document.id}>
                    
                    <Link
                      href={
                        isApplication
                          ? `/app/validate?doc=${document.id}`
                          : `/editor?doc=${document.id}`
                      }
                      className="group flex items-center gap-3 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
                        
                        <FileText aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        
                        <span className="block truncate text-[13.5px] font-medium">
                          
                          {document.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                          
                          {DOCUMENT_KIND_LABEL[document.kind]}
                          {document.pageCount ? tr(" · {0}페이지", [document.pageCount]) : ''} ·{' '}
                          {formatRelative(document.updatedAt)}
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-[11px] text-muted-foreground group-hover:text-foreground sm:inline">
                        
                        {isApplication ? tr("검증") : tr("편집")}
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5">
          
          <p className="eyebrow">Activity</p>
          <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">{tr("최근 작업")}</h2>
          {activity.length === 0 ? (
            <p className="mt-4 rounded-[3px] border border-dashed border-border px-3 py-4 text-[12px] leading-relaxed text-muted-foreground">
              {tr("아직 작업 기록이 없습니다. 문서를 편집하거나 변환하면 여기에 기록됩니다. 기록은 설정에서 끌 수 있습니다.")}</p>
          ) : (
            <ol className="mt-4 border-t border-border">
              
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 border-b border-border py-3">
                  
                  <span className="mt-0.5 w-16 shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    
                    {ACTIVITY_LABEL[entry.type]}
                  </span>
                  <span className="min-w-0 flex-1">
                    
                    <span className="block truncate text-[13px] font-medium">{entry.title}</span>
                    {entry.detail ? (
                      <span className="mt-0.5 block text-pretty text-[11.5px] leading-relaxed text-muted-foreground">
                        
                        {entry.detail}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 shrink-0 font-mono text-[10px] text-muted-foreground">
                    
                    {formatRelative(entry.at)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      {busy ? (
        <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />{tr("파일을 확인하고 있습니다")}</p>
      ) : null}
    </div>
  )
}
