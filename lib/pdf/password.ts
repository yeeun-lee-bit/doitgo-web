import { tr } from '@/lib/i18n'

export class PasswordNeeded extends Error {
  constructor(
    /** open: 여는 데 필요, permission: 편집 제한 해제에 필요 */
    readonly reason: 'open' | 'permission',
    readonly wrong = false,
  ) {
    super(
      wrong
        ? tr("비밀번호가 맞지 않습니다. 다시 입력해 주세요.")
        : reason === 'open'
          ? tr("암호로 보호된 PDF입니다. 비밀번호를 입력해 주세요.")
          : tr("편집이 제한된 PDF입니다. 문서 작성자가 정한 권한 비밀번호가 필요합니다."),
    )
    this.name = 'PasswordNeeded'
  }
}
