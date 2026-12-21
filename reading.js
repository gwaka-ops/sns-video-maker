// Preserve Japanese text for the morphological analyzer. Replace known names
// before spelling unknown Latin tokens, and never mutate the on-screen script.
const names={
  'iphone':'アイフォーン','ipad':'アイパッド','airpods':'エアポッズ','macbook':'マックブック',
  'apple':'アップル','android':'アンドロイド','galaxy':'ギャラクシー','google':'グーグル',
  'amazon':'アマゾン','rakuten':'ラクテン','anker':'アンカー','sony':'ソニー','nike':'ナイキ',
  'uniqlo':'ユニクロ','muji':'ムジ','gu':'ジーユー','dyson':'ダイソン','panasonic':'パナソニック',
  'youtube':'ユーチューブ','shorts':'ショート','instagram':'インスタグラム','reels':'リール',
  'tiktok':'ティックトック','chatgpt':'チャットジーピーティー','line':'ライン',
  'wi-fi':'ワイファイ','wifi':'ワイファイ','bluetooth':'ブルートゥース','usb-c':'ユーエスビーシー',
  'type-c':'タイプシー','type':'タイプ','pro':'プロ','max':'マックス','plus':'プラス',
  'mini':'ミニ','air':'エアー','light':'ライト','smart':'スマート','watch':'ウォッチ',
  'aqua':'アクア','fire':'ファイア','echo':'エコー','kindle':'キンドル',
  'switch':'スイッチ','nintendo':'ニンテンドー','xiaomi':'シャオミ','samsung':'サムスン',
  'canon':'キヤノン','nikon':'ニコン','pixel':'ピクセル','magsafe':'マグセーフ','asus':'エイスース',
  'logitech':'ロジテック','dell':'デル','lenovo':'レノボ','microsoft':'マイクロソフト',
  'windows':'ウィンドウズ','surface':'サーフェス','power':'パワー','bank':'バンク',
  'beauty':'ビューティー','skin':'スキン','care':'ケア','cream':'クリーム','shampoo':'シャンプー',
  'lotion':'ローション','mask':'マスク','oil':'オイル','water':'ウォーター','clean':'クリーン',
  'adidas':'アディダス','puma':'プーマ','new balance':'ニューバランス','the north face':'ザノースフェイス',
  'mont-bell':'モンベル','snow peak':'スノーピーク','coleman':'コールマン','thermos':'サーモス',
  'nitori':'ニトリ','ikea':'イケア','daiso':'ダイソー','tower':'タワー','francfranc':'フランフラン',
  'canmake':'キャンメイク','cezanne':'セザンヌ','shiseido':'シセイドウ','sk-ii':'エスケーツー',
  'refa':'リファ','gel':'ジェル','black':'ブラック','white':'ホワイト','pink':'ピンク','blue':'ブルー',
  'green':'グリーン','red':'レッド','gold':'ゴールド','silver':'シルバー','size':'サイズ',
  'free':'フリー','set':'セット','box':'ボックス','best':'ベスト','shop':'ショップ','store':'ストア',
  'amazon prime':'アマゾンプライム','prime':'プライム','premium':'プレミアム','simple':'シンプル',
  'sale':'セール','off':'オフ','on':'オン','new':'ニュー','check':'チェック','point':'ポイント',
  '税込':'ゼイコミ','税抜':'ゼイヌキ','送料無料':'ソウリョウムリョウ','最安値':'サイヤスネ',
  '高見え':'タカミエ','使い勝手':'ツカイガッテ','肌触り':'ハダザワリ','毛穴':'ケアナ',
  '取っ手':'トッテ','日用品':'ニチヨウヒン','楽天市場':'ラクテンイチバ','無印良品':'ムジルシリョウヒン'
}
const letters='エー ビー シー ディー イー エフ ジー エイチ アイ ジェー ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット'.split(' ')
const measures={mah:'ミリアンペアアワー',kg:'キログラム',mg:'ミリグラム',g:'グラム',km:'キロメートル',
  cm:'センチ',mm:'ミリ',m:'メートル',ml:'ミリリットル',l:'リットル',w:'ワット',gb:'ギガバイト',
  tb:'テラバイト',mb:'メガバイト',hz:'ヘルツ',k:'ケー','%':'パーセント','°c':'ド'}
const normalize=s=>s.normalize('NFKC').replace(/[\x00-\x1f]/g,' ').trim()
const katakana=s=>s.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
const escapeWord=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const tokens=new RegExp([...Object.keys(names)].sort((a,b)=>b.length-a.length)
  .map(key=>escapeWord(key)+(/[a-z]$/.test(key)?'(?![a-z])':'')).join('|')+'|[a-z]+','gi')

function automatic(text,encode=false){
  // Protect exact product names (including numbers and symbols) before normalizing units.
  const lexicon=db.lexicon||[]
  if(!lexicon.length)return convert(text)
  const words=new Map(lexicon.map(w=>[w.term.toLowerCase(),w]))
  const pattern=[...words.keys()].sort((a,b)=>b.length-a.length)
    .map(key=>(/^[a-z]/.test(key)?'(?<![a-z])':'')+escapeWord(key)+(/[a-z]$/.test(key)?'(?![a-z])':'')).join('|')
  return normalize(text).split(new RegExp('('+pattern+')','gi')).map((part,i)=>{
    if(i%2===0)return convert(part)
    const {pron,accent}=words.get(part.toLowerCase())
    return encode&&accent!=null?'\x1f'+accent+':'+pron+'\x1f':pron
  }).join('')
}
function convert(text){
  let value=normalize(text)
    .replace(/[‐‑–]/g,'-')
    .replace(/(\d+)分の(\d+)/g,'$1ぶんの$2')
    .replace(/(\d{1,2}):(\d{2})(?!\d)/g,'$1時$2分')
    .replace(/([45])G(?=対応|通信|回線|スマホ|エリア)/g,'$1ジー')
    .replace(/(\d+)way/gi,'$1ウェイ')
    .replace(/%/g,'パーセント')
    .replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
    .replace(/[¥￥]\s*(\d+)(?:円)?/g,'$1円')
    .replace(/(\d)\s*(mah|[km]g|g|[kcm]m|m[l]?|l|w|[gtm]b|hz|k|%|°c)(?![a-z])/gi,
      (_,n,unit)=>n+measures[unit.toLowerCase()])
    .replace(/(\d{4})[./](\d{1,2})[./](\d{1,2})/g,'$1年$2月$3日')
    .replace(/(\d)\.(\d+)/g,(_,n,f)=>n+'テン'+[...f].map(d=>'ゼロ イチ ニ サン ヨン ゴ ロク ナナ ハチ キュウ'.split(' ')[d]).join(''))
    .replace(/([。!?])[、。!?]+/g,'$1')
    .replace(/[・:;／/]/g,'、')
    .replace(/[「」『』【】#]/g,'')
  if(value.length>=20&&!/[、。?!]/.test(value)){
    value=value.replace(/^(.{6,18}?(?:ですが|ならば|なので|したら|けれども|だから|今回は|すると|ので))(?=.{6})/u,'$1、')
  }
  return value.replace(tokens,match=>{
    const word=names[match.toLowerCase()]
    if(typeof word==='string')return word
    return [...match.toUpperCase()].map(c=>letters[c.charCodeAt(0)-65]).join('')
  }).replace(/([ァ-ヴー0-9]) +(?=[ァ-ヴー0-9])/g,'$1')
}
function lineKey(parts,i){
  return JSON.stringify([parts[i],parts.slice(0,i).filter(s=>s===parts[i]).length])
}
function speechLines(parts){
  return parts.map((s,i)=>current().readings?.[lineKey(parts,i)]||automatic(s,true))
}
const selectedLine=()=>Number($('whichLine').value)
function renderReadings(index=selectedLine()){
  const parts=lines()
  $('whichLine').replaceChildren(...parts.map((s,i)=>new Option((i+1)+'　'+s,i)))
  const i=Math.min(index,parts.length-1)
  $('whichLine').selectedIndex=i
  const saved=current().readings?.[lineKey(parts,i)]
  $('spoken').value=saved??automatic(parts[i]||'')
  $('readMode').textContent=saved?'手動':'自動'
  showKana(recentKana.get(speechLines(parts)[i]))
  $('lineStatus').textContent=''
}
function editedReading(){
  refreshExternal()
  stop()
  resetMovie()
  uncheck()
  save()
  $('kana').textContent=''
  $('lineStatus').textContent=''
}
$('whichLine').onchange=()=>{stop();renderReadings()}
$('spoken').oninput=()=>{
  const parts=lines(), i=selectedLine()
  if(!parts[i])return
  const map=current().readings??={}
  const value=normalize($('spoken').value)
  if(value)map[lineKey(parts,i)]=value
  else delete map[lineKey(parts,i)]
  $('readMode').textContent=value?'手動':'自動'
  editedReading()
}
$('spoken').onblur=()=>{if(!$('spoken').value.trim())renderReadings()}
$('autoLine').onclick=()=>{
  if(current().readings)delete current().readings[lineKey(lines(),selectedLine())]
  editedReading()
  renderReadings()
}
function updateWords(){
  $('words').replaceChildren(...(db.lexicon||[]).map(({term,pron,accent},i)=>{
    const row=el('div',term+' → '+pron+(accent==null?'':' ［'+accent+'］'))
    row.className='row'
    const remove=el('button','削除')
    remove.onclick=()=>{
      db.lexicon.splice(i,1)
      editedReading()
      updateWords()
    }
    row.append(remove)
    return row
  }))
  renderReadings()
}
$('addWord').onclick=()=>{
  const term=normalize($('term').value),pron=katakana(normalize($('pron').value))
  if(!term||!/^([ァ-ヴー]+)$/.test(pron))return notify('単語と、かなの読みを入力してください')
  const accent=$('accent').value===''?null:Number($('accent').value)
  if(!$('accent').validity.valid||accent>pron.replace(/[ァィゥェォャュョ]/g,'').length)return notify('アクセントの拍数を確認してください')
  db.lexicon=[{term,pron,accent},...(db.lexicon||[]).filter(w=>w.term.toLowerCase()!==term.toLowerCase())]
  for(const id of ['term','pron','accent'])$(id).value=''
  editedReading()
  updateWords()
  notify('読み方を登録しました')
}
const recentKana=new Map()
function showKana(kana){
  $('kana').textContent=kana?'合成時の読み：'+kana.replace(/’/g,''):''
}
async function playLine(force){
  if(recording||importing)return
  const parts=lines(),index=selectedLine()
  if(!parts[index])return notify('先に台本を入力してください')
  if(!credits[current().voice])return notify('動画の音声で女性または男性を選んでください')
  if(Array.from(parts[index]).length>48)return notify('字幕は48文字以内で入力してください')
  const playing=$('listenLine').textContent.includes('停止')
  stop()
  if(playing&&!force)return
  if(force)resetMovie()
  recording=true
  lockEditor(true)
  $('cancel').hidden=false
  $('lineStatus').textContent='辞書を読み込み中…'
  try{
    const ac=context=new AudioContext({sampleRate:48000})
    await ac.resume()
    if(context!==ac)return
    const p=current()
    const {pcm,used,readings}=await narrate(p.voice,parts,Number(p.seconds),index,force)
    if(context!==ac)return
    showKana(readings[index])
    const buffer=ac.createBuffer(1,used,48000)
    buffer.copyToChannel(pcm.subarray(0,used),0)
    source=mix(ac,buffer,used/48000,ac.destination,true)
    source.start()
    const active=source
    $('listenLine').textContent='■ 停止'
    $('lineStatus').textContent='この行を再生中'
    draw(index*p.seconds/parts.length+.05)
    setTimeout(()=>{
      if(source===active){
        stop()
        $('lineStatus').textContent='再生しました'
      }
    },used/48+120)
  }catch(e){
    stop()
    $('lineStatus').textContent=e.message
  }finally{
    $('cancel').hidden=true
    recording=false
    lockEditor(false)
  }
}
$('listenLine').onclick=()=>playLine(false)
$('redoLine').onclick=()=>playLine(true)
