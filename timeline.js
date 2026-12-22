// Find speech in the original narration, before mixing in music. Analyze
// 10 ms windows across all channels; a quiet channel must not hide speech.
function analyzeVoice(buffer){
  const step=Math.round(buffer.sampleRate*.01)
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
  const levels=[]
  for(let start=0;start<buffer.length;start+=step){
    const end=Math.min(start+step,buffer.length)
    let level=0
    for(const samples of channels){
      let sum=0
      for(let i=start;i<end;i+=3)sum+=samples[i]**2
      level=Math.max(level,Math.sqrt(sum*3/(end-start)))
    }
    levels.push(level)
  }
  const sorted=levels.slice().sort((a,b)=>a-b)
  const peak=sorted[Math.floor(sorted.length*.98)]||sorted.at(-1)
  const floor=sorted[Math.floor(sorted.length*.1)]
  const threshold=Math.max(.00005,peak*.032,Math.min(peak*.19,floor*2.8))
  const spans=[]
  let start=-1
  for(let i=0;i<=levels.length;i++){
    if(levels[i]>=threshold){
      if(start===-1)start=i
    }else if(start!==-1){
      if(i-start>=3){
        const prev=spans.at(-1)
        if(prev&&start-prev.to<14)prev.to=i
        else spans.push({from:start,to:i})
      }
      start=-1
    }
  }
  const unit=step/buffer.sampleRate
  return spans.map(({from,to})=>({from:from*unit,to:Math.min(to*unit,buffer.duration)}))
}

function readingWeight(s){
  let weight=0
  for(const ch of s){
    if(/[\sぁぃぅぇぉゃゅょァィゥェォャュョ]/u.test(ch))continue
    weight+=/\p{Script=Han}/u.test(ch)?1.8:/[、。！？!?]/.test(ch)?1.5:/\d/.test(ch)?1.6:1
  }
  return Math.max(1,weight)
}

// Estimate boundaries in voiced time. Long gaps are preferred when there
// are more pauses than captions. Without a suitable gap, use the text ratio.
function alignSpeech(spans,weights,duration){
  const n=weights.length
  if(!n)return []
  if(spans.length===n)return spans.map(s=>s.from)
  const active=spans.length?spans:[{from:0,to:duration}]
  const total=active.reduce((v,s)=>v+s.to-s.from,0)
  const sum=weights.reduce((v,w)=>v+w,0)
  const points=[]
  let pos=0
  for(let i=0;i<n;i++){
    const target=pos*total/sum
    let elapsed=0
    for(const s of active){
      const length=s.to-s.from
      if(target<elapsed+length){
        points.push(s.from+target-elapsed)
        break
      }
      elapsed+=length
    }
    pos+=weights[i]
  }
  if(n<2)return points
  // Each gap can move only one boundary, within its neighboring midpoints.
  const starts=points.slice()
  for(let i=1;i<n;i++){
    const left=(points[i-1]+points[i])/2
    const right=(points[i]+(points[i+1]??duration))/2
    let best=Infinity
    for(let j=1;j<active.length;j++){
      const gap=active[j].from-active[j-1].to
      const onset=active[j].from
      const distance=Math.max(0,points[i]-onset,active[j-1].to-points[i])
      const score=distance-.6*Math.min(.8,gap)
      if(onset>left&&onset<right&&score<best){
        starts[i]=onset
        best=score
      }
    }
  }
  return starts
}

function activeTrack(p=current()){
  return p.voice==='file'?sessions.get(p)?.selected:null
}
function videoDuration(p=current()){
  const track=activeTrack(p)
  if(!track)return Number(p.seconds)
  // A short release also protects the last audio packet on real-time encoders.
  const end=track.seconds+(p.cta?.trim()&&p.outro!=='overlay'?2:.2)
  return p.syncLength==='pad'?Math.max(Number(p.seconds),end):end
}
function timeline(parts=lines()){
  const p=current(),track=activeTrack(p),duration=videoDuration()
  if(!track)return {duration,starts:parts.map((_,i)=>duration*i/parts.length),ctaStart:duration-3}
  const split=track.boundaries?.length===parts.length
  const reading=split?parts:parts.map((text,i)=>p.readings?.[lineKey(parts,i)]||automatic(text))
  const key=JSON.stringify([parts,reading])
  if(track.timing?.key!==key){
    track.spans??=analyzeVoice(track.buffer)
    const starts=split?track.boundaries.slice():alignSpeech(track.spans,reading.map(readingWeight),track.seconds)
    track.timing={key,starts,images:[],split}
  }
  const after=p.cta.trim()&&p.outro!=='overlay'
  return {...track.timing,duration,track,ctaStart:after?track.seconds:Math.max(0,track.seconds-3),
    speechEnd:track.seconds}
}

function frameAt(plan,t){
  const {starts,track,speechEnd}=plan
  let index=-1
  while(index+1<starts.length&&starts[index+1]<=t)index++
  const count=products.get(current())?.length||0
  let photo=t/plan.duration
  if(track&&count&&starts.length){
    const i=Math.max(0,index)
    // Distribute images at caption boundaries, grouping adjacent captions
    // when fewer photos are available. Extra images share a caption.
    const first=Math.floor(i*count/starts.length)
    const next=Math.floor((i+1)*count/starts.length)
    const progress=Math.max(0,Math.min(.99999,(t-starts[i])/Math.max(.001,(starts[i+1]??speechEnd)-starts[i])))
    if(plan.images[i]!=null&&plan.images[i]<count)photo=(plan.images[i]+progress)/count
    else if(count>=starts.length)photo=(first+(next-first)*progress)/count
    else{
      const a=Math.ceil(first*starts.length/count),b=Math.ceil((first+1)*starts.length/count)
      photo=(first+Math.min(.99999,Math.max(0,(t-starts[a])/((starts[b]??speechEnd)-starts[a]))))/count
    }
  }
  return {index:track&&t>=speechEnd?-1:index,photo}
}

function refreshTiming(){
  const plan=timeline()
  $('syncControls').hidden=!plan.track
  $('lengthLabel').textContent=plan.track?'余白用の指定秒数':'動画の長さ'
  if(!plan.track)return
  const i=Math.max(0,Math.min(Number($('syncLine').value),plan.starts.length-1))
  const parts=lines()
  $('syncLine').replaceChildren(...plan.starts.map((start,j)=>new Option((j+1)+' ｜ '+start.toFixed(2)+'秒　'+parts[j],j)))
  $('syncLine').value=String(i)
  $('syncInfo').textContent=plan.split?'行別の音声開始位置を使用':plan.track.spans.length?
    '発話のまとまり '+plan.track.spans.length+'件。無音と読みの長さから推定。':'発話を検出できないため、読みの長さから推定。'
  $('timingEdit').hidden=!parts.length
  showBoundary()
}
function showBoundary(){
  const i=Number($('syncLine').value),plan=timeline()
  if(!plan.track||!plan.starts.length)return
  $('startSec').value=plan.starts[i].toFixed(2)
  $('syncImage').replaceChildren(new Option('自動',''),...(products.get(current())||[]).map((_,j)=>new Option('画像 '+(j+1),j)))
  $('syncImage').value=String(plan.images[i]??'')
}
$('syncLine').onchange=()=>{
  stop()
  showBoundary()
  draw(timeline().starts[Number($('syncLine').value)])
}
function setBoundary(time){
  const plan=timeline(),i=Number($('syncLine').value)
  const min=i?plan.starts[i-1]+.01:0
  const max=(plan.starts[i+1]??plan.speechEnd)-.01
  if(!Number.isFinite(time)||time<min||time>max){
    notify('開始は'+min.toFixed(2)+'〜'+max.toFixed(2)+'秒です')
    showBoundary()
    return
  }
  stop()
  resetMovie()
  plan.starts[i]=time
  refreshTiming()
  draw(time)
}
$('applyStart').onclick=()=>setBoundary($('startSec').valueAsNumber)
$('atPlayhead').onclick=()=>setBoundary(Number($('seek').value)*videoDuration()/1000)
$('syncImage').onchange=()=>{
  const plan=timeline(),i=Number($('syncLine').value)
  plan.images[i]=$('syncImage').value===''?null:Number($('syncImage').value)
  stop()
  resetMovie()
  draw(plan.starts[i])
}
$('resetSync').onclick=()=>{
  stop()
  resetMovie()
  delete chosen().timing
  refreshTiming()
  draw(0)
}
