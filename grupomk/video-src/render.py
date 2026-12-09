# Uso: python3 render.py previa "t1,t2,..."  |  python3 render.py cenas
import asyncio, json, os, subprocess, sys
from playwright.async_api import async_playwright
TL = json.load(open('out/tl.json')); FPS = 30
async def main(mode, arg=None):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1920,'height':1080}, device_scale_factor=1)
        await pg.goto('file://' + os.path.abspath('video.html')); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(500)
        print('Montserrat:', await pg.evaluate("document.fonts.check('800 italic 40px Montserrat')"))
        await pg.evaluate('tl=>setup(tl)', TL)
        if mode == 'previa':
            os.makedirs('previa', exist_ok=True)
            for t in arg.split(','):
                await pg.evaluate(f'seek({t})'); await pg.screenshot(path=f'previa/p_{t}.jpg', type='jpeg', quality=85)
        else:
            os.makedirs('cenas', exist_ok=True)
            n_total = round(TL[-1]['end'] * FPS); start = 0
            for i, s in enumerate(TL):
                end = round(s['end'] * FPS) if i < len(TL) - 1 else n_total
                d = f'q/{i:02d}'; os.makedirs(d, exist_ok=True)
                for k, f in enumerate(range(start, end)):
                    await pg.evaluate(f'seek({f / FPS})')
                    await pg.screenshot(path=f'{d}/f{k:05d}.jpg', type='jpeg', quality=92)
                tmp = f'cenas/c{i:02d}.tmp.mp4'
                r = subprocess.run(['ffmpeg','-v','error','-y','-framerate',str(FPS),'-i',f'{d}/f%05d.jpg','-c:v','libx264','-crf','20','-preset','veryfast','-pix_fmt','yuv420p','-profile:v','high','-r',str(FPS),tmp])
                if r.returncode == 0: os.replace(tmp, f'cenas/c{i:02d}.mp4')
                print('cena', i + 1, end - start, 'quadros', flush=True); start = end
        await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None))
