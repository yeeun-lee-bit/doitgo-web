'use client'

import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { tr, type Locale } from '@/lib/i18n'

/** 실제 화면을 찍은 그림(scripts/capture-tour.mjs)으로 보여 주는 제품 소개. */
const SHOTS = [
  { id: 'pdf', title: 'PDF 편집기', text: '왼쪽에서 쪽을 고르고, 문서 위에서 바로 고칩니다. 고른 것의 글꼴과 크기는 오른쪽에서 바꿉니다.', alt: 'PDF 지원서를 연 편집기 화면. 왼쪽에 쪽 목록, 가운데에 문서, 오른쪽에 속성 패널이 있습니다.' },
  { id: 'hwp', title: '한글 문서', text: '표와 병합된 칸을 그대로 두고 글자를 고칩니다. 고치지 않은 문단은 원본 그대로 저장합니다.', alt: '한글 지원서 양식을 연 화면. 표 안의 칸을 골라 내용을 고치는 모습입니다.' },
  { id: 'sheet', title: 'Excel', text: '색, 테두리, 숫자 형식을 지키며 셀과 수식을 고칩니다. 합계는 바로 다시 계산합니다.', alt: '정산표를 연 Excel 편집 화면. 셀과 수식 입력줄이 보입니다.' },
] as const

export function ProductTour({ locale }: { locale: Locale }) {
  const [current, setCurrent] = useState(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const t = (text: string) => tr(text, undefined, locale)
  const move = (step: number) => {
    const next = (current + step + SHOTS.length) % SHOTS.length
    setCurrent(next)
    tabs.current[next]?.focus()
  }
  const shot = SHOTS[current]
  return (
    <div>
      <div role="tablist" aria-label={t('실제 화면')} className="grid grid-cols-3 border-b border-border lg:gap-x-10 lg:border-0">
        {SHOTS.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => { tabs.current[index] = node }}
            type="button"
            role="tab"
            id={`tour-tab-${item.id}`}
            aria-selected={index === current}
            aria-controls="tour-panel"
            tabIndex={index === current ? 0 : -1}
            onClick={() => setCurrent(index)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') move(1)
              else if (event.key === 'ArrowLeft') move(-1)
            }}
            className={cn(
              'border-t-2 px-1 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 lg:px-0 lg:pb-8 lg:pt-5 lg:text-left',
              index === current ? 'border-foreground' : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="block text-[15px] font-semibold tracking-[-0.02em] lg:text-[20px]">{t(item.title)}</span>
            <span className="mt-2 hidden text-pretty text-[15px] leading-relaxed text-muted-foreground lg:block">{t(item.text)}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="tour-panel" aria-labelledby={`tour-tab-${shot.id}`}>
        <p className="py-5 text-pretty text-[15px] leading-relaxed text-muted-foreground lg:hidden">{t(shot.text)}</p>
        {/* 휴대전화에는 휴대전화 화면을, 넓은 화면에는 컴퓨터 화면을 보여 줍니다. */}
        <picture key={shot.id}>
          <source media="(min-width: 48rem)" srcSet={`/tour/${shot.id}-${locale}-wide.webp`} width={1600} height={900} />
          <img src={`/tour/${shot.id}-${locale}-narrow.webp`} width={780} height={1560} alt={t(shot.alt)} loading="lazy" decoding="async" className="mx-auto h-auto w-full max-w-[360px] border border-foreground md:max-w-none" />
        </picture>
      </div>
    </div>
  )
}
