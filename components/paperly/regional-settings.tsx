'use client'

import { useState } from 'react'
import { Segmented } from '@/components/paperly/segmented'
import { getLocale, setLocale, tr, type Locale } from '@/lib/i18n'
import { getPaper, PAPER, setPaper, type PaperSize } from '@/lib/paper'

export function RegionalSettings() {
  const [paper, setPaperState] = useState<PaperSize>(getPaper)

  return (
    <div className="mt-4 space-y-4 rounded-[4px] border border-border p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">{tr('언어')} · Language</p>
        <Segmented<Locale>
          ariaLabel="Language"
          size="sm"
          value={getLocale()}
          onChange={setLocale}
          options={[
            { value: 'ko', label: '한국어' },
            { value: 'en', label: 'English' },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">{tr('기본 용지')}</p>
        <Segmented<PaperSize>
          ariaLabel={tr('기본 용지')}
          size="sm"
          value={paper}
          onChange={(next) => {
            setPaper(next)
            setPaperState(next)
          }}
          options={(Object.keys(PAPER) as PaperSize[]).map((key) => ({
            value: key,
            label: PAPER[key].name,
          }))}
        />
      </div>
    </div>
  )
}
