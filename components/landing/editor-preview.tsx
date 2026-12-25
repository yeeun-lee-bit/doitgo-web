import {
  ImagePlus,
  Minus,
  MousePointer2,
  PenLine,
  Plus,
  Redo2,
  Save,
  Type,
  Undo2,
} from 'lucide-react'
import { tr, type Locale } from '@/lib/i18n'

function MiniPage({ active, index }: { active?: boolean; index: number }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`flex aspect-[210/297] w-full flex-col gap-[3px] border bg-background p-1.5 ${
          active ? 'border-foreground' : 'border-border'
        }`}
      >
        <div className="h-[3px] w-1/2 bg-foreground/70" />
        <div className="h-[2px] w-full bg-foreground/15" />
        <div className="h-[2px] w-11/12 bg-foreground/15" />
        <div className="h-[2px] w-4/5 bg-foreground/15" />
        <div className="mt-1 h-[2px] w-2/3 bg-foreground/25" />
        <div className="h-[2px] w-11/12 bg-foreground/15" />
        <div className="h-[2px] w-3/4 bg-foreground/15" />
        <div className="mt-auto ml-auto h-[6px] w-1/2 border border-foreground/25 bg-background" />
      </div>
      <span className="font-mono text-[9px] leading-none text-muted-foreground">{index}</span>
    </div>
  )
}

function Handle({ position }: { position: 'tl' | 'tr' | 'bl' | 'br' }) {
  const pos = {
    tl: '-left-[3px] -top-[3px]',
    tr: '-right-[3px] -top-[3px]',
    bl: '-bottom-[3px] -left-[3px]',
    br: '-bottom-[3px] -right-[3px]',
  }[position]
  return <span className={`absolute size-[6px] border border-foreground bg-background ${pos}`} />
}

function PropertyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border border-border px-2 py-1.5 text-[10.5px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  )
}

/** 랜딩에 보여 주는 편집기 화면 미리보기. 실제 편집기와 같은 도구·페이지 목록·속성 패널 구성을 보여 줍니다. */
export function EditorPreview({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  return (
    <div
      aria-hidden="true"
      className="frame-shadow overflow-hidden rounded-[6px] border border-border bg-background"
    >
      <div className="flex h-12 items-center gap-2 border-b border-border bg-background px-2.5 sm:gap-3 sm:px-3.5">
        <span className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
          <span className="block h-[7px] w-[7px] rotate-45 border-b border-l border-current" />
        </span>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-[11px] text-foreground">
            {t('2026_상반기_근로계약서.pdf')}
          </span>
          <span className="hidden shrink-0 border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground lg:inline">
            {t('PDF 편집')}
          </span>
        </div>

        <div className="ml-2 hidden items-center gap-0.5 border border-border p-0.5 md:flex">
          <span className="inline-flex h-7 items-center gap-1.5 bg-foreground px-2.5 text-[11px] font-medium text-background">
            <MousePointer2 className="size-3.5" />
            {t('선택')}
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] text-muted-foreground">
            <Type className="size-3.5" />
            {t('텍스트')}
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] text-muted-foreground">
            <PenLine className="size-3.5" />
            {t('서명')}
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] text-muted-foreground">
            <ImagePlus className="size-3.5" />
            {t('이미지')}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-0.5 text-muted-foreground">
          <span className="flex size-7 items-center justify-center">
            <Undo2 className="size-3.5" />
          </span>
          <span className="hidden size-7 items-center justify-center sm:flex">
            <Redo2 className="size-3.5" />
          </span>
          <span className="mx-1 hidden items-center gap-0.5 border border-border p-0.5 sm:flex">
            <span className="flex size-6 items-center justify-center">
              <Minus className="size-3" />
            </span>
            <span className="w-9 text-center font-mono text-[10.5px] text-foreground">100%</span>
            <span className="flex size-6 items-center justify-center">
              <Plus className="size-3" />
            </span>
          </span>
          <span className="ml-1 inline-flex h-7 items-center gap-1.5 bg-foreground px-2.5 text-[11px] font-semibold text-background">
            <Save className="size-3" />
            {t('저장')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[84px_minmax(0,1fr)_196px] lg:grid-cols-[96px_minmax(0,1fr)_220px]">
        <div className="hidden flex-col gap-2.5 border-r border-border bg-muted/40 p-3 md:flex">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            {t('페이지')}
          </p>
          <MiniPage index={1} active />
          <MiniPage index={2} />
          <MiniPage index={3} />
        </div>

        <div className="flex justify-center bg-[var(--desk)] px-4 py-6 sm:px-8 sm:py-9">
          <div className="relative aspect-[210/297] w-full max-w-[420px] bg-background shadow-[0_1px_2px_rgba(0,0,0,0.08),0_18px_38px_-18px_rgba(0,0,0,0.28)]">
            <div className="absolute inset-0 flex flex-col px-[11%] pb-[10%] pt-[10%] text-foreground">
              <p className="text-center text-[13px] font-bold tracking-[0.26em] sm:text-[15px]">
                {t('근로계약서')}
              </p>
              <p className="mt-3 text-[8px] leading-[1.75] text-muted-foreground sm:text-[9.5px]">
                {t("PAPERLY 주식회사(이하 '회사')와 근로자(이하 '근로자')는 다음과 같이 근로계약을 체결한다.")}
              </p>

              <div className="mt-4 space-y-[7px] text-[8px] leading-[1.7] sm:text-[9.5px]">
                <p>
                  <span className="font-semibold">{t('제1조 (계약 기간)')}</span>{' '}
                  {t('계약 기간은 2026년 3월 2일부터 2027년 3월 1일까지로 한다.')}
                </p>
                <p>
                  <span className="font-semibold">{t('제2조 (업무 내용)')}</span>{' '}
                  {t('근로자는 문서 서비스의 기획 및 운영 업무를 담당한다.')}
                </p>
              </div>

              <div className="relative mt-4 border border-dashed border-foreground bg-background px-2 py-[5px] text-[8px] font-medium leading-[1.6] shadow-[0_2px_8px_rgba(0,0,0,0.08)] sm:text-[9.5px]">
                <span className="absolute -top-[17px] left-[-1px] bg-foreground px-1.5 py-[2px] font-mono text-[7px] uppercase tracking-wider text-background">
                  {t('텍스트 · 14pt')}
                </span>
                <Handle position="tl" />
                <Handle position="tr" />
                <Handle position="bl" />
                <Handle position="br" />
                {t('제3조 (임금) 월 3,200,000원으로 하며 매월 25일에 지급한다.')}
              </div>

              <div className="mt-4 space-y-[7px] text-[8px] leading-[1.7] sm:text-[9.5px]">
                <p>
                  <span className="font-semibold">{t('제4조 (휴가)')}</span>{' '}
                  {t('근로자는 관계 법령이 정한 바에 따라 유급휴가를 사용할 수 있다.')}
                </p>
                <p className="text-muted-foreground">
                  {t('본 계약의 내용을 확인하였으며, 각 당사자는 계약서 1부씩을 보관한다.')}
                </p>
              </div>

              <div className="mt-auto flex items-end justify-between pt-4 text-[8px] sm:text-[9.5px]">
                <p className="text-muted-foreground">{t('2026년 3월 2일')}</p>
                <div className="text-right">
                  <p>
                    {t('회사 대표')} <span className="font-semibold">{t('박서준')}</span> {t('(인)')}
                  </p>
                  <p className="mt-1.5 flex items-center justify-end gap-1.5">
                    {t('근로자')} <span className="font-semibold">{t('이하은')}</span>
                    <svg
                      viewBox="0 0 92 30"
                      className="h-[18px] w-[56px] text-foreground sm:h-[22px] sm:w-[66px]"
                      fill="none"
                    >
                      <path
                        d="M4 21c8-14 14-16 13-6-1 8 4 9 9 1 4-6 7-9 8-3 1 5 4 5 8 0 2-3 5-3 7 0 3 4 9 2 14-5 3-4 6-4 7 1 1 4 5 4 9 1"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden flex-col gap-4 border-l border-border bg-background p-4 md:flex">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
              {t('속성')}
            </p>
            <p className="mt-2 text-[12px] font-semibold">{t('텍스트')}</p>
          </div>
          <div className="space-y-2">
            <PropertyRow label={t('글꼴')} value="Pretendard" />
            <PropertyRow label={t('크기')} value="14 pt" />
            <div className="flex items-center justify-between border border-border px-2 py-1.5 text-[10.5px]">
              <span className="text-muted-foreground">{t('굵기')}</span>
              <span className="flex gap-1">
                <span className="bg-foreground px-1.5 py-0.5 text-[9px] text-background">
                  {t('보통')}
                </span>
                <span className="px-1.5 py-0.5 text-[9px] text-muted-foreground">{t('굵게')}</span>
              </span>
            </div>
            <div className="flex items-center justify-between border border-border px-2 py-1.5 text-[10.5px]">
              <span className="text-muted-foreground">{t('색상')}</span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-full bg-foreground" />
                <span className="size-3 rounded-full bg-muted-foreground" />
                <span className="size-3 rounded-full border border-border bg-background" />
              </span>
            </div>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-1.5">
            <span className="flex h-7 items-center justify-center border border-border text-[10.5px]">
              {t('복제')}
            </span>
            <span className="flex h-7 items-center justify-center border border-border text-[10.5px]">
              {t('삭제')}
            </span>
          </div>
        </div>
      </div>

      <div className="flex h-9 items-center justify-between gap-3 border-t border-border bg-background px-3.5 font-mono text-[10px] text-muted-foreground">
        <span>{t('{0} / {1} 페이지', [1, 3])}</span>
        <span className="hidden sm:inline">{t('자동 저장됨 · 이 브라우저 안에서 처리')}</span>
        <span>100%</span>
      </div>
    </div>
  )
}
