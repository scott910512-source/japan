/* 일본어 음성 재생.
 * 1순위는 Google Cloud TTS(기존 여행 RPG 앱에서 쓰던 API 키를 그대로 승계해서 사용),
 * 키가 없거나 호출이 실패하면 브라우저 내장 speechSynthesis로 자동 폴백한다. */

import { addChars } from './usage.js';
import { spokenKana } from './jptext.js';

const GTTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const DEFAULT_VOICE = 'ja-JP-Neural2-B';
let deviceVoiceURI = '';   // 기기 내장 음성 중 사용자가 고른 것

let config = { gttsKey: '', useCloud: true, voice: DEFAULT_VOICE };
/* 이 키로는 못 쓰는 것으로 드러난 일본어 목소리. 같은 목소리를 문장마다 다시 물어 거절당하지 않게 기억한다.
   목소리나 키를 바꾸면 지운다 */
const jaVoiceBroken = new Set();

// 같은 문장은 다시 부르지 않는다 — 무료 한도를 아끼기 위한 메모리 캐시.
const cloudCache = new Map();
let audioEl = null;

/* 재생 세대 번호.
 * 클라우드 음성은 "요청 → 응답 → 재생" 사이에 시간이 걸린다. 그 사이에 다음 소리가
 * 시작되면, 늦게 도착한 예전 응답이 뒤늦게 울리거나 — 우리가 끊어서 생긴 중단 오류가
 * 실패로 오인돼 기기 음성 폴백까지 울린다. 그래서 두 번 들렸다.
 * 번호를 매겨 두고, 자기 차례가 지난 요청은 소리를 내지 않는다. */
let speakToken = 0;
let cloudDisabled = false; // 키가 잘못된 경우 매번 재시도하지 않도록 잠근다
let lastText = '';
let onCloudError = null;

export function configureTTS(patch) {
  const prevKey = config.gttsKey;
  const prevVoice = config.voice;
  if (patch.deviceVoiceURI !== undefined) deviceVoiceURI = patch.deviceVoiceURI || '';
  config = { ...config, ...patch };
  // 목소리를 바꿨으면 예전 목소리로 받아 둔 캐시를 쓰면 안 된다
  if (config.voice !== prevVoice) { cloudCache.clear(); jaVoiceBroken.clear(); }
  if (config.gttsKey !== prevKey) {
    cloudDisabled = false;
    cloudCache.clear();
    jaVoiceBroken.clear();
    // 키를 바꿨으면 한국어가 조용한 이유도 달라진다 — 다시 말해 줄 수 있게 놓는다
    koToldSilent = false;
  }
}

export function setTTSErrorHandler(fn) {
  onCloudError = fn;
}

export function cloudTTSReady() {
  return Boolean(config.useCloud && config.gttsKey && !cloudDisabled);
}

/* ── 브라우저 내장 음성 ── */

let cachedVoice = null;
let cachedKoVoice = null;   // 뜻을 읽어 줄 한국어 음성

/* 기기 음성으로 한국어를 내 봤다가 실패한 적이 있는가.
   한 번 실패한 기기는 다음 장부터 바로 클라우드로 간다 — 매 장마다 한 번씩
   조용히 실패하고 나서야 넘어가면 뜻이 들리다 말다 한다.
   쓰는 데(speakKorean)보다 위에 둔다 — 아래에 두면 읽는 순서에 걸린다. */
let koLocalBroken = false;
let koToldSilent = false;   // 조용한 이유는 한 번만 알린다

/* cancel() 뒤에 speak()을 얼마나 떼어 놓을지, 그리고 아무 기별이 없을 때
   얼마나 기다렸다 조용한 것으로 볼지.
   듣기의 뜻 차례는 대략 3.5초다(읽는 시간 + 간격). 0.12 + 0.8초면 클라우드로
   넘어가 받아서 트는 것까지 그 안에 든다 — 더 늘리면 다음 장이 잘라 버린다. */
const KO_AFTER_CANCEL_MS = 120;
const KO_SILENT_MS = 800;

function pickJapaneseVoice() {
  const voices = window.speechSynthesis?.getVoices() || [];
  // 고른 음성이 있으면 그것을, 없거나 기기에서 사라졌으면 아무 일본어 음성이나
  if (deviceVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === deviceVoiceURI);
    if (chosen) return chosen;
  }
  if (cachedVoice && voices.includes(cachedVoice)) return cachedVoice;
  cachedVoice = voices.find((v) => v.lang?.startsWith('ja')) || null;
  return cachedVoice;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = null;
    cachedKoVoice = null;
    /* 음성이 새로 깔렸을 수 있다 — 「이 기기는 한국어가 안 된다」는 판단을 놓는다.
       목록이 늦게 채워지는 기기에서 첫 장만 실패하고 영구히 클라우드로 가면,
       공짜로 낼 수 있는 소리를 계속 돈 내고 받는다. */
    koLocalBroken = false;
  };
}

function speakLocal(text, rate) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ja-JP';
  utter.rate = rate;
  const voice = pickJapaneseVoice();
  /* 음성을 못 붙여도 읽기는 한다. 목록이 이상한 브라우저에서 이 한 줄이
     던지면 화면이 통째로 죽는데, 그건 소리 하나 못 고른 값으로는 너무 크다 —
     lang만 맞춰 두면 기기가 알아서 고른다. */
  try { if (voice) utter.voice = voice; } catch { /* 기본 음성으로 읽는다 */ }
  /* iOS는 소리 길이 끊겼다 돌아오면(마이크 · 전화 · 다른 앱) 읽기가 「일시정지」에 머물러 아무것도 안 읽는다 — 풀고 읽는다 */
  try { window.speechSynthesis.resume(); } catch { /* 무시 */ }
  window.speechSynthesis.speak(utter);
}

/* ── 독일어 (여행 회화 코스) ──
 *
 * 한국어 뜻 읽기에서 배운 것을 그대로 쓴다. 기기 음성을 먼저 쓰고, 안 나면
 * 클라우드로 넘긴다.
 *   · cancel() 바로 뒤 같은 틱의 speak()은 사파리가 버린다 → 한 틱 뗀다
 *   · 사파리는 못 읽을 때 오류를 안 준다 → 시작 기별이 없으면 시간으로 알아챈다
 *   · 한 번 조용했던 말은 다음부터 바로 클라우드로 → 들리다 말다 하지 않는다
 *   · 음성이 새로 깔리면(voiceschanged) 그 판단을 놓는다
 *
 * ★ 목소리는 첫 번째 것을 집지 않는다 ★
 * getVoices()의 첫 항목은 대개 영어다. 독일어 locale을 차례로 찾는다.
 *   표준 독일어(de-DE로 부름): de-DE → de-AT → de-CH → de-* → lang만 맞춰 기기에
 *   스위스 팁(de-CH로 부름):   de-CH → de-DE → de-AT → de-* → lang만
 * de-CH 목소리는 스위스식 표준 독일어 발음이지 방언 원어민이 아니다 — 화면에
 * 그렇게 적지 않는다. 클라우드에는 de-CH가 없어 de-DE로 부른다.
 *
 * ★ 목록이 아직 안 왔으면 잠깐 기다린다 ★
 * 크롬은 처음 getVoices()가 []를 주고 voiceschanged 뒤에 채운다. 그때 바로
 * 부르면 목소리 없이 나가 엉뚱한 소리가 난다. 반 초까지 기다린다.
 *
 * 부르는 쪽은 Promise를 받는다 — 끝났는지, 다른 소리에 밀려 끊겼는지. 그래야
 * 🔊 버튼이 「지금 읽는 중」을 켰다 끌 수 있다. */
const langBroken = {};   // { 'de-DE': true } — 이 기기에서 조용했던 말
let voiceCache = [];
let voicesReadyAt = 0;

function refreshVoices() {
  voiceCache = (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
  if (voiceCache.length) voicesReadyAt = Date.now();
  return voiceCache;
}

/* 'de_DE'·'de-de'처럼 적는 브라우저가 있다 */
const normLang = (l) => String(l || '').replace('_', '-').toLowerCase();

export function germanVoiceOrder(lang) {
  const l = normLang(lang);
  if (l === 'de-ch') return ['de-ch', 'de-de', 'de-at'];
  if (l === 'de-at') return ['de-at', 'de-de', 'de-ch'];
  return ['de-de', 'de-at', 'de-ch'];
}

/* 목록에서 lang에 맞는 목소리를 우선순위로 고른다. 검사에서 목록을 넣어 볼 수
   있게 두 번째 인자로 받는다. 없으면 null — 그러면 lang만 맞춰 기기에 맡긴다. */
export function pickVoice(lang, voices = refreshVoices()) {
  const base = normLang(lang).split('-')[0];
  const order = base === 'de' ? germanVoiceOrder(lang) : [normLang(lang)];
  for (const want of order) {
    const v = voices.find((x) => normLang(x.lang) === want);
    if (v) return v;
  }
  return voices.find((x) => normLang(x.lang).startsWith(`${base}-`) || normLang(x.lang) === base) || null;
}

function waitForVoices(ms = 500) {
  if (refreshVoices().length) return Promise.resolve(voiceCache);
  return new Promise((resolve) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth) { resolve([]); return; }
    let done = false;
    const finish = () => { if (done) return; done = true; synth.removeEventListener?.('voiceschanged', finish); resolve(refreshVoices()); };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, ms);
  });
}

/* 지금 무엇을 읽고 있는지 알리는 자리. 🔊 버튼이 여기 붙는다. */
let speakListeners = [];
let pendingResolvers = [];
export function onSpeaking(fn) {
  speakListeners.push(fn);
  return () => { speakListeners = speakListeners.filter((f) => f !== fn); };
}
function notifySpeaking(state) {
  for (const fn of speakListeners) { try { fn(state); } catch { /* 무시 */ } }
}
/* stopSpeaking이 부른다 — 기다리던 약속을 「끊김」으로 끝낸다 */
function settlePending(reason) {
  const list = pendingResolvers; pendingResolvers = [];
  for (const r of list) r(reason);
}

export function speakIn(text, lang, rate = 0.9, opts = {}) {
  if (!text) return Promise.resolve('empty');
  stopSpeaking();
  const token = speakToken;
  const id = opts.id || `${lang}:${text}`;
  const key = cloudKeyOf(lang);
  const cloudLang = key === 'de' ? 'de' : key;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (how) => {
      if (settled) return;
      settled = true;
      pendingResolvers = pendingResolvers.filter((r) => r !== finish);
      notifySpeaking({ id, active: false, how });
      resolve(how);
    };
    pendingResolvers.push(finish);
    notifySpeaking({ id, active: true });

    const cloud = () => speakCloud(text, rate, token, cloudLang)
      .then(() => finish('cloud'))
      .catch((err) => {
        if (err?.status === 400 || err?.status === 401 || err?.status === 403) cloudDisabled = true;
        finish('failed');
      });

    if (langBroken[lang] && cloudTTSReady()) { cloud(); return; }
    if (!speechReady()) { if (cloudTTSReady()) cloud(); else finish('failed'); return; }

    waitForVoices().then((voices) => {
      if (token !== speakToken) { finish('interrupted'); return; }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate;
      const voice = pickVoice(lang, voices);
      try { if (voice) utter.voice = voice; } catch { /* 기본 음성으로 읽는다 */ }

      let heard = false;
      const giveUp = () => {
        if (heard) return;
        heard = true;
        langBroken[lang] = true;
        if (token !== speakToken) { finish('interrupted'); return; }
        if (cloudTTSReady()) cloud(); else finish('failed');
      };
      utter.onstart = () => { heard = true; };
      utter.onend = () => { heard = true; finish('device'); };
      utter.onerror = (e) => {
        const why = e?.error;
        if (why === 'interrupted' || why === 'canceled') { heard = true; finish('interrupted'); return; }
        giveUp();
      };
      setTimeout(() => {
        if (token !== speakToken) { finish('interrupted'); return; }
        window.speechSynthesis.speak(utter);
        setTimeout(giveUp, KO_SILENT_MS);
      }, KO_AFTER_CANCEL_MS);
    });
  });
}

/* 음성 목록이 바뀌면 캐시를 새로 하고 「이 말은 안 된다」는 판단을 놓는다 */
if (typeof window !== 'undefined' && window.speechSynthesis) {
  const prevHandler = window.speechSynthesis.onvoiceschanged;
  window.speechSynthesis.onvoiceschanged = (...args) => {
    refreshVoices();
    for (const k of Object.keys(langBroken)) delete langBroken[k];
    if (typeof prevHandler === 'function') prevHandler(...args);
  };
  refreshVoices();
}

/* ── 한국어 (뜻 읽어 주기) ──
 *
 * 듣기 화면은 화면을 못 보는 동안 쓰라고 만든 자리인데, 뜻은 눈으로만
 * 보여 주고 있었다. 걸으면서 들으면 일본어가 나오고 그다음은 침묵이다 —
 * 절반이 안 들리는 셈이다.
 *
 * 기기 음성을 먼저 쓴다. 이유가 둘이다.
 *   · 뜻은 발음 품질이 중요하지 않다. 알아들으면 된다
 *   · 클라우드 몫은 일본어에 쓰는 유료 자원이다. 뜻을 읽느라 그걸 깎으면
 *     정작 배우려는 쪽을 못 듣게 된다
 *
 * ★ 그런데 안 나면 그냥 조용했다 ★
 *
 * 「자동 듣기에서 한국어를 안 읽어준다」는 말이 나왔고, 재현해 보니 앱은 ko-KR로
 * 제대로 넘기고 있었다. 넘긴 뒤가 문제였다.
 *
 *   · 일본어는 클라우드 폴백이 있다. 키를 넣어 두면 기기에 일본어 음성이
 *     없어도 mp3를 받아서 튼다 — 그래서 일본어는 늘 들린다.
 *   · 한국어는 기기 음성밖에 없었다. requestCloud가 languageCode를 ja-JP로
 *     박아 두어서 클라우드를 쓸 수가 없었다.
 *   · 게다가 실패를 아무도 안 들었다. utter.onerror가 없어서 엔진이
 *     synthesis-failed를 돌려줘도 앱은 모르고, 사용자에게도 안 알렸다.
 *
 * 그래서 「일본어는 나오는데 한국어만 안 나오고, 왜 안 나오는지도 모른다」가 됐다.
 * 기기 음성을 먼저 쓰는 것은 그대로 두고, 실패하면 클라우드로 넘긴다. 클라우드도
 * 못 쓰면 그때는 조용한 이유를 말해 준다 — 조용한 것보다 나쁜 건 이유 없이
 * 조용한 것이다. */
/* 읽어 줄 수 있는 상태인가.
 *
 * ★ 목록이 비었다고 못 읽는 게 아니다 ★
 * 예전엔 여기서 「한국어 음성이 있는가」를 물었다. 그런데 안드로이드 크롬과
 * 웹뷰는 getVoices()가 []를 주면서도 소리는 멀쩡히 난다. 그 기기에서 일본어는
 * 나오고 한국어만 안 나왔다 — 일본어 쪽(speakLocal)은 음성을 못 찾아도 lang만
 * 맞춰서 그냥 읽는데, 한국어 쪽만 음성이 없다고 돌아섰기 때문이다.
 *
 * 두 언어를 다르게 다룰 이유가 없다. 목록이 비었으면 「모른다」이지 「없다」가
 * 아니다 — 모를 때는 시켜 보고, 안 나면 그때 사용자가 끄면 된다. */
export function speechReady() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis);
}

/* 목록에 한국어가 실제로 잡혔는가. 「없다」고 단정하는 데는 못 쓰고,
   「있으니 확실히 된다」고 말할 때만 쓴다. */
export function koreanVoiceListed() {
  const voices = (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
  return voices.some((v) => v.lang?.startsWith('ko'));
}

function pickKoreanVoice() {
  const voices = (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
  if (cachedKoVoice && voices.includes(cachedKoVoice)) return cachedKoVoice;
  cachedKoVoice = voices.find((v) => v.lang?.startsWith('ko')) || null;
  return cachedKoVoice;
}

/* 한국어를 클라우드로. 기기에서 안 될 때만 온다. */
function speakKoreanCloud(text, rate, token) {
  speakCloud(text, rate, token, 'ko').catch((err) => {
    if (token !== speakToken) return;   // 이미 다음 소리가 시작됐다
    if (err.status === 400 || err.status === 401 || err.status === 403) cloudDisabled = true;
    if (!koToldSilent) {
      koToldSilent = true;
      onCloudError?.(`한국어 뜻을 소리로 내지 못했어요 (${err.message}). 듣기 설정에서 「한국어 뜻도 소리로」를 꺼 두실 수 있어요.`);
    }
  });
}

export function speakKorean(text, rate = 1) {
  if (!text) return;
  stopSpeaking();
  const token = speakToken;

  /* 이 기기의 기기 음성이 이미 한 번 실패했다면 곧장 클라우드로 */
  if (koLocalBroken && cloudTTSReady()) { speakKoreanCloud(text, rate, token); return; }
  if (!speechReady()) {
    if (cloudTTSReady()) speakKoreanCloud(text, rate, token);
    return;
  }

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ko-KR';
  utter.rate = rate;
  /* 한국어 음성을 찾았으면 붙이고, 없으면 lang만 맞춰서 기기에 맡긴다.
     일본어가 이미 그렇게 하고 있다 — 목록이 이상한 브라우저에서도 소리는 난다. */
  const voice = pickKoreanVoice();
  try { if (voice) utter.voice = voice; } catch { /* 기본 음성으로 읽는다 */ }

  /* ★ 안 났다는 걸 알아내는 두 가지 길 ★
   *
   * 처음에는 onerror만 달았다. 그런데 아이폰에서는 여전히 조용했다 — 사파리는
   * 못 읽을 때 오류를 주는 게 아니라 그냥 아무 일도 안 한다. 오류도 start도
   * 안 오니 폴백이 걸릴 자리가 없었다.
   *
   * 그래서 둘을 같이 본다.
   *   onerror  — 엔진이 실패라고 말해 주는 기기
   *   시간초과 — 아무 말도 없이 조용한 기기 (아이폰)
   *
   * 어느 쪽이든 한 번만 내려간다. */
  let heard = false;
  const giveUp = () => {
    if (heard) return;
    heard = true;
    koLocalBroken = true;
    if (token !== speakToken) return;   // 지난 차례면 다시 내지 않는다
    if (cloudTTSReady()) { speakKoreanCloud(text, rate, token); return; }
    if (!koToldSilent) {
      koToldSilent = true;
      /* 「음성이 없어서」라고 단정하지 않는다 — 아이폰에는 한국어 음성이 있는데도
         기기가 안 읽어 주는 경우가 있다. 아는 것만 말한다: 소리가 안 났다는 것. */
      onCloudError?.('이 기기가 뜻을 소리로 읽어 주지 못했어요. 설정 → 음성에서 클라우드 음성을 연결하면 뜻도 읽어 줘요.');
    }
  };
  utter.onstart = () => { heard = true; };
  utter.onend = () => { heard = true; };
  utter.onerror = (e) => {
    const why = e?.error;
    /* 우리가 끊어서 난 중단은 실패가 아니다 — 다음 장으로 넘어갈 때마다
       cancel을 부른다. 이걸 실패로 세면 멀쩡한 기기가 「안 된다」고 찍힌다. */
    if (why === 'interrupted' || why === 'canceled') { heard = true; return; }
    giveUp();
  };

  /* ★ cancel() 바로 뒤의 speak()는 사파리가 그냥 버린다 ★
   *
   * 위에서 stopSpeaking()이 cancel을 부른다. 같은 틱에서 speak을 부르면
   * 아이폰에서는 발화가 통째로 사라진다 — 일본어는 클라우드 오디오로 나가서
   * 이 자리를 안 지나니, 한국어만 조용했던 이유가 이것이다.
   * 한 틱 떼어서 넘긴다. */
  setTimeout(() => {
    if (token !== speakToken) return;   // 그새 다음 장으로 넘어갔다
    window.speechSynthesis.speak(utter);
    // 말을 시작했다는 기별이 없으면 조용한 것으로 본다
    setTimeout(giveUp, KO_SILENT_MS);
  }, KO_AFTER_CANCEL_MS);
}

/* ── 한국어가 왜 조용한지 눌러서 확인하기 ──
 *
 * 이건 기기에서만 드러나는 문제다. 같은 코드가 크롬에서는 멀쩡하고 아이폰에서만
 * 조용한데, 고치는 쪽에서는 그 기기를 만질 수가 없다. 두 번을 짐작으로 고쳤고
 * 두 번 다 빗나갔다 — 그러면 다음 짐작을 하는 게 아니라, 무엇이 일어나는지
 * 보이게 만들어야 한다.
 *
 * 실제로 쓰는 길을 그대로 한 단계씩 밟으면서 무슨 일이 났는지 적어 준다.
 * 사용자가 한 번 누르고 그 줄을 읽어 주면 어디서 끊기는지 바로 안다. */
function tryDeviceKorean(text, rate) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (why) => { if (!done) { done = true; resolve(why); } };
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ko-KR';
    utter.rate = rate;
    const voice = pickKoreanVoice();
    try { if (voice) utter.voice = voice; } catch { /* 기본 음성 */ }
    utter.onstart = () => finish('소리가 났어요');
    utter.onend = () => finish('소리가 났어요');
    utter.onerror = (e) => finish(`기기가 거절했어요 (${e?.error || '이유 없음'})`);
    try { window.speechSynthesis.cancel(); } catch { /* 무시 */ }
    setTimeout(() => {
      window.speechSynthesis.speak(utter);
      // 말을 시작했다는 기별이 없으면 조용한 것이다 — 사파리가 이렇게 된다
      setTimeout(() => finish('아무 반응이 없었어요 (조용함)'), 1500);
    }, KO_AFTER_CANCEL_MS);
  });
}

export async function koreanSoundReport(rate = 1) {
  const SAMPLE = '뜻을 이렇게 읽어 드려요';
  const lines = [];
  const voices = (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
  const ko = voices.filter((v) => v.lang?.startsWith('ko'));
  lines.push(`기기 음성 ${voices.length}개 · 그중 한국어 ${ko.length}개${ko.length ? ` (${ko[0].name})` : ''}`);
  lines.push(`클라우드 음성: ${cloudTTSReady() ? '연결됨' : '없음'}`);

  if (!speechReady()) {
    lines.push('이 브라우저는 기기 음성을 아예 못 써요');
  } else {
    const how = await tryDeviceKorean(SAMPLE, rate);
    lines.push(`기기 음성으로 읽기 → ${how}`);
    if (how === '소리가 났어요') return lines;
  }

  if (!cloudTTSReady()) {
    lines.push('클라우드 음성을 연결하면 이 기기에서도 뜻을 읽어 줄 수 있어요');
    return lines;
  }
  try {
    stopSpeaking();
    await speakCloud(SAMPLE, rate, speakToken, 'ko');
    lines.push('클라우드로 읽기 → 소리가 났어요 (자동 듣기도 이 길로 나가요)');
  } catch (err) {
    lines.push(`클라우드로 읽기 → 실패 (${err.message})`);
  }
  return lines;
}

/* ── Google Cloud TTS ── */

// iOS는 사용자 제스처 없이 만든 audio 엘리먼트로는 재생을 막는다.
// 첫 탭에서 한 번 언락해 두고 같은 엘리먼트를 계속 재사용한다.
function getAudioEl() {
  if (!audioEl) audioEl = new Audio();
  return audioEl;
}

let localUnlocked = false;

export function audioUnlocked() {
  return localUnlocked && Boolean(audioEl?.dataset?.unlocked);
}

const UNLOCK_SRC = 'data:audio/mp3;base64,//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCA';

// 첫 사용자 제스처에서 호출한다. 성공할 때까지 계속 다시 불러도 된다.
export function unlockAudio() {
  const a = getAudioEl();
  /* ★ 소리가 나는 중에는 이 엘리먼트를 건드리지 않는다 ★
   * 열릴 때까지 화면 어디를 눌러도 이 함수가 불린다. 그런데 처음 누른 게 🔊이면 열기 시도가 AI 음성에 밀려 끝내 「열림」으로
   * 기록되지 않았고, 그 뒤로 다른 곳을 누를 때마다 재생 중인 AI 음성의 파일을 무음 파일로 갈아 끼워서 소리가 끊기고,
   * 그 끊김이 실패로 읽혀 기기 음성이 같은 문장을 다시 읽었다. */
  if (a.src && a.src !== UNLOCK_SRC && !a.paused && !a.ended) return;
  if (!a.dataset.unlocked) {
    a.src = UNLOCK_SRC;
    a.play().then(
      () => { a.dataset.unlocked = '1'; },
      () => { /* 아직 제스처가 아니면 다음 탭에서 다시 시도 */ },
    );
  }

  // iOS는 speechSynthesis도 첫 발화가 사용자 제스처 안에서 나와야
  // 이후 자동 재생을 허용한다. 소리 없는 발화로 미리 열어 둔다.
  if (!localUnlocked && typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      const warm = new SpeechSynthesisUtterance(' ');
      warm.volume = 0;
      warm.lang = 'ja-JP';
      window.speechSynthesis.speak(warm);
      localUnlocked = true;
    } catch { /* 다음 제스처에서 다시 시도 */ }
  }
}

/* 지금 음성이 어떤 경로로 나가는지. 설정 화면에서 원인을 보여줄 때 쓴다. */
export function ttsStatus() {
  const voices = (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
  const jaVoices = voices.filter((v) => v.lang?.startsWith('ja'));
  if (cloudTTSReady()) return { mode: 'cloud', jaVoices: jaVoices.length, unlocked: localUnlocked };
  if (jaVoices.length > 0) return { mode: 'device', jaVoices: jaVoices.length, unlocked: localUnlocked };
  // 목록이 비어 있어도 실제로는 소리가 나는 기기가 있어 단정하지 않는다
  return { mode: voices.length ? 'device-nojp' : 'unknown', jaVoices: 0, unlocked: localUnlocked };
}

/* 어느 말로 부를지.
 *
 * languageCode가 ja-JP로 박혀 있어서 클라우드는 일본어 전용이었다 — 한국어는
 * 기기 음성이 안 되면 낼 방법이 아예 없었다.
 *
 * 한국어에는 목소리 이름을 안 박는다. 이름을 적으면 그 목소리가 계정·지역에서
 * 안 되는 날 400이 나는데, 뜻은 누가 읽어도 알아들으면 되는 것이라 구글이
 * 고르게 두는 편이 안 끊긴다. */
/* 클라우드에 어느 말로 부를지. 일본어만 목소리 이름을 박는다(사용자가 고른다).
   다른 말은 이름 없이 보내고, 거절당하면 아래 표의 표준 목소리로 한 번 더 —
   표준 등급이라 계정·지역을 가장 안 탄다. 뜻이나 곁가지는 알아들으면 되는
   것이라 품질보다 「끊기지 않는 것」이 중요하다.
   스위스 독일어(de-CH) 목소리는 구글에 없다 — 독일 목소리(de-DE)가 대신 읽는다. */
const CLOUD_LANG = { ko: 'ko-KR', de: 'de-DE' };
const CLOUD_FALLBACK_VOICE = { ko: 'ko-KR-Standard-A', de: 'de-DE-Standard-A' };

function cloudVoiceFor(lang, override) {
  if (lang === 'ja') return { languageCode: 'ja-JP', name: override || config.voice || DEFAULT_VOICE };
  const languageCode = CLOUD_LANG[lang] || 'ko-KR';
  return override ? { languageCode, name: override } : { languageCode };
}

/* 기기 lang(de-CH, ko-KR …)을 클라우드 표의 열쇠(de, ko)로 */
function cloudKeyOf(lang) {
  return String(lang).split('-')[0];
}

const CLOUD_TIMEOUT_MS = 7000;
/* a.play()가 이만큼 안에 시작을 못 알리면 막힌 것으로 본다(iOS가 소리 길을 놓쳤을 때) — 새 엘리먼트로 바꾸고 기기 음성으로 */
const PLAY_STALL_MS = 4000;

async function requestCloud(text, rate, withRate, lang = 'ja', override = null) {
  const audioConfig = { audioEncoding: 'MP3' };
  if (withRate && rate !== 1) audioConfig.speakingRate = rate;

  /* ★ 응답이 안 오면 끊는다 ★ 망이 멈추면 fetch가 끝없이 기다려서, 기기 음성으로 넘어가지도 못하고 조용했다 */
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CLOUD_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${GTTS_ENDPOINT}?key=${encodeURIComponent(config.gttsKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: cloudVoiceFor(lang, override),
        audioConfig,
      }),
      signal: abort.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error?.message) msg += ` — ${body.error.message}`;
    } catch { /* 본문 파싱 실패는 무시 */ }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return (await res.json()).audioContent;
}

/* lang은 캐시 열쇠에도 들어가야 한다. 안 넣으면 같은 글자를 두 말로 부를 때
   먼저 받은 소리가 다른 말 자리에서 다시 난다 — 한국어 자리에서 일본어가 난다. */
/* voice: 이번 한 번만 다른 일본어 목소리로 읽는다(이야기 듣기가 제 목소리를 따로 고른다). 비우면 설정의 목소리다 */
async function speakCloud(text, rate, token, lang = 'ja', beforePlay = null, voice = '') {
  const chosen = lang === 'ja' ? (voice || config.voice || DEFAULT_VOICE) : null;
  const cacheKey = `${lang}|${text}|${rate}|${lang === 'ja' ? chosen : lang}`;
  let b64 = cloudCache.get(cacheKey);

  if (!b64) {
    /* ★ 400이면 조건을 하나씩 빼고 다시 묻는다 ★
     *
     * 400은 「이 조합은 못 받는다」는 뜻이지 키가 틀렸다는 뜻이 아니다.
     *   · 일부 목소리는 speakingRate를 안 받는다 → 속도를 뺀다
     *   · 한국어는 목소리 이름 없이 보낸다(계정·지역을 안 타려고). 그걸 거절하는
     *     계정이 있을 수 있는데, 여기서는 그 키로 시험해 볼 수가 없다 —
     *     확인 못 하는 위험은 코드로 없앤다. 표준 목소리를 박아 한 번 더 묻는다.
     *
     * 401·403은 키 문제라 되물어도 소용없다 — 바로 올린다. */
    /* 일본어는 사용자가 고른 목소리로 부른다. 그 목소리를 이 키가 못 쓰면(새로 나온 회화형 목소리가 그럴 수 있다)
       기본 목소리로 한 번 더 묻는다 — 목소리 하나 때문에 클라우드 전체를 잠그고 기기 음성으로 떨어지면 안 된다. */
    const spare = lang === 'ja' ? (chosen !== DEFAULT_VOICE ? DEFAULT_VOICE : null) : CLOUD_FALLBACK_VOICE[lang];
    const tries = [];
    if (!(lang === 'ja' && spare && jaVoiceBroken.has(chosen))) {
      tries.push({ withRate: true, voice: chosen });
      if (rate !== 1) tries.push({ withRate: false, voice: chosen });
    }
    const spareFrom = tries.length;
    if (spare) {
      tries.push({ withRate: true, voice: spare, spare: true });
      if (rate !== 1) tries.push({ withRate: false, voice: spare, spare: true });
    }

    let last = null;
    let usedSpare = false;
    for (let i = 0; i < tries.length; i += 1) {
      const t = tries[i];
      try {
        b64 = await requestCloud(text, rate, t.withRate, lang, t.voice);
        last = null;
        usedSpare = Boolean(t.spare);
        break;
      } catch (err) {
        last = err;
        if (err.status === 400) continue;
        /* 고른 일본어 목소리만 막힌 것일 수 있다(403 · 404) — 기본 목소리로 건너뛴다. 키가 틀렸으면 거기서도 같은 답이 온다 */
        if (lang === 'ja' && spare && i < spareFrom && (err.status === 403 || err.status === 404)) { i = spareFrom - 1; continue; }
        break;   // 키 문제는 되물어도 같다
      }
    }
    if (last) throw last;
    if (lang === 'ja' && usedSpare && !jaVoiceBroken.has(chosen)) {
      jaVoiceBroken.add(chosen);
      onCloudError?.('고른 목소리를 이 키로는 쓸 수 없어서 「여성 1」 목소리로 읽었어요. 설정 → 음성에서 다른 목소리를 골라 주세요.');
    }
    if (!b64) throw new Error('빈 응답');
    // 서버까지 간 요청만 센다 — 캐시로 다시 튼 소리는 청구되지 않는다
    addChars([...text].length);
    if (cloudCache.size > 300) cloudCache.clear();
    cloudCache.set(cacheKey, b64);
  }

  if (token !== speakToken) return;   // 기다리는 사이에 다음 소리가 시작됐다

  const a = getAudioEl();
  a.src = `data:audio/mp3;base64,${b64}`;
  beforePlay?.(a);
  try {
    let stallTimer = null;
    const stalled = new Promise((_, reject) => {
      stallTimer = setTimeout(() => reject(Object.assign(new Error('재생이 시작되지 않았어요'), { stalled: true })), PLAY_STALL_MS);
    });
    try {
      await Promise.race([a.play(), stalled]);
    } finally {
      clearTimeout(stallTimer);
    }
    a.dataset.unlocked = '1';   // 진짜 소리가 났다 — 열린 것이다(더는 무음 파일로 열기를 시도하지 않는다)
  } catch (err) {
    /* 막힌 엘리먼트는 버린다 — 다음 소리는 새 엘리먼트로. 늦게 풀려 같이 울리지 않게 멈춰 둔다 */
    if (err?.stalled) { try { a.pause(); } catch { /* 무시 */ } if (audioEl === a) audioEl = null; }
    // 우리가 끊어서 난 중단은 실패가 아니다 — 여기서 폴백하면 두 번 들린다
    if (err?.name === 'AbortError' || token !== speakToken) return;
    throw err;
  }
}

/* ── 공개 API ── */

/* 소리로 낼 문자열을 고른다.
 *
 * 한자를 그대로 넘기면 읽는 법은 음성 엔진이 자기 마음대로 고른다. 그래서
 * 「開く(あく)」를 가르치는 카드가 예문 「ドアが開きます」를 ひらきます로 읽어 주는
 * 어긋남이 실제로 있었다. 학습 앱에서 화면의 읽기와 들리는 소리가 다른 것은
 * 틀린 발음을 가르치는 것과 같다.
 *
 * 우리 데이터는 모든 문장에 정답 읽기(kana·exampleKana)를 함께 갖고 있으니
 * 소리를 낼 때는 언제나 그쪽을 쓴다.
 * 「よん / し」처럼 대안을 병기한 읽기는 앞의 하나만 읽는다. */
export function readingText(kana, fallback) {
  const source = kana || fallback || '';
  const first = source.split(/\s*\/\s*/)[0].trim();
  /* 읽기(가나)만 넘기면 엔진이 조사 は · へ를 낱말의 일부로 끊어 「하 · 헤」로 읽는 일이 있다(このりょうりはからい → りょうり + はからい).
     한자 원문을 같이 받았으면 조사 자리만 소리 나는 대로 바꾼다(jptext.spokenKana). 화면에 보이는 읽기는 안 바뀐다. */
  if (kana && fallback && fallback !== kana) return spokenKana(first || source, fallback);
  return first || source;
}

export function speakJapanese(text, rate = 0.9) {
  if (!text) return;
  lastText = text;
  // 앞의 재생을 끊고 세대를 넘긴다. 이 뒤로 예전 요청은 소리를 내지 못한다.
  stopSpeaking();
  const token = speakToken;

  if (!cloudTTSReady()) {
    speakLocal(text, rate);
    return;
  }

  speakCloud(text, rate, token).catch((err) => {
    if (token !== speakToken) return;   // 이미 지난 요청 — 폴백까지 울리면 두 번이 된다
    // 인증·권한 오류는 키 문제이므로 잠그고 알린다. 그 외는 조용히 폴백만 한다.
    if (err.status === 400 || err.status === 401 || err.status === 403) {
      cloudDisabled = true;
      onCloudError?.(`클라우드 음성을 쓸 수 없어 기기 음성으로 재생해요 (${err.message})`);
    }
    speakLocal(text, rate);
  });
}

export function speakSlow(text) {
  speakJapanese(text ?? lastText, 0.7);
}

/* 일본어를 읽고 끝날 때까지 기다린다 — 청해 스크립트를 줄 단위로 이어 읽으려면
 * 「끝났다」를 알아야 한다. speakJapanese와 같은 길(클라우드 → 기기)로 가되
 * Promise를 돌려주고, 🔊 버튼이 「읽는 중」을 켤 수 있게 onSpeaking으로 알린다.
 *   'cloud' | 'device' 끝까지 읽음 · 'interrupted' 다른 소리에 밀림 · 'failed' 못 읽음
 * 기기 음성은 끝 기별이 안 오는 기기가 있어 글자 수로 상한을 둔다. */
export function speakJapaneseAsync(text, rate = 0.9, opts = {}) {
  if (!text) return Promise.resolve('empty');
  lastText = text;
  stopSpeaking();
  const token = speakToken;
  const id = opts.id || `ja:${text}`;

  return new Promise((resolve) => {
    let settled = false;
    let clearCloud = () => {};
    const finish = (how) => {
      if (settled) return;
      settled = true;
      clearCloud();
      pendingResolvers = pendingResolvers.filter((r) => r !== finish);
      notifySpeaking({ id, active: false, how });
      resolve(how);
    };
    pendingResolvers.push(finish);
    notifySpeaking({ id, active: true });

    const device = () => {
      if (token !== speakToken) { finish('interrupted'); return; }
      if (!speechReady()) { finish('failed'); return; }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ja-JP';
      utter.rate = rate;
      const voice = pickJapaneseVoice();
      try { if (voice) utter.voice = voice; } catch { /* 기본 음성 */ }
      let heard = false;
      utter.onstart = () => { heard = true; };
      utter.onend = () => { heard = true; finish('device'); };
      utter.onerror = (e) => {
        if (e?.error === 'interrupted' || e?.error === 'canceled') { finish('interrupted'); return; }
        finish('failed');
      };
      setTimeout(() => {
        if (token !== speakToken) { finish('interrupted'); return; }
        try { window.speechSynthesis.speak(utter); } catch { finish('failed'); return; }
        // 시작 기별이 없으면 조용한 것. 시작했는데 끝 기별이 안 오는 기기는 글자 수로 닫는다.
        setTimeout(() => { if (!heard) finish('failed'); }, 1500);
        setTimeout(() => finish(token === speakToken ? 'device' : 'interrupted'), 2500 + [...text].length * 260 / rate);
      }, KO_AFTER_CANCEL_MS);
    };

    if (!cloudTTSReady()) { device(); return; }
    let fallingBack = false;
    const fallback = (err) => {
      if (settled || fallingBack) return;
      if (token !== speakToken) { finish('interrupted'); return; }
      fallingBack = true;
      clearCloud();
      if (err?.status === 400 || err?.status === 401 || err?.status === 403) {
        cloudDisabled = true;
        onCloudError?.(`클라우드 음성을 쓸 수 없어 기기 음성으로 재생해요 (${err.message})`);
      }
      device();
    };
    const waitForPlayback = (audio) => {
      /* 이 소리의 것이 아닌 기별은 무시한다 — 같은 엘리먼트를 쓰는 다른 파일(열기용 무음 파일 등)이 뒤늦게 보내는
         ended·error를 우리 소리의 끝이나 실패로 읽으면, 멀쩡히 나던 AI 음성 위에 기기 음성이 또 울린다 */
      const mine = audio.src;
      const ours = () => audio.src === mine;
      const ended = () => { if (ours()) finish(token === speakToken ? 'cloud' : 'interrupted'); };
      const error = () => { if (ours() && audio.error) fallback(new Error('음성 파일을 재생하지 못했어요')); };
      audio.addEventListener('ended', ended);
      audio.addEventListener('error', error);
      clearCloud = () => { audio.removeEventListener('ended', ended); audio.removeEventListener('error', error); };
    };
    // play() resolves when playback begins. Only ended means the next line may
    // start; stopSpeaking() settles interruption and removes these listeners.
    speakCloud(text, rate, token, 'ja', waitForPlayback, opts.voice || '')
      .then(() => { if (token !== speakToken) finish('interrupted'); })
      .catch(fallback);
  });
}

/* 지금 소리가 나고 있는가 — 기기 음성이든 클라우드 음성이든. 끝 기별을 안 주는 길(한국어 뜻 읽기)이
   언제 끝났는지 보려고 쓴다. 못 알아내는 기기에서는 거짓이 나오니, 부르는 쪽은 시간 상한도 같이 둔다. */
export function soundPlaying() {
  try { if (window.speechSynthesis?.speaking) return true; } catch { /* 무시 */ }
  return Boolean(audioEl && !audioEl.paused && !audioEl.ended && audioEl.currentSrc);
}

export function stopSpeaking() {
  speakToken += 1;   // 진행 중인 요청이 뒤늦게 울리지 못하게 한다
  settlePending('interrupted');   // 🔊 버튼이 「읽는 중」을 내리게
  try { window.speechSynthesis?.cancel(); } catch { /* 무시 */ }
  if (audioEl) {
    audioEl.pause();
    audioEl.currentTime = 0;
  }
}

// 설정 화면에서 키를 확인할 때 쓴다. 성공하면 재생까지 한다.
export async function testCloudTTS(key, voice = DEFAULT_VOICE) {
  const prev = config;
  config = { ...config, gttsKey: key, voice, useCloud: true };
  cloudDisabled = false;
  try {
    await speakCloud('こんにちは', 1);
    return { ok: true };
  } catch (err) {
    config = prev;
    return { ok: false, message: err.message };
  }
}
