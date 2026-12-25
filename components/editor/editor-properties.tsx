'use client'

import { useEffect, useId, useRef } from 'react'
import { AlignCenter, AlignLeft, Copy, Minus, Plus, Trash2 } from 'lucide-react'
import { Segmented } from '@/components/doitgo/segmented'
import { Button } from '@/components/ui/button'
import { DEFAULT_TEXT, useEditorStore } from '@/lib/editor/store'
import {
  TEXT_COLOR_VALUE,
  type Overlay,
  type SignatureOverlay,
  type TextColor,
  type TextOverlay,
} from '@/lib/editor/types'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const COLOR_OPTIONS: { value: TextColor; label: string }[] = [
  { value: 'ink', label: tr("검정") },
  { value: 'gray', label: tr("회색") },
  { value: 'white', label: tr("흰색") },
]

function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-muted-foreground">
      
      {children}
    </label>
  )
}

function TextProperties({
  overlay,
  sessionRef,
  handledTokenRef,
}: {
  overlay: TextOverlay
  sessionRef: { current: boolean }
  /** 이미 처리한 포커스 요청 번호. 요소를 선택만 했을 때 입력칸이 포커스를 가져가지 않게 합니다. */
  handledTokenRef: { current: number }
}) {
  const textareaId = useId()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const focusToken = useEditorStore((state) => state.textFocusToken)
  const pushHistory = useEditorStore((state) => state.pushHistory)
  const patchOverlay = useEditorStore((state) => state.patchOverlay)
  const deleteOverlay = useEditorStore((state) => state.deleteOverlay)
  const duplicateOverlay = useEditorStore((state) => state.duplicateOverlay)

  const beginSession = () => {
    if (!sessionRef.current) {
      pushHistory()
      sessionRef.current = true
    }
  }
  const endSession = () => {
    sessionRef.current = false
  }

  useEffect(() => {
    const element = textareaRef.current
    if (!element) return
    if (focusToken === handledTokenRef.current) return
    handledTokenRef.current = focusToken
    element.dataset.focusRequest = ''
    element.focus()
    // 처음 놓은 안내 문구는 전체를 선택해 바로 덮어쓸 수 있게 합니다.
    const end = element.value.length
    element.setSelectionRange(element.value === DEFAULT_TEXT ? 0 : end, end)
  }, [focusToken, handledTokenRef])

  const apply = (patch: Partial<TextOverlay>) => {
    pushHistory()
    patchOverlay(overlay.id, patch)
  }

  return (
    <div className="space-y-5">
      
      <div>
        
        <FieldLabel htmlFor={textareaId}>{tr("내용")}</FieldLabel>
        <textarea
          id={textareaId}
          ref={textareaRef}
          rows={4}
          value={overlay.text}
          placeholder={tr("문서에 들어갈 텍스트를 입력하세요")}
          onBlur={endSession}
          onChange={(event) => {
            beginSession()
            patchOverlay(overlay.id, { text: event.target.value })
          }}
          className="field-area mt-1.5 min-h-[92px] resize-y"
        />
      </div>

      <div>
        
        <FieldLabel>{tr("글자 크기")}</FieldLabel>
        <div className="mt-1.5 flex items-center justify-between rounded-[3px] border border-input">
          
          <button
            type="button"
            aria-label={tr("글자 크기 줄이기")}
            disabled={overlay.fontSize <= 8}
            onClick={() => apply({ fontSize: Math.max(8, overlay.fontSize - 1) })}
            className="flex h-8 w-9 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
          >
            
            <Minus aria-hidden="true" className="size-3.5" />
          </button>
          <span className="font-mono text-xs tabular-nums">{overlay.fontSize} pt</span>
          <button
            type="button"
            aria-label={tr("글자 크기 키우기")}
            disabled={overlay.fontSize >= 72}
            onClick={() => apply({ fontSize: Math.min(72, overlay.fontSize + 1) })}
            className="flex h-8 w-9 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
          >
            
            <Plus aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-4">
        
        <div>
          
          <FieldLabel>{tr("굵기")}</FieldLabel>
          <Segmented<'regular' | 'bold'>
            ariaLabel={tr("글자 굵기")}
            className="mt-1.5 w-full"
            value={overlay.bold ? 'bold' : 'regular'}
            onChange={(value) => apply({ bold: value === 'bold' })}
            options={[
              { value: 'regular', label: tr("보통") },
              { value: 'bold', label: tr("굵게") },
            ]}
          />
        </div>
        <div>
          
          <FieldLabel>{tr("정렬")}</FieldLabel>
          <Segmented<TextOverlay['align']>
            ariaLabel={tr("텍스트 정렬")}
            className="mt-1.5 w-full"
            value={overlay.align}
            onChange={(value) => apply({ align: value })}
            options={[
              {
                value: 'left',
                label: tr("왼쪽"),
                icon: <AlignLeft aria-hidden="true" className="size-3.5" />,
              },
              {
                value: 'center',
                label: tr("가운데"),
                icon: <AlignCenter aria-hidden="true" className="size-3.5" />,
              },
            ]}
          />
        </div>
      </div>

      <div>
        
        <FieldLabel>{tr("색상")}</FieldLabel>
        <div className="mt-1.5 flex items-center gap-2">
          
          {COLOR_OPTIONS.map((option) => {
            const active = overlay.color === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-label={tr("글자 색상 {0}", [option.label])}
                aria-pressed={active}
                title={option.label}
                onClick={() => apply({ color: option.value })}
                className={cn(
                  'flex size-7 items-center justify-center rounded-full border transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-background'
                    : 'border-border hover:border-foreground/40',
                )}
              >
                
                <span
                  className="block size-4 rounded-full border border-border"
                  style={{ backgroundColor: TEXT_COLOR_VALUE[option.value] }}
                />
              </button>
            )
          })}
          <span className="ml-1 text-xs text-muted-foreground">
            
            {COLOR_OPTIONS.find((option) => option.value === overlay.color)?.label}
          </span>
        </div>
      </div>

      <div>
        
        <div className="flex items-center justify-between">
          
          <FieldLabel htmlFor="overlay-width-text">{tr("박스 너비")}</FieldLabel>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            
            {Math.round(overlay.widthPt)} pt
          </span>
        </div>
        <input
          id="overlay-width-text"
          type="range"
          min={60}
          max={520}
          step={10}
          value={Math.round(overlay.widthPt)}
          onBlur={endSession}
          onPointerUp={endSession}
          onKeyUp={endSession}
          onChange={(event) => {
            beginSession()
            patchOverlay(overlay.id, { widthPt: Number(event.target.value) })
          }}
          className="mt-2 w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
        
        <Button type="button" variant="outline" size="sm" onClick={() => duplicateOverlay(overlay.id)}>
          
          <Copy aria-hidden="true" className="size-3.5" />{tr("복제")}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => deleteOverlay(overlay.id)}>
          
          <Trash2 aria-hidden="true" className="size-3.5" />{tr("삭제")}</Button>
      </div>
    </div>
  )
}

function SignatureProperties({
  overlay,
  sessionRef,
}: {
  overlay: SignatureOverlay
  sessionRef: { current: boolean }
}) {
  const sliderId = useId()
  const pushHistory = useEditorStore((state) => state.pushHistory)
  const patchOverlay = useEditorStore((state) => state.patchOverlay)
  const deleteOverlay = useEditorStore((state) => state.deleteOverlay)
  const duplicateOverlay = useEditorStore((state) => state.duplicateOverlay)

  const beginSession = () => {
    if (!sessionRef.current) {
      pushHistory()
      sessionRef.current = true
    }
  }
  const endSession = () => {
    sessionRef.current = false
  }

  return (
    <div className="space-y-5">
      
      <div>
        
        <FieldLabel>{tr("서명 이미지")}</FieldLabel>
        <div className="mt-1.5 flex h-24 items-center justify-center overflow-hidden rounded-[3px] border border-border bg-[var(--desk)]">
          
          <img
            src={overlay.src}
            alt={overlay.name ? tr("{0} 서명 미리보기", [overlay.name]) : tr("서명 미리보기")}
            className="max-h-16 max-w-[80%] bg-background object-contain p-1"
          />
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{tr("{0}투명 PNG로 문서에 포함됩니다.", [overlay.name ? `${overlay.name} · ` : ''])}</p>
      </div>

      <div>
        
        <div className="flex items-center justify-between">
          
          <FieldLabel htmlFor={sliderId}>{tr("크기")}</FieldLabel>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            
            {Math.round(overlay.widthPt)} pt
          </span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={40}
          max={420}
          step={5}
          value={Math.round(overlay.widthPt)}
          onBlur={endSession}
          onPointerUp={endSession}
          onKeyUp={endSession}
          onChange={(event) => {
            beginSession()
            patchOverlay(overlay.id, { widthPt: Number(event.target.value) })
          }}
          className="mt-2 w-full"
        />
      </div>

      <div className="rounded-[3px] bg-muted/60 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
        {tr("서명은 끌어서 위치를 옮기고, 선택한 뒤 모서리를 끌어 크기를 바꿀 수 있습니다.")}</div>

      <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
        
        <Button type="button" variant="outline" size="sm" onClick={() => duplicateOverlay(overlay.id)}>
          
          <Copy aria-hidden="true" className="size-3.5" />{tr("복제")}</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => deleteOverlay(overlay.id)}>
          
          <Trash2 aria-hidden="true" className="size-3.5" />{tr("삭제")}</Button>
      </div>
    </div>
  )
}

function PropertiesBody({
  overlay,
  onOpenSignaturePicker,
}: {
  overlay: Overlay | null
  onOpenSignaturePicker: () => void
}) {
  const sessionRef = useRef(false)
  const handledTokenRef = useRef(0)
  const pages = useEditorStore((state) => state.pages)
  const overlays = useEditorStore((state) => state.overlays)
  const activePageId = useEditorStore((state) => state.activePageId)
  const setTool = useEditorStore((state) => state.setTool)
  const activeIndex = pages.findIndex((page) => page.id === activePageId)

  if (!overlay) {
    return (
      <div className="space-y-5">
        
        <p className="text-pretty text-[13px] leading-relaxed text-muted-foreground">
          {tr("요소를 선택하면 여기에서 내용과 크기, 색상을 조정할 수 있습니다.")}</p>
        <div className="grid gap-2">
          
          <Button type="button" variant="outline" size="sm" onClick={() => setTool('text')}>
            
            <Plus aria-hidden="true" className="size-3.5" />{tr("텍스트 추가")}</Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenSignaturePicker}>
            
            <Plus aria-hidden="true" className="size-3.5" />{tr("서명 추가")}</Button>
        </div>
        <dl className="border-t border-border pt-3 text-xs">
          
          <div className="flex items-center justify-between py-1.5">
            
            <dt className="text-muted-foreground">{tr("현재 페이지")}</dt>
            <dd className="font-mono">
              
              {activeIndex >= 0 ? activeIndex + 1 : 1} / {pages.length}
            </dd>
          </div>
          <div className="flex items-center justify-between py-1.5">
            
            <dt className="text-muted-foreground">{tr("배치한 요소")}</dt>
            <dd className="font-mono">{tr("{0}개", [overlays.length])}</dd>
          </div>
        </dl>
        <div className="rounded-[3px] bg-muted/60 p-3">
          
          <p className="text-pretty text-[11.5px] leading-relaxed text-muted-foreground">
            {tr("텍스트나 서명 도구를 고른 뒤 문서를 누르면 그 위치에 요소가 배치됩니다. 배치한 요소는 끌어서 옮기고 모서리를 끌어 크기를 바꿉니다.")}</p>
          <p className="mt-2 font-mono text-[10px] uppercase leading-relaxed tracking-[0.08em] text-muted-foreground">
            {tr("Delete 삭제 · Esc 선택 해제 · 방향키 미세 조정")}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      
      <div className="flex items-center justify-between">
        
        <p className="text-sm font-semibold">{overlay.type === 'text' ? tr("텍스트") : tr("서명")}</p>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          
          {overlay.pageId === activePageId || !activePageId
            ? tr("페이지 {0}", [Math.max(activeIndex, 0) + 1])
            : tr("페이지 {0}", [pages.findIndex((page) => page.id === overlay.pageId) + 1])}
        </span>
      </div>
      {overlay.type === 'text' ? (
        <TextProperties overlay={overlay} sessionRef={sessionRef} handledTokenRef={handledTokenRef} />
      ) : (
        <SignatureProperties overlay={overlay} sessionRef={sessionRef} />
      )}
    </div>
  )
}

export function EditorProperties({
  onOpenSignaturePicker,
  showHeader = true,
}: {
  onOpenSignaturePicker: () => void
  showHeader?: boolean
}) {
  const overlays = useEditorStore((state) => state.overlays)
  const selectedId = useEditorStore((state) => state.selectedId)
  const overlay = overlays.find((item) => item.id === selectedId) ?? null

  if (!showHeader) {
    return <PropertiesBody overlay={overlay} onOpenSignaturePicker={onOpenSignaturePicker} />
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      
      <div className="border-b border-border px-4 py-3.5">
        
        <p className="eyebrow">{tr("속성")}</p>
      </div>
      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto p-4">
        
        <PropertiesBody overlay={overlay} onOpenSignaturePicker={onOpenSignaturePicker} />
      </div>
    </div>
  )
}
