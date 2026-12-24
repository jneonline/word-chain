"use strict";
let api,db,uid,room,unsubscribe,current,side,offset=0,connected=false,busy=false;
const now=()=>Date.now()+offset;
const ROOM_PATH="wordChainV2";
const MAX_COUNT=250;
$("code").value=location.hash.slice(1);
try{$("nick").value=sessionStorage.getItem("chainNick")||""}catch{}
const statusText=t=>$("status").textContent=t;
async function connect(){
  if(db)return;
  if(!window.firebaseConfig?.databaseURL)throw new Error("기존 config.js를 확인해 주세요.");
  const base="https://www.gstatic.com/firebasejs/11.10.0/firebase-";
  const [appLib, authLib, rt]=await Promise.all(["app","auth","database"].map(k=>import(base+k+".js")));
  const app=appLib.initializeApp(window.firebaseConfig,"word-chain-v2");
  const auth=authLib.getAuth(app);await auth.authStateReady();
  uid=(auth.currentUser || (await authLib.signInAnonymously(auth)).user).uid;
  api=rt;db=rt.getDatabase(app);
  rt.onValue(rt.ref(db,".info/serverTimeOffset"),s=>offset=s.val()||0);
  rt.onValue(rt.ref(db,".info/connected"),s=>{connected=!!s.val();if(current)statusText(connected?"":"재연결 중… 시간은 계속 흐릅니다.");});
}
function reset(){
  unsubscribe?.();unsubscribe=null;current=room=null;
  $("lobby").hidden=false;$("game").hidden=true;$("back").hidden=false;
  history.replaceState(null,"",location.pathname);
}
async function enter(create){
  if(busy)return;
  const name=$("nick").value.trim();
  if(!name)return statusText("별명을 입력하세요.");
  const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const id=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%32]).join(""):$("code").value.trim().toUpperCase();
  if(!/^[A-Z2-9]{8}$/.test(id))return statusText("방 코드 8자리를 확인해 주세요.");
  busy=true;$("create").disabled=$("join").disabled=true;statusText("연결 중…");
  try{
    await connect();
    const target=api.ref(db,ROOM_PATH+"/"+id),t=api.serverTimestamp();
    if(create){
      const w=seed();await api.set(target,{a:uid,b:"",x:name,y:"",turn:0,created:t,t,word:w,tail:w.at(-1),log:"|"+w+"|",count:0,round:1});
    }else{
      // 참가 전에는 방 읽기 불가, 초대 코드로 빈 자리에 등록.
      let existing;try{existing=await api.get(target)}catch(e){if(!/permission/i.test(e.message))throw e;}
      if(existing&&!existing.exists())throw new Error("없는 방입니다.");
      if(!existing)await api.update(target,{b:uid,y:name,t});
    }
    try{sessionStorage.setItem("chainNick",name)}catch{}
    room=target;location.hash=id;$("room").textContent=id;statusText("");
    unsubscribe=api.onValue(room,s=>{if(!s.exists()){reset();statusText("방이 종료되었어요.");return;}render(s.val());},()=>{reset();statusText("방 접근이 종료되었어요.");});
  }catch(e){statusText(/permission/i.test(e.message)?"방 참가 실패 · Firebase 보안 규칙에 wordChainV2가 추가되었는지 확인하세요.":e.message||"연결 실패 · 익명 로그인을 확인하세요.");console.error(e);}
  finally{busy=false;$("create").disabled=$("join").disabled=false;}
}
$("create").onclick=()=>enter(true);$("join").onclick=()=>enter(false);
$("copy").onclick=async()=>{const link=location.href.split("#")[0]+"#"+$("room").textContent;try{await navigator.clipboard.writeText(link);statusText("초대 링크를 복사했어요.");}catch{prompt("초대 링크를 복사해 주세요.",link);}};
$("leave").onclick=async()=>{if(!room||!confirm("두 사람의 방을 종료할까요?"))return;try{await api.remove(room);}catch{statusText("방 종료 실패. 다시 시도해 주세요.");}};
function expired(r){return !!r.b&&(now()>=r.t+turnLimit(r.count)||r.count>=MAX_COUNT);}
function isOld(r){return now()>=r.created+3600000;}
function render(r){
  const changed=!current||r.round!==current.round||r.count!==current.count||r.b!==current.b;
  current=r;side=r.a===uid?0:1;
  $("lobby").hidden=$("back").hidden=true;$("game").hidden=false;
  const names=[r.x,r.y||"참가 대기 중"];
  for(let i=0;i<2;i++){
    $("name"+i).textContent=names[i]+(i===side?" (나)":"");
    $("score"+i).textContent=(i===0?Math.ceil(r.count/2):Math.floor(r.count/2))+"점";
  }
  $("round").textContent=r.round+"라운드";
  displayWord(r.word);displayWords(r.log.slice(1,-1).split("|"),names);
  if(changed){$("answer").value="";$("message").textContent="";}
  tick();
  if(changed&&!$("form").hidden)$("answer").focus();
}
function tick(){
  const r=current;if(!r)return;
  const max=turnLimit(r.count),left=r.b?Math.max(0,r.t+max-now()):max;
  const over=expired(r),old=isOld(r),active=!!r.b&&!over&&!old;
  displayTime(left,max);
  ["0","1"].forEach(i=>{$("p"+i).classList.toggle("active",active&&r.turn===Number(i));$("state"+i).textContent=active&&r.turn===Number(i)?"현재 차례":active?"기다리는 중":"";});
  $("form").hidden=!active||side!==r.turn;
  $("send").disabled=busy||!connected;
  $("result").hidden=!over&&!old;
  $("retry").hidden=side!==0||old;$("retry").disabled=busy||!connected;
  if(old){$("turn").textContent="방 이용 시간이 끝났어요."; $("winner").textContent="새 방을 만들어 주세요."; $("hint").textContent="방 나가기를 눌러주세요.";}
  else if(over){$("turn").textContent="라운드 종료";$("winner").textContent=r.count>=MAX_COUNT?"최대 단어 수 도달 · 무승부":side===r.turn?"시간 초과 · 상대 승리":"승리! 상대 시간 초과";$("hint").textContent=side===0?"같은 방에서 다시 시작할 수 있어요.":"방장이 다시 도전할 때까지 기다려 주세요.";}
  else{$("turn").textContent=!r.b?"친구를 기다리고 있어요":side===r.turn?"나의 차례":"상대방 차례";$("hint").textContent=r.b?"'"+r.tail+"'으로 시작하는 단어를 이어 주세요.":"친구에게 방 코드나 초대 링크를 전달하세요.";}
}
setInterval(tick,100);
$("retry").onclick=async()=>{
  const r=current;if(!r||side!==0||!expired(r)||isOld(r)||busy||!connected)return;
  busy=true;tick();const w=seed();
  try{await api.update(room,{turn:0,t:api.serverTimestamp(),word:w,tail:w.at(-1),log:"|"+w+"|",count:0,round:r.round+1});}
  catch(e){statusText("재도전 실패. 보안 규칙과 연결을 확인하세요.");}
  finally{busy=false;tick();}
};
$("answer").onkeydown=e=>{if(e.isComposing&&e.key==="Enter")e.preventDefault()};
$("form").onsubmit=async e=>{
  e.preventDefault();const r=current;tick();
  if(!r?.b||expired(r)||isOld(r)||side!==r.turn||busy||!connected)return;
  const w=clean($("answer").value),error=errorFor(w,r.word,r.log.slice(1,-1).split("|"));
  if(error){$("message").textContent=error;return;}
  busy=true;tick();
  try{
    if(DICTIONARY_URL)$("message").textContent="사전 확인 중…";
    if(!await checkDictionary(w)){$("message").textContent="사전에 없는 단어예요.";return;}
    if(!current||current.round!==r.round||current.count!==r.count||expired(current)||isOld(current)||!connected)return;
    await api.update(room,{turn:1-side,t:api.serverTimestamp(),word:w,tail:w.at(-1),log:r.log+w+"|",count:r.count+1});
  }catch(e){$("message").textContent="제출 실패 · 차례, 시간, 연결을 확인하세요.";console.error(e);}
  finally{busy=false;tick();}
};
