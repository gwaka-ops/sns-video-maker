// Only public assets are fetched. Script text stays in this worker.
async function asset(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('音声データを取得できません。通信を確認してください。')
  return response
}

async function engine(voice) {
  if (!self.DecompressionStream) throw Error('Safariを更新するか、音声ファイルを選択してください。')
  const data = await asset('narrator.bin?v=2')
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
    return clip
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
      const clip=read(part.text,speed,pitch,emphasis,part.ending)
      if(!clip)throw Error('ひらがなで入力してください。')
      return clip
    })
  }
  let clips=synthesize(rate)
  const size=()=>clips.reduce((n,c)=>n+c.length,0)
  if(size()>available){
    clips=synthesize(Math.min(1.65,rate*size()/available*1.06))
    if(size()>available) throw Error(tooLong)
  }
  return {clips,gaps}
}

self.onmessage = async ({data:{voice,parts,duration,settings}}) => {
  let line = 0
  try {
    const read = await engine(voice)
    const pcm = new Float32Array(48000*duration)
    const slot = Math.floor(pcm.length/parts.length)-4800
    for (const [i,text] of parts.entries()) {
      line = i+1
      postMessage({progress:line+' / '+parts.length})
      const {clips,gaps}=sentence(read,text,settings,slot)
      let offset=Math.round(i*pcm.length/parts.length)+2400
      clips.forEach((clip,j)=>{
        pcm.set(clip,offset)
        offset+=clip.length+gaps[j]
      })
    }
    postMessage({pcm},[pcm.buffer])
  } catch (e) {
    postMessage({error:(line?line+'行目：':'')+(e instanceof WebAssembly.RuntimeError?
      '音声を生成できません。台本を短くして再試行してください。':e.message)})
  }
}
