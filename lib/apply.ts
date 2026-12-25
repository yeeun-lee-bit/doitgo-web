import { formatToday } from '@/lib/format'
import { tr } from '@/lib/i18n'

export type EducationEntry = {
  period: string
  school: string
  major: string
  status: string
}

export type CareerEntry = {
  period: string
  company: string
  role: string
  duties: string
}

export type ApplicationData = {
  company: string
  role: string
  employmentType: '신입' | '경력'
  name: string
  birth: string
  phone: string
  email: string
  address: string
  education: EducationEntry[]
  careers: CareerEntry[]
  certificates: string
  growth: string
  motivation: string
  strengths: string
  aspiration: string
  consent: boolean
  signatureId: string | null
  date: string
}

export const ESSAY_FIELDS: { key: EssayKey; label: string; hint: string }[] = [
  {
    key: 'growth',
    label: tr("성장 과정"),
    hint: tr("어떤 환경과 경험이 지금의 나를 만들었는지 간결하게 적어 주세요."),
  },
  {
    key: 'motivation',
    label: tr("지원 동기"),
    hint: tr("이 회사와 이 직무를 선택한 이유를 구체적으로 적어 주세요."),
  },
  {
    key: 'strengths',
    label: tr("직무 강점"),
    hint: tr("직무와 연결되는 강점과 근거가 되는 경험을 적어 주세요."),
  },
  {
    key: 'aspiration',
    label: tr("입사 후 포부"),
    hint: tr("입사 후 이루고 싶은 목표와 기여 방식을 적어 주세요."),
  },
]

export type EssayKey = 'growth' | 'motivation' | 'strengths' | 'aspiration'

export const REQUIRED_APPLICATION_FIELDS: { key: keyof ApplicationData; label: string }[] = [
  { key: 'company', label: tr("지원 회사") },
  { key: 'role', label: tr("지원 직무") },
  { key: 'name', label: tr("성명") },
  { key: 'phone', label: tr("연락처") },
  { key: 'email', label: tr("이메일") },
  { key: 'growth', label: tr("성장 과정") },
  { key: 'motivation', label: tr("지원 동기") },
  { key: 'strengths', label: tr("직무 강점") },
  { key: 'aspiration', label: tr("입사 후 포부") },
]

export function emptyApplication(): ApplicationData {
  return {
    company: '',
    role: '',
    employmentType: '신입',
    name: '',
    birth: '',
    phone: '',
    email: '',
    address: '',
    education: [{ period: '', school: '', major: '', status: '' }],
    careers: [],
    certificates: '',
    growth: '',
    motivation: '',
    strengths: '',
    aspiration: '',
    consent: false,
    signatureId: null,
    date: formatToday(),
  }
}

export const SAMPLE_APPLICATION: ApplicationData = {
  company: tr("PAPERLY 주식회사"),
  role: tr("프로덕트 디자이너"),
  employmentType: '신입',
  name: tr("이하은"),
  birth: '1998.04.12',
  phone: '010-1234-5678',
  email: 'haeun@example.com',
  address: tr("서울특별시 마포구 월드컵북로 123, 4층"),
  education: [
    {
      period: '2017.03 – 2021.02',
      school: tr("한국대학교"),
      major: tr("시각디자인학과"),
      status: tr("졸업"),
    },
  ],
  careers: [
    {
      period: '2021.03 – 2023.06',
      company: tr("스튜디오 페이퍼"),
      role: tr("제품 디자이너"),
      duties: tr("문서 도구의 편집 화면 설계와 디자인 시스템 운영을 담당했습니다."),
    },
  ],
  certificates: tr("GTQ 그래픽기술자격 1급 (2020)\n컴퓨터그래픽스운용기능사 (2019)"),
  growth: tr("어릴 때부터 종이와 양식을 정리하는 일을 좋아했습니다. 대학에서 시각디자인을 공부하며 복잡한 정보를 읽기 쉬운 구조로 바꾸는 일이 제가 잘하는 일이라는 것을 알게 되었습니다. 졸업 프로젝트로 만든 전자서식 도구는 실제로 3개 학과에서 사용했고, 사용자가 설명서 없이도 끝까지 작성할 수 있도록 화면을 다듬는 과정을 경험했습니다. 이 경험은 지금도 양식을 설계할 때 가장 먼저 떠올리는 기준이 되었습니다. 보이는 순서가 곧 이해의 순서라고 믿습니다."),
  motivation: tr("PAPERLY는 편집·서명·변환·검증이 한 흐름으로 이어지는 문서 작업 공간을 만들고 있습니다. 디자이너로서 사용자가 도구를 의식하지 않고 문서에만 집중하게 만드는 일에 기여하고 싶습니다. 특히 모바일에서도 같은 작업 흐름을 유지하는 경험을 설계하고 싶습니다. 모든 처리가 브라우저에서 끝나 파일이 서버로 가지 않는다는 원칙에도 깊이 공감했습니다. 도구가 사용자와 문서 사이에 존재하지 않는 경험을 만드는 일에 함께하고 싶습니다."),
  strengths: tr("첫째, 문제를 화면으로 정리하는 힘이 있습니다. 사용자 인터뷰를 흐름도와 프로토타입으로 정리해 개발자와 같은 그림을 공유했습니다. 둘째, 디테일에 꾸준합니다. 여백과 타이포그래피를 실제 문서 기준으로 검증하며 일관된 디자인 시스템을 유지했습니다. 셋째, 반복되는 작업을 규칙으로 정리하는 것을 좋아합니다. 같은 형식의 문서를 매번 새로 꾸미지 않도록 템플릿과 규칙을 만들고, 결과를 실제 문서로 검증하며 개선했습니다."),
  aspiration: tr("입사 후 1년 안에 문서 편집기의 속성 패널과 모바일 도구 모음을 사용자 피드백을 반영해 개선하고, 3년 안에 디자인 시스템을 문서화해 새 도구가 추가될 때마다 같은 품질이 유지되도록 만들고 싶습니다. 또한 문서 작업을 처음 시작하는 사용자도 설명 없이 따라올 수 있도록 편집기 안의 문구와 상호작용을 꾸준히 다듬고 싶습니다. 사용자가 도구를 잊고 문서에만 집중하는 순간이 제가 만들고 싶은 결과입니다."),
  consent: true,
  signatureId: null,
  date: formatToday(),
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function normalizeEducation(value: unknown): EducationEntry[] {
  if (!Array.isArray(value)) return [{ period: '', school: '', major: '', status: '' }]
  const entries = value
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      period: text(item.period),
      school: text(item.school),
      major: text(item.major),
      status: text(item.status),
    }))
  return entries.length > 0 ? entries : [{ period: '', school: '', major: '', status: '' }]
}

function normalizeCareers(value: unknown): CareerEntry[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      period: text(item.period),
      company: text(item.company),
      role: text(item.role),
      duties: text(item.duties),
    }))
}

export function normalizeApplication(raw: unknown): ApplicationData {
  const base = emptyApplication()
  if (typeof raw !== 'object' || raw === null) return base
  const data = raw as Record<string, unknown>
  return {
    company: text(data.company),
    role: text(data.role),
    employmentType: data.employmentType === '경력' ? '경력' : '신입',
    name: text(data.name),
    birth: text(data.birth),
    phone: text(data.phone),
    email: text(data.email),
    address: text(data.address),
    education: normalizeEducation(data.education),
    careers: normalizeCareers(data.careers),
    certificates: text(data.certificates),
    growth: text(data.growth),
    motivation: text(data.motivation),
    strengths: text(data.strengths),
    aspiration: text(data.aspiration),
    consent: data.consent === true,
    signatureId: typeof data.signatureId === 'string' ? data.signatureId : null,
    date: text(data.date, formatToday()),
  }
}

export function essayText(data: ApplicationData, key: EssayKey): string {
  return data[key] ?? ''
}
