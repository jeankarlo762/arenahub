# Voz (Kokoro pt-BR, offline) + trilha do reel.py do Grupo MK -> tl.json e audio.wav
import json, os, subprocess, sys
sys.path.insert(0, '/root/.claude/plugins/synced/364a023c-0bbb-4515-9e7d-54fd533bb7e3_e984053b-3405-4d0b-a1c7-4fd00b8d7298/instagram-grupomk/skills/reel/scripts')
import reel
from kokoro_onnx import Kokoro
import soundfile as sf
LEAD, TAIL, END_HOLD = 0.45, 0.55, 2.2
pasta = sys.argv[1]; voice = os.environ.get('VOZ', 'pm_alex')
k = Kokoro('/home/claude/voz/kokoro-v1.0.onnx', '/home/claude/voz/voices-v1.0.bin')
os.makedirs(pasta + '/voz', exist_ok=True)
cenas = json.load(open('roteiro.json')); tl = []; t = 0
for i, c in enumerate(cenas, 1):
    s, sr = k.create(c['fala'], voice=voice, speed=1.0, lang='pt-br')
    raw = f'{pasta}/voz/raw{i:02d}.wav'; sf.write(raw, s, sr); out = f'{pasta}/voz/{i:02d}.wav'
    subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=70,aresample=44100',out],check=True)
    d = LEAD + reel.dur(out) + TAIL + (END_HOLD if i == len(cenas) else 0)
    tl.append(dict(start=round(t,3), end=round(t+d,3), audio=round(t+LEAD,3), leg=c['legenda'])); t += d
json.dump(tl, open(f'{pasta}/tl.json','w'), ensure_ascii=False, indent=1)
reel.musica(t, f'{pasta}/musica.wav')
ins=[]; flt=[]
for i, s in enumerate(tl):
    ms=int(s['audio']*1000); ins+=['-i',f'{pasta}/voz/{i+1:02d}.wav']; flt.append(f'[{i}]adelay={ms}|{ms},apad[v{i}]')
n=len(tl); ins+=['-i',f'{pasta}/musica.wav']
flt.append(''.join(f'[v{i}]' for i in range(n))+f'amix=inputs={n}:normalize=0,atrim=0:{t},asplit[a][b]')
flt.append(f'[{n}]volume=0.45[m];[m][a]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=500[d]')
flt.append('[b][d]amix=inputs=2:weights=1 0.5:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[out]')
subprocess.run(['ffmpeg','-v','error','-y']+ins+['-filter_complex',';'.join(flt),'-map','[out]','-ar','44100','-ac','2',f'{pasta}/audio.wav'],check=True)
print(f'ok: {n} cenas, {t:.1f} s'); [print(i+1, s['start'], s['end']) for i, s in enumerate(tl)]
