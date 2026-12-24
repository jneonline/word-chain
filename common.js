"use strict";
// 학생과 함께 수정하는 공통 설정. 온라인 제한 시간 변경 시 Firebase 보안 규칙도 변경해야 합니다.
const INITIAL_MS = 30000, REDUCE_MS = 500, MIN_MS = 5000;
const SEEDS = ["정보","나무","바다","학교","연필","기차","우산"];
// 선택 사항: 인증키를 서버에서 관리하는 사전 확인 API 주소.
// 응답 형식: {valid: true/false}. 빈 값이면 실제 단어인지 참가자가 판단합니다.
const DICTIONARY_URL = "";
const $ = id => document.getElementById(id);
const clean = word => word.trim().normalize("NFC");
const turnLimit = count => Math.max(MIN_MS, INITIAL_MS - REDUCE_MS * count);
const seed = () => SEEDS[Math.floor(Math.random()*SEEDS.length)];
function errorFor(word, current, used) {
  if (!/^[가-힣]{2,20}$/.test(word)) return "한글 2~20글자를 입력해 주세요.";
  if (current && word[0] !== current.at(-1)) return "'" + current.at(-1) + "'으로 시작해야 해요.";
  if (used.includes(word)) return "이미 사용한 단어예요.";
  return "";
}
function displayWord(word) {
  const el = $("current"); el.replaceChildren();
  if (!word) {el.textContent = "첫 단어를 입력하세요"; return;}
  const end = document.createElement("span"); end.textContent = word.at(-1);
  el.append(word.slice(0,-1), end);
}
function displayTime(ms, max) {
  $("time").textContent = (Math.max(0,ms)/1000).toFixed(1)+"초";
  $("progress").style.width = (Math.max(0,Math.min(1,ms/max))*100)+"%";
}
function displayWords(list, names) {
  $("words").replaceChildren(...list.map((w,i)=>{
    const chip = document.createElement("div"); chip.className = "word-chip"+(i===list.length-1?" latest":"");
    chip.textContent = w;
    if(names){const tag=document.createElement("small");tag.textContent=i?names[(i-1)%2]:"시작 단어";chip.append(tag);}
    return chip;
  }).reverse());
}
async function checkDictionary(word) {
  if (!DICTIONARY_URL) return true; // 사전 검사 미실시, 규칙만 검증
  const url = new URL(DICTIONARY_URL); url.searchParams.set("word",word);
  const res = await fetch(url,{signal:AbortSignal.timeout(5000)});
  if (!res.ok) throw new Error("사전 조회에 실패했어요.");
  const data = await res.json();
  if(typeof data.valid!=="boolean") throw new Error("사전 응답 형식이 올바르지 않아요.");
  return data.valid;
}
$("dictionaryNote").textContent = DICTIONARY_URL ? "온라인 사전 검증 사용 중." : "사전 미연동: 실제 단어인지는 직접 판단해 주세요.";
