// Original vector motifs. No remote search or third-party images on page load.
const catalog=[
  ['暮らし','収納ボックス','整理 家具 雑貨','M19 42H81V80H19Z M14 31H86V42H14Z M43 52H57'],
  ['暮らし','観葉植物','緑 インテリア 自然','M34 59H66L61 84H39Z M50 59Q52 26 22 26Q23 54 50 49 M50 49Q47 19 79 15Q79 43 50 42'],
  ['美容','コスメ','化粧品 ボトル 香水','M40 34V19H60V34 M30 34H70Q77 34 77 43V76Q77 83 70 83H30Q23 83 23 76V43Q23 34 30 34Z M40 57H60'],
  ['美容','うるおい','水 肌 スキンケア','M50 14Q24 48 24 60A26 26 0 0 0 76 60Q76 48 50 14Z M35 60Q35 70 46 73'],
  ['ガジェット','スマホ','携帯 デジタル iphone','M39 12H61Q73 12 73 24V76Q73 88 61 88H39Q27 88 27 76V24Q27 12 39 12Z M44 21H56 M46 79H54'],
  ['ガジェット','ヘッドホン','音楽 イヤホン 音声','M19 61V48A31 31 0 0 1 81 48V61 M19 52H34V78H23Q16 78 16 70V60Q16 52 19 52Z M81 52H66V78H77Q84 78 84 70V60Q84 52 81 52Z'],
  ['ファッション','バッグ','かばん 鞄 通勤','M26 35H74L81 80H19Z M37 44V30A13 13 0 0 1 63 30V44'],
  ['ファッション','シャツ','服 コーデ 衣類','M35 19Q50 35 65 19L89 33L79 51L68 45V82H32V45L21 51L11 33Z'],
  ['食品','コーヒー','カフェ 飲み物 紅茶','M19 40H68V57Q68 78 44 78Q19 78 19 57Z M68 44C92 40 92 66 68 64 M33 29L31 18 M47 29L45 18 M19 84H74'],
  ['食品','フルーツ','果物 りんご おやつ','M50 39C10 19 15 89 45 82Q50 79 55 82C85 89 90 19 50 39Z M50 39L45 22 M51 30Q55 14 72 16Q66 30 51 30Z'],
  ['その他','ギフト','プレゼント 贈り物','M22 47V81H78V47 M15 34H85V47H15Z M50 81V34C28 34 24 10 39 18L50 34C72 34 76 10 61 18L50 34'],
  ['その他','星空','星 キラキラ 夜','M50 13L60 39L88 41L66 59L73 86L50 70L27 86L34 59L12 41L40 39Z']
]
const genres=[...new Set(catalog.map(m=>m[0]))]
const colors=['#129980','#ca5480','#4658e2','#a765cb','#e17830','#258abf']
function illustration(index,width,background=false){
  const canvas=el('canvas')
  canvas.width=width
  canvas.height=background?1280:width*.8
  const c=canvas.getContext('2d')
  c.scale(width/100,width/100)
  const color=colors[Math.floor(index/2)]
  const h=background?178:80
  const g=c.createLinearGradient(0,0,100,h)
  g.addColorStop(0,color)
  g.addColorStop(1,index%2?'#332253':'#102238')
  c.fillStyle=g
  c.fillRect(0,0,100,h)
  for(const [x,y,r] of [[8,8,30],[85,h-7,41],[66,19,8]]){
    c.fillStyle='#ffffff15'
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  c.strokeStyle='white'
  c.lineWidth=4
  c.lineJoin=c.lineCap='round'
  if(background){
    c.globalAlpha=.11
    for(let i=0;i<12;i++){
      c.save()
      c.translate(i%3*38-6,Math.floor(i/3)*48+12)
      c.rotate(-.2)
      c.scale(.32,.32)
      c.stroke(new Path2D(catalog[index+i%2][3]))
      c.restore()
    }
  }else{
    c.translate(14,4)
    c.scale(.72,.72)
    c.stroke(new Path2D(catalog[index][3]))
  }
  return canvas
}
let backdrop
function genreBackdrop(genre){
  if(backdrop?.genre!==genre)backdrop={genre,image:illustration(2*genres.indexOf(genre),720,true)}
  return backdrop.image
}
function stockImage(index){
  const photo=illustration(index,650)
  const [genre,title]=catalog[index]
  photo.meta={index,source:'内蔵イラスト・'+genre+'／'+title,terms:'SNS広告・加工可、表記不要',day:date()}
  return photo
}
function searchMaterials(){
  const q=$('search').value.trim().toLowerCase()
  $('stock').href='https://www.pexels.com/ja-jp/search/'+encodeURIComponent(q||current().genre)+'/'
  const buttons=[]
  const matches=catalog.map((_,i)=>i).sort((a,b)=>Number(catalog[b][0]===current().genre)-Number(catalog[a][0]===current().genre))
  for(const index of matches){
    const [genre,name,keywords]=catalog[index]
    if(!q.split(/\s+/).every(word=>(genre+name+keywords).includes(word)))continue
    const button=el('button',name)
    button.prepend(illustration(index,150))
    button.onclick=()=>{
      const photos=products.get(current())||[]
      if(photos.length>=5)return notify('5枚まで追加できます')
      changePhotos([...photos,stockImage(index)])
      notify(name+'を追加しました')
    }
    buttons.push(button)
  }
  $('library').replaceChildren(...(buttons.length?buttons:['該当なし。別の単語で検索してください。']))
}
$('search').oninput=searchMaterials
$('suggest').onclick=()=>{
  if(products.get(current())?.length&&!confirm('選択中の画像を内蔵素材2枚に置き換えますか？'))return
  const first=genres.indexOf(current().genre)*2
  $('design').value=current().design='auto'
  changePhotos([stockImage(first),stockImage(first+1)])
}
function renderLedger(){
  const p=current()
  const background=p.design==='auto'?p.genre:designs[p.design]
  const describe=m=>[m.source,m.url,m.terms,m.day].filter(Boolean).join('\n')
  const records=(p.assets||[]).map((m,i)=>i+1+'. '+describe(m))
  const history=(p.sourceLog||[]).map(describe).filter(entry=>!(p.assets||[]).some(m=>describe(m)===entry))
  const text=['内蔵背景・'+background+'（広告利用可、表記不要）',...records,
    '必要なクレジットは投稿文に追記してください。',...(history.length?['以前追加した外部素材',...history]:[])].join('\n\n')
  $('ledger').textContent=$('postLedger').textContent=text
}
function saveMaterials(photos){
  const p=current()
  p.assets=photos.map(photo=>photo.meta)
  p.sourceLog??=[]
  for(const meta of p.assets){
    if(meta.url&&!p.sourceLog.some(m=>JSON.stringify(m)===JSON.stringify(meta)))p.sourceLog.push(meta)
  }
  renderLedger()
  save()
}
function restoreMaterials(){
  const p=current()
  if(!products.has(p)){
    const photos=[]
    for(const meta of p.assets||[]){
      if(Number.isInteger(meta.index))photos.push(stockImage(meta.index))
    }
    products.set(p,photos)
  }
  for(const id of ['search','originName','terms','remote'])$(id).value=''
  $('importStatus').textContent=''
  $('licensed').checked=false
  searchMaterials()
  renderLedger()
}

for(const id of ['originName','terms','remote']){
  $(id).oninput=()=>$('licensed').checked=false
}
async function downloadImage(url){
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try{
    const response=await fetch(url,{mode:'cors',credentials:'omit',redirect:'error',
      referrerPolicy:'no-referrer',signal:controller.signal})
    if(!response.ok||!/^image\/(jpeg|png|webp)(;|$)/i.test(response.headers.get('content-type')||'')){
      throw Error('JPEG・PNG・WebPの直接URLを確認してください。')
    }
    const reader=response.body.getReader()
    const chunks=[]
    let size=0
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.length
      if(size>12*1024*1024){
        controller.abort()
        throw Error('URLの画像は12MBまでです。')
      }
      chunks.push(value)
    }
    return new Blob(chunks,{type:response.headers.get('content-type')})
  }finally{clearTimeout(timeout)}
}
async function resizePhoto(file){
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
    return photo
  }finally{URL.revokeObjectURL(url)}
}
async function addExternal(files){
  const source=$('originName').value.trim(),terms=$('terms').value.trim()
  const status=$('importStatus')
  const photos=products.get(current())||[]
  if(!source||!terms||!$('licensed').checked){
    status.textContent='出典・利用条件を入力し、許可を確認してください。'
    return
  }
  if(photos.length+(files?.length||1)>5){
    status.textContent='画像は合計5枚までです。'
    return
  }
  let url
  if(!files){
    try{
      url=new URL($('remote').value)
      if(url.protocol!=='https:'||url.username||url.password)throw Error()
    }catch{
      status.textContent='公開されたHTTPS画像URLを入力してください。'
      return
    }
  }
  stop()
  importing=true
  lockEditor(true)
  status.textContent='画像を読み込み中…'
  try{
    const selected=files||[await downloadImage(url)]
    const added=[]
    for(const file of selected){
      const image=await resizePhoto(file)
      image.meta={source,terms,day:date(),url:url?url.origin+url.pathname:file.name}
      added.push(image)
    }
    changePhotos([...photos,...added])
    $('remote').value=''
    status.textContent=added.length+'枚を追加し、出典を記録しました。'
  }catch(e){
    status.textContent=(e.name==='Error'?e.message:'画像を読み込めませんでした。')+' 提供元が保存を許可している場合は写真から追加してください。'
  }finally{
    $('licensed').checked=false
    importing=false
    lockEditor(false)
  }
}
$('fetchPhoto').onclick=()=>addExternal()
$('photos').onchange=()=>{
  const files=Array.from($('photos').files)
  $('photos').value=''
  if(files.length)addExternal(files)
}

$('bundle').onclick=()=>{
  const p=current(),name=p.topic.trim(),intro=p.intro.trim()
  if(!name||!intro)return notify('商品名と紹介内容を入力してください')
  const sentences=intro.split(/[。！？!?\n]+/).map(s=>s.trim()).filter(Boolean)
  if(!sentences.length)return notify('紹介内容を入力してください')
  const script=[name+'をご紹介',...sentences]
  if(p.cta&&(p.voice!=='file'||p.outro==='overlay'))script.push(p.cta)
  const length=s=>Array.from(s).length
  if(script.some(s=>length(s)>48))return notify('商品名や紹介文を短くし、句点で分けてください')
  const external=p.voice==='file'
  if(!confirm(external?'台本・字幕と投稿文を作り直しますか？ 台本に合わせた外部音声を用意してください。':'台本・字幕と3つのSNSの投稿文を作り直し、ナレーションを再生しますか？'))return
  stop()
  p.script=$('script').value=script.join('\n')
  renderReadings(0)
  if(!external&&!credits[p.voice])p.voice=$('voice').value='female'
  if(!products.get(p)?.length&&!p.assets?.length)$('suggest').click()
  for(const option of $('platform').options){
    const draft=postDraft(p,option.value)
    draft.caption=[draft.caption.split('\n')[0],intro,p.cta].filter(Boolean).join('\n')
    p.posts[option.value]=draft
  }
  loadPost()
  save()
  voiceHelp()
  if(external){
    $('fileOptions').scrollIntoView({block:'start'})
    return
  }
  $('play').scrollIntoView({block:'center'})
  start(false)
}
