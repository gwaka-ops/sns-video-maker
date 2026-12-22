"""Measure the saved sound, text, photo and CTA independently of JS timestamps."""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

def save(path, audio):
    with wave.open(str(path),'wb') as out:
        out.setparams((1,2,48000,0,'NONE','NONE'))
        out.writeframes(audio.astype('<i2').tobytes())

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    folder=Path(tmp)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8090/')
    page.click('.themes button')
    page.fill('#script','W\nWWWWWW\nWWW')
    page.select_option('#motion','still')
    page.select_option('#music','sun')
    page.fill('#hook','')
    page.click('#external summary')
    page.fill('#originName','test')
    page.fill('#terms','test')
    page.check('#licensed')
    photos=[]
    clips=[]
    audio=np.zeros(302400)
    for i,(start,end,color) in enumerate([(.3,1.2,'red'),(1.65,4.5,'lime'),(5.1,6.3,'blue')]):
        photo=folder/f'{i}.png'
        Image.new('RGB',(600,400),color).save(photo)
        photos.append(photo)
        samples=audio[round(start*48000):round(end*48000)]
        samples[:]=12000*np.sin(2*np.pi*(1000+i*500)*np.arange(len(samples))/48000)
        clips.append(folder/f'{i+1}.wav')
        save(clips[-1],samples)
    save(folder/'all.wav',audio)
    page.set_input_files('#photos',photos)
    page.wait_for_selector('#strip img:nth-child(3)')
    page.set_input_files('#audio',folder/'all.wav')
    page.wait_for_selector('#syncControls')
    page.click('#syncControls summary')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    # Continuous speech uses reading length, even with no detectable gap.
    assert page.evaluate('alignSpeech([{from:0,to:8}],[1,3],8)')==[0,2]
    page.select_option('#syncLength','pad')
    assert page.evaluate('videoDuration()')==15
    page.select_option('#syncLength','auto')
    page.select_option('#outro','overlay')
    assert np.allclose(page.evaluate('[videoDuration(),timeline().ctaStart]'),[6.5,3.3])
    page.select_option('#outro','after')
    page.select_option('#syncLine','1')
    page.fill('#startSec','2.1')
    page.click('#applyStart')
    page.select_option('#syncImage','2')
    assert page.evaluate('timeline().starts[1]===2.1 && frameAt(timeline(),2.2).photo>2/3')
    page.click('#resetSync')
    starts=page.evaluate('timeline().starts')
    assert np.allclose(starts,[.3,1.65,5.1])
    assert page.evaluate('videoDuration()')==8.3
    page.evaluate("""()=>{
      window.preview=[]
      const original=captions
      captions=(p,text,t,...rest)=>{
        if(text && !preview.some(x=>x.text===text))preview.push({text,t})
        original(p,text,t,...rest)
      }
    }""")
    page.click('#play')
    page.wait_for_function('preview.length===3')
    preview=page.evaluate('preview.map(x=>x.t)')
    print('preview',preview)
    assert np.max(abs(np.array(preview)-starts))<.2
    page.click('#play')
    def export():
        page.click('#record')
        page.wait_for_selector('#download',timeout=45000)
        with page.expect_download() as download:
            page.click('#download')
        def decode(*args):
            return subprocess.check_output(['ffmpeg','-v','error','-i',download.value.path(),*args,'-'])
        frames=np.frombuffer(decode('-vf','fps=30:start_time=0,scale=180:320','-pix_fmt','rgb24','-f','rawvideo'),np.uint8).reshape(-1,320,180,3)
        # Use the timestamp of each decoded audio frame. Counting samples
        # from zero ignores encoder delay and gaps in MediaRecorder packets.
        packets=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a',
            '-show_entries','frame=pts_time,nb_samples:stream=sample_rate','-of','json',download.value.path()]))
        rate=int(packets['streams'][0]['sample_rate'])
        pcm=np.frombuffer(decode('-vn','-ac','1','-f','s16le'),'<i2')
        times=np.concatenate([float(f['pts_time'])+np.arange(int(f['nb_samples']))/rate for f in packets['frames']])
        assert len(times)==len(pcm)
        return frames,rate,pcm,times

    frames,rate,pcm,times=export()
    step=rate//50
    spectrum=abs(np.fft.rfft(pcm[:len(pcm)//step*step].reshape(-1,step)))
    tones=[np.where(spectrum[:,k]>step*2000)[0] for k in (20,30,40)]
    sound=np.array([times[x[0]*step] for x in tones])
    end=times[(tones[-1][-1]+1)*step-1]
    def first(mask):
        return np.flatnonzero(mask)[0]/30
    photo=frames[:,122,87].argmax(axis=1)
    images=[first(photo==i) for i in (1,2)]
    white=(frames[:,210:227].min(axis=3)>170).any(axis=1)
    width=white.sum(axis=1)
    text=[first(width>4),first(width>45),first((width>19)&(width<42))]
    cta=first((frames[:,44:56,60:110,1]>190).sum(axis=(1,2))>100)
    print('plan',starts,'sound',sound,'text',text,'photo changes',images,'end',end,'CTA',cta,'duration',len(frames)/30)
    assert np.max(abs(sound-text))<.2
    assert np.max(abs(np.diff(preview)-np.diff(text)))<.2
    assert np.max(abs(sound[1:]-images))<.2
    assert abs(cta-end)<.2 and abs(len(frames)/30-cta-2)<.3
    assert tones[-1][-1]-tones[-1][0]>=58
    assert np.max(abs(pcm[7*rate:int(7.25*rate)]))>100
    page.set_input_files('#sentenceFiles',clips[::-1])
    page.wait_for_function('timeline().split')
    assert np.allclose(page.evaluate('timeline().starts'),[0,1.02,3.99])
    # Also reimport Japanese speech as one file, keeping the pause inside
    # the second sentence but changing the intervals between sentences.
    page.fill('#script','注目！\n朝の準備が、もっと楽に。\nぜひ試してね。')
    page.select_option('#voice','female')
    page.click('#play')
    page.wait_for_selector('#wav',timeout=90000)
    with page.expect_download() as wav:
        page.click('#wav')
    page.click('#play')
    with wave.open(str(wav.value.path())) as f:
        lines=np.frombuffer(f.readframes(f.getnframes()),'<i2').reshape(3,-1)
    speech=np.zeros(7*48000,dtype='<i2')
    expected=[.25,1.8,5.3]
    references=[]
    for line,start in zip(lines,expected):
        active=np.flatnonzero(abs(line)>250)
        clip=line[active[0]:active[-1]+1]
        i=round(start*48000)
        speech[i:i+len(clip)]=clip
        references.append(clip)
    save(folder/'speech.wav',speech)
    page.set_input_files('#audio',folder/'speech.wav')
    page.locator('#candidates article').nth(2).get_by_text('この声を使う').click()
    assert np.allclose(page.evaluate('timeline().starts'),expected,atol=.05)
    frames,rate,pcm,times=export()
    assert rate==48000
    # Match each source waveform in the mixed audio by cross-correlation.
    spectrum=np.fft.rfft(pcm)
    def find_clip(clip):
        corr=np.fft.irfft(spectrum*np.fft.rfft(clip,len(pcm)).conj(),len(pcm))
        return times[corr.argmax()]
    speech_times=np.array([find_clip(clip) for clip in references])
    photo=frames[:,122,87].argmax(axis=1)
    images=[first(photo==i) for i in (1,2)]
    # Identify the three caption widths from stable frames between changes.
    width=(frames[:,210:227].min(axis=3)>170).any(axis=1).sum(axis=1)
    widths=width[[30,90,180]]
    assert len(set(widths))==3 and min(widths)>0
    text=[first(abs(width-w)<4) for w in widths]
    print('Japanese speech',speech_times,'text',text,'photo changes',images)
    assert np.max(abs(speech_times-text))<.2
    assert np.max(abs(speech_times[1:]-images))<.2
    assert not errors,errors
