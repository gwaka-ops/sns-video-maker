const $ = id => document.getElementById(id)
const one = selector => document.querySelector(selector)
const el = (tag,text='') => Object.assign(document.createElement(tag),{textContent:text})
const designs = ['夕暮れ','星の軌道','深い海']
const date = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)
const fmt = n => n.toLocaleString('ja-JP')
const key = 'sns-video-maker-v1'
const defaults={syncLength:'auto',outro:'after',rate:'100',pitch:'0',emphasis:'110',intro:'',effect:'zoom',music:'off',musicVol:'28',speechVol:'100',hook:'',cta:'',motion:'still',place:'middle',size:'48',ink:'#ffffff'}
function fresh(design=0){
  return {...defaults,place:"bottom",motion:"pop",hook:"こんな悩み、ありませんか？",cta:"詳細はプロフィールへ",design:String(design),genre:'暮らし',topic:'',seconds:'15',url:'',posts:{},
    script:'朝の支度をもっとラクに\n鍵や小物はトレーにまとめて\n玄関に置いて忘れ物対策\n気になる方はプロフィールへ'}
}
let db = {items:[fresh()],index:0,logs:[]}
let writable = true
try { db = JSON.parse(localStorage.getItem(key)) || db }
catch { writable=false }
const current = () => db.items[db.index]
function save(){
  try {
    if(!writable) throw Error()
    localStorage.setItem(key,JSON.stringify(db))
    $('saved').textContent='✓ 自動保存済み'
  } catch { $('saved').textContent='保存不可・内容を控えてください' }
}
let timer
function notify(text){
  $('toast').textContent=text
  $('toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('toast').hidden=true,2600)
}
async function copy(id){
  const field=$(id)
  if(!field.value.trim()) return notify('内容を入力してください')
  try { await navigator.clipboard.writeText(field.value); notify('コピーしました') }
  catch { field.focus(); field.select(); notify('長押しでコピーしてください') }
}
const paths=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M3 4h18v16H3z M10 9l5 3-5 3z',
'M3 11L21 3l-7 18-3-7z M11 14L21 3',
'M4 20v-6m7 6V4m7 16V9',
'M2 12Q12 -2 22 12Q12 26 2 12z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
'M5 4l6 16 2-7 7-2z M15 15l6 6',
'M4 8h16v13H4z M8 8V6a4 4 0 0 1 8 0v2']
const icon=i=>'<svg viewBox="0 0 24 24"><path d="'+paths[i]+'"/></svg>'
const tabs=['ホーム','動画制作','投稿管理','実績記録'].map((name,i)=>{
  const b=el('button')
  b.innerHTML=icon(i)+name
  b.onclick=()=>show(i)
  one('nav').append(b)
  return b
})
const title=(p,i)=>p.topic.trim()||'動画 '+(i+1)+'・'+(designs[p.design]||p.genre)
function show(i){
  if(importing)return notify('ファイルの読み込み中です')
  if(recording) return notify('書き出し中です')
  stop()
  $('editor').hidden=i!==4
  if(i!==4)$('cutOutput').pause()
  tabs.forEach((b,j)=>{
    b.classList.toggle('active',(i===4?1:i)===j)
    document.querySelectorAll('section')[j].hidden=i!==j
  })
  if(i===0) home()
  for(const id of ['project','target']){
    $(id).replaceChildren(...db.items.map((p,n)=>new Option(title(p,n),n)))
    $(id).value=db.index
  }
  if(i===1) draw(0)
  if(i===2) loadPost()
  if(i===3) historyList()
  scrollTo(0,0)
}
function home(){
  const m=date().slice(0,7)
  const logs=db.logs.filter(l=>l.day.startsWith(m))
  const sum=k=>logs.reduce((s,l)=>s+l[k],0)
  const total=sum('income')
  $('month').textContent=Number(m.slice(-2))+'月の収益'
  $('total').textContent='¥'+fmt(total)
  one('progress').value=total
  $('ratio').textContent='達成率 '+Math.floor(total/1000)+'%　'+(total>=100000?'目標達成！':'あと ¥'+fmt(100000-total))
  one('.stats').replaceChildren(...['今月の再生数','クリック数','記録件数'].map((name,i)=>{
    const box=el('article'),span=el('span',name)
    box.innerHTML=icon(i+4)
    span.append(el('b',fmt([sum('views'),sum('clicks'),logs.length][i])))
    box.append(span)
    return box
  }))
  $('recent').replaceChildren(...db.items.map((p,i)=>{
    const b=el('button',title(p,i))
    b.className='row'
    b.append(el('span',Number(videoDuration(p).toFixed(2))+'秒　›'))
    b.onclick=()=>{ select(i); show(1) }
    return b
  }).reverse())
}
const fields=['topic','script','genre','seconds','design','url',...Object.keys(defaults)]
function select(i){
  stop()
  db.index=Number(i)
  for(const key in defaults) current()[key]??=defaults[key]
  fields.forEach(id=>$(id).value=current()[id])
  restoreMaterials()
  updateWords()
  studioInfo()
  thumbnails()
  loadCandidates()
  $('voice').value=current().voice||'none'
  voiceHelp()
  resetMovie()
  promptText()
  loadPost()
  save()
}
function promptText(){
  const p=current()
  $('prompt').value='広告用の縦型SNS動画の日本語台本を作ってください。ジャンルは'+p.genre+'、テーマは「'+(p.topic||'おすすめ商品')+'」。'+p.seconds+'秒、'+p.seconds/3+'行、各行15文字以内。冒頭は悩み、最後はプロフィールへの案内。事実を捏造せず、誇大表現を避け、字幕だけを改行区切りで出力。'
}
fields.forEach(id=>$(id).oninput=()=>{
  current()[id]=$(id).value
  if(id==='script')renderReadings()
  if(id!=='url'){
    stop()
    resetMovie()
    promptText()
    if(id==='genre') searchMaterials()
    if(id==='design'||id==='genre') renderLedger()
    studioInfo()
    draw(id==='cta'?Math.max(0,videoDuration()-1):0)
    voiceHelp()
  }
  uncheck()
  save()
})
function uncheck(){
  $('ad').checked=$('rights').checked=false
  $('copyPost').disabled=true
}
function loadPost(){
  const p=current().posts[$('platform').value]||{}
  $('caption').value=p.caption||''
  $('tags').value=p.tags||''
  postText()
}
const tohokuCredit=style=>'音声合成（調整済み）：tohoku-f01-'+style+' © 2015 東北大学 Ito-Nose Lab CC BY 4.0 https://github.com/icn-lab/htsvoice-tohoku-f01 https://creativecommons.org/licenses/by/4.0/'
const credits={
  female:tohokuCredit('neutral'),
  calm:tohokuCredit('neutral'),
  happy:tohokuCredit('happy'),
  male:'音声合成（調整済み）：NIT ATR503 M001 © 2003–2012 名古屋工業大学 CC BY 3.0 https://hts.sp.nitech.ac.jp/ https://creativecommons.org/licenses/by/3.0/'
}
function postText(){
  uncheck()
  const credit=current().voice==='file'?current().externalCredit:credits[current().voice]
  $('post').value='広告｜PR\n'+$('caption').value+'\n'+ $('tags').value+ (credit?'\n'+credit:'')
}
$('project').onchange=()=>select($('project').value)
$('platform').onchange=loadPost
$('caption').oninput=$('tags').oninput=()=>{
  current().posts[$('platform').value]={caption:$('caption').value,tags:$('tags').value}
  postText()
  save()
}
$('ad').onchange=$('rights').onchange=()=>$('copyPost').disabled=!($('ad').checked&&$('rights').checked)
$('copyPost').onclick=()=>copy('post')
$('copyLink').onclick=()=>copy('url')
$('copyPrompt').onclick=()=>copy('prompt')
$('copyScript').onclick=()=>copy('script')
$('next').onclick=()=>show(2)
$('day').value=date()
$('network').innerHTML=$('platform').innerHTML
one('form').onsubmit=e=>{
  e.preventDefault()
  const log={day:$('day').value,network:$('network').value,name:$('target').selectedOptions[0].text}
  for(const id of ['views','clicks','income']) log[id]=Number($(id).value)
  if(!log.views&&!log.clicks&&!log.income) return notify('実績を入力してください')
  db.logs.unshift(log)
  for(const id of ['views','clicks','income']) $(id).value=''
  save()
  historyList()
}
function historyList(){
  $('history').replaceChildren(...db.logs.map((l,i)=>{
    const row=el('div',l.day+' '+l.network+' '+l.name)
    row.className='row'
    const del=el('button','削除')
    del.onclick=()=>{ if(confirm('この記録を削除しますか？')){db.logs.splice(i,1); save(); historyList()} }
    row.append(el('span',l.views+'再生 / '+l.clicks+'クリック / ¥'+fmt(l.income)),del)
    return row
  }))
}
