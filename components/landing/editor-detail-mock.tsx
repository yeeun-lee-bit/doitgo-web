import { tr, type Locale } from '@/lib/i18n'

function MiniLine({ width }: { width: string }) {
  return <div className={`h-[2px] rounded-full bg-foreground/12 ${width}`} />
}

/** 편집기에서 요소를 선택했을 때의 캔버스와 속성 패널을 확대해 보여 줍니다. */
export function EditorDetailMock({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  return (
    <div
      aria-hidden="true"
      className="frame-shadow overflow-hidden rounded-[6px] border border-border bg-background"
    >
      <div className="flex h-9 items-center justify-between border-b border-border px-3.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
        <span>{t('편집 캔버스')}</span>
        <span className="hidden sm:inline">{t('페이지 2 / 3')}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_190px]">
        <div className="flex justify-center bg-[var(--desk)] px-5 py-8">
          <div className="relative w-full max-w-[292px] bg-background px-[10%] py-[11%] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_14px_30px_-14px_rgba(0,0,0,0.22)]">
            <p className="text-[10px] font-semibold tracking-[0.18em]">{t('표준근로계약서')}</p>
            <div className="mt-3 space-y-1.5">
              <MiniLine width="w-full" />
              <MiniLine width="w-11/12" />
              <MiniLine width="w-4/5" />
            </div>
            <div className="mt-4 space-y-1.5">
              <MiniLine width="w-full" />
              <MiniLine width="w-10/12" />
              <MiniLine width="w-3/4" />
            </div>

            <div className="mt-8">
              <p className="text-[10px] text-muted-foreground">{t('근로자 서명')}</p>
              <div className="relative mt-2 h-[58px] w-[158px] max-w-full border border-dashed border-foreground bg-background">
                <span className="absolute -top-[15px] left-[-1px] bg-foreground px-1.5 py-[2px] font-mono text-[10px] uppercase tracking-wider text-background">
                  {t('서명 · 132pt')}
                </span>
                <svg viewBox="0 0 150 50" className="h-full w-full p-2 text-foreground" fill="none">
                  <path
                    d="M8 36c12-22 22-26 20-10-2 13 7 15 15 2 6-9 11-14 13-5 1 8 6 8 12 0 4-5 8-5 11 0 5 7 15 4 23-8 5-7 10-7 12 1 1 6 8 6 14 2 5-3 10-3 14 4"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="absolute -bottom-[3px] -left-[3px] size-[7px] border border-foreground bg-background" />
                <span className="absolute -right-[3px] -top-[3px] size-[7px] border border-foreground bg-background" />
                <span className="absolute -bottom-[3px] -right-[3px] size-[7px] border border-foreground bg-background" />
                <span className="absolute -left-[3px] -top-[3px] size-[7px] border border-foreground bg-background" />
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">{t('이하은 (서명)')}</p>
            </div>

            <div className="mt-5 space-y-1.5">
              <MiniLine width="w-full" />
              <MiniLine width="w-2/3" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-border p-4 sm:border-l sm:border-t-0">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t('속성')}
            </p>
            <p className="mt-2 text-[12px] font-semibold">{t('서명')}</p>
          </div>
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-muted-foreground">{t('크기')}</span>
                <span className="font-mono">132 pt</span>
              </div>
              <div className="mt-2 h-[3px] w-full rounded-full bg-muted">
                <div className="relative h-full w-[58%] rounded-full bg-foreground">
                  <span className="absolute -right-[5px] -top-[4px] size-[11px] rounded-full border-2 border-foreground bg-background" />
                </div>
              </div>
            </div>
            <div>
              <p className="text-[10.5px] text-muted-foreground">{t('위치')}</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <span className="flex h-7 items-center justify-between border border-border px-2 font-mono text-[10px]">
                  <span className="text-muted-foreground">X</span> 412
                </span>
                <span className="flex h-7 items-center justify-between border border-border px-2 font-mono text-[10px]">
                  <span className="text-muted-foreground">Y</span> 168
                </span>
              </div>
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

      <div className="flex items-center justify-between gap-2 border-t border-border bg-background px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        <span>{t('끌어서 이동 · 모서리를 끌어 크기 조절')}</span>
        <span className="hidden sm:inline">{t('방향키 미세 조정')}</span>
      </div>
    </div>
  )
}
