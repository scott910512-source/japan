import { useCallback, useLayoutEffect, useRef } from 'react';
import { inputGapMs } from '../lib/useHotkeys.js';

/* ★ 새 문제가 막 뜬 직후의 누름은 버린다 ★
 *
 * 맞히면 문제가 저절로 넘어간다. 그 사이에 손가락이 한 번 더 내려오면(답을 확인하려고, 또는 손이 튀어서)
 * 그 누름이 막 뜬 다음 문제의 보기에 들어가 읽지도 않은 문제가 답해진다. lib/tapguard.js는 「같은 자리」만
 * 막아서 다른 보기 자리에 떨어진 누름은 그대로 들어갔다.
 * 그래서 문제가 바뀐 뒤 FRESH_MS 동안은 보기 누름을 받지 않는다. 키보드는 따로 막혀 있다(useHotkeys).
 * 자동 조작(검사)에서는 끈다 — 까닭은 lib/useHotkeys.js inputGapMs에 적었다.
 *
 * 쓰는 법: const tooFresh = useFreshGuard(문제 id); onClick={() => { if (tooFresh()) return; choose(o); }} */
export const FRESH_MS = 450;

export function useFreshGuard(key, ms = FRESH_MS) {
  const since = useRef(0);
  useLayoutEffect(() => { since.current = performance.now(); }, [key]);
  return useCallback(() => inputGapMs() > 0 && performance.now() - since.current < ms, [ms]);
}
