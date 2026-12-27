import { guideOf } from '../data/hunterTheme.js';
import { LOGO_URL } from '../data/characters.js';

/* AI 질문은 고른 동료와 상관없이 코토가 받는다 — 단추에는 코토 얼굴, 단추가 없을 때는 고른 동료 얼굴 */
const ASK_FACE = guideOf('koto').portrait;

export default function HunterAppHeader({ guideId, section, onHome, onAsk = null }) {
  const guide = guideOf(guideId);
  return <header className="hunter-appbar">
    <button className="hunter-app-brand" onClick={onHome} aria-label="홈으로"><img className="brand-logo" src={LOGO_URL} alt="" aria-hidden="true" /><b><span lang="ja">ことたび</span></b></button>
    <div className="hunter-app-context"><span>{section}</span>{onAsk ? (
        /* 이 화면에서는 떠 있는 단추 대신 상단 코토 얼굴이 「코토에게 물어보기(AI)」를 연다 — 아래 버튼을 안 가린다 */
        <button type="button" className="hunter-app-ask" onClick={onAsk} aria-label="코토에게 물어보기 (AI)">
          <img src={ASK_FACE} alt="코토" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
          <span className="hunter-app-ai" aria-hidden="true">AI</span>
        </button>
      ) : (
        <img key={guide.id} src={guide.portrait} alt={`${guide.name} · 여행 동료`} onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
      )}
    </div>
  </header>;
}
