// Independent, in-memory assembly of local movies. Nothing is uploaded.
;(()=>{
const clips=[],surface=$('cutCanvas'),g=surface.getContext('2d')
const value=id=>$(id).value
const length=c=>c.end-c.start
const total=()=>clips.reduce((sum,c)=>sum+length(c),0)
const status=text=>$('cutStatus').textContent=text
let result,run,revision=0
function invalidate(){
  $('cutOutput').pause()
  $('cutOutput').removeAttribute('src')
  if(result)URL.revokeObjectURL($('cutDownload').href)
  result=null
  $('cutResult').hidden=true
}
function openEditor(){
  if(recording||importing)return show(4)
  one('video').pause()
  show(4)
  inspect(0)
}
$('aiOpen').onclick=$('aiHome').onclick=openEditor
$('cutBack').onclick=()=>show(1)
function waitVideo(v,event){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(fail,15000)
    function cleanup(){
      clearTimeout(timer)
      v.removeEventListener(event,ok)
      v.removeEventListener('error',fail)
    }
    function ok(){cleanup();resolve()}
    function fail(){cleanup();reject(Error('映像を読み込めません。H.264・AACのMP4をお試しください。'))}
    v.addEventListener(event,ok)
    v.addEventListener('error',fail)
  })
}
async function seek(c,t){
  const v=c.video
  if(!v.seeking&&Math.abs(v.currentTime-t)<.002&&v.readyState>=2)return
  const done=waitVideo(v,'seeked')
  v.currentTime=t
  await done
}
function release(v){
  v.pause()
  URL.revokeObjectURL(v.src)
  v.removeAttribute('src')
  v.load()
}
async function add(file){
  if(!/\.(mp4|mov)$/i.test(file.name)&&!['video/mp4','video/quicktime'].includes(file.type))
    throw Error('MP4かMOVを選んでください。')
  const v=el('video')
  v.playsInline=true
  v.muted=true
  v.preload='auto'
  try{
    const ready=waitVideo(v,'loadedmetadata')
    v.src=URL.createObjectURL(file)
    await ready
    if(!Number.isFinite(v.duration)||!v.duration||!v.videoWidth)throw Error('動画の長さや大きさを取得できません。')
    let buffer=null
    try{buffer=await decodeBytes(await file.arrayBuffer())}catch{
      if(!confirm(file.name+' の音声がないか、デコードできません。音声なしで追加しますか？'))throw Error('追加を中止しました。AAC音声のMP4でお試しください。')
    }
    clips.push({name:file.name,video:v,buffer,spans:buffer?analyzeVoice(buffer):[],
      start:0,end:v.duration,volume:100,keyword:'',text:'',cues:[]})
  }catch(e){release(v);throw e}
}
let picking=false
$('cutFiles').onclick=e=>{e.target.value='';picking=true}
$('cutFiles').oncancel=()=>{picking=false}
// Some file providers return to Safari without firing change.
function checkFiles(){
  if(picking&&!document.hidden)setTimeout(()=>{if(picking)receive()},350)
}
window.addEventListener('focus',checkFiles)
window.addEventListener('pageshow',checkFiles)
document.addEventListener('visibilitychange',checkFiles)
async function receive(){
  const files=Array.from($('cutFiles').files)
  if(importing||recording||!files.length)return
  picking=false
  importing=true
  $('cutFields').disabled=true
  const notes=[]
  try{
    for(const file of files){
      $('cutImport').textContent='読み込み中… '+file.name
      try{await add(file)}catch(e){notes.push(file.name+'　'+e.message)}
    }
    $('cutImport').textContent=notes.join('\n')
    $('cutFiles').value=''
    rebuild()
  }finally{importing=false;$('cutFields').disabled=false}
}
$('cutFiles').onchange=$('cutFiles').oninput=receive

function align(c){
  const parts=c.text.split('\n').map(s=>s.trim()).filter(Boolean)
  const spans=c.spans.filter(s=>s.to>c.start&&s.from<c.end).map(s=>({
    from:Math.max(0,s.from-c.start),to:Math.min(length(c),s.to-c.start)
  }))
  const times=alignSpeech(spans,parts.map(readingWeight),length(c))
  c.cues=parts.map((text,i)=>({text,from:times[i],to:times[i+1]??length(c)}))
}
function button(parent,name,fn,disabled=false){
  const b=el('button',name)
  b.disabled=disabled
  b.onclick=fn
  parent.append(b)
}
function input(parent,label,type,val,update){
  const wrap=el('label',label),field=el(type==='textarea'?type:'input')
  if(type!=='textarea')field.type=type
  if(type==='number'){field.step='0.01';field.min=0;field.inputMode='decimal'}
  field.value=val
  field[type==='number'?'onchange':'oninput']=()=>update(field)
  wrap.append(field)
  parent.append(wrap)
  return field
}
function pair(parent){
  const box=el('div')
  box.className='pair'
  parent.append(box)
  return box
}
function card(c,i,offset){
  const box=el('div')
  box.append(el('div',(i+1)+'　'+c.name),el('p',c.video.duration.toFixed(2)+'秒 ・ '+(c.buffer?'元音声あり':'音声なし')))
  function move(j){
    clips.splice(i,1)
    clips.splice(j,0,c)
    rebuild()
  }
  button(box,'↑',()=>move(i-1),!i)
  button(box,'↓',()=>move(i+1),i===clips.length-1)
  button(box,'確認',()=>inspect(offset,true))
  button(box,'削除',()=>{
    if(!confirm(c.name+' を外しますか？'))return
    clips.splice(i,1)
    release(c.video)
    rebuild()
  })
  const trim=pair(box)
  for(const [key,name] of [['start','開始（秒）'],['end','終了（秒）']]){
    input(trim,name,'number',c[key].toFixed(2),f=>{
      const t=f.valueAsNumber
      if(!(t>=0&&t<=c.video.duration+.005&&(key==='start'?t<c.end:t>c.start))){
        f.value=c[key].toFixed(2)
        return notify('開始と終了を動画の範囲で指定してください')
      }
      c[key]=Math.min(t,c.video.duration)
      align(c)
      rebuild(offset+(key==='start'?0:Math.max(0,length(c)-.08)))
    })
  }
  if(c.buffer){
    const level=el('output',c.volume+'%')
    const slider=input(box,'元音声 ','range',c.volume,f=>{
      c.volume=Number(f.value)
      level.value=c.volume+'%'
      invalidate()
    })
    slider.before(level)
  }
  const timing=el('details')
  function cues(){
    timing.replaceChildren(el('summary','字幕の開始・終了を調整（カット後の秒数）'))
    for(const [j,q] of c.cues.entries()){
      timing.append(el('p',q.text))
      const row=pair(timing)
      for(const [key,label] of [['from','開始'],['to','終了']]){
        input(row,label,'number',q[key].toFixed(2),f=>{
          const t=f.valueAsNumber
          const prev=c.cues[j-1],next=c.cues[j+1]
          const valid=key==='from'
            ? t>=0&&t<q.to&&(!prev||t>prev.from)
            : t>q.from&&t<=length(c)&&(!next||t<next.to)
          if(!valid){
            f.value=q[key].toFixed(2)
            return notify('隣の字幕と重ならない時刻にしてください')
          }
          // Move a shared edge in one action, preserving intentional gaps.
          if(key==='from'&&prev&&prev.to>t)prev.to=t
          if(key==='to'&&next&&next.from<t)next.from=t
          q[key]=t
          cues()
          invalidate()
          inspect(offset+q.from)
        })
      }
    }
    timing.hidden=!c.cues.length
  }
  input(box,'字幕（改行で分割・各行24文字まで）','textarea',c.text,f=>{
    c.text=f.value
    align(c)
    cues()
    invalidate()
    inspect(offset+(c.cues[0]?.from||0))
  })
  input(box,'強調する言葉','text',c.keyword,f=>{
    c.keyword=f.value.trim()
    invalidate()
    inspect(offset+(c.cues.find(q=>q.text.includes(c.keyword))?.from||0))
  })
  cues()
  box.append(timing)
  $('cutList').append(box)
}
function rebuild(t=0){
  invalidate()
  $('cutList').replaceChildren()
  let offset=0
  clips.forEach((c,i)=>{card(c,i,offset);offset+=length(c)})
  $('cutSeek').max=offset
  inspect(t)
}
function clock(t){
  $('cutTime').textContent=t.toFixed(2)+' / '+total().toFixed(2)+' 秒'
  $('cutSeek').value=t
}
async function inspect(t,scroll=false){
  const id=++revision
  clock(t)
  if(!clips.length){g.clearRect(0,0,surface.width,surface.height);return}
  if(scroll)surface.scrollIntoView({block:'center'})
  for(const [i,c] of clips.entries()){
    if(t>=length(c)&&i<clips.length-1){t-=length(c);continue}
    t=Math.min(t,Math.max(0,length(c)-.01))
    try{
      await seek(c,c.start+t)
      if(id===revision)paint(c,i,t)
    }catch(e){if(id===revision)status(e.message)}
    break
  }
}
$('cutSeek').oninput=e=>inspect(Number(e.target.value))
$('cutFields').addEventListener('input',e=>{
  if(!e.target.id||['cutSeek','cutFiles'].includes(e.target.id))return
  $('cutLevel').value=value('cutVolume')+'%'
  invalidate()
  inspect(Number(value('cutSeek')))
})

function paint(c,i,t){
  const v=c.video,scale=Math.max(720/v.videoWidth,1280/v.videoHeight)
  const w=v.videoWidth*scale,h=v.videoHeight*scale
  g.save()
  g.scale(surface.width/720,surface.width/720)
  g.drawImage(v,(720-w)/2,(1280-h)/2,w,h)
  const boss=value('cutStyle')==='boss'
  const accent=boss?'#ffde54':'#62ebc3'
  function badge(text,y,color,bg,size){
    g.font='bold '+size+'px sans-serif'
    const width=Math.min(512,g.measureText(text).width)
    g.fillStyle=bg
    g.beginPath()
    g.roundRect(52,y-28,width+36,56,14)
    g.fill()
    g.fillStyle=color
    g.fillText(text,70,y,512)
  }
  g.textBaseline='middle'
  badge('PR  ｜  AI生成映像を含む',148,'white','#12131ddb',24)
  if(boss)badge('赤ちゃん社長のイチオシ',216,'#191628',accent,29)
  const product=[value('cutProduct'),value('cutPrice')].filter(Boolean).join('　')
  if(product)badge(product,300,'white','#12131ddb',32)
  if(value('cutShop')&&i===clips.length-1)badge(value('cutShop'),982,'#15142a',accent,32)
  const cue=c.cues.find(q=>q.from<=t&&t<q.to)
  if(cue){
    const chars=Array.from(cue.text)
    const marked=new Set()
    if(c.keyword){
      for(const match of cue.text.matchAll(new RegExp(c.keyword.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gu'))){
        const start=Array.from(cue.text.slice(0,match.index)).length
        Array.from(c.keyword).forEach((_,j)=>marked.add(start+j))
      }
    }
    g.lineJoin='round'
    g.strokeStyle='#12101f'
    g.lineWidth=10
    for(let k=0;k<chars.length;k+=12){
      const row=chars.slice(k,k+12).map((ch,j)=>{
        const bold=marked.has(k+j)
        const font='900 '+(bold?56:44)+'px sans-serif'
        g.font=font
        return {ch,font,width:g.measureText(ch).width,bold}
      })
      const width=row.reduce((sum,r)=>sum+r.width,0)
      g.save()
      g.translate(326,chars.length>12?785+k/12*68:823)
      g.scale(Math.min(1,540/Math.max(width,1)),1)
      let x=-width/2
      for(const r of row){
        g.font=r.font
        g.fillStyle=r.bold?accent:'white'
        g.strokeText(r.ch,x,0)
        g.fillText(r.ch,x,0)
        x+=r.width
      }
      g.restore()
    }
  }
  const fx=value('cutTransition')
  if(fx!=='off'){
    const a=Math.min(i?t:1,i<clips.length-1?length(c)-t:1)
    g.globalAlpha=.65*Math.max(0,1-a/.18)
    g.fillStyle=fx==='flash'?'white':'black'
    g.fillRect(0,0,720,1280)
  }
  g.restore()
}

function mixClips(ac,dest,duration){
  const music=value('cutMusic')
  const gain=ac.createGain()
  gain.connect(dest)
  const bg=ac.createBufferSource()
  if(music!=='off'){
    bg.buffer=score(ac,music,duration)
    bg.connect(gain)
  }
  const level=Number(value('cutVolume'))/100
  gain.gain.value=level
  return (c,i,when)=>{
    if(!i&&bg.buffer)bg.start(when)
    if(i&&$('cutPop').checked){
      const tone=ac.createOscillator(),amp=ac.createGain()
      tone.frequency.setValueAtTime(820,when)
      tone.frequency.exponentialRampToValueAtTime(320,when+.11)
      amp.gain.setValueAtTime(.08,when)
      amp.gain.exponentialRampToValueAtTime(.0001,when+.13)
      tone.connect(amp).connect(dest)
      tone.start(when)
      tone.stop(when+.14)
    }
    if(!c.buffer||!c.volume)return
    const voice=ac.createBufferSource(),volume=ac.createGain()
    voice.buffer=c.buffer
    volume.gain.value=c.volume/100
    voice.connect(volume).connect(dest)
    voice.start(when,c.start,length(c))
    if($('cutDuck').checked){
      for(const s of c.spans){
        if(s.to<=c.start||s.from>=c.end)continue
        gain.gain.setTargetAtTime(level*.25,when+Math.max(0,s.from-c.start-.04),.02)
        gain.gain.setTargetAtTime(level,when+Math.min(length(c),s.to-c.start),.12)
      }
    }
  }
}
function shareFile(blob,type){
  const ext=type.includes('mp4')?'mp4':'webm'
  result=new File([blob],'edit-'+Date.now()+'.'+ext,{type:'video/'+ext})
  const link=$('cutDownload')
  link.download=result.name
  link.href=$('cutOutput').src=URL.createObjectURL(result)
  link.textContent=ext.toUpperCase()+'を保存'
  $('cutShare').hidden=!navigator.canShare?.({files:[result]})
  $('cutResult').hidden=false
}
$('cutShare').onclick=async()=>{
  try{await navigator.share({files:[result]})}
  catch{status('共有を中止しました。保存ボタンも利用できます。')}
}
function capture(ac){
  if(!surface.captureStream||!window.MediaRecorder)throw Error('このSafariでは録画できません。')
  const type=['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
  if(!type)throw Error('対応する録画形式がありません。')
  const dest=ac.createMediaStreamDestination()
  const stream=surface.captureStream(30)
  stream.addTrack(dest.stream.getAudioTracks()[0])
  const chunks=[]
  let recorder
  try{
    recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:surface.width===1080?10000000:5000000,audioBitsPerSecond:160000})
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    recorder.onerror=()=>cancel('録画エラーです。720pで再試行してください。')
    recorder.start()
  }catch(e){stream.getTracks().forEach(t=>t.stop());throw e}
  return {dest,finish:()=>new Promise(resolve=>{
    function done(){
      stream.getTracks().forEach(t=>t.stop())
      resolve(new Blob(chunks,{type}))
    }
    if(recorder.state==='inactive')done()
    else{recorder.onstop=done;recorder.stop()}
  })}
}
function cancel(reason){
  if(run)run.error=reason
}
$('cutStop').onclick=()=>cancel('停止しました。')
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)cancel('画面が非表示になりました。もう一度お試しください。')
})
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
async function play(save){
  if(recording||importing)return
  if(!clips.length)return status('動画を追加してください。')
  if(clips.some(c=>c.cues.some(q=>Array.from(q.text).length>24)))return status('字幕を1行24文字以内に分けてください。')
  revision++
  recording=true
  run={error:''}
  $('cutFields').disabled=true
  $('cutStop').hidden=false
  $('cutOutput').pause()
  if(save)invalidate()
  status('準備中…')
  let ac,writer
  try{
    ac=new AudioContext({sampleRate:48000})
    await ac.resume()
    surface.width=Number(value('cutSize'))
    surface.height=surface.width*16/9
    await Promise.all(clips.map(c=>seek(c,c.start)))
    if(run.error)throw Error(run.error)
    const duration=total()
    paint(clips[0],0,0)
    // Prepare the soundtrack before recording so synthesis adds no leading freeze.
    const bus=ac.createGain()
    const schedule=mixClips(ac,bus,duration)

    if(save)writer=capture(ac)
    bus.connect(writer?.dest||ac.destination)
    status(save?'書き出し中…':'再生中…')
    const begin=ac.currentTime+(save ? .1 : 0)
    let offset=0
    for(const [i,c] of clips.entries()){
      schedule(c,i,begin+offset)
      offset+=length(c)
    }
    offset=0
    for(const [i,c] of clips.entries()){
      const v=c.video
      while(ac.currentTime<begin){
        if(run.error)throw Error(run.error)
        await frame()
      }
      await v.play()
      while(true){
        if(run.error)throw Error(run.error)
        if(ac.state!=='running'||v.error)throw Error('再生が中断されました。')
        const t=ac.currentTime-begin-offset
        if(t>=length(c))break
        // Video decoding and Web Audio can advance at different rates.
        const drift=c.start+t-v.currentTime
        if(Math.abs(drift)>.18&&!v.seeking)v.currentTime=c.start+t
        else v.playbackRate=Math.max(.9,Math.min(1.1,1+drift))
        paint(c,i,t)
        clock(offset+t)
        await frame()
      }
      v.pause()
      v.playbackRate=1
      offset+=length(c)
    }
    clock(duration)
    if(writer){
      // Flush the last audio packet before closing MediaRecorder.
      await new Promise(resolve=>setTimeout(resolve,90))
      const data=await writer.finish()
      writer=null
      if(run.error||!data.size)throw Error(run.error||'録画できませんでした。')
      shareFile(data,data.type)
    }
    status(save?'保存前に映像・音声・字幕をご確認ください。':'再生が完了しました。')
  }catch(e){status('編集動画　'+e.message)}
  finally{
    clips.forEach(c=>c.video.pause())
    if(writer)await writer.finish()
    ac?.close()
    run=null
    recording=false
    $('cutFields').disabled=false
    $('cutStop').hidden=true
  }
}
$('cutPlay').onclick=()=>play(false)
$('cutSave').onclick=()=>play(true)
})()
