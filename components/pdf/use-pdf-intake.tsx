'use client'

import { useCallback, useRef, useState } from 'react'
import { Modal } from '@/components/doitgo/modal'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import type { PdfIntake } from '@/lib/pdf/intake'
import { PasswordNeeded } from '@/lib/pdf/password'
import { HwpPasswordNeeded } from '@/lib/hwp/engine'
import { tr } from '@/lib/i18n'

type Prompt = { name: string; message: string; resolve: (password: string | null) => void }

/** 암호가 필요한 파일이면 비밀번호를 묻고 다시 시도합니다. 비밀번호는 저장하지 않습니다. */
export function usePasswordPrompt() {
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [password, setPassword] = useState('')
  const promptRef = useRef<Prompt | null>(null)

  const ask = useCallback(
    (name: string, message: string) =>
      new Promise<string | null>((resolve) => {
        const next = { name, message, resolve }
        promptRef.current = next
        setPassword('')
        setPrompt(next)
      }),
    [],
  )
  const answer = (value: string | null) => {
    promptRef.current?.resolve(value)
    promptRef.current = null
    setPrompt(null)
    setPassword('')
  }

  const withPassword = useCallback(
    async <T,>(name: string, action: (password?: string) => Promise<T>): Promise<T | null> => {
      let value: string | undefined
      for (;;) {
        try {
          return await action(value)
        } catch (error) {
          if (!(error instanceof PasswordNeeded) && !(error instanceof HwpPasswordNeeded)) throw error
          const next = await ask(name, error.message)
          if (next === null) return null
          value = next
        }
      }
    },
    [ask],
  )

  const element = (
    <Modal
      open={prompt !== null}
      onClose={() => answer(null)}
      title={tr("비밀번호 입력")}
      description={prompt ? `${prompt.name} — ${prompt.message}` : undefined}
      size="sm"
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => answer(null)}>{tr("취소")}</Button>
          <Button type="button" size="sm" disabled={!password} onClick={() => answer(password)}>{tr("열기")}</Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (password) answer(password)
        }}
      >
        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">{tr("문서 비밀번호")}</span>
          <input type="password" autoFocus autoComplete="off" className="field mt-1.5" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <p className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("비밀번호는 이 기기 안에서만 쓰고 저장하지 않습니다. 보호를 우회하지 않으므로 올바른 비밀번호가 필요합니다.")}</p>
      </form>
    </Modal>
  )
  return { element, withPassword }
}

/** 여는 순간 손상·암호·전자서명·스캔 여부를 확인합니다. 취소하면 null을 돌려줍니다. */
export function usePdfIntake() {
  const { toast } = useToast()
  const { element, withPassword } = usePasswordPrompt()
  const prepare = useCallback(
    async (file: File): Promise<PdfIntake | null> => {
      const bytes = new Uint8Array(await file.arrayBuffer())
      // PDF 엔진은 커서(약 1MB) 파일을 고른 뒤에 받습니다.
      const { openPdf } = await import('@/lib/pdf/intake')
      const result = await withPassword(file.name, (password) => openPdf(bytes, password))
      if (result && result.notices.length > 0) toast({ title: tr("문서를 확인했습니다"), description: result.notices.join(' ') })
      return result
    },
    [toast, withPassword],
  )
  return { element, prepare }
}
