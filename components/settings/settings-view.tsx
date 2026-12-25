'use client'

import Link from 'next/link'
import { useState } from 'react'
import useSWR from 'swr'
import { CloudOff, HardDrive, Info, ShieldCheck, Trash2 } from 'lucide-react'
import { Modal } from '@/components/doitgo/modal'
import { PageHeader } from '@/components/doitgo/page-header'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { APP_VERSION, DATA_RELEASE } from '@/lib/constants'
import {
  mutate,
  revalidateDocuments,
  revalidateSignatures,
  updateSettings,
  useSettings,
} from '@/lib/data'
import {
  clearActivity,
  clearAllLocalData,
  clearDocuments,
  clearSignatures,
  deleteSnapshot,
  getSnapshotState,
  getStorageSummary,
  restoreSnapshot,
} from '@/lib/db'
import { formatBytes, formatDateTime } from '@/lib/format'
import { createBackup, restoreBackup } from '@/lib/backup'
import { downloadBlob } from '@/lib/documents'
import { DEFAULT_SETTINGS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { clearDraftStash } from '@/lib/draft-store'
import { HINT_KEY, LOCALE_KEY, tr } from '@/lib/i18n'
import { PAPER_KEY } from '@/lib/paper'
import { RegionalSettings } from '@/components/doitgo/regional-settings'

type ConfirmKey = 'documents' | 'signatures' | 'activity' | 'all'

function SettingSwitch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      
      <div className="min-w-0">
        
        <p className="text-[14px] font-medium">{label}</p>
        <p className="mt-1 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
          
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          checked ? 'border-foreground bg-foreground' : 'border-input bg-muted',
        )}
      >
        
        <span
          aria-hidden="true"
          className={cn(
            'block size-4 rounded-full transition-transform',
            checked ? 'translate-x-[23px] bg-background' : 'translate-x-[3px] bg-muted-foreground',
          )}
        />
      </button>
    </div>
  )
}

/** 업데이트 직전에 자동으로 만든 복사본 */
function SnapshotPanel() {
  const { toast } = useToast()
  const { data: state } = useSWR('snapshot', () => getSnapshotState(DATA_RELEASE), { revalidateOnFocus: false, shouldRetryOnError: false })
  const [busy, setBusy] = useState(false)
  if (!state || state.status === 'none') return null
  const run = async (action: () => Promise<string>) => {
    setBusy(true)
    try {
      toast({ title: await action(), tone: 'success' })
      await Promise.all([revalidateDocuments(), revalidateSignatures(), mutate('snapshot')])
    } catch (error) {
      toast({ title: tr("작업을 마치지 못했습니다"), description: (error as Error).message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-5 border-t border-border pt-4">
      <p className="text-[14px] font-semibold">{tr("업데이트 전 자동 백업")}</p>
      {state.snapshot ? (
        <>
          <p className="mt-1 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            {tr("새 버전을 처음 연 {0}에 문서 {1}개({2})를 복사해 두었습니다. 되돌리면 그 뒤에 바뀐 내용은 버전 기록에 남고 새로 만든 문서는 유지됩니다.", [formatDateTime(state.snapshot.createdAt), state.snapshot.count, formatBytes(state.snapshot.bytes)])}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { if (window.confirm(tr("업데이트 전 상태로 되돌릴까요?"))) void run(async () => tr("문서 {0}개를 업데이트 전 상태로 되돌렸습니다", [await restoreSnapshot()])) }}>{tr("업데이트 전으로 되돌리기")}</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { if (window.confirm(tr("자동 백업을 지울까요? 지금 문서는 그대로 남습니다."))) void run(async () => { await deleteSnapshot(); return tr("자동 백업을 지웠습니다") }) }}>{tr("자동 백업 지우기")}</Button>
          </div>
        </>
      ) : (
        <p className="mt-1 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("저장 공간이 부족해 자동 백업을 만들지 못했습니다. 위의 ‘백업 파일 내려받기’로 직접 보관해 주세요.")}</p>
      )}
    </div>
  )
}

export function SettingsView() {
  const { toast } = useToast()
  const { data: settings = DEFAULT_SETTINGS } = useSettings()
  const { data: summary } = useSWR('storage-summary', getStorageSummary, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const [confirm, setConfirm] = useState<ConfirmKey | null>(null)
  const [working, setWorking] = useState(false)

  const toggleSetting = async (key: 'autoDownload' | 'logActivity', value: boolean) => {
    try {
      await updateSettings({ [key]: value })
      toast({
        title: value ? tr("설정을 켰습니다") : tr("설정을 껐습니다"),
        description:
          key === 'autoDownload'
            ? tr("PDF를 만들거나 저장할 때 자동으로 내려받습니다.")
            : tr("최근 작업 기록을 이 기기에 저장합니다."),
      })
    } catch {
      toast({ title: tr("설정을 바꾸지 못했습니다"), tone: 'error' })
    }
  }

  const runBackup = async () => {
    setWorking(true)
    try {
      downloadBlob(await createBackup(), `doitgo-backup-${new Date().toLocaleDateString('sv')}.zip`)
      toast({ title: tr("백업 파일을 만들었습니다"), tone: 'success' })
    } catch (error) {
      toast({ title: tr("백업하지 못했습니다"), description: (error as Error).message, tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  const runRestore = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || working) return
    if (!window.confirm(tr("백업 내용을 이 브라우저에 복원할까요? 같은 항목은 덮어씁니다."))) return
    setWorking(true)
    try {
      const result = await restoreBackup(file)
      await Promise.all(
        ['documents', 'signatures', 'activity', 'settings', 'storage-summary'].map((key) => mutate(key)),
      )
      toast({
        title: tr("백업을 복원했습니다"),
        description: tr("문서 {0}개 · 서명 {1}개", [result.documents, result.signatures]),
        tone: 'success',
      })
    } catch (error) {
      toast({ title: tr("복원하지 못했습니다"), description: (error as Error).message, tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  const confirmContent: Record<
    ConfirmKey,
    { title: string; description: string; button: string }
  > = {
    documents: {
      title: tr("문서 모두 삭제"),
      description: tr("이 브라우저에 저장된 문서 {0}개를 모두 삭제합니다. 되돌릴 수 없습니다.", [summary?.documents ?? 0]),
      button: tr("문서 삭제"),
    },
    signatures: {
      title: tr("서명 모두 삭제"),
      description: tr("저장된 서명 {0}개를 모두 삭제합니다. 이미 PDF에 배치한 서명은 유지됩니다.", [summary?.signatures ?? 0]),
      button: tr("서명 삭제"),
    },
    activity: {
      title: tr("작업 기록 삭제"),
      description: tr("최근 작업 기록을 모두 삭제합니다. 저장된 문서와 서명은 그대로 유지됩니다."),
      button: tr("기록 삭제"),
    },
    all: {
      title: tr("모든 로컬 데이터 삭제"),
      description:
        tr("이 브라우저에 저장된 모든 문서, 서명, 작업 기록, 설정이 삭제됩니다. 되돌릴 수 없습니다."),
      button: tr("모두 삭제"),
    },
  }

  const runConfirm = async () => {
    if (!confirm || working) return
    setWorking(true)
    try {
      if (confirm === 'documents') {
        await clearDocuments()
        clearDraftStash((key) => key.includes(':'))
        await revalidateDocuments()
        toast({ title: tr("문서를 모두 삭제했습니다"), tone: 'success' })
      } else if (confirm === 'signatures') {
        await clearSignatures()
        await revalidateSignatures()
        await revalidateDocuments()
        toast({ title: tr("서명을 모두 삭제했습니다"), tone: 'success' })
      } else if (confirm === 'activity') {
        await clearActivity()
        await revalidateDocuments()
        toast({ title: tr("작업 기록을 삭제했습니다"), tone: 'success' })
      } else {
        await clearAllLocalData()
        clearDraftStash()
        // 언어·용지 설정은 localStorage에 있어 함께 지웁니다.
        for (const key of [LOCALE_KEY, PAPER_KEY]) localStorage.removeItem(key)
        sessionStorage.removeItem(HINT_KEY)
        await Promise.all([
          mutate('documents'),
          mutate('signatures'),
          mutate('activity'),
          mutate('settings'),
          mutate('storage-summary'),
        ])
        toast({ title: tr("모든 로컬 데이터를 삭제했습니다"), tone: 'success' })
      }
      setConfirm(null)
    } catch (error) {
      console.error('[DOITGO] clear data failed', error)
      toast({ title: tr("삭제하지 못했습니다"), description: tr("다시 시도해 주세요."), tone: 'error' })
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      
      <PageHeader
        eyebrow="Settings"
        title={tr("설정 및 개인정보")}
        description={tr("저장 공간과 작업 환경, 개인정보 처리 방식을 관리합니다. DOITGO는 파일을 서버로 전송하지 않습니다.")}
      />

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        
        <div className="space-y-10 lg:col-span-7">
          
          <section aria-labelledby="settings-privacy">
            
            <p className="eyebrow">Privacy</p>
            <h2
              id="settings-privacy"
              className="mt-2 text-[20px] font-bold tracking-[-0.03em]"
            >
              {tr("개인정보 처리 방식")}</h2>
            <div className="mt-4 rounded-[4px] border border-border p-4 sm:p-5">
              
              <ul className="space-y-4">
                
                <li className="flex items-start gap-3">
                  
                  <CloudOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <p className="text-pretty text-[14px] leading-relaxed">
                    {tr("파일은 서버로 전송되지 않습니다. PDF 해석, 편집, 변환, 서명, 검증까지 모든 처리가 이 브라우저 안에서 실행됩니다.")}</p>
                </li>
                <li className="flex items-start gap-3">
                  
                  <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <p className="text-pretty text-[14px] leading-relaxed">
                    {tr("계정과 광고용 쿠키·추적 도구가 없습니다. 파일 내용을 분석하거나 광고에 활용하지 않습니다.")}</p>
                </li>
                <li className="flex items-start gap-3">
                  
                  <HardDrive aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <p className="text-pretty text-[14px] leading-relaxed">
                    {tr("내 문서, 서명, 작업 기록은 이 브라우저의 로컬 저장소(IndexedDB)에만 보관됩니다. 브라우저의 사이트 데이터를 지우면 함께 삭제되므로, 중요한 파일은 내려받아 보관하세요.")}</p>
                </li>
                <li className="flex items-start gap-3">
                  
                  <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <p className="text-pretty text-[14px] leading-relaxed text-muted-foreground">
                    {tr("암호가 걸린 문서는 비밀번호를 우회하지 않으며, 보호가 설정된 문서는 검사와 변환이 제한됩니다.")}</p>
                </li>
              </ul>
            </div>
          </section>

          <section aria-labelledby="settings-work">
            
            <p className="eyebrow">Preferences</p>
            <h2 id="settings-work" className="mt-2 text-[20px] font-bold tracking-[-0.03em]">
              {tr("작업 환경")}</h2>
              <RegionalSettings />
            <div className="mt-4 divide-y divide-border rounded-[4px] border border-border px-4 sm:px-5">
              
              <SettingSwitch
                label={tr("자동 다운로드")}
                description={tr("PDF를 만들거나 저장할 때 결과 파일을 기기로 자동으로 내려받습니다. 끄면 내 문서에만 저장됩니다.")}
                checked={settings.autoDownload}
                onChange={(next) => void toggleSetting('autoDownload', next)}
              />
              <SettingSwitch
                label={tr("최근 작업 기록")}
                description={tr("편집, 변환, 서명, 검증 등의 작업 기록을 이 기기에 저장합니다. 끄면 앞으로의 기록이 남지 않습니다.")}
                checked={settings.logActivity}
                onChange={(next) => void toggleSetting('logActivity', next)}
              />
            </div>
          </section>

          <section aria-labelledby="settings-data">
            
            <p className="eyebrow">Data</p>
            <h2 id="settings-data" className="mt-2 text-[20px] font-bold tracking-[-0.03em]">
              {tr("데이터 관리")}</h2>
            <div className="mt-4 rounded-[4px] border border-border p-4 sm:p-5">
              
              <p className="text-pretty text-[14px] leading-relaxed text-muted-foreground">
                {tr("저장된 데이터를 종류별로 삭제할 수 있습니다. 삭제한 데이터는 되돌릴 수 없습니다.")}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!summary || summary.documents === 0}
                  onClick={() => setConfirm('documents')}
                >
                  
                  <Trash2 aria-hidden="true" className="size-3.5" />{tr("문서 모두 삭제")}{summary ? ` (${summary.documents})` : ''}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!summary || summary.signatures === 0}
                  onClick={() => setConfirm('signatures')}
                >
                  
                  <Trash2 aria-hidden="true" className="size-3.5" />{tr("서명 모두 삭제")}{summary ? ` (${summary.signatures})` : ''}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!summary || summary.activity === 0}
                  onClick={() => setConfirm('activity')}
                >
                  
                  <Trash2 aria-hidden="true" className="size-3.5" />{tr("작업 기록 삭제")}{summary ? ` (${summary.activity})` : ''}
                </Button>
              </div>

              <div className="mt-5 border-t border-border pt-4">
                
                <p className="text-[14px] font-semibold">{tr("백업과 복원")}</p>
                <p className="mt-1 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                  {tr("문서·서명·작업 기록·설정을 파일 하나로 내려받습니다(최대 200MB, 암호화되지 않음). 복원하면 같은 항목은 백업 내용으로 덮어쓰고 나머지는 유지합니다.")}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  
                  <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => void runBackup()}>
                    {tr("백업 파일 내려받기")}</Button>
                  <label className="inline-flex h-7 cursor-pointer items-center rounded-[3px] border border-border px-2.5 text-[0.8rem] font-medium hover:bg-muted focus-within:ring-2 focus-within:ring-ring/40">
                    {tr("백업 복원")}<input type="file" accept=".zip,application/zip" className="sr-only" onChange={runRestore} />
                  </label>
                </div>
              </div>

              <SnapshotPanel />

              <div className="mt-5 border-t border-border pt-4">
                
                <p className="text-[14px] font-semibold">{tr("모든 로컬 데이터 삭제")}</p>
                <p className="mt-1 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                  {tr("문서, 서명, 작업 기록, 설정을 한 번에 삭제하고 초기 상태로 되돌립니다.")}</p>
                <button
                  type="button"
                  onClick={() => setConfirm('all')}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-foreground bg-background px-3 text-xs font-semibold transition-colors hover:bg-foreground hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  
                  <Trash2 aria-hidden="true" className="size-3.5" />{tr("모든 로컬 데이터 삭제")}</button>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-8 lg:col-span-5">
          
          <section aria-labelledby="settings-storage">
            
            <p className="eyebrow">Storage</p>
            <h2 id="settings-storage" className="mt-2 text-[20px] font-bold tracking-[-0.03em]">
              {tr("저장 공간")}</h2>
            <dl className="mt-4 divide-y divide-border border-y border-border text-[14px]">
              
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("문서")}</dt>
                <dd className="font-mono">{summary ? tr("{0}개", [summary.documents]) : '—'}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("서명")}</dt>
                <dd className="font-mono">{summary ? tr("{0}개", [summary.signatures]) : '—'}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("작업 기록")}</dt>
                <dd className="font-mono">{summary ? tr("{0}개", [summary.activity]) : '—'}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("문서·서명 용량")}</dt>
                <dd className="font-mono">{summary ? formatBytes(summary.bytes) : '—'}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("브라우저 사용량 / 한도")}</dt>
                <dd className="font-mono">
                  
                  {summary?.quota ? `${formatBytes(summary.usage)} / ${formatBytes(summary.quota)}` : '—'}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              {tr("브라우저가 허용한 저장 공간 안에서 보관됩니다. 공간이 부족하면 브라우저가 오래된 데이터를 정리할 수 있으니, 중요한 문서는 내려받아 보관하세요.")}</p>
          </section>

          <section aria-labelledby="settings-about">
            
            <p className="eyebrow">About</p>
            <h2 id="settings-about" className="mt-2 text-[20px] font-bold tracking-[-0.03em]">
              {tr("DOITGO 정보")}</h2>
            <dl className="mt-4 divide-y divide-border border-y border-border text-[14px]">
              
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("버전")}</dt>
                <dd className="font-mono">{APP_VERSION}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                
                <dt className="text-muted-foreground">{tr("슬로건")}</dt>
                <dd className="font-mono text-[12px] tracking-wide">
                  
                  Do it. On the go.
                </dd>
              </div>
            </dl>
            <ul className="mt-4 space-y-2 text-[14px]">
              
              <li>
                
                <Link href="/privacy" className="underline underline-offset-4">{tr("개인정보처리방침")}</Link>
              </li>
              <li>
                
                <Link href="/terms" className="underline underline-offset-4">{tr("이용약관")}</Link>
              </li>
              <li>
                
                <Link
                  href="/"
                  className="rounded-[2px] text-foreground underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {tr("브랜드 페이지")}</Link>
              </li>
              <li>
                
                <Link
                  href="/#scope"
                  className="rounded-[2px] text-foreground underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {tr("기능별 지원 범위")}</Link>
              </li>
              <li>
                
                <Link
                  href="/#faq"
                  className="rounded-[2px] text-foreground underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  {tr("자주 묻는 질문")}</Link>
              </li>
            </ul>
          </section>
        </aside>
      </div>

      <Modal
        open={confirm !== null}
        onClose={() => {
          if (!working) setConfirm(null)
        }}
        title={confirm ? confirmContent[confirm].title : ''}
        description={confirm ? confirmContent[confirm].description : undefined}
        size="sm"
        footer={
          <>
            
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirm(null)}
              disabled={working}
            >
              {tr("취소")}</Button>
            <Button type="button" size="sm" onClick={() => void runConfirm()} disabled={working}>
              
              {confirm ? confirmContent[confirm].button : tr("삭제")}
            </Button>
          </>
        }
      >
        
        <p className="text-[14px] leading-relaxed text-muted-foreground">
          {tr("작업을 실행하면 이 브라우저에서 즉시 삭제되며 되돌릴 수 없습니다.")}</p>
      </Modal>
    </div>
  )
}
