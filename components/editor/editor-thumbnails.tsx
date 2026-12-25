'use client'

import { useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  FilePlus2,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { useEditorStore } from '@/lib/editor/store'
import type { EditorPage, PageMeta } from '@/lib/editor/types'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

function ControlButton({
  label,
  onClick,
  disabled,
  children,
  wide = false,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-[2px] border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-35',
        wide ? 'px-1 text-[10.5px] sm:px-2 sm:text-[11px]' : 'w-full',
      )}
    >
      
      {children}
    </button>
  )
}

export function EditorThumbnails({
  pdfDoc,
  pageMeta,
  variant,
  onNavigate,
}: {
  pdfDoc: PDFDocumentProxy
  pageMeta: Record<number, PageMeta>
  variant: 'rail' | 'sheet'
  onNavigate?: (pageId: string) => void
}) {
  const pages = useEditorStore((state) => state.pages)
  const activePageId = useEditorStore((state) => state.activePageId)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const movePage = useEditorStore((state) => state.movePage)
  const rotatePage = useEditorStore((state) => state.rotatePage)
  const deletePage = useEditorStore((state) => state.deletePage)
  const duplicatePage = useEditorStore((state) => state.duplicatePage)
  const addBlankPage = useEditorStore((state) => state.addBlankPage)
  const metaOf = (page: EditorPage): PageMeta | undefined => (page.blank ? { ...page.blank, rotate: 0 } : pageMeta[page.sourceIndex])
  /** 앞 페이지와 같은 크기의 빈 페이지를 뒤에 넣습니다. */
  const insertBlank = (page: EditorPage) => {
    const meta = metaOf(page)
    if (!meta) return
    const turned = (meta.rotate + page.rotation) % 180 !== 0
    addBlankPage(page.id, turned ? { width: meta.height, height: meta.width } : { width: meta.width, height: meta.height })
  }
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const navigate = (pageId: string) => {
    setActivePage(pageId)
    onNavigate?.(pageId)
  }

  if (variant === 'sheet') {
    return (
      <ol className="divide-y divide-border border-y border-border">
        
        {pages.map((page, index) => {
          const meta = metaOf(page)
          const rotation = meta ? (((meta.rotate + page.rotation) % 360) + 360) % 360 : 0
          return (
            <li key={page.id} className="flex items-start gap-3 py-3">
              
              <button
                type="button"
                onClick={() => navigate(page.id)}
                aria-label={tr("페이지 {0}로 이동", [index + 1])}
                className={cn(
                  'flex w-[68px] shrink-0 justify-center overflow-hidden rounded-[2px] border bg-background p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  activePageId === page.id ? 'border-foreground' : 'border-border',
                )}
              >
                
                {page.blank ? (
                  <span className="block aspect-[210/297] w-full bg-background" />
                ) : meta ? (
                  <PdfThumbnail
                    document={pdfDoc}
                    pageNumber={page.sourceIndex + 1}
                    width={58}
                    rotation={rotation}
                  />
                ) : null}
              </button>
              <div className="min-w-0 flex-1">
                
                <p className="text-sm font-medium">
                  {tr("페이지")}{' '}{index + 1}
                  {activePageId === page.id ? (
                    <span className="ml-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {tr("현재")}</span>
                  ) : null}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{page.blank ? tr("새 빈 페이지") : tr("원본 {0} · 회전 {1}°", [page.sourceIndex + 1, rotation])}</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  
                  <ControlButton
                    label={tr("페이지 {0} 위로 이동", [index + 1])}
                    disabled={index === 0}
                    onClick={() => movePage(index, index - 1)}
                    wide
                  >
                    
                    <ArrowUp aria-hidden="true" className="size-3.5" />{tr("위")}</ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 아래로 이동", [index + 1])}
                    disabled={index === pages.length - 1}
                    onClick={() => movePage(index, index + 1)}
                    wide
                  >
                    
                    <ArrowDown aria-hidden="true" className="size-3.5" />{tr("아래")}</ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 시계 방향으로 회전", [index + 1])}
                    onClick={() => rotatePage(page.id, 90)}
                    wide
                  >
                    
                    <RotateCw aria-hidden="true" className="size-3.5" />{tr("회전")}</ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 삭제", [index + 1])}
                    disabled={pages.length <= 1}
                    onClick={() => deletePage(page.id)}
                    wide
                  >
                    
                    <Trash2 aria-hidden="true" className="size-3.5" />{tr("삭제")}</ControlButton>
                  <ControlButton label={tr("페이지 {0} 복제", [index + 1])} onClick={() => duplicatePage(page.id)} wide>
                    <Copy aria-hidden="true" className="size-3.5" />{tr("복제")}</ControlButton>
                  <ControlButton label={tr("페이지 {0} 뒤에 빈 페이지 추가", [index + 1])} onClick={() => insertBlank(page)} wide>
                    <FilePlus2 aria-hidden="true" className="size-3.5" />{tr("빈 쪽")}</ControlButton>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      
      <div className="flex items-center justify-between px-3 pb-2 pt-3.5">
        
        <p className="eyebrow">{tr("페이지")}</p>
        <span className="font-mono text-[10px] text-muted-foreground">{pages.length}</span>
      </div>
      <ol className="scroll-slim flex-1 space-y-3 overflow-y-auto px-3 pb-5">
        
        {pages.map((page, index) => {
          const meta = metaOf(page)
          const active = activePageId === page.id
          const rotation = meta ? (((meta.rotate + page.rotation) % 360) + 360) % 360 : 0
          return (
            <li
              key={page.id}
              className={cn(
                'rounded-[2px]',
                dropIndex === index && dragIndex !== null && 'bg-muted/70 ring-1 ring-foreground',
              )}
              onDragOver={(event) => {
                if (dragIndex === null) return
                event.preventDefault()
                setDropIndex(index)
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragIndex !== null && dragIndex !== index) movePage(dragIndex, index)
                setDragIndex(null)
                setDropIndex(null)
              }}
            >
              
              <button
                type="button"
                draggable
                onDragStart={(event) => {
                  setDragIndex(index)
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', String(index))
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setDropIndex(null)
                }}
                onClick={() => navigate(page.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={tr("페이지 {0}로 이동. 위아래로 끌어 순서를 바꿀 수 있습니다.", [index + 1])}
                className={cn(
                  'flex w-full cursor-grab flex-col items-center rounded-[2px] border p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:cursor-grabbing',
                  active
                    ? 'border-foreground bg-background'
                    : 'border-transparent bg-background/60 hover:border-border hover:bg-background',
                )}
              >
                
                <span className="flex justify-center overflow-hidden">
                  
                  {page.blank ? (
                    <span className="block h-[136px] w-24 bg-background" />
                  ) : meta ? (
                    <PdfThumbnail
                      document={pdfDoc}
                      pageNumber={page.sourceIndex + 1}
                      width={96}
                      rotation={rotation}
                      className={cn(!active && 'opacity-85')}
                    />
                  ) : null}
                </span>
                <span className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                  
                  {index + 1}
                  {rotation !== 0 ? <RotateCw aria-hidden="true" className="size-2.5" /> : null}
                </span>
              </button>

              {active ? (
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  
                  <ControlButton
                    label={tr("페이지 {0} 위로 이동", [index + 1])}
                    disabled={index === 0}
                    onClick={() => movePage(index, index - 1)}
                  >
                    
                    <ArrowUp aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 아래로 이동", [index + 1])}
                    disabled={index === pages.length - 1}
                    onClick={() => movePage(index, index + 1)}
                  >
                    
                    <ArrowDown aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 회전", [index + 1])}
                    onClick={() => rotatePage(page.id, 90)}
                  >
                    
                    <RotateCw aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                  <ControlButton
                    label={tr("페이지 {0} 삭제", [index + 1])}
                    disabled={pages.length <= 1}
                    onClick={() => deletePage(page.id)}
                  >
                    
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                  <ControlButton label={tr("페이지 {0} 복제", [index + 1])} onClick={() => duplicatePage(page.id)}>
                    <Copy aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                  <ControlButton label={tr("페이지 {0} 뒤에 빈 페이지 추가", [index + 1])} onClick={() => insertBlank(page)}>
                    <FilePlus2 aria-hidden="true" className="size-3.5" />
                  </ControlButton>
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
