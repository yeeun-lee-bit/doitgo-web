import { cn } from '@/lib/utils'

/** 두잇고의 콧수염 종이 캐릭터. 기존 파비콘을 기반으로 간결하게 표현한 화면용 그림입니다. */
export function Mascot({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={cn('shrink-0', className)}>
      <path d="M18 4h22l14 14v32a10 10 0 0 1-10 10H18A10 10 0 0 1 8 50V14A10 10 0 0 1 18 4z" fill="#fff" stroke="#0c0c0c" strokeWidth="5" strokeLinejoin="round" />
      <path d="M39 5v9a5 5 0 0 0 5 5h9z" fill="#0c0c0c" stroke="#0c0c0c" strokeWidth="3" strokeLinejoin="round" />
      <MascotFace />
    </svg>
  )
}

/** 얼굴만. awake면 눈을 크게 뜨고 콧수염을 들어 올립니다. */
export function MascotFace({ awake = false }: { awake?: boolean }) {
  return (
    <g fill="#0c0c0c">
      <circle cx="22" cy="29" r={awake ? 4.5 : 3.6} className="transition-[r] duration-200" />
      <circle cx="40" cy="29" r={awake ? 4.5 : 3.6} className="transition-[r] duration-200" />
      <path
        className="transition-transform duration-200"
        style={{ transform: awake ? 'translateY(3px)' : undefined }}
        d="M31 40c-2.9-3.4-7.1-3.8-10.1-.8-1.6 1.5-3.1 2-5 1.3 2 5.6 8.8 7.5 15.1 2.4 6.3 5.1 13.1 3.2 15.1-2.4-1.9.7-3.4.2-5-1.3-3-3-7.2-2.6-10.1.8z"
      />
    </g>
  )
}
