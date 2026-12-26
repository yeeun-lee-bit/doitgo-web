/**
 * 카카오톡 안에서 열린 화면(인앱 브라우저)을 기기의 기본 브라우저로 넘깁니다.
 *
 * 되풀이를 막는 규칙
 * - 자동 전환은 한 창에서 한 번만 합니다. 표시를 sessionStorage와 window.name 두 곳에 남겨, 한쪽을 못 쓰는 환경에서도 한 번으로 끝납니다.
 * - 바깥 브라우저는 카카오톡 표시(User-Agent)가 없으므로 다시 전환하지 않습니다.
 * - 이 기기에 저장한 문서를 여는 주소(?doc=)는 바깥 브라우저에 그 문서가 없으므로 자동으로 넘기지 않습니다.
 */
export const IN_APP_KEY = 'doitgo.external'

export const isKakao = (agent: string) => /KAKAOTALK/i.test(agent)
export const isAndroid = (agent: string) => /Android/i.test(agent)

/** 카카오톡이 제공하는 바깥 브라우저 열기 주소. iOS와 Android 모두에서 씁니다. */
export const kakaoExternal = (url: string) => `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`

/** Android에서 카카오톡 주소가 막혔을 때 쓰는 기본 브라우저 실행 주소. 특정 브라우저를 지정하지 않습니다. */
export function androidIntent(url: string): string {
  const { protocol, host, pathname, search } = new URL(url)
  return `intent://${host}${pathname}${search}#Intent;scheme=${protocol.replace(':', '')};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
}

/** 자동 전환. 화면을 다 받은 뒤에 넘깁니다. 받는 도중에 넘기면 전환이 막힌 기기에서 화면까지 멈춥니다. */
export const IN_APP_SCRIPT = `(function(){try{
if(!/KAKAOTALK/i.test(navigator.userAgent)||/[?&]doc=/.test(location.search))return;
var k='${IN_APP_KEY}',done=window.name.indexOf(k)>=0;
try{done=done||!!sessionStorage.getItem(k);sessionStorage.setItem(k,'1')}catch(e){}
if(done)return;
window.name=(window.name?window.name+' ':'')+k;
function go(){location.href='kakaotalk://web/openExternal?url='+encodeURIComponent(location.href)}
if(document.readyState==='complete')go();else addEventListener('load',go,{once:true});
}catch(e){}})()`
