// Retain files only for the open page. Nothing is uploaded to a speech service.
const sessions=new WeakMap()
const session=()=>sessions.get(current())
const chosen=()=>session()?.selected
let sample
function stopSample(){
  if(!sample)return
  sample.player.pause()
  sample.button.textContent='試聴'
  sample=null
}
function loadCandidates(){
  $('audio').value=''
  if(!sessions.has(current()))sessions.set(current(),{tracks:[],selected:null})
  $('externalCredit').value=current().externalCredit||''
  renderCandidates()
}
function refreshExternal(){
  const parts=lines()
  $('externalScript').value=parts.map((s,i)=>{
    const text=$('useReadings').checked
      ? current().readings?.[lineKey(parts,i)]||automatic(s)
      : s
    return /[。.!！?？、,…]$/.test(text)?text:text+'。'
  }).join('\n')
  const track=chosen()
  const duration=track?.seconds
  const longer=duration>Number(current().seconds)+.05
  const next=[15,30,60].find(n=>n+.05>=duration)
  $('extend').hidden=!longer||!next
  if(longer&&next)$('extend').textContent=next+'秒に変更して全文を使う'
  $('trackStatus').textContent=track?
    (current().voice==='file'?'動画に使用：':'候補：')+track.file.name+
    (duration?'（'+duration.toFixed(1)+'秒）':'')+
    (longer?' 動画より長いため、末尾が切れます。':'')+
    (track.script!==current().script?' 台本が変更されています。内容を確認してください。':'')
    :'「ファイル」から音声を選んでください。'
}
$('extend').onclick=()=>{
  const next=[15,30,60].find(n=>n+.05>=chosen()?.seconds)
  if(!next)return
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
  for(const player of container.querySelectorAll('audio')){
    const url=player.src
    player.removeAttribute('src')
    player.load()
    URL.revokeObjectURL(url)
  }
  container.replaceChildren()
  for(const [index,track] of state.tracks.entries()){
    const row=el('article')
    const selected=track===chosen()&&current().voice==='file'
    row.classList.toggle('active',selected)
    const label=el('div',String.fromCharCode(65+index)+'　'+track.file.name)
    const player=el('audio')
    player.preload='metadata'
    const listen=el('button','試聴')
    const use=el('button',selected?'✓ 使用中':'この声を使う')
    const remove=el('button','外す')
    use.setAttribute('aria-pressed',String(selected))
    use.onclick=()=>useTrack(track)
    remove.onclick=()=>{
      stopSample()
      state.tracks.splice(index,1)
      if(track===chosen()){
        if(current().voice==='file')return useTrack(null)
        state.selected=null
        current().externalCredit=$('externalCredit').value=''
        save()
      }
      renderCandidates()
    }
    player.onloadedmetadata=()=>{
      if(!player.isConnected||!Number.isFinite(player.duration))return
      track.seconds=player.duration
      label.textContent=String.fromCharCode(65+index)+'　'+track.file.name+' ・ '+track.seconds.toFixed(1)+'秒'
      if(track===chosen())refreshExternal()
    }
    player.onended=()=>{if(sample?.player===player)stopSample()}
    player.onerror=()=>{
      if(!player.isConnected)return
      if(sample?.player===player)stopSample()
      label.textContent=track.file.name+'：再生できません。MP3かWAVでお試しください。'
    }
    listen.onclick=async()=>{
      const active=sample?.player===player
      stop()
      one('video').pause()
      if(active)return
      sample={player,button:listen}
      listen.textContent='停止'
      try{
        player.currentTime=0
        await player.play()
      }catch(e){
        if(sample?.player!==player)return
        stopSample()
        notify('この音声は再生できません')
      }
    }
    row.append(label,player,listen,use,remove)
    container.append(row)
    player.src=URL.createObjectURL(track.file)
  }
  refreshExternal()
}
$('audio').onchange=()=>{
  const files=Array.from($('audio').files)
  $('audio').value=''
  if(!files.length)return
  const state=session()
  if(files.length+state.tracks.length>4)return notify('候補は4件までです。不要な音声を外してください')
  stopSample()
  const first=state.tracks.length===0
  for(const file of files){
    state.tracks.push({file,credit:'',script:current().script})
  }
  if(first)useTrack(state.tracks[0])
  else renderCandidates()
}
