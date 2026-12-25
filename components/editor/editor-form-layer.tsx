'use client'

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useEditorStore } from '@/lib/editor/store'
import type { EditorPage, FormValue } from '@/lib/editor/types'
import { toViewRect } from '@/lib/pdf/pdfjs'
import { tr } from '@/lib/i18n'

type Field = {
  id: string
  name: string
  kind: 'text' | 'check' | 'radio' | 'choice'
  value: FormValue
  /** 라디오 단추 하나하나의 값 */
  option?: string
  options?: { value: string; label: string }[]
  multiline?: boolean
  maxLength?: number
  required?: boolean
  label: string
  box: { left: number; top: number; width: number; height: number }
  heightPt: number
}

type Widget = {
  id: string; subtype: string; fieldType?: string; fieldName?: string; fieldValue?: unknown; readOnly?: boolean; hidden?: boolean; rect: number[]
  checkBox?: boolean; radioButton?: boolean; buttonValue?: string; multiLine?: boolean; maxLen?: number; required?: boolean; password?: boolean
  alternativeText?: string; options?: { exportValue: string; displayValue: string }[]
}

/** 원본 PDF에 있는 입력 칸을 화면에서 바로 채웁니다. */
export function EditorFormLayer({ pdfDoc, page, rotation, scale }: { pdfDoc: PDFDocumentProxy; page: EditorPage; rotation: number; scale: number }) {
  const [fields, setFields] = useState<Field[]>([])
  const formValues = useEditorStore((state) => state.formValues)
  const setFormValue = useEditorStore((state) => state.setFormValue)
  const pushHistory = useEditorStore((state) => state.pushHistory)
  const editingRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const proxy = await pdfDoc.getPage(page.sourceIndex + 1)
      const viewport = proxy.getViewport({ scale: 1, rotation })
      const widgets = (await proxy.getAnnotations()) as Widget[]
      if (cancelled) return
      setFields(
        widgets.flatMap((item): Field[] => {
          if (item.subtype !== 'Widget' || !item.fieldName || item.readOnly || item.hidden || item.password) return []
          const kind = item.fieldType === 'Tx' ? 'text' : item.fieldType === 'Ch' ? 'choice' : item.checkBox ? 'check' : item.radioButton ? 'radio' : null
          if (!kind) return []
          const [x0, y0, x1, y1] = toViewRect(viewport, item.rect)
          const [w, h] = [x1 - x0, y1 - y0]
          if (w < 2 || h < 2) return []
          const raw = item.fieldValue
          return [{
            id: item.id, name: item.fieldName, kind, label: item.alternativeText || item.fieldName, required: item.required,
            value: kind === 'check' ? !!raw && raw !== 'Off' : kind === 'radio' ? (raw && raw !== 'Off' ? String(raw) : '') : Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? ''),
            option: item.buttonValue, options: item.options?.map((option) => ({ value: option.exportValue, label: option.displayValue })),
            multiline: item.multiLine, maxLength: item.maxLen || undefined, heightPt: h,
            box: { left: x0 / viewport.width, top: y0 / viewport.height, width: w / viewport.width, height: h / viewport.height },
          }]
        }),
      )
    })().catch(() => {
      // 양식 정보를 읽지 못하면 입력 칸 없이 문서만 보여 줍니다.
    })
    return () => {
      cancelled = true
    }
  }, [pdfDoc, page.sourceIndex, rotation])

  const change = (name: string, value: FormValue) => {
    if (editingRef.current !== name) {
      pushHistory()
      editingRef.current = name
    }
    setFormValue(name, value)
  }

  return (
    <>
      {fields.map((field) => {
        const value = formValues[field.name] ?? field.value
        const style = {
          left: `${field.box.left * 100}%`, top: `${field.box.top * 100}%`, width: `${field.box.width * 100}%`, height: `${field.box.height * 100}%`,
          fontSize: Math.max(8, Math.min(13, field.heightPt * (field.multiline ? 0.4 : 0.6))) * scale,
        }
        const common = {
          'aria-label': field.label, 'data-field': field.name, style, title: field.required ? tr("{0} (필수)", [field.label]) : field.label,
          onPointerDown: (event: React.PointerEvent) => event.stopPropagation(),
          onBlur: () => {
            editingRef.current = null
          },
        }
        const look = 'absolute rounded-none border border-foreground/40 bg-[#f3f3f3] px-[0.25em] text-black outline-none hover:border-foreground focus:border-foreground focus:ring-2 focus:ring-foreground/25'
        if (field.kind === 'text') {
          return field.multiline ? (
            <textarea key={field.id} {...common} value={String(value)} maxLength={field.maxLength} onChange={(event) => change(field.name, event.target.value)} className={`${look} resize-none py-[0.15em]`} />
          ) : (
            <input key={field.id} {...common} type="text" value={String(value)} maxLength={field.maxLength} onChange={(event) => change(field.name, event.target.value)} className={look} />
          )
        }
        if (field.kind === 'choice') {
          const selected = Array.isArray(value) ? (value[0] ?? '') : String(value)
          return (
            <select key={field.id} {...common} value={selected} onChange={(event) => change(field.name, event.target.value ? [event.target.value] : [])} className={look}>
              <option value="">—</option>
              {field.options?.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          )
        }
        const on = field.kind === 'check' ? value === true : value === field.option
        return (
          <button
            key={field.id}
            {...common}
            type="button"
            role={field.kind === 'check' ? 'checkbox' : 'radio'}
            aria-checked={on}
            aria-label={field.kind === 'radio' ? `${field.label}: ${field.option}` : field.label}
            onClick={() => {
              change(field.name, field.kind === 'check' ? !on : (field.option ?? ''))
              editingRef.current = null
            }}
            className={`${look} flex items-center justify-center p-0 ${field.kind === 'radio' ? 'rounded-full' : ''}`}
          >
            {on ? (
              <svg viewBox="0 0 24 24" className="h-[85%] w-[85%]" aria-hidden="true">
                {field.kind === 'check' ? <path d="M4 13 L10 19 L21 5" fill="none" stroke="currentColor" strokeWidth={3} /> : <circle cx="12" cy="12" r="7" />}
              </svg>
            ) : null}
          </button>
        )
      })}
    </>
  )
}
