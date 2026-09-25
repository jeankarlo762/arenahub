import { describe, it, expect } from 'vitest'
import { classifyDomain, nameMatchesDomain } from './domain-classifier.service'

describe('classifyDomain', () => {
  it('reconhece linktr.ee como link_na_bio', () => {
    expect(classifyDomain('linktr.ee')).toBe('link_na_bio')
  })

  it('reconhece booking.com como plataforma', () => {
    expect(classifyDomain('booking.com')).toBe('plataforma')
  })

  it('reconhece subdomínio de plataforma com glob (*.hotelsantacatarina.com)', () => {
    expect(classifyDomain('reservas.hotelsantacatarina.com')).toBe('plataforma')
  })

  it('reconhece instagram.com como rede_social', () => {
    expect(classifyDomain('instagram.com')).toBe('rede_social')
  })

  it('ignora www. na comparação', () => {
    expect(classifyDomain('www.facebook.com')).toBe('rede_social')
  })

  it('domínio desconhecido é candidato', () => {
    expect(classifyDomain('baiukapousada.com.br')).toBe('candidato')
  })
})

describe('nameMatchesDomain — casos reais', () => {
  it('"Baiuka Pousada" bate com baiukapousada.com.br', () => {
    expect(nameMatchesDomain('Baiuka Pousada', 'baiukapousada.com.br')).toBe(true)
  })

  it('"Pousada Recanto do Mar" bate com recantodomarpousada.com.br', () => {
    expect(nameMatchesDomain('Pousada Recanto do Mar', 'recantodomarpousada.com.br')).toBe(true)
  })

  it('"Pousada Solar dos Lírios" bate com pousadasolardoslirios.com', () => {
    expect(nameMatchesDomain('Pousada Solar dos Lírios', 'pousadasolardoslirios.com')).toBe(true)
  })

  it('nome sem relação com o domínio não bate', () => {
    expect(nameMatchesDomain('Baiuka Pousada', 'outraempresaqualquer.com.br')).toBe(false)
  })
})
