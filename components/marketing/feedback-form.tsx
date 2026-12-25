'use client'

import { useState } from 'react'
import type { Locale } from '@/lib/i18n'

const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL
const FORM_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL

const TEXT = {
  ko: { heading: '의견 보내기', device: '기기와 브라우저', task: '하려던 작업', result: '어떤 일이 있었나요', mail: '이메일로 보내기', copy: '내용 복사', copied: '복사했습니다.', failed: '복사하지 못했습니다. 직접 선택해 복사해 주세요.', pending: '접수처를 준비 중입니다. 지금은 내용이 자동으로 전송되지 않습니다.', form: '온라인 설문 열기' },
  en: { heading: 'Feedback form', device: 'Device and browser', task: 'What you tried to do', result: 'What happened', mail: 'Send by email', copy: 'Copy text', copied: 'Copied.', failed: "Couldn't copy. Please select and copy the text.", pending: 'A submission channel is being set up. Nothing is sent automatically yet.', form: 'Open the online form' },
}

export function FeedbackForm({ locale }: { locale: Locale }) {
  const t = TEXT[locale]
  const [values, setValues] = useState({ device: '', task: '', result: '' })
  const [status, setStatus] = useState('')
  const body = (['device', 'task', 'result'] as const).map((key) => `${t[key]}:\n${values[key]}`).join('\n\n')
  const button = 'inline-flex h-10 items-center rounded-[3px] border border-foreground px-4 text-[13px] font-semibold'

  return (
    <form className="mt-8 space-y-4" onSubmit={(e) => e.preventDefault()}>
      <h2 className="text-[18px] font-bold">{t.heading}</h2>
      {(['device', 'task', 'result'] as const).map((key) => (
        <label key={key} className="block text-[13px] font-semibold">
          {t[key]}
          <textarea
            rows={key === 'result' ? 4 : 2}
            maxLength={800}
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
            className="mt-1.5 block w-full rounded-[3px] border border-input bg-background p-2.5 text-[14px] font-normal"
          />
        </label>
      ))}
      <div className="flex flex-wrap gap-2">
        {EMAIL ? (
          <a className={button} href={`mailto:${EMAIL}?subject=PAPERLY%20feedback&body=${encodeURIComponent(body)}`}>{t.mail}</a>
        ) : null}
        <button
          type="button"
          className={button}
          onClick={() =>
            navigator.clipboard.writeText(body).then(
              () => setStatus(t.copied),
              () => setStatus(t.failed),
            )
          }
        >
          {t.copy}
        </button>
        {FORM_URL ? <a className={button} href={FORM_URL} rel="noopener noreferrer" target="_blank">{t.form}</a> : null}
      </div>
      {!EMAIL && !FORM_URL ? <p className="text-[12.5px] text-muted-foreground">{t.pending}</p> : null}
      <p role="status" className="text-[12.5px]">{status}</p>
    </form>
  )
}
