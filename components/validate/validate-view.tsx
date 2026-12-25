'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  FileText,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { PageHeader } from '@/components/doitgo/page-header'
import { StatusMark } from '@/components/doitgo/status-mark'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { normalizeApplication } from '@/lib/apply'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { revalidateActivity, useDocuments, useStoredDocument } from '@/lib/data'
import { addActivity } from '@/lib/db'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { baseName, formatBytes, formatRelative, sanitizeFilename } from '@/lib/format'
import { describePdfError, extractPdfText, getPdfPageInfo } from '@/lib/pdf/pdfjs'
import { inspectPdfLib } from '@/lib/pdf/ops'
import { buildValidationReportPdf } from '@/lib/pdf/reports'
import {
  DOCUMENT_KIND_LABEL,
  type StoredDocument,
} from '@/lib/types'
import {
  analyzePdfForSubmission,
  combineValidationItems,
  finalizeValidation,
  MANUAL_CHECKS,
  validateApplicationData,
  type ValidationItem,
} from '@/lib/validate'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type Target = {
  id?: string
  name: string
  size: number
  kind?: StoredDocument['kind']
  bytes: Uint8Array
  meta?: Record<string, unknown>
}

type AnalysisState = {
  applicationItems: ValidationItem[]
  pdfItems: ValidationItem[]
}

function statusLabel(status: ValidationItem['status']): string {
  if (status === 'pass') return tr("통과")
  if (status === 'warn') return tr("확인 필요")
  return tr("수정 필요")
}

export function ValidateView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const docId = searchParams.get('doc')
  const { toast } = useToast()
  const { data: documents = [] } = useDocuments()
  const { data: storedDoc, isLoading: storedLoading } = useStoredDocument(docId)

  const [target, setTarget] = useState<Target | null>(null)
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manualChecked, setManualChecked] = useState<Set<string>>(new Set())
  const [reportBusy, setReportBusy] = useState(false)
  const [reportSaved, setReportSaved] = useState(false)
  const loadedDocRef = useRef<string | null>(null)

  useEffect(() => {
    if (!storedDoc || loadedDocRef.current === storedDoc.id) return
    loadedDocRef.current = storedDoc.id
    ;(async () => {
      try {
        const buffer = await storedDoc.blob.arrayBuffer()
        setTarget({
          id: storedDoc.id,
          name: storedDoc.name,
          size: storedDoc.blob.size,
          kind: storedDoc.kind,
          bytes: new Uint8Array(buffer),
          meta: storedDoc.meta,
        })
      } catch {
        setError(tr("저장된 문서를 읽지 못했습니다."))
      }
    })()
  }, [storedDoc])

  useEffect(() => {
    const current = target
    if (!current) return
    let cancelled = false
    setAnalyzing(true)
    setError(null)
    setAnalysis(null)
    setManualChecked(new Set())
    setReportSaved(false)
    ;(async () => {
      try {
        const [textResult, pageInfo] = await Promise.all([
          extractPdfText(current.bytes),
          getPdfPageInfo(current.bytes),
        ])
        if (cancelled) return
        const pdfItems = analyzePdfForSubmission({
          fileName: current.name,
          size: current.size,
          pageCount: pageInfo.pageCount,
          pageSizes: pageInfo.pages.map((page) => ({ width: page.width, height: page.height })),
          text: textResult.text,
        })
        let applicationItems: ValidationItem[] = []
        const rawData = current.meta?.data
        if (rawData && typeof rawData === 'object') {
          const application = normalizeApplication(rawData)
          applicationItems = validateApplicationData(application, Boolean(application.signatureId))
        }
        if (cancelled) return
        setAnalysis({ applicationItems, pdfItems })
        const failing = [...applicationItems, ...pdfItems].filter((item) => item.status === 'fail').length
        await addActivity({
          type: 'validate',
          title: current.name,
          detail: failing > 0 ? tr("수정 필요 {0}건", [failing]) : tr("자동 검사 통과"),
          docId: current.id,
        })
        await revalidateActivity()
      } catch (cause) {
        if (cancelled) return
        console.error('[DOITGO] validation failed', cause)
        setError(describePdfError(cause))
      } finally {
        if (!cancelled) setAnalyzing(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [target])

  const mergedItems = useMemo(
    () =>
      analysis
        ? combineValidationItems(analysis.applicationItems, analysis.pdfItems)
        : [],
    [analysis],
  )
  const result = useMemo(
    () => finalizeValidation(mergedItems, manualChecked.size),
    [mergedItems, manualChecked.size],
  )

  const pickDocument = async (document: StoredDocument) => {
    setError(null)
    try {
      const buffer = await document.blob.arrayBuffer()
      setTarget({
        id: document.id,
        name: document.name,
        size: document.blob.size,
        kind: document.kind,
        bytes: new Uint8Array(buffer),
        meta: document.meta,
      })
    } catch {
      toast({ title: tr("문서를 읽지 못했습니다"), tone: 'error' })
    }
  }

  const pickFile = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast({ title: tr("PDF 파일만 검사할 수 있습니다"), tone: 'error' })
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: tr("파일이 너무 큽니다"), description: tr("50MB 이하의 PDF를 선택해 주세요."), tone: 'error' })
      return
    }
    const buffer = await file.arrayBuffer()
    setTarget({ name: file.name, size: file.size, bytes: new Uint8Array(buffer) })
  }

  const resetTarget = () => {
    setTarget(null)
    setAnalysis(null)
    setError(null)
    loadedDocRef.current = null
    if (docId) router.replace('/app/validate')
  }

  const toggleManual = (id: string) => {
    setManualChecked((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setReportSaved(false)
  }

  const saveReport = async () => {
    if (!target || !analysis) return
    setReportBusy(true)
    try {
      const bytes = await buildValidationReportPdf({
        fileName: target.name,
        items: mergedItems,
        manualChecks: MANUAL_CHECKS.map((check) => ({
          ...check,
          checked: manualChecked.has(check.id),
        })),
        result,
      })
      const blob = await pdfBlobFromBytes(bytes)
      const { pageCount } = await inspectPdfLib(bytes)
      const name = sanitizeFilename(tr("{0} 검증 리포트.pdf", [baseName(target.name)]))
      await saveOutputDocument({
        name,
        blob,
        kind: 'report',
        pageCount,
        activity: { type: 'validate', title: name, detail: tr("제출 전 검증 리포트 저장") },
      })
      setReportSaved(true)
      toast({
        title: tr("검증 리포트를 저장했습니다"),
        description: tr("내 문서에서 다시 내려받을 수 있습니다."),
        tone: 'success',
      })
    } catch (cause) {
      console.error('[DOITGO] validation report failed', cause)
      toast({ title: tr("리포트를 만들지 못했습니다"), description: tr("다시 시도해 주세요."), tone: 'error' })
    } finally {
      setReportBusy(false)
    }
  }

  const checkableDocuments = (documents ?? []).filter(
    (document) =>
      document.mime === 'application/pdf' ||
      document.name.toLowerCase().endsWith('.pdf'),
  )
  const hasApplicationData = Boolean(
    analysis && analysis.applicationItems.length > 0,
  )

  const verdictView = (() => {
    if (!analysis) return null
    if (result.verdict === 'fail') {
      return {
        status: 'fail' as const,
        title: tr("수정이 필요합니다"),
        text: tr("자동 검사에서 수정 필요 항목 {0}건을 찾았습니다. 항목을 고친 뒤 다시 검사하세요.", [result.counts.fail]),
      }
    }
    if (result.verdict === 'manual') {
      const remaining = MANUAL_CHECKS.length - manualChecked.size
      return {
        status: 'warn' as const,
        title: tr("직접 확인이 남았습니다"),
        text: tr("자동 검사에서 수정 필요 항목은 없습니다. 제출 전에 직접 확인해야 할 항목이 {0}개 남아 있습니다.", [remaining]),
      }
    }
    return {
      status: 'pass' as const,
      title: tr("제출 준비 완료"),
      text: tr("자동 검사와 직접 확인 항목을 모두 통과했습니다. 제출처의 최종 안내를 한 번 더 확인하세요."),
    }
  })()

  return (
    <div>
      
      <PageHeader
        eyebrow="Validation"
        title={tr("제출 전 검증")}
        description={tr("제출하기 전에 문서에서 누락된 항목, 미완성 표시, 개인정보 노출, 서명 여부를 자동으로 점검합니다. 자동 검사가 판단할 수 없는 항목은 직접 확인 목록으로 분리합니다.")}
      />

      {target ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-border bg-muted/30 px-3 py-3 sm:px-4">
          
          <div className="flex min-w-0 items-center gap-3">
            
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
              
              <FileText aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0">
              
              <span className="flex flex-wrap items-center gap-2">
                
                <span className="truncate text-[14px] font-medium">{target.name}</span>
                {target.kind ? (
                  <span className="rounded-[2px] border border-border px-1.5 py-0.5 font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                    
                    {DOCUMENT_KIND_LABEL[target.kind]}
                  </span>
                ) : null}
              </span>
              <span className="block font-mono text-[12px] text-muted-foreground">
                
                {formatBytes(target.size)}
                {target.id ? tr(" · 내 문서에서 불러옴") : tr(" · 기기에서 선택한 파일")}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            
            {target.id && target.meta?.data && hasApplicationData ? (
              <Link
                href={`/app/apply?draft=${target.id}`}
                className="inline-flex h-7 items-center rounded-[3px] border border-border bg-background px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {tr("지원서 수정하기")}</Link>
            ) : null}
            <Button type="button" variant="outline" size="sm" onClick={resetTarget}>
              
              <RefreshCw aria-hidden="true" className="size-3.5" />{tr("다른 문서 검사")}</Button>
          </div>
        </div>
      ) : null}

      {!target ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          
          <section aria-label={tr("검사할 PDF 선택")} className="lg:col-span-7">
            
            {docId && storedLoading ? (
              <div className="flex h-40 items-center justify-center gap-2 rounded-[4px] border border-dashed border-border text-sm text-muted-foreground">
                
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />{tr("문서를 불러오는 중")}</div>
            ) : docId && !storedDoc ? (
              <div className="rounded-[4px] border border-border p-5">
                
                <p className="text-[15px] font-semibold">{tr("문서를 찾을 수 없습니다")}</p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">
                  {tr("이 브라우저에 저장된 문서 중에서 찾지 못했습니다. 다른 문서를 선택해 검사할 수 있습니다.")}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  
                  <Link
                    href="/app/documents"
                    className="inline-flex h-8 items-center rounded-[3px] bg-foreground px-3 text-xs font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    {tr("내 문서로 가기")}</Link>
                  <Button type="button" variant="outline" size="sm" onClick={resetTarget}>
                    {tr("다른 문서 검사")}</Button>
                </div>
              </div>
            ) : (
              <FileDrop
                accept="application/pdf,.pdf"
                onFiles={(files) => {
                  const file = files[0]
                  if (file) void pickFile(file)
                }}
                title={tr("검사할 PDF를 선택하세요")}
                hint={tr("PDF · 최대 50MB · 파일은 서버로 전송되지 않습니다")}
              />
            )}
            <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              {tr("입사지원서 자동 작성에서 만든 지원서는 입력 데이터까지 함께 검사합니다.")}{' '}
              <Link href="/app/apply" className="text-foreground underline underline-offset-2">
                {tr("지원서 만들기")}</Link>
            </p>
          </section>
          <aside aria-label={tr("내 문서에서 선택")} className="lg:col-span-5">
            
            <p className="eyebrow">{tr("내 문서에서 선택")}</p>
            {checkableDocuments.length === 0 ? (
              <p className="mt-3 rounded-[3px] border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                {tr("저장된 PDF가 없습니다. 위에서 PDF 파일을 선택하거나, 먼저 문서를 만들고 저장하세요.")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-border border-y border-border">
                
                {checkableDocuments.slice(0, 6).map((document) => (
                  <li key={document.id}>
                    
                    <button
                      type="button"
                      onClick={() => void pickDocument(document)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <span className="min-w-0">
                        
                        <span className="block truncate text-[14px] font-medium">{document.name}</span>
                        <span className="mt-0.5 block font-mono text-[12px] text-muted-foreground">
                          
                          {DOCUMENT_KIND_LABEL[document.kind]}
                          {document.pageCount ? tr(" · {0}페이지", [document.pageCount]) : ''} ·{' '}
                          {formatRelative(document.updatedAt)}
                        </span>
                      </span>
                      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      ) : null}

      {target && analyzing ? (
        <div className="mt-8 space-y-3">
          
          <div className="h-28 animate-pulse rounded-[4px] bg-muted" />
          <div className="grid gap-3 lg:grid-cols-12">
            
            <div className="h-64 animate-pulse rounded-[4px] bg-muted lg:col-span-7" />
            <div className="h-64 animate-pulse rounded-[4px] bg-muted lg:col-span-5" />
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />{tr("문서를 분석하고 있습니다")}</p>
        </div>
      ) : null}

      {target && !analyzing && error ? (
        <div role="alert" className="mt-8 rounded-[4px] border border-border p-5">
          
          <p className="eyebrow">{tr("검사할 수 없음")}</p>
          <h2 className="mt-2 text-[18px] font-semibold tracking-[-0.02em]">
            {tr("이 문서를 검사하지 못했습니다")}</h2>
          <p className="mt-2 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted-foreground">
            
            {error}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            
            <Button type="button" variant="outline" size="sm" onClick={resetTarget}>
              {tr("다른 문서 검사")}</Button>
            <Link
              href="/app/documents"
              className="inline-flex h-7 items-center rounded-[3px] px-2.5 text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted"
            >
              {tr("내 문서로 가기")}</Link>
          </div>
        </div>
      ) : null}

      {target && !analyzing && !error && analysis && verdictView ? (
        <div className="mt-8">
          
          <section
            aria-label={tr("검증 요약")}
            className="rounded-[4px] border border-foreground p-5 sm:p-6"
          >
            
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              
              <div className="min-w-0">
                
                <p className="eyebrow">Result</p>
                <h2 className="mt-3 flex items-start gap-2.5 text-balance text-[24px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">
                  
                  <StatusMark status={verdictView.status} className="mt-1.5" />
                  {verdictView.title}
                </h2>
                <p className="mt-2.5 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted-foreground">
                  
                  {verdictView.text}
                </p>
              </div>
              <dl className="grid shrink-0 grid-cols-3 gap-5 sm:text-right">
                
                <div>
                  
                  <dt className="text-[12px] text-muted-foreground">{tr("통과")}</dt>
                  <dd className="mt-1 font-mono text-[22px] font-semibold tabular-nums">
                    
                    {result.counts.pass}
                  </dd>
                </div>
                <div>
                  
                  <dt className="text-[12px] text-muted-foreground">{tr("확인 필요")}</dt>
                  <dd className="mt-1 font-mono text-[22px] font-semibold tabular-nums">
                    
                    {result.counts.warn}
                  </dd>
                </div>
                <div>
                  
                  <dt className="text-[12px] text-muted-foreground">{tr("수정 필요")}</dt>
                  <dd
                    className={cn(
                      'mt-1 font-mono text-[22px] font-semibold tabular-nums',
                      result.counts.fail > 0 && 'underline decoration-2 underline-offset-4',
                    )}
                  >
                    
                    {result.counts.fail}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            
            <section aria-label={tr("자동 검사 항목")} className="lg:col-span-7">
              
              {analysis.applicationItems.length > 0 ? (
                <>
                  
                  <p className="eyebrow">{tr("지원서 데이터 검사")}</p>
                  <ul className="mt-3 border-t border-foreground">
                    
                    {analysis.applicationItems.map((item) => (
                      <li key={item.id} className="flex items-start gap-3 border-b border-border py-4">
                        
                        <StatusMark status={item.status} className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            
                            <p className="text-[14px] font-semibold">{item.label}</p>
                            <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                              
                              {statusLabel(item.status)}
                            </span>
                          </div>
                          <p className="mt-1 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                            
                            {item.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

              <p className={cn('eyebrow', analysis.applicationItems.length > 0 && 'mt-8')}>
                {tr("PDF 파일 검사")}</p>
              <ul className="mt-3 border-t border-foreground">
                
                {analysis.pdfItems.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 border-b border-border py-4">
                    
                    <StatusMark status={item.status} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        
                        <p className="text-[14px] font-semibold">{item.label}</p>
                        <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                          
                          {statusLabel(item.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                        
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="lg:col-span-5">
              
              <div className="rounded-[4px] border border-border p-4 sm:p-5">
                
                <div className="flex items-center justify-between gap-3">
                  
                  <p className="eyebrow">{tr("직접 확인 항목")}</p>
                  <span className="font-mono text-[12px] text-muted-foreground">
                    
                    {manualChecked.size} / {MANUAL_CHECKS.length}
                  </span>
                </div>
                <p className="mt-2.5 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                  {tr("자동 검사가 판단할 수 없는 항목입니다. 직접 확인한 뒤 체크하면 최종 판정에 반영됩니다.")}</p>
                <ul className="mt-3 divide-y divide-border border-y border-border">
                  
                  {MANUAL_CHECKS.map((check) => {
                    const checked = manualChecked.has(check.id)
                    return (
                      <li key={check.id}>
                        
                        <label className="flex cursor-pointer items-start gap-3 py-3">
                          
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManual(check.id)}
                            className="mt-0.5 size-4 shrink-0 accent-foreground"
                          />
                          <span
                            className={cn(
                              'text-[14px] leading-relaxed',
                              checked ? 'text-muted-foreground line-through' : 'text-foreground',
                            )}
                          >
                            
                            {check.label}
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>

                <div className="mt-4 rounded-[3px] bg-muted/60 p-3">
                  
                  <p className="flex items-start gap-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                    
                    <ShieldCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      {tr("이 판정은 자동 검사와 직접 확인을 합친 결과입니다. 실제 접수 처리나 법적 검토를 대신하지 않습니다.")}</span>
                  </p>
                </div>

                <Button
                  type="button"
                  className="mt-4 h-9 w-full"
                  onClick={() => void saveReport()}
                  disabled={reportBusy}
                >
                  
                  {reportBusy ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <FileText aria-hidden="true" className="size-4" />
                  )}
                  {reportSaved ? tr("검증 리포트 다시 저장") : tr("검증 리포트 PDF 저장")}
                </Button>
                <p className="mt-2 text-center text-[12px] text-muted-foreground">
                  {tr("리포트는 내 문서에 저장되며, 설정에 따라 자동으로 내려받습니다.")}</p>
              </div>
            </aside>
          </div>
        </div>
      ) : null}
    </div>
  )
}
