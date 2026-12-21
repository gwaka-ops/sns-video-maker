// Keep resized photos out of localStorage and never upload the originals.
const products=new WeakMap()
let importing=false
function studioInfo(){
  $('voiceLevel').value=current().speechVol+'%'
  $('musicLevel').value=current().musicVol+'%'
  const count=products.get(current())?.length||0
  $('photoInfo').textContent=(count?count+'枚を順に表示。':'')+'写真は端末内で処理します。ページを開き直すと再選択が必要です。'
  $('clearPhotos').hidden=!count
}
function thumbnails(){
  $('strip').replaceChildren(...(products.get(current())||[]).map((photo,i)=>{
    const img=new Image()
    img.alt='商品写真 '+(i+1)
    img.src=photo.toDataURL('image/jpeg',.6)
    return img
  }))
}
function changePhotos(photos){
  stop()
  resetMovie()
  products.set(current(),photos)
  thumbnails()
  studioInfo()
  uncheck()
  draw(0)
}
$('clearPhotos').onclick=()=>changePhotos([])
$('photos').onchange=async()=>{
  const files=Array.from($('photos').files)
  $('photos').value=''
  if(!files.length)return
  if(files.length>5)return notify('写真は5枚以内で選んでください')
  stop()
  importing=true
  lockEditor(true)
  $('photoInfo').textContent='写真を読み込み中…'
  try{
    const photos=[]
    for(const file of files){
      const url=URL.createObjectURL(file)
      try{
        const img=new Image()
        img.src=url
        await img.decode()
        const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight))
        const photo=el('canvas')
        photo.width=Math.max(1,Math.round(img.naturalWidth*scale))
        photo.height=Math.max(1,Math.round(img.naturalHeight*scale))
        photo.getContext('2d').drawImage(img,0,0,photo.width,photo.height)
        img.removeAttribute('src')
        photos.push(photo)
      }finally{URL.revokeObjectURL(url)}
    }
    changePhotos(photos)
  }catch{
    studioInfo()
    $('photoInfo').textContent+=' 読み込めませんでした。JPEGかPNGをお試しください。'
  }finally{
    importing=false
    lockEditor(false)
  }
}
$('seek').oninput=()=>{
  stop()
  draw($('seek').value*current().seconds/1000)
}

function productFrame(p,f){
  const photos=products.get(p)
  if(!photos?.length)return
  const phase=Math.min(photos.length-.0001,photos.length*f)
  const img=photos[Math.floor(phase)]
  const scale=Math.min(610/img.width,530/img.height)*(.94+.06*(phase%1))
  const w=img.width*scale,h=img.height*scale
  const y=p.place==='top'?795:p.place==='bottom'?487:620
  ctx.save()
  ctx.translate(348,y)
  ctx.beginPath()
  ctx.roundRect(-w/2,-h/2,w,h,Math.min(26,w/2,h/2))
  ctx.clip()
  ctx.drawImage(img,-w/2,-h/2,w,h)
  ctx.restore()
}

function captions(p,text,t,elapsed){
  ctx.save()
  const size=Number(p.size)
  const chars=Array.from(text).slice(0,48)
  const rows=Math.ceil(chars.length/12)
  const y={top:321,middle:600,bottom:873}[p.place]
  const fade=Math.min(1,elapsed/.35)
  ctx.translate(345,y+(p.motion==='slide'?40*(1-fade)**2:0))
  if(p.motion==='pop'){
    const scale=1+.09*Math.sin(fade*Math.PI)-.13*(1-fade)
    ctx.scale(scale,scale)
  }
  ctx.font='bold '+size+'px sans-serif'
  ctx.textBaseline='middle'
  ctx.shadowBlur=0
  const spacing=size*1.14
  for(let i=0;i<rows;i++){
    const line=chars.slice(12*i,12*i+12).join('')
    const width=Math.min(548,ctx.measureText(line).width)+36
    const top=(i-(rows-1)/2)*spacing
    ctx.fillStyle='#0a1024df'
    ctx.beginPath()
    ctx.roundRect(-width/2,top-spacing/2,width,spacing+1,12)
    ctx.fill()
    ctx.fillStyle=p.ink
    ctx.fillText(line,0,top,548)
  }
  ctx.restore()
  const intro=t<2 && p.hook
  const banner=intro||(p.seconds-t<=3 && p.cta)
  if(!banner)return
  ctx.save()
  ctx.translate(345,p.place==='top'?984:201)
  const age=intro?t:t-p.seconds+3
  const scale=1+.065*Math.sin(Math.min(1,age/.45)*Math.PI)
  ctx.scale(scale,scale)
  ctx.shadowBlur=0
  ctx.font='bold 38px sans-serif'
  ctx.textBaseline='middle'
  const width=Math.min(ctx.measureText(banner).width,550)+50
  ctx.fillStyle=intro?'#ffe473':'#62ebc3'
  ctx.beginPath()
  ctx.roundRect(-width/2,-38,width,76,38)
  ctx.fill()
  ctx.fillStyle='#101522'
  ctx.fillText(banner,0,0,550)
  ctx.restore()
}

$('generate').onclick=()=>{
  const p=current(),platform=$('platform').value
  if(!p.topic.trim())return notify('動画制作でテーマ・商品名を入力してください')
  if(($('caption').value||$('tags').value)&&!confirm('この投稿先の本文とタグを作り直しますか？'))return
  const name=p.topic.trim()
  const lead={
    'TikTok':name+'、どんな使い方ができる？',
    'Instagram Reels':'【'+p.genre+'】'+name+'をご紹介',
    'YouTube Shorts':p.seconds+'秒で紹介｜'+name
  }[platform]
  const body=[lead,...lines().slice(0,2),p.cta].filter(Boolean)
  $('caption').value=[...new Set(body)].join('\n')
  const tags=[name,p.genre,'商品紹介',platform==='TikTok'?'TikTok':platform==='YouTube Shorts'?'Shorts':'リール']
  $('tags').value=[...new Set(tags.map(s=>s.replace(/[^\p{L}\p{N}_]/gu,'')).filter(Boolean))].map(t=>'#'+t).join(' ')
  $('caption').oninput()
}

// Original instrumental patterns synthesized from oscillators, no recordings.
function score(ac,style,duration){
  const rate=24000
  const bright=style==='sun'
  const beat=bright?.54:.72
  const bars=bright?[[50,57,61,66],[45,52,59,64],[47,54,62,69],[43,50,59,66]]:
                    [[41,48,57,64],[40,47,55,62],[38,45,53,60],[43,50,57,62]]
  const track=ac.createBuffer(1,duration*rate,rate)
  const data=track.getChannelData(0)
  const tau=2*Math.PI
  function note(at,midi,length,volume){
    const hz=440*2**((midi-69)/12)
    const start=Math.round(at*rate)
    const end=Math.min(data.length,start+Math.floor(length*rate))
    for(let i=start;i<end;i++){
      const t=(i-start)/rate
      const a=t*tau*hz
      const env=Math.min(1,t*110)*Math.exp(-6*t/length)
      data[i]+=volume*env*(Math.sin(a)+.22*Math.sin(2*a))
    }
  }
  for(let n=0;n*beat<duration;n++){
    const chord=bars[Math.floor(n/4)%4]
    const at=n*beat
    if(n%4===0)chord.forEach((pitch,k)=>note(at+.018*k,pitch,beat*5,.085))
    if(n%2===0)note(at,chord[0]-12,beat*2,.16)
    note(at+beat*.5,chord[[2,1,3,2,1,3,2,1][n%8]]+12,beat*1.6,.13)
    if(bright)note(at,chord[n%3+1],beat,.085)
  }
  for(let i=0;i<data.length;i++){
    data[i]*=Math.min(1,i/(rate*.08),(data.length-i)/rate)
  }
  return track
}
function mix(ac,voiceBuffer,duration,dest){
  const p=current()
  const tracks=[]
  function add(buffer,volume){
    const player=ac.createBufferSource()
    const level=ac.createGain()
    level.gain.value=volume/100
    player.buffer=buffer
    player.connect(level)
    level.connect(dest)
    tracks.push(player)
  }
  if(voiceBuffer)add(voiceBuffer,p.speechVol)
  if(p.music!=='off')add(score(ac,p.music,duration),p.musicVol)
  return {
    start(){
      const now=ac.currentTime
      tracks.forEach(track=>track.start(now))
    },
    stop(){tracks.forEach(track=>track.stop())}
  }
}
