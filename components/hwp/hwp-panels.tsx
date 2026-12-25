'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { BlobImage } from '@/components/doitgo/blob-image'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { useSignatures } from '@/lib/data'
import { activeUserFonts, addUserFonts, canReadInstalledFonts, importInstalledFonts, removeUserFont } from '@/lib/fonts/user-fonts'
import type { FontUse, Picture } from '@/lib/hwp/session'
import { canvasToBytes, releaseCanvas } from '@/lib/pdf/render'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

/** 어떤 이미지든 PNG로 맞추고 너무 크면 줄입니다. */
async function toPicture(blob: Blob, name: string): Promise<Picture> {
  const image = await createImageBitmap(blob)
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  const picture: Picture = { bytes: await canvasToBytes(canvas, 'image/png'), extension: 'png', width: canvas.width, height: canvas.height, name }
  releaseCanvas(canvas)
  image.close()
  return picture
}

export type Placing = { picture: Picture; widthMm: number }

export function StampPanel({ placing, onPlace }: { placing: Placing | null; onPlace: (next: Placing | null) => void }) {
  const { toast } = useToast()
  const { data: signatures = [] } = useSignatures()
  const [width, setWidth] = useState(20)
  const input = useRef<HTMLInputElement>(null)
  const choose = async (blob: Blob, name: string) => {
    try {
      onPlace({ picture: await toPicture(blob, name), widthMm: width })
    } catch {
      toast({ title: tr("이미지를 읽지 못했습니다"), description: tr("PNG 또는 JPG 파일을 사용해 주세요."), tone: 'error' })
    }
  }
  return (
    <div>
      <p className="eyebrow">{tr("서명 · 도장")}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(signatures ?? []).slice(0, 6).map((signature) => (
          <button key={signature.id} type="button" title={signature.name} aria-label={tr("{0} 서명 넣기", [signature.name])} onClick={() => void choose(signature.blob, signature.name)} className="flex h-11 w-[4.5rem] items-center justify-center rounded-[3px] border border-border bg-white p-1 hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            <BlobImage blob={signature.blob} alt="" className="max-h-full max-w-full object-contain" />
          </button>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>{tr("이미지 고르기")}</Button>
        <input ref={input} data-stamp type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void choose(file, file.name) }} />
      </div>
      <label className="mt-2 flex items-center gap-2 text-[12px] text-muted-foreground">
        {tr("너비")}
        <input type="number" min={5} max={150} value={width} onChange={(event) => { const next = Math.max(5, Math.min(150, Number(event.target.value) || 20)); setWidth(next); if (placing) onPlace({ ...placing, widthMm: next }) }} className="field h-7 w-20 py-0" /> mm
      </label>
      {placing ? (
        <p role="status" className="mt-2 rounded-[3px] bg-foreground p-2 text-[12px] text-background">{tr("문서에서 놓을 자리를 누르세요.")}<button type="button" onClick={() => onPlace(null)} className="ml-2 underline underline-offset-2">{tr("취소")}</button></p>
      ) : (
        <p className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("글자 위에 겹쳐 놓이며 글은 밀리지 않습니다. 이미지 도장·서명이며 인증서 전자서명이 아닙니다.")} {(signatures ?? []).length === 0 ? <Link className="underline underline-offset-2" href="/app/signature">{tr("서명 만들기")}</Link> : null}</p>
      )}
    </div>
  )
}

export function FontPanel({ fonts, onChanged }: { fonts: FontUse[]; onChanged: () => void }) {
  const { toast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const missing = fonts.filter((font) => !font.installed)
  const mine = activeUserFonts()
  const run = async (action: () => Promise<string>) => {
    setBusy(true)
    try {
      toast({ title: await action(), tone: 'success' })
      onChanged()
    } catch (error) {
      toast({ title: tr("글꼴을 불러오지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <p className="eyebrow">{tr("글꼴")}</p>
      {missing.length === 0 ? <p className="mt-2 text-[12px] text-muted-foreground">{tr("문서에 쓰인 글꼴이 모두 있습니다.")}</p> : (
        <>
          <p className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px]">{tr("이 기기에 없는 글꼴 {0}개를 비슷한 글꼴로 표시합니다.", [missing.length])}</p>
          <ul className="mt-1.5 max-h-40 space-y-1 overflow-y-auto text-[12px]">
            {missing.map((font) => (
              <li key={font.name} className="flex items-baseline justify-between gap-2"><span className="truncate">{font.name}</span><span className={cn('shrink-0 text-[12px]', font.measured ? 'text-muted-foreground' : 'font-semibold')}>{font.measured ? tr("줄바꿈 유지") : tr("줄바꿈 달라질 수 있음")}</span></li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>{tr("내 글꼴 파일 쓰기")}</Button>
        {missing.length > 0 && canReadInstalledFonts() ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => {
            const added = await importInstalledFonts(missing.map((font) => font.name))
            if (added.length === 0) throw new Error(tr("설치된 글꼴 중에 이 문서의 글꼴이 없습니다."))
            return tr("글꼴 {0}개를 불러왔습니다", [added.length])
          })}>{tr("설치된 글꼴에서 찾기")}</Button>
        ) : null}
      </div>
      <input ref={input} data-font type="file" hidden multiple accept=".ttf,.otf,.ttc" onChange={(event) => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (files.length > 0) void run(async () => {
          const added = await addUserFonts(await Promise.all(files.map(async (file) => ({ bytes: new Uint8Array(await file.arrayBuffer()) }))))
          const locked = added.filter((font) => !font.embeddable)
          return locked.length > 0 ? tr("글꼴을 불러왔습니다. {0}은(는) 문서에 넣는 것이 금지되어 화면 표시에만 씁니다.", [locked.map((font) => font.family).join(', ')]) : tr("글꼴 {0}개를 불러왔습니다", [added.length])
        })
      }} />
      {mine.length > 0 ? (
        <ul className="mt-2 space-y-1 text-[12px]">
          {mine.map((font) => (
            <li key={font.id} className="flex items-center justify-between gap-2"><span className="truncate">{font.family}{font.embeddable ? '' : ` · ${tr("표시 전용")}`}</span><button type="button" aria-label={tr("{0} 글꼴 빼기", [font.family])} onClick={() => void run(async () => { await removeUserFont(font); return tr("글꼴을 뺐습니다") })} className="text-[12px] text-muted-foreground underline underline-offset-2">{tr("빼기")}</button></li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("직접 사용권을 가진 글꼴만 불러오세요. 글꼴은 이 브라우저에만 저장되고 전송되거나 백업 파일에 들어가지 않습니다.")}</p>
    </div>
  )
}
