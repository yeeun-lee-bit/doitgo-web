'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import useSWR from 'swr'
import {
  Download,
  FileText,
  Files,
  LoaderCircle,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react'
import { EmptyState } from '@/components/paperly/empty-state'
import { Modal } from '@/components/paperly/modal'
import { PageHeader } from '@/components/paperly/page-header'
import { Segmented } from '@/components/paperly/segmented'
import { useToast } from '@/components/paperly/toast'
import { Button } from '@/components/ui/button'
import { revalidateDocuments, useActivity, useDocuments } from '@/lib/data'
import { getStorageSummary, putDocument } from '@/lib/db'
import { downloadBlob, removeDocument } from '@/lib/documents'
import { ensurePdfName, formatBytes, formatRelative } from '@/lib/format'
import {
  ACTIVITY_LABEL,
  DOCUMENT_KIND_LABEL,
  type DocumentKind,
  type StoredDocument,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type Filter = 'all' | DocumentKind
type SortKey = 'updated' | 'name' | 'size'

const FILTER_OPTIONS: { value: Filter; label: string }[] = [
  { value: 'all', label: tr("전체") },
  { value: 'pdf', label: 'PDF' },
  { value: 'application', label: tr("지원서") },
  { value: 'formatted', label: tr("서식 문서") },
  { value: 'converted', label: tr("변환본") },
  { value: 'report', label: tr("리포트") },
]

function openHref(document: StoredDocument): string {
  if (document.kind === 'application') return `/app/validate?doc=${document.id}`
  return `/editor?doc=${document.id}`
}

function openLabel(document: StoredDocument): string {
  if (document.kind === 'application') return tr("검증")
  return tr("편집")
}

export function DocumentsView() {
  const { toast } = useToast()
  const { data: documents = [], isLoading } = useDocuments()
  const { data: activity = [] } = useActivity(10)
  const { data: summary } = useSWR('storage-summary', getStorageSummary, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<SortKey>('updated')
  const [renameTarget, setRenameTarget] = useState<StoredDocument | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<StoredDocument | null>(null)
  const [working, setWorking] = useState(false)

  const allDocuments = documents ?? []

  const visibleDocuments = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return [...allDocuments]
      .filter((document) => (filter === 'all' ? true : document.kind === filter))
      .filter((document) => (keyword ? document.name.toLowerCase().includes(keyword) : true))
      .sort((a, b) => {
        if (sort === 'name') return a.name.localeCompare(b.name, 'ko')
        if (sort === 'size') return b.size - a.size
        return b.updatedAt - a.updatedAt
      })
  }, [allDocuments, filter, query, sort])

  const hasActiveFilter = filter !== 'all' || query.trim() !== ''

  const resetFilters = () => {
    setQuery('')
    setFilter('all')
    setSort('updated')
  }

  const submitRename = async () => {
    if (!renameTarget || working) return
    const nextName = ensurePdfName(renameValue)
    if (nextName === renameTarget.name) {
      setRenameTarget(null)
      return
    }
    setWorking(true)
    try {
      await putDocument({ ...renameTarget, name: nextName, updatedAt: Date.now() })
      await revalidateDocuments()
      toast({ title: tr("이름을 바꿨습니다"), description: nextName, tone: 'success' })
      setRenameTarget(null)
    } catch {
      toast({ title: tr("이름을 바꾸지 못했습니다"), tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || working) return
    setWorking(true)
    try {
      await removeDocument(deleteTarget.id)
      toast({ title: tr("문서를 삭제했습니다"), description: deleteTarget.name, tone: 'success' })
      setDeleteTarget(null)
    } catch {
      toast({ title: tr("문서를 삭제하지 못했습니다"), tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      
      <PageHeader
        eyebrow="Library"
        title={tr("내 문서")}
        description={tr("이 브라우저에 저장된 문서와 최근 작업 기록입니다. 계정이나 클라우드 동기화 없이 이 기기에만 보관됩니다.")}
        actions={
          <Link
            href="/app"
            className="inline-flex h-8 items-center rounded-[3px] border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("새 작업 시작")}</Link>
        }
      />

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        
        <Segmented<Filter>
          ariaLabel={tr("문서 유형")}
          value={filter}
          onChange={(value) => setFilter(value)}
          options={FILTER_OPTIONS}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          
          <div className="relative flex-1 sm:w-60">
            
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={tr("문서 검색")}
              placeholder={tr("문서 이름 검색")}
              className="field pl-8"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            
            <span className="sr-only sm:not-sr-only">{tr("정렬")}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              aria-label={tr("정렬 기준")}
              className="field w-auto"
            >
              
              <option value="updated">{tr("최근 수정순")}</option>
              <option value="name">{tr("이름순")}</option>
              <option value="size">{tr("크기순")}</option>
            </select>
          </label>
        </div>
      </div>

      <div className="mt-5">
        
        {isLoading && allDocuments.length === 0 ? (
          <div className="space-y-2">
            
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-14 animate-pulse rounded-[3px] bg-muted" />
            ))}
          </div>
        ) : allDocuments.length === 0 ? (
          <EmptyState
            icon={Files}
            title={tr("아직 저장한 문서가 없습니다")}
            description={tr("PDF를 열어 편집하거나, 문서 서식·입사지원서 도구로 문서를 만들면 여기에 저장됩니다.")}
            action={
              <Link
                href="/app"
                className="inline-flex h-8 items-center rounded-[3px] bg-foreground px-3 text-xs font-semibold text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {tr("문서 작업 시작")}</Link>
            }
          />
        ) : visibleDocuments.length === 0 ? (
          <EmptyState
            icon={Search}
            title={tr("조건에 맞는 문서가 없습니다")}
            description={tr("검색어나 유형 필터를 바꿔 보세요.")}
            action={
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                {tr("필터 초기화")}</Button>
            }
          />
        ) : (
          <>
            
            <div className="hidden grid-cols-[minmax(0,1fr)_4.5rem_4rem_5.5rem_13rem] gap-3 px-1 pb-2 sm:grid">
              
              {[tr("문서"), tr("유형"), tr("페이지"), tr("크기"), tr("관리")].map((label) => (
                <span key={label} className="eyebrow">
                  
                  {label}
                </span>
              ))}
            </div>
            <ul className="divide-y divide-border border-y border-border">
              
              {visibleDocuments.map((document) => (
                <li
                  key={document.id}
                  className="grid gap-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_4.5rem_4rem_5.5rem_13rem] sm:items-center sm:gap-3"
                >
                  
                  <div className="flex min-w-0 items-center gap-3">
                    
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
                      
                      <FileText aria-hidden="true" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      
                      <span className="block truncate text-[13.5px] font-medium" title={document.name}>
                        
                        {document.name}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[10px] text-muted-foreground sm:hidden">
                        
                        <span>{DOCUMENT_KIND_LABEL[document.kind]}</span>
                        {document.pageCount ? <span>{tr("· {0}페이지", [document.pageCount])}</span> : null}
                        <span>· {formatBytes(document.size)}</span>
                        <span>· {formatRelative(document.updatedAt)}</span>
                      </span>
                      <span className="mt-0.5 hidden font-mono text-[10px] text-muted-foreground sm:block">
                        
                        {formatRelative(document.updatedAt)}
                      </span>
                    </span>
                  </div>

                  <span className="hidden sm:block">
                    
                    <span className="rounded-[2px] border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                      
                      {DOCUMENT_KIND_LABEL[document.kind]}
                    </span>
                  </span>
                  <span className="hidden font-mono text-[11px] text-muted-foreground sm:block">
                    
                    {document.pageCount ? `${document.pageCount}p` : '—'}
                  </span>
                  <span className="hidden font-mono text-[11px] text-muted-foreground sm:block">
                    
                    {formatBytes(document.size)}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                    
                    <Link
                      href={openHref(document)}
                      className="inline-flex h-7 items-center rounded-[3px] border border-border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      {openLabel(document)}
                    </Link>
                    <button
                      type="button"
                      aria-label={tr("{0} 내려받기", [document.name])}
                      title={tr("내려받기")}
                      onClick={() => downloadBlob(document.blob, document.name)}
                      className="inline-flex size-7 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Download aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr("{0} 이름 바꾸기", [document.name])}
                      title={tr("이름 바꾸기")}
                      onClick={() => {
                        setRenameTarget(document)
                        setRenameValue(document.name)
                      }}
                      className="inline-flex size-7 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr("{0} 삭제", [document.name])}
                      title={tr("삭제")}
                      onClick={() => setDeleteTarget(document)}
                      className="inline-flex size-7 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted-foreground">
              
              {hasActiveFilter
                ? tr("{0}개 중 {1}개 표시", [allDocuments.length, visibleDocuments.length])
                : tr("문서 {0}개", [allDocuments.length])}
            </p>
          </>
        )}
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        
        <section aria-label={tr("최근 작업")} className="lg:col-span-8">
          
          <p className="eyebrow">Activity</p>
          <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">{tr("최근 작업")}</h2>
          {activity.length === 0 ? (
            <p className="mt-4 rounded-[3px] border border-dashed border-border px-3 py-4 text-[12px] leading-relaxed text-muted-foreground">
              {tr("아직 작업 기록이 없습니다.")}</p>
          ) : (
            <ol className="mt-4 border-t border-border">
              
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 border-b border-border py-3">
                  
                  <span className="mt-0.5 w-[4.5rem] shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    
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
        </section>

        <aside aria-label={tr("저장 공간")} className="lg:col-span-4">
          
          <p className="eyebrow">Storage</p>
          <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">{tr("저장 공간")}</h2>
          <dl className="mt-4 divide-y divide-border border-y border-border text-[13px]">
            
            <div className="flex items-center justify-between py-2.5">
              
              <dt className="text-muted-foreground">{tr("문서")}</dt>
              <dd className="font-mono">{summary ? tr("{0}개", [summary.documents]) : <LoaderCircle className="size-3 animate-spin" />}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              
              <dt className="text-muted-foreground">{tr("서명")}</dt>
              <dd className="font-mono">{summary ? tr("{0}개", [summary.signatures]) : '—'}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              
              <dt className="text-muted-foreground">{tr("문서 용량")}</dt>
              <dd className="font-mono">{summary ? formatBytes(summary.bytes) : '—'}</dd>
            </div>
          </dl>
          <div
            className={cn(
              'mt-4 rounded-[3px] bg-muted/60 p-3 text-[12px] leading-relaxed text-muted-foreground',
            )}
          >
            {tr("저장된 문서는 이 브라우저에만 남습니다. 브라우저의 사이트 데이터를 지우면 함께 삭제됩니다.")}<Link
              href="/app/settings"
              className="ml-1 text-foreground underline underline-offset-2 hover:text-muted-foreground"
            >
              {tr("설정 및 개인정보")}</Link>
          </div>
        </aside>
      </div>

      <Modal
        open={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        title={tr("문서 이름 바꾸기")}
        description={tr("내 문서에서만 바뀌며, 파일 내용은 변경되지 않습니다.")}
        size="sm"
        footer={
          <>
            
            <Button type="button" variant="outline" size="sm" onClick={() => setRenameTarget(null)}>
              {tr("취소")}</Button>
            <Button type="button" size="sm" onClick={() => void submitRename()} disabled={working}>
              {tr("저장")}</Button>
          </>
        }
      >
        
        <label className="block">
          
          <span className="text-xs font-medium text-muted-foreground">{tr("문서 이름")}</span>
          <input
            autoFocus
            value={renameValue}
            maxLength={120}
            onChange={(event) => setRenameValue(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault()
                void submitRename()
              }
            }}
            className="field mt-1.5"
          />
        </label>
        <p className="mt-2 text-[11px] text-muted-foreground">{tr(".pdf 확장자는 자동으로 붙습니다.")}</p>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={tr("문서 삭제")}
        description={
          deleteTarget
            ? tr("「{0}」 문서를 이 브라우저에서 삭제합니다. 되돌릴 수 없습니다.", [deleteTarget.name])
            : undefined
        }
        size="sm"
        footer={
          <>
            
            <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              {tr("취소")}</Button>
            <Button type="button" size="sm" onClick={() => void confirmDelete()} disabled={working}>
              {tr("삭제")}</Button>
          </>
        }
      >
        
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {tr("필요한 파일이라면 먼저 ‘내려받기’로 기기에 보관하세요.")}</p>
      </Modal>
    </div>
  )
}
