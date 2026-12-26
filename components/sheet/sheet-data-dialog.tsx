'use client'

import { useMemo, useRef, useState } from 'react'
import { Modal } from '@/components/doitgo/modal'
import { Segmented } from '@/components/doitgo/segmented'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { rangeName, type Range } from '@/lib/sheet/refs'
import { SheetSession } from '@/lib/sheet/session'
import { tr } from '@/lib/i18n'

export type DataTool = 'sort' | 'filter' | 'unique' | 'combine'
const select = 'field h-9 w-full py-0'

/** 정렬, 필터, 중복 제거, 자료 합치기. 첫 줄은 머리글로 봅니다. */
export function SheetDataDialog({ session, tool, onTool, area, onClose, run }: { session: SheetSession; tool: DataTool; onTool: (tool: DataTool) => void; area: Range; onClose: () => void; run: (action: () => string) => boolean }) {
  const headers = useMemo(() => session.headers(area), [session, area])
  const current = session.sheet.filter()
  const [column, setColumn] = useState(area.left)
  const [descending, setDescending] = useState(false)
  const [second, setSecond] = useState(-1)
  const [filterColumn, setFilterColumn] = useState(area.left)
  const values = useMemo(() => session.filterValues(area, filterColumn), [session, area, filterColumn])
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [unique, setUnique] = useState<Set<number>>(new Set(headers.map((item) => item.column)))
  const [other, setOther] = useState<{ session: SheetSession; area: Range } | null>(null)
  const [mode, setMode] = useState<'append' | 'lookup'>('append')
  const [keys, setKeys] = useState({ own: area.left, other: 0 })
  const [message, setMessage] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const finish = (action: () => string) => { if (run(action)) onClose() }
  const count = area.bottom - area.top

  const load = async (picked: File) => {
    try {
      if (picked.size > MAX_FILE_SIZE) throw new Error(tr("파일당 50MB 이하만 사용할 수 있습니다."))
      const next = await SheetSession.open(picked.name, new Uint8Array(await picked.arrayBuffer()))
      const filled = next.sheet.filled()
      if (!filled || filled.bottom === filled.top) throw new Error(tr("머리글과 자료가 있는 시트를 찾지 못했습니다."))
      setOther({ session: next, area: filled })
      setKeys({ own: area.left, other: filled.left })
      setMessage(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : tr("파일을 열지 못했습니다"))
    }
  }

  const action = tool === 'sort' ? () => {
    session.sort(area, [{ column, descending }, ...(second >= 0 && second !== column ? [{ column: second, descending: false }] : [])])
    return tr("{0}줄을 정렬했습니다", [count])
  } : tool === 'filter' ? () => {
    const shown = new Map(current && rangeName(current.range) === rangeName(area) ? current.columns : [])
    if (hidden.size === 0) shown.delete(filterColumn)
    else shown.set(filterColumn, values.filter((value) => !hidden.has(value)))
    return tr("{1}줄 가운데 {0}줄만 표시합니다", [session.filter(area, shown), count])
  } : tool === 'unique' ? () => tr("중복된 {0}줄을 지웠습니다", [session.removeDuplicates(area, [...unique])]) : () => {
    const result = session.combine(area, other!.session, other!.area, mode, keys)
    return mode === 'append' ? tr("{0}줄을 붙이고 새 열 {1}개를 더했습니다", [result.rows, result.columns]) : `${tr("{0}줄에서 값을 찾아 열 {1}개를 더했습니다. 찾지 못한 줄 {2}개", [result.rows, result.columns, result.unmatched])}${result.repeated > 0 ? ` · ${tr("기준 값이 겹친 줄 {0}개는 첫 줄만 썼습니다", [result.repeated])}` : ''}`
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={tr("자료 정리")}
      description={tr("{0} 범위 · 첫 줄은 머리글로 봅니다", [rangeName(area)])}
      size="md"
      footer={
        <>
          {tool === 'filter' && current ? <Button type="button" variant="outline" size="sm" className="mr-auto" onClick={() => finish(() => { session.clearFilter(); return tr("필터를 풀었습니다") })}>{tr("필터 풀기")}</Button> : null}
          <Button type="button" variant="outline" size="sm" onClick={onClose}>{tr("취소")}</Button>
          <Button type="button" size="sm" disabled={count < 1 || (tool === 'unique' && unique.size === 0) || (tool === 'combine' && !other) || (tool === 'filter' && hidden.size === values.length)} onClick={() => finish(action)}>{tr("적용")}</Button>
        </>
      }
    >
      <Segmented<DataTool> ariaLabel={tr("자료 정리")} value={tool} onChange={onTool} options={[{ value: 'sort', label: tr("정렬") }, { value: 'filter', label: tr("필터") }, { value: 'unique', label: tr("중복 제거") }, { value: 'combine', label: tr("자료 합치기") }]} />
      <div className="mt-4 space-y-3 text-[14px]">
        {count < 1 ? <p className="text-muted-foreground">{tr("자료가 있는 칸을 고른 뒤 다시 열어 주세요.")}</p> : null}
        {tool === 'sort' ? (
          <>
            <label className="block">{tr("기준 열")}<select className={select} value={column} onChange={(event) => setColumn(Number(event.target.value))}>{headers.map((item) => <option key={item.column} value={item.column}>{item.label}</option>)}</select></label>
            <Segmented ariaLabel={tr("차례")} value={descending ? 'desc' : 'asc'} onChange={(value: 'asc' | 'desc') => setDescending(value === 'desc')} options={[{ value: 'asc', label: tr("오름차순") }, { value: 'desc', label: tr("내림차순") }]} />
            <label className="block">{tr("같은 값일 때")}<select className={select} value={second} onChange={(event) => setSecond(Number(event.target.value))}><option value={-1}>{tr("원래 차례대로")}</option>{headers.map((item) => <option key={item.column} value={item.column}>{item.label}</option>)}</select></label>
          </>
        ) : null}
        {tool === 'filter' ? (
          <>
            <label className="block">{tr("걸러낼 열")}<select className={select} value={filterColumn} onChange={(event) => { setFilterColumn(Number(event.target.value)); setHidden(new Set()) }}>{headers.map((item) => <option key={item.column} value={item.column}>{item.label}</option>)}</select></label>
            {values.length > 1000 ? <p>{tr("값이 1,000가지를 넘어 고를 수 없습니다.")}</p> : (
              <div className="scroll-slim max-h-56 space-y-1 overflow-y-auto rounded-[3px] border border-border p-2">
                <button type="button" className="text-[12px] underline underline-offset-2" onClick={() => setHidden(hidden.size > 0 ? new Set() : new Set(values))}>{hidden.size > 0 ? tr("모두 고르기") : tr("모두 풀기")}</button>
                {values.map((value) => <label key={value} className="flex items-center gap-2"><input type="checkbox" checked={!hidden.has(value)} onChange={() => setHidden((previous) => { const next = new Set(previous); if (!next.delete(value)) next.add(value); return next })} />{value || tr("(빈칸)")}</label>)}
              </div>
            )}
          </>
        ) : null}
        {tool === 'unique' ? (
          <>
            <p>{tr("고른 열의 값이 모두 같은 줄은 첫 줄만 남깁니다.")}</p>
            <div className="space-y-1">{headers.map((item) => <label key={item.column} className="flex items-center gap-2"><input type="checkbox" checked={unique.has(item.column)} onChange={() => setUnique((previous) => { const next = new Set(previous); if (!next.delete(item.column)) next.add(item.column); return next })} />{item.label}</label>)}</div>
          </>
        ) : null}
        {tool === 'combine' ? (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}>{other ? tr("다른 파일 고르기") : tr("합칠 파일 고르기 (XLSX·CSV)")}</Button>
            <input ref={file} data-combine type="file" hidden accept=".xlsx,.csv" onChange={(event) => { const picked = event.target.files?.[0]; event.target.value = ''; if (picked) void load(picked) }} />
            {message ? <p role="alert">{message}</p> : null}
            {other ? (
              <>
                <p className="text-muted-foreground">{other.session.name} · {other.session.sheet.name} · {tr("자료 {0}줄", [other.area.bottom - other.area.top])}</p>
                <Segmented<'append' | 'lookup'> ariaLabel={tr("합치는 방법")} value={mode} onChange={setMode} options={[{ value: 'append', label: tr("아래에 이어 붙이기") }, { value: 'lookup', label: tr("같은 값 찾아 옆에 붙이기") }]} />
                {mode === 'lookup' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label>{tr("이 문서의 기준 열")}<select className={select} value={keys.own} onChange={(event) => setKeys({ ...keys, own: Number(event.target.value) })}>{headers.map((item) => <option key={item.column} value={item.column}>{item.label}</option>)}</select></label>
                    <label>{tr("합칠 파일의 기준 열")}<select className={select} value={keys.other} onChange={(event) => setKeys({ ...keys, other: Number(event.target.value) })}>{other.session.headers(other.area).map((item) => <option key={item.column} value={item.column}>{item.label}</option>)}</select></label>
                  </div>
                ) : <p className="text-muted-foreground">{tr("머리글 이름이 같은 열끼리 맞추고, 없는 열은 오른쪽에 새로 만듭니다. 수식은 계산된 값으로 붙습니다.")}</p>}
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  )
}
