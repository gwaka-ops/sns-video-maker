// Retain files only for the open page. Nothing is uploaded to a speech service.
const sessions=new WeakMap()
const session=()=>sessions.get(current())
const chosen=()=>session()?.selected
let sample
function stopSample(){
  if(!sample)return
  sample.player.onended=null
  sample.player.stop()
  sample.ac.close().catch(()=>{})
  sample.button.textContent='試聴'
  sample=null
}
function loadCandidates(){
  $('joinStatus').textContent=''
  $('audio').value=$('audioSingle').value=$('sentenceFiles').value=''
  $('audioImport').textContent=''
  lastPicker=pendingPicker=null
  retryFiles.delete($("audio"))
  retryFiles.delete($("audioSingle"))
  if(!sessions.has(current()))sessions.set(current(),{tracks:[],selected:null})
  $('externalCredit').value=current().externalCredit||''
  renderCandidates()
}
function refreshExternal(){
  refreshTiming()
  const parts=lines()
  $('externalScript').value=parts.map((s,i)=>{
    const text=$('useReadings').checked
      ? current().readings?.[lineKey(parts,i)]||automatic(s)
      : s
    return /[。.!！?？、,…]$/.test(text)?text:text+'。'
  }).join('\n')
  const track=chosen()
  $('trackStatus').hidden=!track&&!!$('audioImport').textContent
  const duration=track?.seconds
  const longer=duration>Number(current().seconds)+.05
  const next=[15,30,60].find(n=>n+.05>=duration)
  $('extend').hidden=!longer||!next
  if(longer&&next)$('extend').textContent=next+'秒まで余白を追加'
  $('trackStatus').textContent=track?
    (current().voice==='file'?'動画に使用：':'候補：')+track.name+
    (duration?'（'+duration.toFixed(1)+'秒）':'')+
    (activeTrack()?' 動画 '+videoDuration().toFixed(2)+'秒（全音声を使用）':'')+
    (track.script!==current().script?' 台本が変更されています。内容を確認してください。':'')
    :'「ファイル」から音声を選んでください。'
}
$('extend').onclick=()=>{
  const next=[15,30,60].find(n=>n+.05>=chosen()?.seconds)
  if(!next)return
  $('syncLength').value=current().syncLength='pad'
  $('seconds').value=String(next)
  $('seconds').oninput()
}
$('useReadings').onchange=refreshExternal
$('fileOptions').ontoggle=()=>{if($('fileOptions').open)refreshExternal()}
$('copyExternal').onclick=()=>{
  refreshExternal()
  copy('externalScript')
}
$('externalCredit').oninput=()=>{
  current().externalCredit=$('externalCredit').value.trim()
  if(chosen())chosen().credit=current().externalCredit
  uncheck()
  save()
}

function useTrack(track){
  session().selected=track
  current().externalCredit=$('externalCredit').value=track?.credit||''
  $('voice').value=track?'file':'none'
  changeVoice()
  renderCandidates()
}
function renderCandidates(){
  const state=session()
  const container=$('candidates')
  container.replaceChildren()
  for(const [index,track] of state.tracks.entries()){
    const row=el('article')
    const selected=track===chosen()&&current().voice==='file'
    row.classList.toggle('active',selected)
    const label=el('div',String.fromCharCode(65+index)+'　'+track.name)
    label.textContent+=' ・ '+track.seconds.toFixed(1)+'秒'
    const listen=el('button','試聴')
    const use=el('button',selected?'✓ 使用中':'この声を使う')
    const remove=el('button','外す')
    use.setAttribute('aria-pressed',String(selected))
    use.onclick=()=>useTrack(track)
    remove.onclick=()=>{
      stopSample()
      state.tracks.splice(index,1)
      reportImport('候補から外しました：'+track.name)
      if(track===chosen()){
        if(current().voice==='file')return useTrack(null)
        state.selected=null
        current().externalCredit=$('externalCredit').value=''
        save()
      }
      renderCandidates()
    }
    listen.onclick=async()=>{
      const active=sample?.button===listen
      stop()
      one('video').pause()
      if(active)return
      let ac
      try{
        ac=new AudioContext()
        const player=ac.createBufferSource()
        player.buffer=track.buffer
        player.connect(ac.destination)
        sample={player,button:listen,ac}
        player.onended=()=>{if(sample?.player===player)stopSample()}
        player.start()
        listen.textContent='停止'
        await ac.resume()
      }catch(error){
        if(sample?.ac===ac)stopSample()
        $('audioImport').textContent='試聴できません（'+error.name+'）。もう一度「試聴」を押してください。'
      }
    }
    row.append(label,listen,use,remove)
    container.append(row)
  }
  refreshExternal()
}

// Keep the native selection alive until the next picker opens. Some Files
// providers deliver a temporary reference, so copy the bytes immediately.
let pendingPicker=null
const handled=new WeakSet()
function reportImport(text,error=false){
  $('audioImport').dataset.error=String(error)
  $('audioImport').textContent=text
  $('trackStatus').hidden=!chosen()&&!!text
}
function readBytes(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    const timer=setTimeout(()=>reader.abort(),30000)
    reader.onloadend=()=>clearTimeout(timer)
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('ファイルを読み込めません（'+(reader.error?.name||'読込エラー')+'）。iCloudからダウンロードし「このiPhone内」に保存してください。'))
    reader.onabort=()=>reject(Error('読み込みが中断されたか、30秒を超えました。このiPhone内に保存して再選択してください。'))
    reader.readAsArrayBuffer(file)
  })
}
function decodeBytes(bytes){
  // Offline decoding works without starting a speaker session when the
  // native file picker returns. Support both promise and callback WebKit.
  const decoder=new OfflineAudioContext(1,1,48000)
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('デコードが30秒以内に完了しませんでした。短い音声でお試しください。')),30000)
    function complete(buffer){
      clearTimeout(timer)
      if(buffer?.length&&Number.isFinite(buffer.duration))resolve(buffer)
      else reject(Error('再生できる音声データがありません。'))
    }
    function fail(error){
      clearTimeout(timer)
      reject(Error('音声をデコードできません（'+(error?.name||'形式エラー')+'）。破損、未対応のコーデック、保護された音声の可能性があります。MP3、M4A（AAC）、WAV（PCM）で保存し直してください。'))
    }
    try{decoder.decodeAudioData(bytes,complete,fail)?.then(complete,fail)}
    catch(error){fail(error)}
  })
}
async function readTrack(file){
  if(!file.size)throw Error('0バイトです。「ファイル」でダウンロードの完了を確認してください。')
  const ext=file.name.split('.').pop().toLowerCase()
  const mime=(file.type||'').split(';')[0].toLowerCase()
  if(!['mp3','m4a','wav','wave','aac','ogg','flac','opus','webm'].includes(ext)
      && mime && !mime.startsWith('audio/') && mime!=='application/octet-stream'){
    throw Error('音声形式を確認できません（'+mime+'）。MP3・M4A・WAVを選んでください。')
  }
  const bytes=await readBytes(file)
  if(!bytes.byteLength||bytes.byteLength!==file.size)throw Error('ファイル全体を読み込めませんでした。再ダウンロードしてください。')
  const buffer=await decodeBytes(bytes)
  return {name:file.name,seconds:buffer.duration,buffer,credit:'',script:current().script}
}
async function receiveAudio(input,retry=false){
  if(importing||recording)return
  const files=(retry&&retryFiles.get(input))||Array.from(input.files||[])
  if(!files.length){
    reportImport('Safariからファイルを受け取れませんでした。「取り込めない場合」から1件ずつ選び直してください。',true)
    return
  }
  if(handled.has(files[0])&&!retry)return
  pendingPicker=null
  const state=session()
  if(files.length+state.tracks.length>4){
    reportImport('候補は合計4件までです。不要な音声を外して再選択してください。',true)
    return
  }
  retryFiles.delete(input)
  handled.add(files[0])
  stop()
  importing=true
  lockEditor(true)
  const messages=[]
  const rejected=[]
  const first=state.tracks.length
  let failed=false
  try{
    for(const file of files){
      reportImport('読み込み中… '+file.name)
      try{
        const track=await readTrack(file)
        state.tracks.push(track)
        messages.push('追加しました：'+track.name+'（'+track.seconds.toFixed(1)+'秒）')
      }catch(error){
        failed=true
        rejected.push(file)
        messages.push(file.name+'：'+error.message)
      }
    }
    if(state.tracks.length>first){
      if(!state.selected)useTrack(state.tracks[first])
      else renderCandidates()
    }
    if(rejected.length)retryFiles.set(input,rejected)
    reportImport(messages.join('\n'),failed)
  }catch(error){
    reportImport('音声候補の更新に失敗しました（'+error.name+'）：'+error.message,true)
  }finally{
    importing=false
    lockEditor(false)
  }
}
const retryFiles=new WeakMap()
let lastPicker
for(const input of [$('audio'),$('audioSingle')]){
  input.addEventListener('click',()=>{
    retryFiles.delete(input)
    input.value=''
    lastPicker=pendingPicker=input
    reportImport('選択待ちです。戻っても表示が変わらない場合は「取り込めない場合」を開いてください。')
  })
  for(const event of ['input','change']){
    input.addEventListener(event,()=>{
      lastPicker=input
      receiveAudio(input)
    })
  }
  input.addEventListener('cancel',()=>{
    pendingPicker=null
    reportImport('ファイルが選択されませんでした。')
  })
}
function checkPicker(){
  if(!pendingPicker||document.hidden)return
  const input=pendingPicker
  setTimeout(()=>{
    if(pendingPicker!==input)return
    if(input===$('sentenceFiles'))joinSentences()
    else receiveAudio(input)
  },350)
}
window.addEventListener('focus',checkPicker)
window.addEventListener('pageshow',checkPicker)
document.addEventListener('visibilitychange',checkPicker)
$('retryAudio').onclick=()=>{
  const input=lastPicker||$('audio')
  const file=input.files?.[0]
  if(file&&handled.has(file)&&!retryFiles.has(input)){
    reportImport('処理済みです。もう一度読み込むには、上の欄からファイルを選び直してください。',true)
    return
  }
  receiveAudio(input,true)
}

// All parts are decoded at 48 kHz by readTrack. Keep the original samples,
// including leading and trailing silence, and align by sample offsets.
async function joinSentences(){
  const input=$('sentenceFiles'),status=$('joinStatus')
  const files=Array.from(input.files).sort((a,b)=>a.name.localeCompare(b.name,'ja',{numeric:true}))
  if(importing||recording||!files.length||handled.has(files[0]))return
  pendingPicker=null
  handled.add(files[0])
  if(files.length!==lines().length){
    status.textContent='字幕は'+lines().length+'行です。同じ数のファイルを選択してください。'
    return
  }
  if(session().tracks.length>=4){
    status.textContent='候補を1件外してから選択してください。'
    return
  }
  stop()
  importing=true
  lockEditor(true)
  let name=''
  try{
    const parts=[]
    for(const file of files){
      name=file.name
      status.textContent='読み込み中… '+name
      parts.push((await readTrack(file)).buffer)
    }
    name='連結'
    const sampleRate=48000,gap=Math.round(.12*sampleRate)
    const length=parts.reduce((sum,b)=>sum+b.length,0)+gap*(parts.length-1)
    const numberOfChannels=Math.max(...parts.map(b=>b.numberOfChannels))
    const buffer=new AudioBuffer({length,sampleRate,numberOfChannels})
    const boundaries=[]
    let offset=0
    for(const part of parts){
      boundaries.push(offset/sampleRate+(analyzeVoice(part)[0]?.from||0))
      for(let c=0;c<numberOfChannels;c++){
        buffer.copyToChannel(part.getChannelData(c%part.numberOfChannels),c,offset)
      }
      offset+=part.length+gap
    }
    const track={buffer,boundaries,seconds:buffer.duration,script:current().script,
      name:'行別音声（'+parts.length+'行） '+files[0].name,credit:''}
    session().tracks.push(track)
    useTrack(track)
    status.textContent='連結しました。'+files.map(f=>f.name).join(' → ')
  }catch(error){
    status.textContent=name+'：'+error.message
  }finally{
    importing=false
    lockEditor(false)
  }
}
$('sentenceFiles').onclick=e=>{
  e.target.value=''
  pendingPicker=e.target
  $('joinStatus').textContent='選択待ちです。反応がない場合はもう一度選択してください。'
}
$('sentenceFiles').oncancel=()=>{
  pendingPicker=null
  $('joinStatus').textContent='ファイルが選択されませんでした。'
}
$('sentenceFiles').oninput=$('sentenceFiles').onchange=joinSentences
