const $=s=>document.querySelector(s)
const statusText=t=>$('#status').textContent=t
const code=$('#code'), nick=$('#nick'), word=$('#word')
code.value=location.hash.slice(1)
nick.value=sessionStorage.getItem('chainNick')||''
let api,db,uid,room,stop,current,side,offset=0,connected=false,busy=false,expired=false
const now=()=>Date.now()+offset
async function connect(){
 if(db)return
 const base='https://www.gstatic.com/firebasejs/11.10.0/'
 const [{initializeApp},authLib,rt]=await Promise.all(['app','auth','database'].map(k=>import(base+'firebase-'+k+'.js')))
 const app=initializeApp(window.firebaseConfig,'word-chain')
 const auth=authLib.getAuth(app)
 await auth.authStateReady()
 uid=(auth.currentUser|| (await authLib.signInAnonymously(auth)).user).uid
 api=rt
 db=rt.getDatabase(app)
 rt.onValue(rt.ref(db,'.info/serverTimeOffset'),s=>offset=s.val()||0)
 rt.onValue(rt.ref(db,'.info/connected'),s=>{
  connected=!!s.val()
  if(current)statusText(connected?'':'연결을 복구하고 있어요. 시간은 계속 흐릅니다.')
 })
}
function reset(){
 stop?.()
 current=room=stop=null
 $('#lobby').hidden=false
 $('#game').hidden=true
 $('#back').hidden=false
 history.replaceState(null,'',location.pathname)
}
async function enter(create){
 if(!window.firebaseConfig?.databaseURL || !window.firebaseConfig?.appId)return statusText('새 Firebase 프로젝트의 웹 앱 설정을 config.js에 입력해 주세요.')
 if(busy)return
 const name=nick.value.trim()
 if(!name)return statusText('별명을 입력하세요.')
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const id=create?Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%32]).join(''):code.value.trim().toUpperCase()
 if(!/^[A-Z2-9]{8}$/.test(id))return statusText('방 코드 8자리를 확인하세요.')
 busy=true
 statusText('연결 중…')
 try{
  await connect()
  const target=api.ref(db,'wordChainV1/'+id)
  const t=api.serverTimestamp()
  if(create){
   const seeds=['전망','바다','기차','나무','과자','우산']
   const w=seeds[Math.floor(Math.random()*seeds.length)]
   await api.set(target,{a:uid,b:'',x:name,y:'',turn:0,created:t,t,word:w,tail:w.at(-1),log:'|'+w+'|'})
  }else{
   // 기존 참가자는 읽기 가능, 새 참가자는 빈 자리에만 원자적으로 등록
   let existing
   try{existing=await api.get(target)}catch(e){if(!/permission/i.test(e.message))throw e}
   if(existing&&!existing.exists())return statusText('종료되었거나 없는 방입니다.')
   if(!existing)await api.update(target,{b:uid,y:name,t})
  }
  sessionStorage.setItem('chainNick',name)
  room=target
  location.hash=id
  $('#room').textContent=id
  statusText('')
  stop=api.onValue(room,s=>{
   if(!s.exists()){reset();statusText('방이 종료되었습니다.');return}
   render(s.val())
  },()=>{reset();statusText('방이 종료되었거나 접근 권한이 없습니다.')})
 }catch(e){
  statusText(/permission/i.test(e.message)?'방이 가득 찼거나 만료되었습니다. 방 생성도 안 되면 Firebase 규칙을 확인하세요.':'연결 실패 · 인터넷 연결과 Firebase 익명 로그인을 확인하세요.')
  console.error(e)
 }finally{busy=false}
}
$('#create').onclick=()=>enter(true)
$('#join').onclick=()=>enter(false)
$('#copy').onclick=async()=>{
 const link=location.href.split('#')[0]+'#'+$('#room').textContent
 try{await navigator.clipboard.writeText(link);statusText('초대 링크를 복사했어요.')}
 catch{prompt('이 링크를 복사해 주세요.',link)}
}
$('#leave').onclick=async()=>{
 if(!confirm('두 사람의 대결을 종료하고 방을 삭제할까요?'))return
 try{await api.remove(room)}catch{statusText('삭제하지 못했습니다. 다시 시도해 주세요.')}
}
function render(r){
 current=r
 side=r.a===uid?0:1
 expired=false
 $('#game').hidden=$('#back').hidden=false
 $('#back').hidden=$('#lobby').hidden=true
 $('#copy').hidden=!!r.b
 const list=r.log.slice(1,-1).split('|')
 const names=[r.x,r.y||'참가 대기 중']
 document.querySelectorAll('label').forEach((el,i)=>{
  el.classList.toggle('active',!!r.b&&r.turn===i)
  el.textContent=names[i]+(side===i?' (나)':'')
  const score=document.createElement('strong')
  score.textContent=Math.floor((list.length-i)/2)+'점'
  el.append(score)
 })
 $('#count').textContent='단어 '+list.length+'개'
 $('#tiles').replaceChildren(...Array.from(r.word,c=>{
  const b=document.createElement('b');b.textContent=c;return b
 }))
 $('ul').replaceChildren(...list.map((w,i)=>{
  const li=document.createElement('li'),tag=document.createElement('span')
  tag.textContent=i?names[(i-1)%2]:'시작'
  tag.className='p'+((i-1)%2)
  li.append(tag,w);return li
 }).reverse())
 $('ul').scrollTop=0
 $('#turn').textContent=!r.b?'친구를 기다리고 있어요':side===r.turn?'나의 차례':names[r.turn]+' 차례'
 $('#hint').textContent=r.b?'첫 글자 · '+r.tail:'친구에게 초대 링크나 방 코드를 보내세요.'
 $('#msg').textContent=''
 $('form').hidden=!r.b||side!==r.turn
 word.value=''
 tick()
 if(!$('form').hidden)word.focus()
}
function tick(){
 const r=current
 if(!r||expired)return
 const ms=r.b?Math.max(0,Math.min(15000,r.t+15000-now())):15000
 $('#time').textContent='◷ '+Math.ceil(ms/1000)+'초'
 $('#bar').style.width=ms/150+'%'
 if(!ms||now()>=r.created+3600000){
  expired=true
  $('form').hidden=true
  $('#turn').textContent=ms?'방이 만료되었습니다':(side===r.turn?'시간 초과 · 패배':'🏆 승리! 상대 시간 초과')
  $('#hint').textContent='나가기를 누르면 새 방을 만들 수 있어요.'
  document.querySelectorAll('label').forEach(l=>l.classList.remove('active'))
 }
}
setInterval(tick,80)
word.onkeydown=e=>{if(e.isComposing&&e.key==='Enter')e.preventDefault()}
$('form').onsubmit=async e=>{
 e.preventDefault()
 tick()
 const r=current,w=word.value.trim().normalize()
 const fail=t=>$('#msg').textContent=t
 if(!r?.b||expired||busy||side!==r.turn)return
 if(!connected)return fail('연결을 기다려 주세요.')
 if(!/^[가-힣]{2,20}$/.test(w))return fail('한글 2~20글자를 입력하세요.')
 if(!w.startsWith(r.tail))return fail('첫 글자를 확인하세요.')
 if(r.log.includes('|'+w+'|'))return fail('이미 사용한 단어예요.')
 busy=true
 try{await api.update(room,{turn:1-side,t:api.serverTimestamp(),word:w,tail:w.at(-1),log:r.log+w+'|'})}
 catch{fail('제출되지 않았습니다. 남은 시간과 차례를 확인하세요.')}
 finally{busy=false}
}

