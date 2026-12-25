'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  FilePenLine,
  LoaderCircle,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { BlobImage } from '@/components/doitgo/blob-image'
import { Modal } from '@/components/doitgo/modal'
import { PageHeader } from '@/components/doitgo/page-header'
import { ResultCard, type ResultCardData } from '@/components/doitgo/result-card'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { PdfPreview } from '@/components/pdf/pdf-preview'
import { useGeneratedPdf } from '@/hooks/use-generated-pdf'
import {
  emptyApplication,
  ESSAY_FIELDS,
  normalizeApplication,
  SAMPLE_APPLICATION,
  type ApplicationData,
  type CareerEntry,
  type EducationEntry,
} from '@/lib/apply'
import { useSignatures, useStoredDocument } from '@/lib/data'
import { loadDraftValue } from '@/lib/draft-store'
import { useDraftAutosave } from '@/hooks/use-draft-autosave'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { sanitizeFilename } from '@/lib/format'
import { buildApplicationPdf } from '@/lib/pdf/application'
import { inspectPdfLib } from '@/lib/pdf/ops'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const STEPS = [
  { label: tr("지원 정보"), hint: tr("지원 회사와 인적사항") },
  { label: tr("학력·경력"), hint: tr("학력, 경력, 자격") },
  { label: tr("자기소개서"), hint: tr("네 가지 항목") },
  { label: tr("서명·확인"), hint: tr("서명, 날짜, 동의") },
]

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
  optional,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  inputMode?: 'text' | 'numeric' | 'tel' | 'email'
  optional?: boolean
}) {
  return (
    <label className="block">
      
      <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
        
        {label}
        {optional ? <span className="font-normal">{tr("선택")}</span> : null}
      </span>
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="field mt-1.5"
      />
    </label>
  )
}

/** 날짜를 빼고 입력한 내용이 하나도 없는지 확인합니다. */
function isBlankApplication(data: ApplicationData): boolean {
  return JSON.stringify({ ...data, date: '' }) === JSON.stringify({ ...emptyApplication(), date: '' })
}

export function ApplyView() {
  const searchParams = useSearchParams()
  const draftId = searchParams.get('draft')
  // 저장한 지원서를 수정할 때는 새로 작성 중인 지원서와 임시 저장을 따로 씁니다.
  const draftKey = draftId ? `applyDraft:${draftId}` : 'applyDraft'
  const { toast } = useToast()
  const { data: draftDoc, isLoading: draftLoading } = useStoredDocument(draftId)
  const { data: signatures = [] } = useSignatures()
  const fromId = useId()

  const [data, setData] = useState<ApplicationData>(emptyApplication)
  const [step, setStep] = useState(0)
  const [hydrated, setHydrated] = useState(false)
  const [restoredDraft, setRestoredDraft] = useState(false)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [generated, setGenerated] = useState<ResultCardData | null>(null)
  const hydratedRef = useRef(false)

  // Load a saved application draft or the locally cached draft.
  useEffect(() => {
    if (hydratedRef.current) return
    let cancelled = false
    if (draftId) {
      if (draftLoading) return
      // 저장한 지원서를 고치던 내용이 있으면 원본보다 먼저 불러옵니다.
      loadDraftValue<ApplicationData>(draftKey)
        .catch(() => null)
        .then((saved) => {
          if (cancelled) return
          if (saved && draftDoc) {
            setData(normalizeApplication(saved))
            setRestoredDraft(true)
          } else if (draftDoc) {
            setData(normalizeApplication(draftDoc.meta?.data))
          } else {
            toast({ title: tr("저장된 지원서를 찾지 못했습니다"), description: tr("새 지원서로 시작합니다.") })
          }
          setHydrated(true)
          hydratedRef.current = true
        })
      return () => {
        cancelled = true
      }
    }
    loadDraftValue<ApplicationData>('applyDraft')
      .then((saved) => {
        if (cancelled) return
        if (saved && !isBlankApplication(normalizeApplication(saved))) {
          setData(normalizeApplication(saved))
          setRestoredDraft(true)
        }
        setHydrated(true)
        hydratedRef.current = true
      })
      .catch(() => {
        if (cancelled) return
        setHydrated(true)
        hydratedRef.current = true
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId, draftDoc, draftLoading])

  useDraftAutosave(draftKey, data, hydrated, () =>
    toast({ title: tr("자동 저장에 실패했습니다"), description: tr("저장 공간을 확인해 주세요."), tone: 'error' }),
  )

  const selectedSignature = signatures.find((signature) => signature.id === data.signatureId) ?? null

  const { bytes: previewBytes, error: previewError, generating } = useGeneratedPdf(
    async () => {
      let png: Uint8Array | null = null
      if (selectedSignature) {
        png = new Uint8Array(await selectedSignature.blob.arrayBuffer())
      }
      return buildApplicationPdf(data, png)
    },
    [JSON.stringify(data), selectedSignature?.id ?? ''],
    480,
    hydrated,
  )

  const update = <K extends keyof ApplicationData>(key: K, value: ApplicationData[K]) => {
    setData((previous) => ({ ...previous, [key]: value }))
    setGenerated(null)
  }

  const updateEducation = (index: number, patch: Partial<EducationEntry>) => {
    setData((previous) => ({
      ...previous,
      education: previous.education.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry,
      ),
    }))
    setGenerated(null)
  }

  const updateCareer = (index: number, patch: Partial<CareerEntry>) => {
    setData((previous) => ({
      ...previous,
      careers: previous.careers.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry,
      ),
    }))
    setGenerated(null)
  }

  const hasInput = () => !isBlankApplication(data)

  const resetForm = () => {
    if (hasInput() && !window.confirm(tr("작성 중인 내용을 모두 지우고 새로 시작할까요? 되돌릴 수 없습니다."))) return
    setData(emptyApplication())
    setStep(0)
    setGenerated(null)
    setRestoredDraft(false)
    toast({ title: tr("새 지원서로 초기화했습니다") })
  }

  const fillSample = () => {
    if (hasInput() && !window.confirm(tr("작성 중인 내용을 예시로 바꿀까요? 되돌릴 수 없습니다."))) return
    setData(SAMPLE_APPLICATION)
    setGenerated(null)
    setRestoredDraft(false)
    toast({ title: tr("예시 데이터를 채웠습니다"), description: tr("내용을 자유롭게 수정해 보세요.") })
  }

  const generate = async () => {
    const missing: { step: number; message: string }[] = []
    if (!data.company.trim()) missing.push({ step: 0, message: tr("지원 회사를 입력하세요.") })
    if (!data.role.trim()) missing.push({ step: 0, message: tr("지원 직무를 입력하세요.") })
    if (!data.name.trim()) missing.push({ step: 0, message: tr("성명을 입력하세요.") })
    if (!data.phone.trim()) missing.push({ step: 0, message: tr("연락처를 입력하세요.") })
    if (!data.email.trim()) missing.push({ step: 0, message: tr("이메일을 입력하세요.") })
    for (const field of ESSAY_FIELDS) {
      if (!data[field.key].trim()) {
        missing.push({ step: 2, message: tr("자기소개서 '{0}' 항목을 입력하세요.", [field.label]) })
      }
    }
    if (!data.consent) missing.push({ step: 3, message: tr("지원서 작성 확인에 동의해야 합니다.") })
    if (missing.length > 0) {
      setStep(missing[0].step)
      toast({
        title: tr("필수 항목을 확인하세요"),
        description: missing
          .slice(0, 3)
          .map((item) => item.message)
          .join(' '),
        tone: 'error',
      })
      return
    }

    setBusy(true)
    try {
      let png: Uint8Array | null = null
      if (selectedSignature) {
        png = new Uint8Array(await selectedSignature.blob.arrayBuffer())
      }
      const bytes = await buildApplicationPdf(data, png)
      const blob = await pdfBlobFromBytes(bytes)
      const { pageCount } = await inspectPdfLib(bytes)
      const name = sanitizeFilename(
        tr("입사지원서_{0}_{1}.pdf", [data.company, data.name]),
      )
      const saved = await saveOutputDocument({
        name,
        blob,
        kind: 'application',
        pageCount,
        // 삭제된 서명을 포함한 것으로 기록하지 않도록 실제로 넣은 서명만 남깁니다.
        meta: { data: { ...data, signatureId: selectedSignature?.id ?? null }, generator: 'doitgo-apply' },
        activity: {
          type: 'apply',
          title: name,
          detail: `${data.company} · ${data.role} · ${tr(data.employmentType)}`,
        },
      })
      setGenerated({
        blob,
        name: saved.name,
        summary: tr("입사지원서를 생성해 내 문서에 저장했습니다. 서명 {0} · 동의 {1}", [selectedSignature ? tr("포함") : tr("미포함"), data.consent ? tr("완료") : tr("미완료")]),
        savedDocId: saved.id,
      })
      toast({
        title: tr("지원서를 생성했습니다"),
        description: tr("이어서 제출 전 검증에서 누락 항목을 확인하세요."),
        tone: 'success',
      })
    } catch (error) {
      console.error('[DOITGO] application generation failed', error)
      toast({
        title: tr("지원서를 생성하지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  // 임시 저장을 읽기 전에 입력한 내용이 덮이지 않도록 다 읽은 뒤 입력 화면을 보여 줍니다.
  if (!hydrated) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />{tr("저장된 지원서를 불러오는 중")}</div>
    )
  }

  const previewPanel = (
    <div tabIndex={0} role="region" aria-label={tr('지원서 미리보기 영역')} className="scroll-slim max-h-[calc(100dvh-11rem)] overflow-y-auto bg-[var(--desk)] p-3 sm:p-4">
      
      {previewError ? (
        <div
          role="alert"
          className="rounded-[3px] border border-border bg-background p-4 text-sm text-muted-foreground"
        >
          
          {previewError}
        </div>
      ) : (
        <PdfPreview bytes={previewBytes} maxWidth={620} label={tr("입사지원서 미리보기")} />
      )}
    </div>
  )

  return (
    <div>
      
      <PageHeader
        eyebrow="Apply"
        title={tr("입사지원서 자동 작성")}
        description={tr("지원 정보를 입력하면 표준 양식의 입사지원서를 자동으로 조판해 PDF로 만듭니다. 저장한 서명을 넣고, 제출 전 검증까지 이어서 진행하세요.")}
        actions={
          <>
            
            <Button type="button" variant="outline" size="sm" onClick={fillSample}>
              
              <Sparkles aria-hidden="true" className="size-3.5" />{tr("예시 데이터")}</Button>
            <Button type="button" variant="outline" size="sm" onClick={resetForm}>
              
              <RotateCcw aria-hidden="true" className="size-3.5" />{tr("새로 작성")}</Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setPreviewOpen(true)}
            >
              
              <Eye aria-hidden="true" className="size-3.5" />{tr("미리보기")}</Button>
          </>
        }
      />

      {restoredDraft ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
          {tr("이 기기에 임시 저장된 작성 내용을 불러왔습니다.")}<button
            type="button"
            onClick={resetForm}
            className="rounded-[2px] text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("새로 작성")}</button>
        </p>
      ) : null}

      <ol className="mt-6 grid grid-cols-4 gap-2" aria-label={tr("작성 단계")}>
        
        {STEPS.map((item, index) => {
          const active = index === step
          const done = index < step
          return (
            <li key={item.label}>
              
              <button
                type="button"
                onClick={() => setStep(index)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex w-full flex-col items-start gap-1 border-t-2 pt-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'border-foreground'
                    : done
                      ? 'border-foreground/40 hover:border-foreground'
                      : 'border-border hover:border-foreground/40',
                )}
              >
                
                <span className="flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-wider text-muted-foreground">
                  
                  {done ? <Check aria-hidden="true" className="size-3" /> : `0${index + 1}`}
                </span>
                <span
                  className={cn(
                    'break-keep text-sm font-medium leading-snug',
                    active ? 'text-foreground' : 'text-muted-foreground',
                    'max-sm:sr-only',
                  )}
                >
                  
                  {item.label}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {/* 좁은 화면에서는 네 이름이 서로 겹치므로 지금 단계의 이름만 아래에 보여 줍니다. */}
      <p aria-hidden="true" className="mt-2 text-sm font-semibold sm:hidden">{step + 1}/{STEPS.length} · {STEPS[step].label}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        
        <section aria-label={tr("지원서 입력")} className="lg:col-span-7">
          
          <div className="rounded-[4px] border border-border p-4 sm:p-5">
            
            {step === 0 ? (
              <div className="space-y-5">
                
                <div>
                  
                  <h2 className="text-[15px] font-semibold">{tr("지원 정보")}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                    {tr("지원하는 회사와 직무를 적어 주세요. 지원서 첫 페이지 상단에 표시됩니다.")}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  
                  <Field
                    label={tr("지원 회사")}
                    value={data.company}
                    onChange={(value) => update('company', value)}
                    placeholder={tr("예: DOITGO 주식회사")}
                  />
                  <Field
                    label={tr("지원 직무")}
                    value={data.role}
                    onChange={(value) => update('role', value)}
                    placeholder={tr("예: 프로덕트 디자이너")}
                  />
                </div>
                <div>
                  
                  <p className="text-xs font-medium text-muted-foreground">{tr("지원 구분")}</p>
                  <Segmented<'신입' | '경력'>
                    ariaLabel={tr("지원 구분")}
                    className="mt-1.5"
                    value={data.employmentType}
                    onChange={(value) => update('employmentType', value)}
                    options={[
                      { value: '신입', label: tr('신입') },
                      { value: '경력', label: tr('경력') },
                    ]}
                  />
                </div>

                <div className="border-t border-border pt-5">
                  
                  <h3 className="text-[14px] font-semibold">{tr("인적사항")}</h3>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    
                    <Field
                      label={tr("성명")}
                      value={data.name}
                      onChange={(value) => update('name', value)}
                      placeholder={tr("예: 이하은")}
                    />
                    <Field
                      label={tr("생년월일")}
                      value={data.birth}
                      onChange={(value) => update('birth', value)}
                      placeholder={tr("예: 1998.04.12")}
                      inputMode="numeric"
                      optional
                    />
                    <Field
                      label={tr("연락처")}
                      value={data.phone}
                      onChange={(value) => update('phone', value)}
                      placeholder={tr("예: 010-1234-5678")}
                      type="tel"
                      inputMode="tel"
                    />
                    <Field
                      label={tr("이메일")}
                      value={data.email}
                      onChange={(value) => update('email', value)}
                      placeholder={tr("예: name@example.com")}
                      type="email"
                      inputMode="email"
                    />
                    <div className="sm:col-span-2">
                      
                      <Field
                        label={tr("주소")}
                        value={data.address}
                        onChange={(value) => update('address', value)}
                        placeholder={tr("예: 서울특별시 마포구 월드컵북로 123, 4층")}
                        optional
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-6">
                
                <div>
                  
                  <div className="flex items-center justify-between gap-3">
                    
                    <h2 className="text-[15px] font-semibold">{tr("학력 사항")}</h2>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setData((previous) => ({
                          ...previous,
                          education: [
                            ...previous.education,
                            { period: '', school: '', major: '', status: '' },
                          ],
                        }))
                        setGenerated(null)
                      }}
                    >
                      
                      <Plus aria-hidden="true" className="size-3.5" />{tr("학력 추가")}</Button>
                  </div>
                  <div className="mt-3 space-y-3">
                    
                    {data.education.map((entry, index) => (
                      <fieldset key={index} className="rounded-[3px] border border-border p-3">
                        
                        <legend className="px-1 font-mono text-[12px] uppercase tracking-wider text-muted-foreground">{tr("학력 {0}", [index + 1])}</legend>
                        <div className="grid gap-3 sm:grid-cols-2">
                          
                          <Field
                            label={tr("기간")}
                            value={entry.period}
                            onChange={(value) => updateEducation(index, { period: value })}
                            placeholder={tr("예: 2017.03 – 2021.02")}
                            optional
                          />
                          <Field
                            label={tr("학교")}
                            value={entry.school}
                            onChange={(value) => updateEducation(index, { school: value })}
                            placeholder={tr("예: 한국대학교")}
                          />
                          <Field
                            label={tr("전공")}
                            value={entry.major}
                            onChange={(value) => updateEducation(index, { major: value })}
                            placeholder={tr("예: 시각디자인학과")}
                            optional
                          />
                          <Field
                            label={tr("상태")}
                            value={entry.status}
                            onChange={(value) => updateEducation(index, { status: value })}
                            placeholder={tr("예: 졸업 · 재학 · 중퇴")}
                            optional
                          />
                        </div>
                        {data.education.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setData((previous) => ({
                                ...previous,
                                education: previous.education.filter(
                                  (_, entryIndex) => entryIndex !== index,
                                ),
                              }))
                              setGenerated(null)
                            }}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-[2px] text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            
                            <Trash2 aria-hidden="true" className="size-3" />{tr("이 학력 삭제")}</button>
                        ) : null}
                      </fieldset>
                    ))}
                  </div>
                </div>

                <div className="border-t border-border pt-5">
                  
                  <div className="flex items-center justify-between gap-3">
                    
                    <h2 className="text-[15px] font-semibold">{tr("경력 사항")}</h2>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setData((previous) => ({
                          ...previous,
                          careers: [
                            ...previous.careers,
                            { period: '', company: '', role: '', duties: '' },
                          ],
                        }))
                        setGenerated(null)
                      }}
                    >
                      
                      <Plus aria-hidden="true" className="size-3.5" />{tr("경력 추가")}</Button>
                  </div>
                  {data.careers.length === 0 ? (
                    <p className="mt-3 rounded-[3px] border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr("입력된 경력이 없습니다. 신입 지원이라면 비워 두어도 됩니다.")}</p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      
                      {data.careers.map((entry, index) => (
                        <fieldset key={index} className="rounded-[3px] border border-border p-3">
                          
                          <legend className="px-1 font-mono text-[12px] uppercase tracking-wider text-muted-foreground">{tr("경력 {0}", [index + 1])}</legend>
                          <div className="grid gap-3 sm:grid-cols-2">
                            
                            <Field
                              label={tr("기간")}
                              value={entry.period}
                              onChange={(value) => updateCareer(index, { period: value })}
                              placeholder={tr("예: 2021.03 – 2023.06")}
                            />
                            <Field
                              label={tr("회사")}
                              value={entry.company}
                              onChange={(value) => updateCareer(index, { company: value })}
                              placeholder={tr("예: 스튜디오 페이퍼")}
                            />
                            <div className="sm:col-span-2">
                              
                              <Field
                                label={tr("직무")}
                                value={entry.role}
                                onChange={(value) => updateCareer(index, { role: value })}
                                placeholder={tr("예: 제품 디자이너")}
                              />
                            </div>
                            <label className="block sm:col-span-2">
                              
                              <span className="text-xs font-medium text-muted-foreground">{tr("담당 업무")}</span>
                              <textarea
                                rows={2}
                                value={entry.duties}
                                onChange={(event) =>
                                  updateCareer(index, { duties: event.target.value })
                                }
                                placeholder={tr("주요 담당 업무와 성과를 간단히 적어 주세요")}
                                className="field-area mt-1.5 resize-y"
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setData((previous) => ({
                                ...previous,
                                careers: previous.careers.filter(
                                  (_, entryIndex) => entryIndex !== index,
                                ),
                              }))
                              setGenerated(null)
                            }}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-[2px] text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            
                            <Trash2 aria-hidden="true" className="size-3" />{tr("이 경력 삭제")}</button>
                        </fieldset>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-border pt-5">
                  
                  <label htmlFor={fromId} className="block">
                    
                    <span className="text-[15px] font-semibold">{tr("자격 및 어학")}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr("한 줄에 하나씩 입력하세요. 목록으로 정리됩니다.")}</span>
                  </label>
                  <textarea
                    id={fromId}
                    rows={4}
                    value={data.certificates}
                    onChange={(event) => update('certificates', event.target.value)}
                    placeholder={tr("예: 정보처리기사 (2024)\nTOEIC 900 (2023)")}
                    className="field-area mt-2 resize-y"
                  />
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-5">
                
                <div>
                  
                  <h2 className="text-[15px] font-semibold">{tr("자기소개서")}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                    {tr("입력한 내용은 작성한 순서 그대로 지원서에 조판됩니다. 각 항목은 200자 이상 작성을 권장합니다.")}</p>
                </div>
                {ESSAY_FIELDS.map((field) => {
                  const value = data[field.key]
                  const length = value.replace(/\s+/g, '').length
                  return (
                    <label key={field.key} className="block">
                      
                      <span className="flex flex-wrap items-baseline justify-between gap-2">
                        
                        <span className="text-[14px] font-semibold">{field.label}</span>
                        <span
                          className={cn(
                            'font-mono text-[12px]',
                            length === 0
                              ? 'text-muted-foreground'
                              : length < 150
                                ? 'text-muted-foreground'
                                : 'text-foreground',
                          )}
                        >{tr("{0}자{1}", [length, length > 0 && length < 150 ? tr(" · 200자 이상 권장") : ''])}</span>
                      </span>
                      <span className="mt-1 block text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                        
                        {field.hint}
                      </span>
                      <textarea
                        rows={6}
                        value={value}
                        onChange={(event) => update(field.key, event.target.value)}
                        className="field-area mt-2 min-h-[132px] resize-y"
                        placeholder={tr("{0} 내용을 입력하세요", [field.label])}
                      />
                    </label>
                  )
                })}
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-6">
                
                <div>
                  
                  <h2 className="text-[15px] font-semibold">{tr("서명 · 날짜 · 확인")}</h2>
                  <p className="mt-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                    {tr("저장해 둔 서명을 선택하면 지원서 마지막 서명란에 PNG 이미지로 포함됩니다. 서명은 선택 사항입니다.")}</p>
                </div>

                <div>
                  
                  <div className="flex items-center justify-between gap-3">
                    
                    <p className="text-xs font-medium text-muted-foreground">{tr("서명 선택")}</p>
                    <Link
                      href="/app/signature"
                      className="inline-flex items-center gap-1 rounded-[2px] text-xs font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <FilePenLine aria-hidden="true" className="size-3" />{tr("서명 만들기")}</Link>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                    {tr("서명 화면에 다녀와도 작성 중인 내용은 이 기기에 임시 저장되어 유지됩니다.")}</p>
                  {signatures.length === 0 ? (
                    <div className="mt-3 rounded-[3px] border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr("저장된 서명이 없습니다. 서명 없이도 지원서를 만들 수 있으며, 서명을 추가하려면 ‘서명 만들기’를 눌러 주세요.")}</div>
                  ) : (
                    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      
                      <li>
                        
                        <button
                          type="button"
                          aria-pressed={data.signatureId === null}
                          onClick={() => update('signatureId', null)}
                          className={cn(
                            'flex h-full min-h-[104px] w-full flex-col items-center justify-center gap-1.5 rounded-[3px] border border-dashed px-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                            data.signatureId === null
                              ? 'border-foreground bg-muted/50'
                              : 'border-border hover:border-foreground/40',
                          )}
                        >
                          
                          <span className="text-xs font-medium">{tr("서명 없이 저장")}</span>
                          <span className="text-[12px] text-muted-foreground">
                            {tr("서명란이 빈 상태로 표시됩니다")}</span>
                        </button>
                      </li>
                      {signatures.map((signature) => {
                        const selected = data.signatureId === signature.id
                        return (
                          <li key={signature.id}>
                            
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => update('signatureId', signature.id)}
                              className={cn(
                                'flex h-full w-full flex-col rounded-[3px] border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                                selected
                                  ? 'border-foreground bg-muted/50'
                                  : 'border-border hover:border-foreground/40',
                              )}
                            >
                              
                              <span className="flex h-14 w-full items-center justify-center overflow-hidden rounded-[2px] bg-[var(--desk)]">
                                
                                <BlobImage
                                  blob={signature.blob}
                                  alt={tr("{0} 서명", [signature.name])}
                                  className="max-h-10 max-w-[85%] bg-background object-contain p-0.5"
                                />
                              </span>
                              <span className="mt-1.5 flex items-center justify-between gap-1">
                                
                                <span className="truncate text-[12px] font-medium">
                                  
                                  {signature.name}
                                </span>
                                {selected ? (
                                  <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                                    
                                    <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>

                <label className="block sm:max-w-xs">
                  
                  <span className="text-xs font-medium text-muted-foreground">{tr("작성일")}</span>
                  <input
                    value={data.date}
                    onChange={(event) => update('date', event.target.value)}
                    placeholder={tr("예: 2026년 12월 25일")}
                    className="field mt-1.5"
                  />
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-[3px] border border-border bg-muted/30 p-3.5">
                  
                  <input
                    type="checkbox"
                    checked={data.consent}
                    onChange={(event) => update('consent', event.target.checked)}
                    className="mt-0.5 size-4 shrink-0 accent-foreground"
                  />
                  <span className="min-w-0">
                    
                    <span className="block text-[14px] font-medium">
                      {tr("위 기재 내용이 사실과 다름없으며, 개인정보 수집·이용에 동의합니다.")}</span>
                    <span className="mt-1 block text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr("입력한 정보는 이 브라우저에만 저장되며, PDF를 만들 때 문서에 포함됩니다. 서버로 전송되지 않습니다.")}</span>
                  </span>
                </label>

                <div className="rounded-[3px] bg-muted/60 p-4">
                  
                  <p className="text-[12px] font-semibold">{tr("생성 전 확인")}</p>
                  <dl className="mt-2 space-y-1.5 text-[12px]">
                    
                    <div className="flex justify-between gap-4">
                      
                      <dt className="text-muted-foreground">{tr("지원 정보")}</dt>
                      <dd className="truncate text-right">
                        
                        {data.company || tr("미입력")} · {data.role || tr("미입력")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      
                      <dt className="text-muted-foreground">{tr("자기소개서")}</dt>
                      <dd className="text-right">{tr("{0} / 4 항목 작성", [ESSAY_FIELDS.filter((field) => data[field.key].trim()).length])}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      
                      <dt className="text-muted-foreground">{tr("서명")}</dt>
                      <dd className="text-right">
                        
                        {selectedSignature ? selectedSignature.name : tr("선택 안 함")}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      
                      <dt className="text-muted-foreground">{tr("작성 확인 동의")}</dt>
                      <dd className="text-right">{data.consent ? tr("동의함") : tr("미동의")}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
              
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((previous) => Math.max(0, previous - 1))}
                disabled={step === 0}
              >
                
                <ArrowLeft aria-hidden="true" className="size-4" />{tr("이전")}</Button>
              <span className="font-mono text-[12px] text-muted-foreground">
                
                {step + 1} / {STEPS.length} · {STEPS[step].hint}
              </span>
              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={() => setStep((previous) => previous + 1)}>
                  {tr("다음")}<ArrowRight aria-hidden="true" className="size-4" />
                </Button>
              ) : (
                <Button type="button" onClick={() => void generate()} disabled={busy}>
                  
                  {busy ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <ShieldCheck aria-hidden="true" className="size-4" />
                  )}{tr("지원서 PDF 생성")}</Button>
              )}
            </div>
          </div>

          {generated ? (
            <ResultCard
              result={generated}
              note={tr("생성된 지원서는 내 문서에 지원서 유형으로 저장됩니다. 자동 다운로드 설정에 따라 파일이 이미 내려받아졌을 수 있습니다.")}
              extra={
                generated.savedDocId ? (
                  <Link
                    href={`/app/validate?doc=${generated.savedDocId}`}
                    className="inline-flex h-7 items-center gap-1.5 rounded-[3px] bg-foreground px-2.5 text-[0.8rem] font-medium text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    {tr("제출 전 검증으로 이동")}<ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>
                ) : null
              }
            />
          ) : null}
        </section>

        <aside aria-label={tr("입사지원서 미리보기")} className="hidden lg:col-span-5 lg:block">
          
          <div className="sticky top-6 rounded-[4px] border border-border">
            
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              
              <p className="eyebrow">{tr("미리보기 · 실제 PDF")}</p>
              <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground">
                
                {generating ? (
                  <>
                    
                    <LoaderCircle aria-hidden="true" className="size-3 animate-spin" />{tr("갱신 중")}</>
                ) : (
                  tr("최신 상태")
                )}
              </span>
            </div>
            {previewPanel}
          </div>
          <p className="mt-2 px-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            {tr("입력하는 대로 실제 PDF가 다시 만들어집니다. 생성되는 지원서와 동일한 파일입니다.")}</p>
        </aside>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={tr("입사지원서 미리보기")}
        description={tr("입력하는 대로 실제 PDF가 다시 만들어집니다.")}
        variant="sheet"
        size="lg"
      >
        
        <div className="rounded-[3px] border border-border bg-[var(--desk)] p-3">
          
          {previewError ? (
            <p className="p-4 text-sm text-muted-foreground">{previewError}</p>
          ) : (
            <PdfPreview bytes={previewBytes} maxWidth={560} label={tr("입사지원서 미리보기")} />
          )}
        </div>
      </Modal>
    </div>
  )
}
