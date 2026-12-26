'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import {
  Copy,
  Download,
  Eye,
  FileText,
  Files,
  FolderPlus,
  History,
  LoaderCircle,
  Pencil,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react'
import { EmptyState } from '@/components/doitgo/empty-state'
import { DocumentPreview } from '@/components/documents/document-preview'
import { Modal } from '@/components/doitgo/modal'
import { PageHeader } from '@/components/doitgo/page-header'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { detectSource, sourceMime } from '@/lib/convert/source'
import { revalidateDocuments, useActivity, useAllDocuments, useFolders } from '@/lib/data'
import { deleteFolder, getStorageSummary, listVersions, MAX_VERSIONS, putFolder } from '@/lib/db'
import { blobFromBytes, changeDocument, downloadBlob, duplicateDocument, removeDocument, saveOutputDocument, updateOutputDocument } from '@/lib/documents'
import { baseName, fileExtension, formatBytes, formatDateTime, formatRelative, sanitizeFilename, uid } from '@/lib/format'
import { openTarget } from '@/lib/open'
import { describePdfError } from '@/lib/pdf/pdfjs'
import {
  ACTIVITY_LABEL,
  DOCUMENT_KIND_LABEL,
  type DocumentKind,
  type DocumentVersion,
  type Folder,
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
  { value: 'file', label: tr("한글·Office") },
  { value: 'report', label: tr("리포트") },
]

/** 보고 있는 칸: 전체, 즐겨찾기, 휴지통 또는 폴더 id */
type Place = 'all' | 'favorite' | 'trash' | (string & {})

const ICON_BUTTON =
  'inline-flex size-7 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

export function DocumentsView() {
  const { toast } = useToast()
  const { data: documents = [], isLoading } = useAllDocuments()
  const { data: folders = [] } = useFolders()
  const { element: passwordPrompt, prepare } = usePdfIntake()
  const fileInput = useRef<HTMLInputElement>(null)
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
  const [place, setPlace] = useState<Place>('all')
  const [previewTarget, setPreviewTarget] = useState<StoredDocument | null>(null)
  const [versionTarget, setVersionTarget] = useState<StoredDocument | null>(null)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [folderDialog, setFolderDialog] = useState<{ folder: Folder | null; name: string } | null>(null)
  const [folderDelete, setFolderDelete] = useState<Folder | null>(null)
  const [emptyTrash, setEmptyTrash] = useState(false)

  const everything = documents ?? []
  const trashed = everything.filter((document) => document.trashedAt)
  const allDocuments = useMemo(
    () =>
      (documents ?? []).filter((document) => {
        if (place === 'trash') return Boolean(document.trashedAt)
        if (document.trashedAt) return false
        if (place === 'favorite') return Boolean(document.favorite)
        return place === 'all' || document.folderId === place
      }),
    [documents, place],
  )
  const currentFolder = (folders ?? []).find((folder) => folder.id === place) ?? null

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
    // 확장자는 파일 형식이므로 이름을 바꿔도 그대로 둡니다.
    const extension = fileExtension(renameTarget.name)
    const typed = sanitizeFilename(renameValue)
    const nextName = extension && fileExtension(typed) !== extension ? `${typed}.${extension}` : typed
    if (nextName === renameTarget.name) {
      setRenameTarget(null)
      return
    }
    await act(() => changeDocument(renameTarget.id, { name: nextName }), tr("이름을 바꿨습니다"), nextName)
    setRenameTarget(null)
  }

  /** 저장소를 바꾸는 작업의 공통 처리. 실패하면 숨기지 않고 알립니다. */
  const act = async (action: () => Promise<unknown>, title: string, description?: string) => {
    if (working) return
    setWorking(true)
    try {
      await action()
      toast({ title, description, tone: 'success' })
    } catch (error) {
      toast({ title: tr("작업을 마치지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  const addFiles = async (files: File[]) => {
    if (working) return
    setWorking(true)
    let added = 0
    for (const file of files.slice(0, 30)) {
      try {
        if (file.size > MAX_FILE_SIZE) throw new Error(tr("파일당 50MB 이하만 사용할 수 있습니다."))
        const bytes = new Uint8Array(await file.arrayBuffer())
        const source = detectSource(file.name, bytes)
        if (!source) throw new Error(tr("지원하지 않는 형식이거나 확장자와 내용이 다릅니다."))
        const pdf = source === 'pdf' ? await prepare(file) : null
        if (source === 'pdf' && !pdf) continue
        const saved = await saveOutputDocument({
          name: file.name, blob: blobFromBytes(pdf?.bytes ?? bytes, sourceMime(source)),
          kind: pdf ? 'pdf' : 'file', pageCount: pdf?.pageCount, download: false, activity: { type: 'open', title: file.name, detail: tr("내 문서에 추가") },
        })
        if (currentFolder) await changeDocument(saved.id, { folderId: currentFolder.id })
        added += 1
      } catch (error) {
        toast({ title: tr("{0} 파일을 추가하지 못했습니다", [file.name]), description: describePdfError(error), tone: 'error' })
      }
    }
    setWorking(false)
    if (added > 0) toast({ title: tr("문서 {0}개를 추가했습니다", [added]), tone: 'success' })
  }

  const showVersions = async (document: StoredDocument) => {
    setVersions(await listVersions(document.id))
    setVersionTarget(document)
  }

  const restoreVersion = async (version: DocumentVersion) => {
    const target = versionTarget
    if (!target) return
    // 되돌리기도 저장의 한 종류라, 지금 내용이 새 버전으로 남습니다.
    await act(async () => {
      await updateOutputDocument(target.id, { blob: version.blob, pageCount: version.pageCount, download: false })
    }, tr("이전 버전으로 되돌렸습니다"), target.name)
    setVersionTarget(null)
  }

  const submitFolder = async () => {
    const name = folderDialog?.name.trim()
    if (!folderDialog || !name) return
    const folder = folderDialog.folder ?? { id: uid('folder'), name, createdAt: Date.now() }
    await act(async () => {
      await putFolder({ ...folder, name })
      await revalidateDocuments()
    }, tr("폴더를 저장했습니다"), name)
    if (!folderDialog.folder) setPlace(folder.id)
    setFolderDialog(null)
  }

  const confirmDelete = async () => {
    if (!deleteTarget || working) return
    setWorking(true)
    try {
      await removeDocument(deleteTarget.id)
      toast({ title: tr("문서를 완전히 삭제했습니다"), description: deleteTarget.name, tone: 'success' })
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
        title={tr("내 문서")}
        description={tr("이 브라우저에 저장된 문서와 최근 작업 기록입니다. 계정이나 클라우드 동기화 없이 이 기기에만 보관됩니다.")}
        actions={
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept=".pdf,.hwp,.hwpx,.docx,.xlsx,.pptx,.txt,.csv"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (files.length > 0) void addFiles(files)
              }}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setFolderDialog({ folder: null, name: '' })}>
              <FolderPlus aria-hidden="true" className="size-3.5" />{tr("새 폴더")}</Button>
            <Button type="button" size="sm" disabled={working} onClick={() => fileInput.current?.click()}>
              {working ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Upload aria-hidden="true" className="size-3.5" />}{tr("파일 추가")}</Button>
          </>
        }
      />
      {passwordPrompt}

      <div className="mt-6 grid gap-6 xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-10">
      <nav aria-label={tr("문서 위치")} className="flex flex-wrap items-center gap-1.5 xl:sticky xl:top-20 xl:flex-col xl:items-stretch xl:gap-0.5 xl:self-start">
        {[
          { id: 'all', label: tr("전체 문서"), count: everything.length - trashed.length },
          { id: 'favorite', label: tr("즐겨찾기"), count: everything.filter((item) => item.favorite && !item.trashedAt).length },
          ...(folders ?? []).map((folder) => ({ id: folder.id, label: folder.name, count: everything.filter((item) => item.folderId === folder.id && !item.trashedAt).length })),
          { id: 'trash', label: tr("휴지통"), count: trashed.length },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={place === item.id}
            onClick={() => setPlace(item.id)}
            className={cn(
              'inline-flex h-8 max-w-52 items-center gap-1.5 rounded-[4px] border px-3 text-[13px] font-medium transition-colors xl:h-9 xl:max-w-none xl:justify-between xl:border-transparent xl:text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
              place === item.id ? 'border-foreground bg-foreground text-background' : 'border-border hover:bg-muted',
            )}
          >
            <span className="truncate">{item.label}</span>
            <span className="font-mono text-[12px] opacity-60">{item.count}</span>
          </button>
        ))}
        {currentFolder ? (
          <span className="ml-auto flex gap-1.5 xl:ml-0 xl:mt-3 xl:flex-col">
            <Button type="button" variant="outline" size="sm" onClick={() => setFolderDialog({ folder: currentFolder, name: currentFolder.name })}>{tr("폴더 이름 바꾸기")}</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setFolderDelete(currentFolder)}>{tr("폴더 삭제")}</Button>
          </span>
        ) : null}
        {place === 'trash' && trashed.length > 0 ? (
          <Button type="button" variant="outline" size="sm" className="ml-auto xl:ml-0 xl:mt-3" onClick={() => setEmptyTrash(true)}>{tr("휴지통 비우기")}</Button>
        ) : null}
      </nav>

      <div className="min-w-0">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        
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
        ) : allDocuments.length === 0 && place !== 'all' ? (
          <EmptyState
            icon={place === 'trash' ? Trash2 : place === 'favorite' ? Star : Files}
            title={place === 'trash' ? tr("휴지통이 비어 있습니다") : place === 'favorite' ? tr("즐겨찾기한 문서가 없습니다") : tr("이 폴더에 문서가 없습니다")}
            description={place === 'trash' ? tr("삭제한 문서는 직접 비울 때까지 여기에 남습니다.") : place === 'favorite' ? tr("문서의 별표를 누르면 여기에 모입니다.") : tr("파일을 추가하거나, 문서 목록에서 폴더를 골라 옮기세요.")}
          />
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
            
            <div className="hidden grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_5rem_19rem] gap-3 px-1 pb-2 md:grid">
              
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
                  className="grid gap-2 py-3.5 md:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_5rem_19rem] md:items-center md:gap-3"
                >
                  
                  <div className="flex min-w-0 items-center gap-3">
                    
                    <button
                      type="button"
                      aria-pressed={Boolean(document.favorite)}
                      aria-label={document.favorite ? tr("{0} 즐겨찾기 해제", [document.name]) : tr("{0} 즐겨찾기", [document.name])}
                      disabled={Boolean(document.trashedAt)}
                      onClick={() => void changeDocument(document.id, { favorite: !document.favorite })}
                      className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      {document.trashedAt ? <FileText aria-hidden="true" className="size-4" /> : <Star aria-hidden="true" className={cn('size-4', document.favorite ? 'fill-current' : 'text-muted-foreground')} />}
                    </button>
                    <span className="min-w-0 flex-1">
                      
                      <button
                        type="button"
                        title={document.name}
                        onClick={() => setPreviewTarget(document)}
                        className="block max-w-full truncate rounded-[2px] text-left text-[14px] font-medium hover:underline hover:underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        {document.name}
                      </button>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[12px] text-muted-foreground md:hidden">
                        
                        <span>{DOCUMENT_KIND_LABEL[document.kind]}</span>
                        {document.pageCount ? <span>{tr("· {0}페이지", [document.pageCount])}</span> : null}
                        <span>· {formatBytes(document.size)}</span>
                        <span>· {formatRelative(document.updatedAt)}</span>
                      </span>
                      <span className="mt-0.5 hidden font-mono text-[12px] text-muted-foreground md:block">
                        
                        {formatRelative(document.updatedAt)}
                      </span>
                    </span>
                  </div>

                  <span className="hidden md:block">
                    
                    <span className="rounded-[2px] border border-border px-1.5 py-0.5 text-[12px] text-muted-foreground">
                      
                      {DOCUMENT_KIND_LABEL[document.kind]}
                    </span>
                  </span>
                  <span className="hidden font-mono text-[12px] text-muted-foreground md:block">
                    
                    {document.pageCount ? `${document.pageCount}p` : '—'}
                  </span>
                  <span className="hidden font-mono text-[12px] text-muted-foreground md:block">
                    
                    {formatBytes(document.size)}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                    
                    {document.trashedAt ? (
                      <>
                        <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => void act(() => changeDocument(document.id, { trashedAt: undefined }), tr("문서를 되돌렸습니다"), document.name)}>
                          <RotateCcw aria-hidden="true" className="size-3.5" />{tr("복원")}</Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(document)}>{tr("완전히 삭제")}</Button>
                      </>
                    ) : (
                      <RowActions
                        document={document}
                        folders={folders ?? []}
                        onPreview={() => setPreviewTarget(document)}
                        onVersions={() => void showVersions(document)}
                        onRename={() => {
                          setRenameTarget(document)
                          setRenameValue(document.name)
                        }}
                        onDuplicate={() => void act(() => duplicateDocument(document), tr("사본을 만들었습니다"), document.name)}
                        onMove={(folderId) => void act(() => changeDocument(document.id, { folderId }), tr("문서를 옮겼습니다"), document.name)}
                        onTrash={() => void act(() => changeDocument(document.id, { trashedAt: Date.now() }), tr("휴지통으로 옮겼습니다"), document.name)}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-muted-foreground">
              
              {hasActiveFilter
                ? tr("{0}개 중 {1}개 표시", [allDocuments.length, visibleDocuments.length])
                : tr("문서 {0}개", [allDocuments.length])}
            </p>
          </>
        )}
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-12">
        
        <section aria-label={tr("최근 작업")} className="lg:col-span-8">
          <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">{tr("최근 작업")}</h2>
          {activity.length === 0 ? (
            <p className="mt-4 rounded-[3px] border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              {tr("아직 작업 기록이 없습니다.")}</p>
          ) : (
            <ol className="mt-4 border-t border-border">
              
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 border-b border-border py-3">
                  
                  <span className="mt-0.5 w-[4.5rem] shrink-0 text-[12px] text-muted-foreground">
                    
                    {ACTIVITY_LABEL[entry.type]}
                  </span>
                  <span className="min-w-0 flex-1">
                    
                    <span className="block truncate text-[14px] font-medium">{entry.title}</span>
                    {entry.detail ? (
                      <span className="mt-0.5 block text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                        
                        {entry.detail}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 shrink-0 font-mono text-[12px] text-muted-foreground">
                    
                    {formatRelative(entry.at)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside aria-label={tr("저장 공간")} className="lg:col-span-4">
          <h2 className="mt-2 text-[20px] font-bold tracking-[-0.03em] sm:text-[22px]">{tr("저장 공간")}</h2>
          <dl className="mt-4 divide-y divide-border border-y border-border text-[14px]">
            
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
              'mt-4 rounded-[3px] bg-muted/60 p-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground',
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

      </div>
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
        <p className="mt-2 text-[12px] text-muted-foreground">{tr("확장자는 바뀌지 않습니다.")}</p>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={tr("완전히 삭제")}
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
        
        <p className="text-[14px] leading-relaxed text-muted-foreground">
          {tr("버전 기록도 함께 지워집니다. 필요한 파일이라면 먼저 복원해 내려받으세요.")}</p>
      </Modal>

      <Modal
        open={previewTarget !== null}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget?.name ?? tr("미리보기")}
        description={previewTarget ? `${formatBytes(previewTarget.size)} · ${formatDateTime(previewTarget.updatedAt)}` : undefined}
        size="lg"
        footer={
          previewTarget ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => downloadBlob(previewTarget.blob, previewTarget.name)}>{tr("내려받기")}</Button>
              <Button type="button" size="sm" onClick={() => setPreviewTarget(null)}>{tr("닫기")}</Button>
            </>
          ) : undefined
        }
      >
        {previewTarget ? <DocumentPreview document={previewTarget} /> : null}
      </Modal>

      <Modal
        open={versionTarget !== null}
        onClose={() => setVersionTarget(null)}
        title={tr("버전 기록")}
        description={tr("같은 문서에 다시 저장할 때마다 바뀌기 전 내용을 최근 {0}개까지 보관합니다.", [MAX_VERSIONS])}
        size="md"
      >
        {versions.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">{tr("아직 이전 버전이 없습니다.")}</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center gap-2 py-2.5 text-[14px]">
                <span className="min-w-0 flex-1">{formatDateTime(version.createdAt)}<span className="ml-2 font-mono text-[12px] text-muted-foreground">{version.pageCount ? `${version.pageCount}p · ` : ''}{formatBytes(version.size)}</span></span>
                <Button type="button" variant="outline" size="sm" onClick={() => versionTarget && downloadBlob(version.blob, `${baseName(versionTarget.name)} ${formatDateTime(version.createdAt).replace(/[:/\\]/g, '-')}.${fileExtension(versionTarget.name)}`)}>{tr("내려받기")}</Button>
                <Button type="button" size="sm" disabled={working} onClick={() => void restoreVersion(version)}>{tr("되돌리기")}</Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal
        open={folderDialog !== null}
        onClose={() => setFolderDialog(null)}
        title={folderDialog?.folder ? tr("폴더 이름 바꾸기") : tr("새 폴더")}
        size="sm"
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setFolderDialog(null)}>{tr("취소")}</Button>
            <Button type="button" size="sm" disabled={!folderDialog?.name.trim() || working} onClick={() => void submitFolder()}>{tr("저장")}</Button>
          </>
        }
      >
        <form onSubmit={(event) => { event.preventDefault(); void submitFolder() }}>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">{tr("폴더 이름")}</span>
            <input autoFocus maxLength={40} className="field mt-1.5" value={folderDialog?.name ?? ''} onChange={(event) => setFolderDialog((current) => (current ? { ...current, name: event.target.value } : current))} />
          </label>
        </form>
      </Modal>

      <Modal
        open={folderDelete !== null}
        onClose={() => setFolderDelete(null)}
        title={tr("폴더 삭제")}
        size="sm"
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setFolderDelete(null)}>{tr("취소")}</Button>
            <Button
              type="button"
              size="sm"
              disabled={working}
              onClick={() => {
                const folder = folderDelete
                if (!folder) return
                setPlace('all')
                setFolderDelete(null)
                void act(async () => {
                  await deleteFolder(folder.id)
                  await revalidateDocuments()
                }, tr("폴더를 삭제했습니다"), folder.name)
              }}
            >{tr("삭제")}</Button>
          </>
        }
      >
        <p className="text-[14px] leading-relaxed text-muted-foreground">{tr("폴더만 지웁니다. 안에 있던 문서는 전체 문서에 그대로 남습니다.")}</p>
      </Modal>

      <Modal
        open={emptyTrash}
        onClose={() => setEmptyTrash(false)}
        title={tr("휴지통 비우기")}
        size="sm"
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setEmptyTrash(false)}>{tr("취소")}</Button>
            <Button
              type="button"
              size="sm"
              disabled={working}
              onClick={() => {
                setEmptyTrash(false)
                void act(async () => {
                  for (const document of trashed) await removeDocument(document.id)
                }, tr("휴지통을 비웠습니다"))
              }}
            >{tr("모두 삭제")}</Button>
          </>
        }
      >
        <p className="text-[14px] leading-relaxed text-muted-foreground">{tr("문서 {0}개와 버전 기록을 이 브라우저에서 완전히 지웁니다. 되돌릴 수 없습니다.", [trashed.length])}</p>
      </Modal>
    </div>
  )
}

function RowActions({ document, folders, onPreview, onVersions, onRename, onDuplicate, onMove, onTrash }: {
  document: StoredDocument
  folders: Folder[]
  onPreview: () => void
  onVersions: () => void
  onRename: () => void
  onDuplicate: () => void
  onMove: (folderId: string | undefined) => void
  onTrash: () => void
}) {
  const target = openTarget(document)
  const actions = [
    { icon: Eye, title: tr("미리보기"), label: tr("{0} 미리보기", [document.name]), run: onPreview },
    { icon: Download, title: tr("내려받기"), label: tr("{0} 내려받기", [document.name]), run: () => downloadBlob(document.blob, document.name) },
    { icon: Pencil, title: tr("이름 바꾸기"), label: tr("{0} 이름 바꾸기", [document.name]), run: onRename },
    { icon: Copy, title: tr("사본 만들기"), label: tr("{0} 사본 만들기", [document.name]), run: onDuplicate },
    { icon: History, title: tr("버전 기록"), label: tr("{0} 버전 기록", [document.name]), run: onVersions },
    { icon: Trash2, title: tr("휴지통으로"), label: tr("{0} 휴지통으로 옮기기", [document.name]), run: onTrash },
  ]
  return (
    <>
      {target ? (
        <Link
          href={target.href}
          className="inline-flex h-7 items-center rounded-[3px] border border-border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {target.label}
        </Link>
      ) : null}
      {actions.map(({ icon: Icon, title, label, run }) => (
        <button key={title} type="button" title={title} aria-label={label} onClick={run} className={ICON_BUTTON}>
          <Icon aria-hidden="true" className="size-3.5" />
        </button>
      ))}
      {folders.length > 0 ? (
        <select
          aria-label={tr("{0} 폴더", [document.name])}
          value={document.folderId ?? ''}
          onChange={(event) => onMove(event.target.value || undefined)}
          className="h-7 w-full max-w-40 rounded-[3px] border border-border bg-background px-1.5 text-[12px] text-muted-foreground"
        >
          <option value="">{tr("폴더 없음")}</option>
          {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
        </select>
      ) : null}
    </>
  )
}
