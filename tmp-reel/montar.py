# Junta a narração (a01..a08.mp3), a trilha e o vídeo mudo no reel final.
# Uso: python montar.py <pasta-das-vozes> <saida.mp4>
import json, os, subprocess, sys
import imageio_ffmpeg
ff = imageio_ffmpeg.get_ffmpeg_exe()
aqui = os.path.dirname(os.path.abspath(__file__))
vozes, saida = sys.argv[1], sys.argv[2]
tl = json.load(open(os.path.join(aqui, 'tl.json'), encoding='utf-8'))
total = tl[-1]['end']
ins = ['-i', os.path.join(aqui, 'video_mudo.mp4')]
flt = []
for i, s in enumerate(tl, 1):
    ms = int(s['audio'] * 1000)
    ins += ['-i', os.path.join(vozes, f'a{i:02d}.mp3')]
    flt.append(f'[{i}:a]aresample=44100,adelay={ms}|{ms},apad[v{i}]')
n = len(tl)
ins += ['-i', os.path.join(aqui, 'musica2.flac')]
flt.append(''.join(f'[v{i}]' for i in range(1, n + 1)) + f'amix=inputs={n}:normalize=0,atrim=0:{total},asplit[a][b]')
flt.append(f'[{n+1}:a]aresample=44100,volume=0.5[m];[m][a]sidechaincompress=threshold=0.02:ratio=5:attack=30:release=500[d]')
flt.append('[b][d]amix=inputs=2:weights=1 0.6:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[out]')
subprocess.run([ff, '-v', 'error', '-y'] + ins + ['-filter_complex', ';'.join(flt), '-map', '0:v', '-map', '[out]',
                '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-shortest', '-movflags', '+faststart', saida], check=True)
print('ok', saida)
