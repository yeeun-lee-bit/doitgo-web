'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check, FileSearch, FileText, LoaderCircle, X } from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { PageHeader } from '@/components/doitgo/page-header'
import { StatusMark } from '@/components/doitgo/status-mark'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { HwpEditor } from '@/components/hwp/hwp-editor'
import { Segmented } from '@/components/doitgo/segmented'
import { revalidateActivity, useStoredDocument } from '@/lib/data'
import { addActivity } from '@/lib/db'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { baseName, formatBytes, sanitizeFilename } from '@/lib/format'
import { inspectFile, type InspectionResult } from '@/lib/inspect'
import { inspectPdfLib } from '@/lib/pdf/ops'
import { buildInspectionReportPdf } from '@/lib/pdf/reports'
import { tr } from '@/lib/i18n'

const MAX_INSPECT_SIZE = 100 * 1024 * 1024

function verdictSummary(result: InspectionResult): { title: string; text: string } {
  if (result.verdict === 'fail') {
    return {
      title: tr("수정이 필요합니다"),
      text: tr("파일을 열거나 검사하지 못하게 하는 문제를 확인했습니다. 아래 검사 항목에서 원인을 확인하세요."),
    }
  }
  if (result.verdict === 'warn') {
    return {
      title: tr("확인 후 사용하세요"),
      text: tr("치명적인 문제는 없지만 확인이 필요한 항목이 있습니다. 아래 검사 항목을 확인하세요."),
    }
  }
  if (result.verdict === 'unsupported') {
    return {
      title: tr("지원 범위 밖입니다"),
      text: tr("파일 형식은 확인했지만 DOITGO에서 열 수 없는 형식입니다."),
    }
  }
  if (result.detected === 'hwpx') {
    return {
      title: tr("호환성 검사 통과"),
      text: tr("HWPX 구조가 정상입니다. ‘열어서 고치기’에서 편집하거나 다른 형식으로 바꿀 수 있습니다."),
    }
  }
  if (result.detected === 'hwp') {
    return {
      title: tr("호환성 검사 통과"),
      text: tr("HWP 5.0 바이너리 구조를 확인했습니다. ‘열어서 고치기’에서 편집하거나 다른 형식으로 바꿀 수 있습니다."),
    }
  }
  if (result.detected === 'pdf') {
    return {
      title: tr("호환성 검사 통과"),
      text: tr("PDF 파일 서명과 구조를 확인했습니다. 내용과 서식의 정확성은 검증하지 않습니다."),
    }
  }
  return { title: tr("호환성 검사 통과"), text: tr("파일 구조 검사를 통과했습니다.") }
}

export function HwpInspector() {
  const { toast } = useToast()
  const [result, setResult] = useState<InspectionResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [reportBusy, setReportBusy] = useState(false)

  const inspect = async (file: File) => {
    if (file.size > MAX_INSPECT_SIZE) {
      toast({ title: tr("파일이 너무 큽니다"), description: tr("100MB 이하의 파일을 검사할 수 있습니다."), tone: 'error' })
      return
    }
    setBusy(true)
    setResult(null)
    try {
      const next = await inspectFile(file)
      setResult(next)
      await addActivity({
        type: 'inspect',
        title: file.name,
        detail: tr("{0} · 검사 결과 {1}", [next.detectedLabel, next.verdict]),
      })
      await revalidateActivity()
    } catch (error) {
      console.error('[DOITGO] inspection failed', error)
      toast({
        title: tr("파일을 검사하지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const saveReport = async () => {
    if (!result) return
    setReportBusy(true)
    try {
      const bytes = await buildInspectionReportPdf(result)
      const blob = await pdfBlobFromBytes(bytes)
      const { pageCount } = await inspectPdfLib(bytes)
      const name = sanitizeFilename(tr("{0} 호환성 검사 리포트.pdf", [baseName(result.fileName)]))
      await saveOutputDocument({
        name,
        blob,
        kind: 'report',
        pageCount,
        activity: { type: 'inspect', title: name, detail: tr("호환성 검사 리포트 저장") },
      })
      toast({ title: tr("검사 리포트를 저장했습니다"), description: tr("내 문서에서 다시 내려받을 수 있습니다."), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] inspection report failed', error)
      toast({ title: tr("리포트를 만들지 못했습니다"), description: tr("다시 시도해 주세요."), tone: 'error' })
    } finally {
      setReportBusy(false)
    }
  }

  const summary = result ? verdictSummary(result) : null

  return (
    <div>
      

      {!result ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          
          <div className="lg:col-span-7">
            
            <FileDrop
              accept=".hwp,.hwpx"
              disabled={busy}
              onFiles={(files) => {
                const file = files[0]
                if (file) void inspect(file)
              }}
              title={busy ? tr("파일 구조를 검사하는 중…") : tr("HWP 또는 HWPX 파일을 선택하세요")}
              hint={tr("파일을 서버에 업로드하지 않고 이 브라우저에서만 검사합니다 · 최대 100MB")}
            />
            <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              {tr("확장자가 .hwp·.hwpx가 아니어도 PDF·Office ZIP·PNG·JPEG 파일을 놓으면 실제 형식을 판별해 결과를 보여 드립니다.")}</p>
          </div>
          <aside className="lg:col-span-5">
            
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
              
              <div>
                
                <p className="eyebrow">{tr("검사하는 것")}</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed">
                  
                  {[
                    tr("파일 서명과 실제 형식(확장자 일치 여부)"),
                    tr("HWP 5.0 FileHeader의 서명·버전·보호 설정"),
                    tr("HWPX 컨테이너와 필수 구조 파일"),
                    tr("본문 섹션·문단 텍스트 추출 가능 여부"),
                    tr("표와 이미지 등 포함 개체 수 요약"),
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      
                      <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                
                <p className="eyebrow">{tr("검사하지 않는 것")}</p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-muted-foreground">
                  
                  {[
                    tr("문서 내용의 정확성·사실 관계"),
                    tr("한글 프로그램에서의 서식 보존"),
                    tr("암호 해제나 보호 우회"),
                    tr("바이러스·악성 코드 검사"),
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      
                      <X aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {result && summary ? (
        <div className="mt-8">
          
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            
            <div className="min-w-0">
              
              <div className="flex items-center gap-2">
                
                <StatusMark status={result.verdict} showLabel />
                <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                  
                  Compatibility Report
                </span>
              </div>
              <h2 className="mt-3 text-balance text-[24px] font-bold tracking-[-0.03em] sm:text-[28px]">
                
                {summary.title}
              </h2>
              <p className="mt-2 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted-foreground">
                
                {summary.text}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              
              <Button type="button" onClick={() => void saveReport()} disabled={reportBusy}>
                
                {reportBusy ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <FileText aria-hidden="true" className="size-4" />
                )}{tr("리포트 PDF 저장")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setResult(null)
                }}
              >
                {tr("다른 파일 검사")}</Button>
            </div>
          </div>

          <div className="mt-6 rounded-[4px] border border-border">
            
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
              
              <span className="flex min-w-0 items-center gap-2 text-[14px] font-semibold">
                
                <FileSearch aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">{result.fileName}</span>
              </span>
              <span className="font-mono text-[12px] text-muted-foreground">
                
                {formatBytes(result.size)}
              </span>
              <span className="ml-auto rounded-[2px] border border-border px-2 py-1 font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                
                {result.detectedLabel}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-4 sm:px-5">
              
              {result.meta.map((entry) => (
                <div key={entry.label} className="min-w-0">
                  
                  <dt className="text-[12px] text-muted-foreground">{entry.label}</dt>
                  <dd className="mt-0.5 break-words text-[14px] font-medium">{entry.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            
            <section aria-label={tr("검사 항목")} className="lg:col-span-7">
              
              <p className="eyebrow">{tr("검사 항목")}</p>
              <ul className="mt-3 border-t border-foreground">
                
                {result.checks.map((check) => (
                  <li key={check.id} className="flex items-start gap-3 border-b border-border py-4">
                    
                    <StatusMark status={check.status} showLabel={false} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        
                        <p className="text-[14px] font-semibold">{check.label}</p>
                        <span className="font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                          
                          {check.status === 'pass'
                            ? tr("통과")
                            : check.status === 'warn'
                              ? tr("확인 필요")
                              : check.status === 'fail'
                                ? tr("수정 필요")
                                : check.status === 'unsupported'
                                  ? tr("미지원")
                                  : tr("안내")}
                        </span>
                      </div>
                      <p className="mt-1 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                        
                        {check.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="lg:col-span-5">
              
              {result.previewText ? (
                <div>
                  
                  <p className="eyebrow">{result.previewLabel ?? tr("미리보기")}</p>
                  <pre className="scroll-slim mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-[3px] border border-border bg-muted/30 p-3 font-sans text-[13px] leading-relaxed max-lg:text-[14px]">
                    
                    {result.previewText}
                    {result.previewText.length >= 1200 ? '\n…' : ''}
                  </pre>
                </div>
              ) : (
                <div className="rounded-[3px] border border-dashed border-border p-4 text-[14px] leading-relaxed text-muted-foreground">
                  {tr("이 형식에서는 본문 미리보기를 제공하지 않습니다. 추출할 수 있는 텍스트가 없거나, 바이너리 구조 검사만 가능한 파일입니다.")}</div>
              )}

              <div className="mt-5 rounded-[3px] bg-muted/60 p-4">
                
                <p className="text-[12px] font-semibold">{tr("DOITGO의 HWP 지원 범위")}</p>
                <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                  
                  <li>{tr("· HWPX·HWP 5.0: 글자와 표 칸 편집, HWP·HWPX·PDF 저장, Word 변환")}</li>
                  <li>{tr("· 암호·배포용·DRM 문서: 보호를 우회하지 않으며 검사가 제한됩니다")}</li>
                </ul>
              </div>
            </aside>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function HwpView() {
  const docId = useSearchParams().get('doc')
  const { data: stored, isLoading } = useStoredDocument(docId)
  const [mode, setMode] = useState<'edit' | 'inspect'>('edit')
  const [initial, setInitial] = useState<{ name: string; bytes: Uint8Array } | null>(null)

  useEffect(() => {
    let cancelled = false
    if (stored) void stored.blob.arrayBuffer().then((buffer) => {
      if (!cancelled) setInitial({ name: stored.name, bytes: new Uint8Array(buffer) })
    })
    return () => {
      cancelled = true
    }
  }, [stored])

  return (
    <div>
      <PageHeader
        eyebrow="Hangul documents"
        title={tr("한글 문서")}
        description={tr("HWP·HWPX를 열어 글자와 표 칸을 고치고 다시 저장합니다. 파일은 서버로 전송되지 않습니다.")}
      />
      <Segmented<'edit' | 'inspect'>
        className="mt-6"
        ariaLabel={tr("한글 문서 작업")}
        value={mode}
        onChange={setMode}
        options={[{ value: 'edit', label: tr("열어서 고치기") }, { value: 'inspect', label: tr("호환성 검사") }]}
      />
      {docId && !isLoading && !stored ? <p role="alert" className="mt-4 text-[14px] text-muted-foreground">{tr("이 브라우저에서 문서를 찾지 못했습니다. 파일을 직접 선택해 주세요.")}</p> : null}
      {/* 탭을 오가도 편집 중인 문서가 사라지지 않도록 숨기기만 합니다. */}
      <div hidden={mode !== 'edit'}><HwpEditor initial={initial} /></div>
      {mode === 'inspect' ? <HwpInspector /> : null}
    </div>
  )
}
