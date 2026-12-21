const canvas=one('.center canvas'), ctx=canvas.getContext('2d')
const palettes=[
  ['#352454','#f27573','#ffbc71','#fff3b8','#562951'],
  ['#100f3b','#6552c2','#dfa2ff','#ffe4ff','#291859'],
  ['#022442','#00878f','#83f2cd','#ceffdf','#003652']]
function landscape(c,i,wide=false){
  const w=c.canvas.width,h=c.canvas.height
  const [top,mid,end,sun,base]=palettes[i]
  const sky=c.createLinearGradient(0,0,0,h*.72)
  sky.addColorStop(0,top); sky.addColorStop(.72,mid); sky.addColorStop(1,end)
  c.fillStyle=sky
  c.fillRect(0,0,w,h)
  c.fillStyle=sun
  for(let n=0;n<140;n++) c.fillRect(w*(.5+.5*Math.sin(n*42)),h*.55*(n*37%141)/141,2+n%4,2+n%4)
  const x=w*(wide?.76:.55),y=h*(wide?.42:.36),r=h*(wide?.19:.14)
  c.shadowColor=end;c.shadowBlur=60
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  c.shadowBlur=0
  if(i===1){
    c.strokeStyle=sun;c.lineWidth=4
    for(let n=1;n<5;n++){
      c.beginPath();c.ellipse(x,y,r*(1+n*.48),r*.31*n,-.45,0,Math.PI*2);c.stroke()
    }
  }
  for(let n=0;n<6;n++){
    c.fillStyle=base
    c.globalAlpha=.32+n*.11
    c.beginPath();c.moveTo(0,h)
    for(let j=0;j<=w;j+=2){
      const t=j/w*9+n*2
      const noise=i===0?.016*Math.sin(t*8)+.006*Math.cos(t*24):0
      c.lineTo(j,h*(.54+n*.077+.075*Math.cos(t)+.023*Math.sin(3*t)+noise))
    }
    c.lineTo(w,h);c.fill()
  }
  c.globalAlpha=1
  if(wide){
    const shade=c.createLinearGradient(0,0,w,0)
    shade.addColorStop(0,'#103d36');shade.addColorStop(.46,'#103d36ed');shade.addColorStop(1,'#103d3600')
    c.fillStyle=shade;c.fillRect(0,0,w,h)
  }
}
const banner=el('canvas')
banner.width=1600;banner.height=460
landscape(banner.getContext('2d'),2,true)
one('.hero').style.backgroundImage='url('+banner.toDataURL()+')'
const backgrounds=designs.map((name,i)=>{
  $('design').add(new Option(name,i))
  const b=el('button'),art=el('canvas')
  art.width=720;art.height=1280
  landscape(art.getContext('2d'),i)
  b.append(art,el('span',name))
  b.onclick=()=>{db.items.push(fresh(i));select(db.items.length-1);show(1)}
  one('.themes').append(b)
  return art
})
$("design").add(new Option("ジャンル別","auto"))
const lines=()=>current().script.split('\n').map(s=>s.trim()).filter(Boolean)
function draw(t){
  const p=current(),parts=lines(),f=Math.min(t/p.seconds,1)
  const zoom=1+.09*f
  ctx.drawImage(p.design==="auto"?genreBackdrop(p.genre):backgrounds[p.design],-360*(zoom-1),-640*(zoom-1),720*zoom,1280*zoom)
  productFrame(p,f)
  ctx.fillStyle='#06112418';ctx.fillRect(0,0,720,1280)
  ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 32px sans-serif'
  ctx.shadowColor='#101326';ctx.shadowBlur=12
  ctx.fillText('広告 ｜ PR',130,116)
  const index=Math.max(0,Math.min(parts.length-1,Math.floor(f*parts.length)))
  captions(p,parts[index]||'',t,t-index*p.seconds/Math.max(1,parts.length))
  $('seek').value=Math.round(f*1000)
  ctx.shadowBlur=0
  ctx.fillRect(52,1090,610*f,6)
  $('time').textContent=Math.floor(t)+' / '+p.seconds+' 秒　・　9:16'
}
let frame,recording=false,output,file,context,source,recorder,stream,failed
function stop(){
  stopSample()
  cancelAnimationFrame(frame)
  frame=null
  if(source){source.stop();source=null}
  if(context){context.close();context=null}
  window.speechSynthesis?.cancel()
  $('play').textContent='▶ 再生'
  $('audition').textContent='▶ 声だけ試聴'
  $('listenStatus').textContent=''
  if($('listenLine').textContent.includes('停止'))$('lineStatus').textContent=''
  $('listenLine').textContent='▶ この行を試聴'
}
function resetMovie(){
  if (!$('wav').hidden) {
    URL.revokeObjectURL($('wav').href)
    $('wav').hidden=true
  }
  if(output) URL.revokeObjectURL(output)
  $('result').hidden=true
  one('video').removeAttribute('src')
  one('video').load()
  $('message').textContent=''
}
// Mono 48 kHz, 16-bit PCM for editors that accept an external audio track.
function offerWav(pcm){
  const bytes=new ArrayBuffer(44+pcm.length*2)
  const view=new DataView(bytes)
  function tag(at,text){
    for(let i=0;i<text.length;i++) view.setUint8(at+i,text.charCodeAt(i))
  }
  tag(0,'RIFF')
  view.setUint32(4,bytes.byteLength-8,true)
  tag(8,'WAVEfmt ')
  view.setUint32(16,16,true)
  view.setUint16(20,1,true)
  view.setUint16(22,1,true)
  view.setUint32(24,48000,true)
  view.setUint32(28,96000,true)
  view.setUint16(32,2,true)
  view.setUint16(34,16,true)
  tag(36,'data')
  view.setUint32(40,pcm.length*2,true)
  for(let i=0;i<pcm.length;i++) view.setInt16(44+i*2,Math.round(pcm[i]*32767),true)
  $('wav').href=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}))
  $('wav').hidden=false
}

let cachedVoice, cancelGeneration
const tones={happy:[105,1,120],calm:[90,-1,85],female:[100,0,110],male:[100,0,110]}
function preset(){
  const values=tones[current().voice]
  if(!values)return
  for(const [i,id] of ['rate','pitch','emphasis'].entries()){
    current()[id]=$(id).value=String(values[i])
  }
}
$('resetTone').onclick=()=>{
  preset()
  $('rate').oninput()
}
function voiceHelp(){
  $('tuning').hidden=!tones[current().voice]
  $('rateText').value=(current().rate/100).toFixed(2)+'倍'
  $('pitchText').value=(current().pitch>0?'+':'')+current().pitch+' 半音'
  $('emphasisText').value=current().emphasis+'%'

  const mode=$('voice').value
  $('bundle').textContent=mode==='file'?'外部音声用の原稿と投稿文を準備':'台本・音声・3つの投稿文を一括準備'
  if(mode==='file')$('fileOptions').open=true
  refreshExternal()
  $('voiceHelp').textContent=credits[mode]
    ? '再生・書き出し時に端末で自動生成。初回は約30MBをダウンロードします。投稿文に追加される音声クレジットを残してください。'
    : mode==='file'?'外部音声は字幕に自動同期しません。':'ナレーションは入りません。'
}
function changeVoice(){
  stop()
  resetMovie()
  draw(0)
  current().voice=$('voice').value
  preset()
  voiceHelp()
  uncheck()
  save()
}
$('voice').onchange=()=>{changeVoice();renderCandidates()}
let reader, readerVoice, idleTimer
function releaseReader(){
  clearTimeout(idleTimer)
  reader?.terminate()
  reader=null
}
function narrate(voice,captions,duration,only=null,force=false){
  const p=current()
  const parts=speechLines(captions)
  const settings={rate:p.rate/100,pitch:Number(p.pitch),emphasis:p.emphasis/100}
  const key=JSON.stringify([voice,parts,duration,settings])
  if(voice==='calm')voice='female'
  if(force)cachedVoice=null
  if(only==null&&cachedVoice?.key===key)return Promise.resolve(cachedVoice)
  if(parts.length>duration)throw Error('字幕を1秒に1行以下にしてください。')
  if(only==null)$('message').textContent='日本語辞書と音声を読み込み中…'
  return new Promise((resolve,reject)=>{
    clearTimeout(idleTimer)
    if(readerVoice!==voice)releaseReader()
    readerVoice=voice
    reader??=new Worker('narration-worker.js?v=3')
    function done(error,data){
      cancelGeneration=null
      if(error){
        releaseReader()
        return reject(Error(error))
      }
      idleTimer=setTimeout(releaseReader,45000)
      data.readings.forEach((kana,i)=>{
        if(kana)recentKana.set(parts[i],kana)
        if(recentKana.size>120)recentKana.delete(recentKana.keys().next().value)
      })
      if(only==null)cachedVoice={key,...data}
      resolve(data)
    }
    cancelGeneration=()=>done('音声生成を中止しました。')
    reader.onerror=()=>done('音声を生成できません。読み方を確認してください。')
    reader.onmessage=({data})=>{
      if(data.progress){
        $(only==null?'message':'lineStatus').textContent='音声生成中 '+data.progress
      }else done(data.error,data)
    }
    reader.postMessage({voice,parts,duration,settings,only,force})
  })
}
function lockEditor(locked){
  document.querySelectorAll('section:nth-child(2) :is(input,textarea,select,button)').forEach(b=>{
    if(b.id!=='cancel') b.disabled=locked
  })
}
$('cancel').onclick=()=>cancelGeneration?cancelGeneration():finish('中止しました。')

function finish(error){
  stop()
  stream?.getTracks().forEach(track=>track.stop())
  stream=null
  recording=false
  lockEditor(false)
  $("cancel").hidden=true
  $('message').textContent=error||'保存前に動画と音声を確認してください。'
  draw(0)
}
async function start(exporting,solo=false){
  if(recording) return
  if(frame){stop();draw(0);if(!exporting)return}
  const parts=lines(),duration=Number(current().seconds)
  if(!parts.length||parts.some(s=>Array.from(s).length>48))
    return notify('台本を1行1〜48文字で入力してください')
  stop()
  resetMovie()
  failed=false
  const voice=$('voice').value
  const audio=voice==='file' && chosen()?.file
  if(voice==='file'&&!audio) return notify('音声ファイルを選択してください')
  recording=true
  if(solo)$('listenStatus').textContent='音声を準備中…'
  lockEditor(true)
  try{
    if(exporting && (!canvas.captureStream||!window.MediaRecorder))
      throw Error('この環境では動画を書き出せません。ナレーションは「再生」後にWAVで保存できます。')
    if(audio || credits[voice] || current().music!=='off'){
      $('cancel').hidden=false
      const ac=context=new AudioContext({sampleRate:48000})
      await ac.resume()
      if(context!==ac)return
      let buffer
      if(audio){
        buffer=await ac.decodeAudioData(await audio.arrayBuffer())
        if(context!==ac)return
        chosen().seconds=buffer.duration
        refreshExternal()
        if(exporting&&buffer.duration>duration+.05&&!confirm('音声は'+buffer.duration.toFixed(1)+'秒です。末尾を切って書き出しますか？')){
          finish('書き出しを中止しました。動画の長さを変更できます。')
          return
        }
      }else if(credits[voice]){
        const {pcm,readings}=await narrate(voice,parts,duration)
        showKana(readings[selectedLine()])
        if(context!==ac)return
        offerWav(pcm)
        buffer=ac.createBuffer(1,pcm.length,48000)
        buffer.copyToChannel(pcm,0)
      }
      if(context!==ac)return
      if(ac.state!=='running') throw Error('音声が停止しています。もう一度再生してください。')
      $('cancel').hidden=true
      $('message').textContent=''
      if(exporting) stream=canvas.captureStream(15)
      const dest=exporting?ac.createMediaStreamDestination():ac.destination
      source=mix(ac,buffer,duration,dest,solo)
      if(exporting) stream.addTrack(dest.stream.getAudioTracks()[0])
    }
    if(exporting){
      if(!stream) stream=canvas.captureStream(15)
      const mimeType=['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
      if(!mimeType) throw Error('対応する録画形式がありません。')
      const chunks=[]
      recorder=new MediaRecorder(stream,{mimeType})
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onerror=()=>{failed=true}
      recorder.onstop=()=>{
        if(failed||!chunks.length)return finish('録画に失敗しました。画面を開いたまま再試行してください。')
        const name='sns-'+Date.now()+'.'+mimeType.split('/')[1]
        file=new File(chunks,name,{type:mimeType})
        output=URL.createObjectURL(file)
        one('video').src=$('download').href=output
        $('download').download=name
        $('download').textContent=name.split('.')[1].toUpperCase()+'を保存'
        $('share').hidden=!navigator.canShare?.({files:[file]})
        $('result').hidden=false
        finish()
      }
      recorder.start()
      $('message').textContent='書き出し中…'
    }else{
      recording=false
      lockEditor(false)
      $('play').textContent='停止'
      if(solo){
        $('audition').textContent='■ 試聴を停止'
        $('listenStatus').textContent='試聴中（BGMなし）'
      }
    }
    draw(0)
    source?.start()
    const clock=context
    const now=()=>clock?clock.currentTime*1000:performance.now()
    const begin=now()
    let previous=-1
    function tick(){
      if(clock && clock.state!=='running'){
        if(exporting){failed=true;recorder.stop()}
        else finish('音声が中断されました。もう一度再生してください。')
        return
      }
      const t=(now()-begin)/1000
      if(t-previous>=1/15){draw(Math.min(duration,t));previous=t}
      if(t<duration) frame=requestAnimationFrame(tick)
      else if(exporting) recorder.stop()
      else stop()
    }
    tick()
  }catch(e){ finish(audio?'音声の読み込みまたは合成に失敗しました。音声なしでもお試しください。':e.message); if(solo)$('listenStatus').textContent=$('message').textContent }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&recording&&recorder?.state==='recording'){
    failed=true;cancelAnimationFrame(frame);recorder.stop()
  }
})
$('audition').onclick=()=>start(false,true)
$('play').onclick=()=>start(false)
$('record').onclick=()=>start(true)
$('share').onclick=async()=>{
  try{await navigator.share({files:[file]})}
  catch{notify('共有を中止しました。保存も利用できます')}
}
$('speak').onclick=()=>{
  stop()
  if(!window.speechSynthesis)return notify('読み上げ非対応です')
  const u=new SpeechSynthesisUtterance(lines().join('。'))
  u.lang='ja-JP'
  u.onerror=()=>notify('読み上げができませんでした')
  speechSynthesis.speak(u)
}
select(db.index)
show(0)
