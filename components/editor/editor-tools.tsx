'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Check, FormInput, Hash, LoaderCircle, Lock, Minimize2, Replace, ScanText, SquareCheck, SquareDashed, TextCursorInput, Eye,
} from 'lucide-react'
import { Modal } from '@/components/doitgo/modal'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { downloadBytes, pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { useEditorStore } from '@/lib/editor/store'
import type { EditorTool } from '@/lib/editor/types'
import { baseName, formatBytes } from '@/lib/format'
import { compressPdf, type CompressLevel } from '@/lib/pdf/compress'
import { makeSearchable, type OcrLanguage } from '@/lib/pdf/ocr'
import { describePdfError } from '@/lib/pdf/pdfjs'
import { encryptPdf } from '@/lib/pdf/qpdf'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const RIBBON = 'inline-flex h-12 min-w-[46px] shrink-0 xl:min-w-[52px] flex-col items-center justify-center gap-1 whitespace-nowrap rounded-[4px] px-1 text-[12px] xl:px-1.5 font-medium leading-none tracking-[-0.02em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

type Job = 'ocr' | 'compress' | 'lock'

export type ToolButton = { label: string; icon: typeof Check; onClick: () => void; active?: boolean; title: string; popup?: boolean }

export function EditorTools({
  variant, lead = [], docName, exportBytes, onDecor, onFind, onPreview, onDone, previewing,
}: {
  variant: 'bar' | 'sheet'
  /** 도구 모음 맨 앞에 둘 기본 도구 */
  lead?: ToolButton[]
  docName: string
  /** 현재 편집 내용을 반영한 PDF */
  exportBytes: () => Promise<Uint8Array>
  onDecor: () => void
  onFind: () => void
  onPreview: () => void
  /** 시트를 닫습니다 */
  onDone?: () => void
  previewing: boolean
}) {
  const tool = useEditorStore((state) => state.tool)
  const setTool = useEditorStore((state) => state.setTool)
  const decor = useEditorStore((state) => state.decor)
  const [job, setJob] = useState<Job | null>(null)

  const pick = (next: EditorTool) => () => {
    setTool(tool === next ? 'select' : next)
    onDone?.()
  }
  const run = (action: () => void) => () => {
    onDone?.()
    action()
  }
  const groups: ToolButton[][] = [
    [
      { label: tr("본문 수정"), icon: TextCursorInput, onClick: pick('edit-text'), active: tool === 'edit-text', title: tr("원본에 있던 글자를 눌러 고치거나 지웁니다") },
      { label: tr("찾아 바꾸기"), icon: Replace, onClick: run(onFind), title: tr("원본 본문의 글자를 찾아 한 번에 바꿉니다") },
    ],
    [
      { label: tr("체크 표시"), icon: Check, onClick: pick('mark'), active: tool === 'mark', title: tr("체크·동그라미 같은 표시를 넣습니다") },
      { label: tr("개인정보 가림"), icon: SquareDashed, onClick: pick('redact'), active: tool === 'redact', title: tr("끌어서 가릴 부분을 정하면 저장할 때 내용을 완전히 없앱니다") },
      { label: tr("입력 칸"), icon: FormInput, onClick: pick('field-text'), active: tool === 'field-text', title: tr("받는 사람이 채울 수 있는 글자 칸을 만듭니다") },
      { label: tr("체크 칸"), icon: SquareCheck, onClick: pick('field-check'), active: tool === 'field-check', title: tr("받는 사람이 누를 수 있는 체크 칸을 만듭니다") },
    ],
    [
      { label: tr("머리말·쪽 번호"), icon: Hash, onClick: run(onDecor), active: decor !== null, title: tr("머리말, 꼬리말, 쪽 번호, 워터마크") },
      { label: tr("문자 인식"), icon: ScanText, onClick: () => setJob('ocr'), title: tr("스캔 문서를 검색할 수 있는 PDF로 만듭니다") },
      { label: tr("압축"), icon: Minimize2, onClick: () => setJob('compress'), title: tr("사진 용량을 줄입니다") },
      { label: tr("비밀번호"), icon: Lock, onClick: () => setJob('lock'), title: tr("열 때 비밀번호가 필요한 PDF로 내려받습니다") },
    ],
  ]

  return (
    <>
      {variant === 'bar' ? (
        <div role="toolbar" aria-label={tr("문서 도구")} className="scroll-slim hidden h-[60px] shrink-0 items-center overflow-x-auto border-b border-border bg-background px-2 lg:flex">
          {[lead, ...groups].filter((group) => group.length > 0).map((group, index) => (
            <div key={index} className="flex items-center border-r border-border px-1 first:pl-0 xl:px-1.5">
              {group.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  title={item.title}
                  aria-pressed={item.active}
                  aria-haspopup={item.popup ? 'dialog' : undefined}
                  onClick={item.onClick}
                  className={cn(RIBBON, item.active ? 'bg-foreground text-background' : 'text-foreground/80 hover:bg-muted hover:text-foreground')}
                >
                  <item.icon aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
                  {item.label}
                </button>
              ))}
            </div>
          ))}
          <button type="button" onClick={onPreview} disabled={previewing} title={tr("저장될 모습을 원본과 비교합니다")} className={cn(RIBBON, 'ml-1.5 text-foreground/80 hover:bg-muted hover:text-foreground disabled:opacity-50')}>
            {previewing ? <LoaderCircle aria-hidden="true" className="size-[18px] animate-spin" /> : <Eye aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />}
            {tr("최종 미리보기")}
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {[...groups.flat(), { label: tr("최종 미리보기"), icon: Eye, onClick: run(onPreview), active: false, title: tr("저장될 모습을 원본과 비교합니다") }].map((item) => (
            <li key={item.label}>
              <button type="button" onClick={item.onClick} aria-pressed={item.active} className="flex w-full items-center gap-3 px-1 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                <item.icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{item.label}{item.active ? ` · ${tr("사용 중")}` : ''}</span>
                  <span className="block text-xs text-muted-foreground">{item.title}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <JobDialog job={job} docName={docName} exportBytes={exportBytes} onClose={() => { setJob(null); onDone?.() }} />
    </>
  )
}

function JobDialog({ job, docName, exportBytes, onClose }: { job: Job | null; docName: string; exportBytes: () => Promise<Uint8Array>; onClose: () => void }) {
  const router = useRouter()
  const { toast } = useToast()
  const [language, setLanguage] = useState<OcrLanguage>('kor+eng')
  const [level, setLevel] = useState<CompressLevel>('normal')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [progress, setProgress] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const busy = progress !== null

  const close = () => {
    abortRef.current?.abort()
    setMessage(null)
    setPassword('')
    setRepeat('')
    onClose()
  }

  const start = async () => {
    setMessage(null)
    setProgress(tr("현재 편집 내용을 반영하는 중"))
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const bytes = await exportBytes()
      const base = baseName(docName)
      if (job === 'lock') {
        const { output } = await encryptPdf(bytes, password)
        if (!output) throw new Error(tr("비밀번호를 설정하지 못했습니다."))
        downloadBytes(output, `${base} ${tr("(잠금)")}.pdf`)
        toast({ title: tr("비밀번호를 건 PDF를 내려받았습니다"), description: tr("비밀번호를 잊으면 열 수 없습니다. 내 문서에는 저장하지 않았습니다."), tone: 'success' })
        close()
        return
      }
      if (job === 'compress') {
        const result = await compressPdf(bytes, level, (done, total) => setProgress(tr("이미지 {0} / {1} 처리 중", [done, total])))
        if (!result.reduced) {
          setMessage(tr("줄일 수 있는 사진이 없어 파일을 바꾸지 않았습니다. (사진 {0}개는 색이 바뀔 수 있어 건너뜀)", [result.skipped]))
          return
        }
        const saved = await saveOutputDocument({
          name: `${base} ${tr("(압축)")}.pdf`, blob: await pdfBlobFromBytes(result.bytes), kind: 'pdf',
          activity: { type: 'edit', title: base, detail: tr("압축 {0} → {1}", [formatBytes(result.before), formatBytes(result.after)]) },
        })
        toast({ title: tr("용량을 줄였습니다"), description: `${formatBytes(result.before)} → ${formatBytes(result.after)}`, tone: 'success' })
        close()
        router.push(`/editor?doc=${saved.id}`)
        return
      }
      const result = await makeSearchable(bytes, { language, signal: controller.signal, onProgress: (page, total) => setProgress(tr("글자를 읽는 중 {0} / {1}쪽", [page, total])) })
      if (result.recognizedPages === 0) {
        setMessage(tr("모든 쪽에 이미 글자가 있어 인식할 쪽이 없습니다."))
        return
      }
      const saved = await saveOutputDocument({
        name: `${base} (OCR).pdf`, blob: await pdfBlobFromBytes(result.bytes), kind: 'pdf',
        activity: { type: 'edit', title: base, detail: tr("문자 인식 {0}쪽", [result.recognizedPages]) },
      })
      toast({ title: tr("{0}쪽의 글자를 인식했습니다", [result.recognizedPages]), description: tr("엔진 확신도 {0}%. 잘못 읽은 글자가 있을 수 있으니 확인해 주세요.", [result.confidence]), tone: 'success' })
      close()
      router.push(`/editor?doc=${saved.id}`)
    } catch (error) {
      if (!controller.signal.aborted) setMessage(describePdfError(error))
    } finally {
      setProgress(null)
      abortRef.current = null
    }
  }

  const validPassword = password.length >= 6 && password === repeat && /^[\x20-\x7e]+$/.test(password)
  const texts = {
    ocr: [tr("문자 인식(OCR)"), tr("스캔한 쪽의 모양은 그대로 두고 보이지 않는 글자를 얹어, 검색하고 복사할 수 있게 합니다. 결과는 새 문서로 저장됩니다.")],
    compress: [tr("PDF 압축"), tr("사진만 다시 압축하고 글자와 선은 그대로 둡니다. 결과는 새 문서로 저장됩니다.")],
    lock: [tr("비밀번호 설정"), tr("열 때 비밀번호를 묻는 PDF(AES-256)로 내려받습니다. 비밀번호는 저장되지 않습니다.")],
  } as const

  return (
    <Modal
      open={job !== null}
      onClose={close}
      title={job ? texts[job][0] : ''}
      description={job ? texts[job][1] : ''}
      size="md"
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={close}>{busy ? tr("중단") : tr("닫기")}</Button>
          <Button type="button" size="sm" disabled={busy || (job === 'lock' && !validPassword)} onClick={() => void start()}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : null}{tr("시작")}</Button>
        </>
      }
    >
      {job === 'ocr' ? (
        <>
          <Segmented<OcrLanguage> ariaLabel={tr("인식할 언어")} value={language} onChange={setLanguage} options={[{ value: 'kor+eng', label: tr("한국어 + 영어") }, { value: 'eng', label: tr("영어") }]} />
          <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("처음 한 번 인식 엔진(약 9MB)을 내려받습니다. 쪽마다 몇 초씩 걸리며, 손글씨·흐린 스캔·기울어진 문서는 정확도가 크게 떨어집니다.")}</p>
        </>
      ) : null}
      {job === 'compress' ? (
        <>
          <Segmented<CompressLevel> ariaLabel={tr("압축 정도")} value={level} onChange={setLevel} options={[{ value: 'light', label: tr("화질 우선") }, { value: 'normal', label: tr("보통") }, { value: 'strong', label: tr("용량 우선") }]} />
          <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("사진 화질이 낮아지며 되돌릴 수 없습니다. 글자로만 된 문서는 거의 줄지 않습니다.")}</p>
        </>
      ) : null}
      {job === 'lock' ? (
        <div className="grid gap-3">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">{tr("비밀번호 (영문·숫자·기호 6자 이상)")}</span>
            <input type="password" autoComplete="new-password" className="field mt-1.5" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">{tr("비밀번호 다시 입력")}</span>
            <input type="password" autoComplete="new-password" className="field mt-1.5" value={repeat} onChange={(event) => setRepeat(event.target.value)} />
          </label>
        </div>
      ) : null}
      <p role="status" className="mt-3 text-xs font-medium">{progress ?? message ?? ''}</p>
    </Modal>
  )
}
