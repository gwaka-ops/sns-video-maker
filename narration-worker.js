// Only public assets are fetched. Script text stays in this worker.
async function asset(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('音声データを取得できません。通信を確認してください。')
  return response
}

async function engine(voice) {
  if (!self.DecompressionStream) throw Error('Safariを更新するか、音声ファイルを選択してください。')
  const data = await asset('narrator.bin?v=3')
  const wasm = data.body.pipeThrough(new DecompressionStream('gzip'))
  const {instance} = await WebAssembly.instantiate(await new Response(wasm).arrayBuffer())
  const api = instance.exports
  function write(bytes) {
    const ptr = api.input(bytes.length)
    new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes)
  }
  write(new Uint8Array(await (await asset(voice+'.htsvoice')).arrayBuffer()))
  api.init()
  return (text,speed,pitch,emphasis,ending) => {
    write(new TextEncoder().encode(text))
    const size = api.speak(speed,pitch,emphasis,ending)
    const samples = new Float32Array(api.memory.buffer, api.output(), size)
    let peak = 0
    for (const x of samples) peak = Math.max(peak, Math.abs(x))
    if (!(peak>0 && Number.isFinite(peak))) return null
    let start = 0, end = size
    while (Math.abs(samples[start]) < peak*.004) start++
    while (Math.abs(samples[end-1]) < peak*.004) end--
    const clip = samples.slice(Math.max(0,start-1200),end+1800)
    for (let i=0;i<clip.length;i++) clip[i] *= .85/peak * Math.min(1,i/240,(clip.length-1-i)/480)
    const kana=new TextDecoder().decode(new Uint8Array(api.memory.buffer,api.reading_ptr(),api.reading_len()))
    return {clip,kana}
  }
}

// Keep the model's Japanese accent labels within each phrase. Only insert
// silence between phrases, never between digits in a price like 1,980.
function phrases(text) {
  const result=[]
  const normalized=text.replace(/(\d)[,，](?=\d)/g,'$1')
  for(const [,body,mark] of normalized.matchAll(/([^、，,。！!？?…]+)([、，,。！!？?…]*)/gu)){
    if(!body.trim()) continue
    const comma=/[、，,]/.test(mark)
    const ending=/[？?]/.test(mark)?2.6:comma?.45:/[！!]/.test(mark)?.15:-.85
    result.push({text:body.trim(),ending,pause:comma?.15:/…/.test(mark)?.41:.29})
  }
  return result
}

function sentence(read,text,settings,slot) {
  const {pitch,emphasis,rate}=settings
  const chunks=phrases(text)
  if(!chunks.length) throw Error('読み上げる文字を入力してください。')
  const gaps=chunks.map((part,i)=>i===chunks.length-1?0:Math.round(48000*part.pause/Math.sqrt(rate)))
  const available=slot-gaps.reduce((a,b)=>a+b,0)
  const tooLong='字幕を短くするか、動画を長くしてください。'
  if(available<=0) throw Error(tooLong)
  function synthesize(speed){
    return chunks.map(part=>{
      const result=read(part.text,speed,pitch,emphasis,part.ending)
      if(!result)throw Error('読み方・アクセントの位置を確認してください。')
      part.kana=result.kana
      return result.clip
    })
  }
  let clips=synthesize(rate)
  const size=()=>clips.reduce((n,c)=>n+c.length,0)
  if(size()>available){
    clips=synthesize(Math.min(1.65,rate*size()/available*1.06))
    if(size()>available) throw Error(tooLong)
  }
  return {clips,gaps,kana:chunks.map(part=>part.kana).join('、')}
}

// Reuse the loaded dictionary and short clips during a pronunciation edit.
let read
const cache=new Map()
let samples=0
self.onmessage = async ({data:{voice,parts,duration,settings,only,force}}) => {
  let line=0
  try {
    read??=await engine(voice)
    const length=48000*duration
    const segment=Math.floor(length/parts.length)
    const slot=segment-4800
    const pcm=new Float32Array(only==null?length:segment)
    const readings=[]
    let used=0
    for(const [i,text] of parts.entries()){
      if(only!=null&&i!==only)continue
      line=i+1
      postMessage({progress:line+' / '+parts.length})
      const key=JSON.stringify([text,settings,slot])
      let entry=cache.get(key)
      if(!entry||force){
        const {clips,gaps,kana}=sentence(read,text,settings,slot)
        const audio=new Float32Array(clips.reduce((n,c,j)=>n+c.length+gaps[j],0))
        let offset=0
        clips.forEach((clip,j)=>{
          audio.set(clip,offset)
          offset+=clip.length+gaps[j]
        })
        samples-=entry?.audio.length||0
        entry={audio,kana}
        cache.set(key,entry)
        samples+=audio.length
        while(samples>48000*60||cache.size>64){
          const oldest=cache.keys().next().value
          samples-=cache.get(oldest).audio.length
          cache.delete(oldest)
        }
      }
      readings[i]=entry.kana
      const start=only==null?Math.round(i*length/parts.length):0
      pcm.set(entry.audio,start+2400)
      used=start+entry.audio.length+4800
    }
    postMessage({pcm,readings,used},[pcm.buffer])
  }catch(e){
    postMessage({error:(line?line+'行目：':'')+(e instanceof WebAssembly.RuntimeError?
      '音声を生成できません。台本を短くして再試行してください。':e.message)})
  }
}
