/* 계정(서버)에 올라가는 기록이 칸마다 얼마나 큰가 — 설정 → 기록 백업 「계정 저장 용량」.
 * 동기화는 이 칸들을 한 줄에 실어 오간다(lib/sync.js · lib/devicesync.js). 어느 칸이 큰지 알아야 줄일 데를 고른다.
 * 크기는 이 기기에 저장된 글자를 UTF-8 바이트로 센 것 — 서버의 jsonb와 몇 %쯤 다를 수 있다. */
const SYNCED = [
  ['jp_manabu_review_v1', '회독 기록(단어 · 문법 판정)'],
  ['jp_manabu_progress_v1', '진도(문법 · N3 · 퀘스트 · 오답 노트)'],
  ['jp_manabu_stats_v1', '활동 통계'],
  ['jp_manabu_settings_v1', '설정'],
  ['jp_manabu_custom_words_v1', '내가 넣은 단어'],
  ['jp_manabu_streak_v1', '연속 기록'],
  ['jp_manabu_memos_v1', '외우는 방법 메모'],
  ['jp_manabu_videos_v1', '영상 목록'],
  ['jp_manabu_video_scripts_v1', '영상 자막'],
  ['jp_manabu_video_analyses_v1', '영상 해설'],
  ['jp_manabu_video_progress_v1', '영상 진도'],
  ['jp_manabu_video_removed_v1', '뺀 영상'],
  ['jp_manabu_asks_v1', '코토에게 물어본 것'],
  ['jp_manabu_translations_v1', '번역 기록'],
  ['jp_manabu_plan_v1', '오늘의 계획'],
  ['jp_manabu_session_v1', '이어하기'],
  ['jp_quiz_keep_v1', '풀던 퀴즈'],
  ['jp_manabu_story_pos_v1', '이야기 위치'],
  ['jp_manabu_travel_v1', '여행 회화'],
  ['jp_manabu_swiss_v1', '스위스 회화'],
  ['jp_story_prefs_v1', '이야기 듣기 설정'],
  ['jp_speak_prefs_v1', '말하기 설정'],
  ['jp_manabu_trends_v1', '요즘 일본어'],
  ['jp_manabu_tts_usage_v1', '음성 사용량'],
];

const bytesOf = (text) => (text ? new TextEncoder().encode(text).length : 0);

export function syncSizes(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const rows = SYNCED.map(([key, label]) => {
    let raw = null;
    try { raw = storage?.getItem(key) ?? null; } catch { raw = null; }
    return { key, label, bytes: bytesOf(raw) };
  }).filter((r) => r.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  const total = rows.reduce((n, r) => n + r.bytes, 0);
  return { rows: rows.map((r) => ({ ...r, share: total ? r.bytes / total : 0 })), total };
}

export function fmtBytes(n) {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
