# Vídeo de apresentação do Arena Hub

Fonte do vídeo `public/video/arena-hub-apresentacao.mp4` (1920×1080, 30 fps, ~67 s, narrado).

- `roteiro.json` — falas da narração (`fala`, escrita como se pronuncia) e a legenda que aparece no vídeo (`legenda`).
- `video.html` — as 10 cenas animadas; `seek(segundos)` posiciona a animação.
- `audio.py` — gera a voz (Kokoro, voz `pm_alex`, offline), a trilha e `out/tl.json` com o tempo de cada cena.
- `render.py` — captura os quadros com o Playwright e gera um MP4 por cena (`python3 render.py previa "5,20"` para conferir quadros soltos).

Montagem final: juntar `cenas/*.mp4` com o concat do ffmpeg (`-c copy`) e adicionar `out/audio.wav` com `-c:v copy`.
Números e nomes nas telas são ilustrativos.
