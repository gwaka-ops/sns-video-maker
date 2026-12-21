// Only public assets are fetched. Script text stays in this worker.
async function asset(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('音声データを取得できません。通信を確認してください。')
  return response
}

async function engine(voice) {
  if (!self.DecompressionStream) throw Error('Safariを更新するか、音声ファイルを選択してください。')
  const data = await asset('narrator.bin')
  const wasm = data.body.pipeThrough(new DecompressionStream('gzip'))
  const {instance} = await WebAssembly.instantiate(await new Response(wasm).arrayBuffer())
  const api = instance.exports
  function write(bytes) {
    const ptr = api.input(bytes.length)
    new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes)
  }
  write(new Uint8Array(await (await asset(voice+'.htsvoice')).arrayBuffer()))
  api.init()
  return (text,speed) => {
    write(new TextEncoder().encode(text))
    const size = api.speak(speed)
    const samples = new Float32Array(api.memory.buffer, api.output(), size)
    let peak = 0
    for (const x of samples) peak = Math.max(peak, Math.abs(x))
    if (!(peak>0 && Number.isFinite(peak))) return null
    let start = 0, end = size
    while (Math.abs(samples[start]) < peak*.004) start++
    while (Math.abs(samples[end-1]) < peak*.004) end--
    const clip = samples.slice(Math.max(0,start-1200),end+1800)
    for (let i=0;i<clip.length;i++) clip[i] *= .85/peak
    return clip
  }
}

self.onmessage = async ({data:{voice,parts,duration}}) => {
  let line = 0
  try {
    const read = await engine(voice)
    const pcm = new Float32Array(48000*duration)
    const slot = Math.floor(pcm.length/parts.length)-4800
    for (const [i,text] of parts.entries()) {
      line = i+1
      postMessage({progress:line+' / '+parts.length})
      let clip = read(text,1)
      if (clip && clip.length>slot) {
        clip = read(text,Math.min(1.65,clip.length/slot*1.08))
      }
      if (!clip) throw Error('読み上げられません。ひらがなで入力してください。')
      if (clip.length>slot) throw Error('字幕を短くするか、動画を長くしてください。')
      pcm.set(clip,Math.round(i*pcm.length/parts.length)+2400)
    }
    postMessage({pcm},[pcm.buffer])
  } catch (e) {
    postMessage({error:(line?line+'行目：':'')+(e instanceof WebAssembly.RuntimeError?
      '音声を生成できません。台本を短くして再試行してください。':e.message)})
  }
}
