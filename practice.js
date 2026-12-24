"use strict";
let end=0, playing=false, checking=false, generation=0, timer=null, words=[];
function tick(){
  if(!playing)return;
  const left=Math.max(0,end-Date.now());displayTime(left,INITIAL_MS);
  if(left===0)finish();
}
function finish(){
  playing=false;generation++;checking=false;clearInterval(timer);
  $("answer").disabled=$("send").disabled=true;
  $("message").textContent="시간이 모두 끝났어요!";
  $("result").textContent="최종 결과: "+words.length+"개 성공";
  $("result").hidden=false;$("start").textContent="다시 도전";
}
function start(){
  clearInterval(timer);generation++;checking=false;words=[];playing=true;end=Date.now()+INITIAL_MS;
  $("answer").disabled=$("send").disabled=false;$("answer").value="";
  $("score").textContent=0;$("result").hidden=true;$("start").textContent="다시 시작";
  displayWord("");displayWords(words);$("message").textContent="첫 단어를 입력하세요!";
  tick();timer=setInterval(tick,80);$("answer").focus();
}
$("start").onclick=start;
$("answer").onkeydown=e=>{if(e.isComposing&&e.key==="Enter")e.preventDefault()};
$("form").onsubmit=async e=>{
  e.preventDefault();tick();if(!playing||checking)return;
  const word=clean($("answer").value),error=errorFor(word,words.at(-1),words);
  if(error){$("message").textContent=error;return;}
  const g=generation;checking=true;$("send").disabled=true;
  try{
    if(DICTIONARY_URL)$("message").textContent="사전 확인 중…";
    const valid=await checkDictionary(word);if(g!==generation||!playing)return;
    tick();if(!playing)return;
    if(!valid){$("message").textContent="사전에 없는 단어예요.";return;}
    words.push(word);end-=REDUCE_MS;$("score").textContent=words.length;displayWord(word);displayWords(words);
    $("answer").value="";$("message").textContent="성공! 다음 단어를 이어 보세요.";
    tick();
  }catch(err){if(g===generation)$("message").textContent=err.message;}
  finally{if(g===generation){checking=false;$("send").disabled=!playing;if(playing)$("answer").focus();}}
};
