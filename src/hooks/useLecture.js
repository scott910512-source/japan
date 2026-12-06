import { useEffect, useRef, useState } from 'react';

/* ★ 문법 강의 요약 · 지도 ★ — 코스 자료(문법 강의 147개, 수천 줄)는 홈에서 바로 안 불러온다.
 * 필요할 때 lib/grammarCourse.js를 늦게 불러와서 오늘 줄(다음 강의 · 복습할 강의 수)과 문법 지도 칸을 센다.
 * 기록(review · progress.n3 · progress.grammarUse)이 바뀌면 다시 센다. 못 불러오면 null — 줄은 제목만 보인다. */
export function useLecture({ review, progress, enabled = true, map = false }) {
  const [info, setInfo] = useState(null);
  const latest = useRef({ review, progress });
  latest.current = { review, progress };
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const C = await import('../lib/grammarCourse.js');
        if (!live) return;
        const { review: rv, progress: pg } = latest.current;
        const ctx = { review: rv || {}, n3: pg?.n3 || null, gu: pg?.grammarUse || null };
        setInfo({ ...C.courseSummary(ctx), ...(map ? { sections: C.lectureMap(ctx), states: C.LECTURE_STATES } : {}) });
      } catch { /* 코스 조각을 못 불러와도 화면은 그대로 */ }
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [enabled, map, review, progress?.n3, progress?.grammarUse]);
  return info;
}
