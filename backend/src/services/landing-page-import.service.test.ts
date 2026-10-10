import { describe, it, expect } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { readProjectZip, rewriteCss, rewriteHtml, MAX_FILES } from './landing-page-import.service'

const zip = (files: Record<string, string>) =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))))

describe('readProjectZip', () => {
  it('lê um projeto com index.html na raiz', () => {
    const out = readProjectZip(zip({ 'index.html': '<h1>oi</h1>', 'css/a.css': 'a{}', 'img/x.png': 'png' }))
    expect(out.map((f) => f.path).sort()).toEqual(['css/a.css', 'img/x.png', 'index.html'])
    expect(out.find((f) => f.path === 'css/a.css')?.mimeType).toContain('text/css')
  })

  it('remove a pasta única da raiz (zip feito pela pasta)', () => {
    const out = readProjectZip(zip({ 'meu-site/index.html': 'x', 'meu-site/app.js': 'y' }))
    expect(out.map((f) => f.path).sort()).toEqual(['app.js', 'index.html'])
  })

  it('ignora lixo de macOS e arquivos ocultos', () => {
    const out = readProjectZip(zip({ 'index.html': 'x', '__MACOSX/._index.html': 'y', '.DS_Store': 'z', '.env': 'SEGREDO=1' }))
    expect(out.map((f) => f.path)).toEqual(['index.html'])
  })

  it('exige index.html', () => {
    expect(() => readProjectZip(zip({ 'home.html': 'x' }))).toThrow(/index\.html/)
  })

  it('rejeita caminho com ..', () => {
    expect(() => readProjectZip(zip({ 'index.html': 'x', '../fora.html': 'y' }))).toThrow(/Caminho inválido/)
  })

  it('descarta extensões não permitidas (ex.: .php, .exe)', () => {
    const out = readProjectZip(zip({ 'index.html': 'x', 'shell.php': '<?php ?>', 'a.exe': 'MZ' }))
    expect(out.map((f) => f.path)).toEqual(['index.html'])
  })

  it('rejeita arquivo corrompido', () => {
    expect(() => readProjectZip(Buffer.from('isso não é um zip'))).toThrow(/ler o zip/)
  })

  it('limita a quantidade de arquivos', () => {
    const many: Record<string, string> = { 'index.html': 'x' }
    for (let i = 0; i < MAX_FILES + 1; i++) many[`f${i}.txt`] = 'a'
    expect(() => readProjectZip(zip(many))).toThrow(/arquivos demais/)
  })
})

describe('rewriteHtml', () => {
  it('troca caminhos da raiz por relativos e injeta <base>', () => {
    const out = rewriteHtml('<html><head><link href="/assets/a.css"><script src="/assets/a.js"></script></head></html>', 'minha-arena')
    expect(out).toContain('<base href="/site/minha-arena/">')
    expect(out).toContain('href="assets/a.css"')
    expect(out).toContain('src="assets/a.js"')
  })

  it('não mexe em URLs externas, // e âncoras', () => {
    const html = '<head></head><a href="https://x.com/a"></a><script src="//cdn.x.com/a.js"></script><a href="#top"></a>'
    const out = rewriteHtml(html, 's')
    expect(out).toContain('href="https://x.com/a"')
    expect(out).toContain('src="//cdn.x.com/a.js"')
    expect(out).toContain('href="#top"')
  })
})

describe('rewriteCss', () => {
  it('ajusta url(/x) pela profundidade do arquivo', () => {
    expect(rewriteCss('a{background:url(/img/a.png)}', 'css/main.css')).toBe('a{background:url(../img/a.png)}')
    expect(rewriteCss("a{background:url('/img/a.png')}", 'main.css')).toBe("a{background:url('img/a.png')}")
    expect(rewriteCss('a{background:url(https://x.com/a.png)}', 'main.css')).toContain('https://x.com/a.png')
  })
})
