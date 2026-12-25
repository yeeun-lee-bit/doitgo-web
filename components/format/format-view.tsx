'use client'

import { useId, useState } from 'react'
import { LoaderCircle, RotateCcw, Save } from 'lucide-react'
import { PageHeader } from '@/components/paperly/page-header'
import { Segmented } from '@/components/paperly/segmented'
import { useToast } from '@/components/paperly/toast'
import { Button } from '@/components/ui/button'
import { PdfPreview } from '@/components/pdf/pdf-preview'
import { useGeneratedPdf } from '@/hooks/use-generated-pdf'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { inspectPdfLib } from '@/lib/pdf/ops'
import {
  buildFormattedDocumentPdf,
  DEFAULT_FORMAT_OPTIONS,
  FORMAT_MARGIN_LABEL,
  FORMAT_SAMPLE,
  FORMAT_TEMPLATE_LABEL,
  parseFormatSource,
  type FormatOptions,
} from '@/lib/pdf/format-document'
import { tr } from '@/lib/i18n'

const BODY_SIZES = [10, 11, 12]
const LINE_HEIGHTS = [1.5, 1.65, 1.8]

export function FormatView() {
  const { toast } = useToast()
  const sourceId = useId()
  const sizeId = useId()
  const lineHeightId = useId()
  const marginId = useId()

  const [source, setSource] = useState(FORMAT_SAMPLE)
  const [options, setOptions] = useState<FormatOptions>(DEFAULT_FORMAT_OPTIONS)
  const [saving, setSaving] = useState(false)

  const { bytes, error, generating } = useGeneratedPdf(
    () => buildFormattedDocumentPdf(source, options),
    [source, options.template, options.bodySize, options.lineHeight, options.margin],
    380,
  )

  const titleToken = parseFormatSource(source).find((token) => token.type === 'h1')
  const documentTitle =
    titleToken && 'text' in titleToken && titleToken.text ? titleToken.text : tr("PAPERLY 문서")

  const handleSave = async () => {
    if (!bytes || saving || generating) return
    setSaving(true)
    try {
      const blob = await pdfBlobFromBytes(bytes)
      const { pageCount } = await inspectPdfLib(bytes)
      const name = `${documentTitle}.pdf`
      await saveOutputDocument({
        name,
        blob,
        kind: 'formatted',
        pageCount,
        activity: {
          type: 'format',
          title: documentTitle,
          detail: tr("{0} · 본문 {1}pt", [FORMAT_TEMPLATE_LABEL[options.template], options.bodySize]),
        },
      })
      toast({
        title: tr("PDF로 저장했습니다"),
        description: tr("내 문서에 저장되고, 자동 다운로드 설정에 따라 기기로도 내려받습니다."),
        tone: 'success',
      })
    } catch (cause) {
      console.error('[PAPERLY] format save failed', cause)
      toast({
        title: tr("저장하지 못했습니다"),
        description: cause instanceof Error ? cause.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      
      <PageHeader
        eyebrow="Document"
        title={tr("문서 서식 편집기")}
        description={tr("정해진 규칙으로 원고를 정리해 새 문서를 만듭니다. 기존 파일을 편집하는 도구가 아니라, 규칙에 맞는 새 PDF 문서를 생성하는 도구입니다.")}
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        
        <div className="space-y-5 lg:col-span-5">
          
          <section aria-label={tr("서식 설정")} className="rounded-[4px] border border-border p-4 sm:p-5">
            
            <div className="flex items-baseline justify-between gap-3">
              
              <h2 className="text-[15px] font-semibold">{tr("서식 설정")}</h2>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                
                Style
              </span>
            </div>

            <div className="mt-4">
              
              <p className="text-xs font-medium text-muted-foreground">{tr("템플릿")}</p>
              <Segmented<FormatOptions['template']>
                ariaLabel={tr("서식 템플릿")}
                className="mt-1.5"
                value={options.template}
                onChange={(template) => setOptions((previous) => ({ ...previous, template }))}
                options={[
                  { value: 'public', label: tr("공문서") },
                  { value: 'report', label: tr("보고서") },
                  { value: 'plain', label: tr("일반 문서") },
                ]}
              />
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                
                {options.template === 'public'
                  ? tr("큰 제목은 1., 2.로, 소제목은 가., 나. 순서로 번호를 붙입니다.")
                  : options.template === 'report'
                    ? tr("큰 제목은 I., II.로, 소제목은 1., 2.로 번호를 붙입니다.")
                    : tr("번호 없이 제목과 본문만 정리합니다.")}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              
              <div>
                
                <label htmlFor={sizeId} className="block text-xs font-medium text-muted-foreground">
                  {tr("본문 크기")}</label>
                <select
                  id={sizeId}
                  value={options.bodySize}
                  onChange={(event) =>
                    setOptions((previous) => ({ ...previous, bodySize: Number(event.target.value) }))
                  }
                  className="field mt-1.5"
                >
                  
                  {BODY_SIZES.map((size) => (
                    <option key={size} value={size}>
                      
                      {size} pt
                    </option>
                  ))}
                </select>
              </div>
              <div>
                
                <label htmlFor={lineHeightId} className="block text-xs font-medium text-muted-foreground">
                  {tr("줄 간격")}</label>
                <select
                  id={lineHeightId}
                  value={options.lineHeight}
                  onChange={(event) =>
                    setOptions((previous) => ({
                      ...previous,
                      lineHeight: Number(event.target.value),
                    }))
                  }
                  className="field mt-1.5"
                >
                  
                  {LINE_HEIGHTS.map((lineHeight) => (
                    <option key={lineHeight} value={lineHeight}>
                      
                      {lineHeight.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                
                <label htmlFor={marginId} className="block text-xs font-medium text-muted-foreground">
                  {tr("여백")}</label>
                <select
                  id={marginId}
                  value={options.margin}
                  onChange={(event) =>
                    setOptions((previous) => ({
                      ...previous,
                      margin: event.target.value as FormatOptions['margin'],
                    }))
                  }
                  className="field mt-1.5"
                >
                  
                  {(Object.keys(FORMAT_MARGIN_LABEL) as FormatOptions['margin'][]).map((margin) => (
                    <option key={margin} value={margin}>
                      
                      {FORMAT_MARGIN_LABEL[margin]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section aria-label={tr("원고 입력")} className="rounded-[4px] border border-border p-4 sm:p-5">
            
            <div className="flex items-baseline justify-between gap-3">
              
              <h2 className="text-[15px] font-semibold">{tr("원고")}</h2>
              <button
                type="button"
                onClick={() => setSource(FORMAT_SAMPLE)}
                className="inline-flex items-center gap-1.5 rounded-[2px] text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                
                <RotateCcw aria-hidden="true" className="size-3" />{tr("예시 원고 넣기")}</button>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 rounded-[3px] bg-muted/60 px-3 py-2.5 font-mono text-[10.5px] text-muted-foreground">
              
              <span>{tr("# 큰 제목")}</span>
              <span>{tr("## 소제목")}</span>
              <span>{tr("- 목록")}</span>
              <span>{tr("> 참고 문단")}</span>
              <span>{tr("빈 줄로 문단 구분")}</span>
            </div>

            <label htmlFor={sourceId} className="sr-only">
              {tr("문서 원고")}</label>
            <textarea
              id={sourceId}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              spellCheck={false}
              className="field-area scroll-slim mt-3 min-h-[300px] resize-y text-[13px] leading-[1.7]"
              placeholder={tr("# 문서 제목\n\n## 소제목\n본문을 입력하세요.\n\n- 목록 항목")}
            />
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
              
              <span>{tr("입력한 원고는 저장되지 않으며, PDF로 저장할 때만 결과가 보관됩니다.")}</span>
              <span className="shrink-0 font-mono">{tr("{0}자", [source.length.toLocaleString('ko-KR')])}</span>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            
            <Button
              type="button"
              className="h-10 px-4"
              onClick={() => void handleSave()}
              disabled={saving || generating || !bytes}
            >
              
              {saving ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}{tr("PDF로 저장")}</Button>
            <span className="text-xs text-muted-foreground">
              {tr("결과는 내 문서에 저장되고 설정에 따라 자동으로 내려받습니다.")}</span>
          </div>
        </div>

        <section
          aria-label={tr("문서 미리보기")}
          className="lg:col-span-7 lg:sticky lg:top-6 lg:self-start"
        >
          
          <div className="rounded-[4px] border border-border">
            
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              
              <p className="eyebrow">{tr("미리보기 · 실제 PDF")}</p>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                
                {generating ? (
                  <>
                    
                    <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />{tr("갱신 중")}</>
                ) : (
                  tr("최신 상태")
                )}
              </span>
            </div>
            <div className="scroll-slim max-h-[calc(100dvh-10rem)] overflow-y-auto bg-[var(--desk)] p-3 sm:p-5">
              
              {error ? (
                <div
                  role="alert"
                  className="rounded-[3px] border border-border bg-background p-4 text-sm text-muted-foreground"
                >
                  
                  {error}
                </div>
              ) : (
                <PdfPreview bytes={bytes} maxWidth={680} label={tr("서식 문서 미리보기")} />
              )}
            </div>
          </div>
          <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
            {tr("미리보기는 실제로 생성된 PDF를 렌더링한 화면입니다. 저장되는 PDF와 동일합니다.")}</p>
        </section>
      </div>
    </div>
  )
}
