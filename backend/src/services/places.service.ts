import { env } from '../config/env'

// Google Places API (New) — Text Search. Só roda no backend; a chave nunca vai pro frontend.
const PLACES_ENDPOINT = 'https://places.googleapis.com/v1/places:searchText'
export const FIELD_MASK = 'places.id,places.displayName,places.formattedAddress,places.addressComponents,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount'

// Componente de endereço do Places (New): município, distrito, bairro, estado...
export interface AddressComponent {
  longText?: string
  shortText?: string
  types?: string[]
}

export interface PlaceResult {
  addressComponents: AddressComponent[] | null
  placeId: string
  nome: string
  endereco: string | null
  telefone: string | null
  telefoneInternacional: string | null
  website: string | null
  avaliacao: number | null
  numAvaliacoes: number | null
}

interface RawPlace {
  id: string
  displayName?: { text?: string }
  formattedAddress?: string
  addressComponents?: AddressComponent[]
  nationalPhoneNumber?: string
  internationalPhoneNumber?: string
  websiteUri?: string
  rating?: number
  userRatingCount?: number
}

// "Tubarão, Itajaí - SC" → ["Tubarão - SC", "Itajaí - SC"]. Se só a última tem
// estado, replica nas outras; quem já tem estado próprio mantém o seu.
export function parseCidades(input: string): string[] {
  const parts = input.split(',').map((p) => p.trim()).filter(Boolean)
  const stateRe = /\s*[-/]\s*([A-Za-z]{2})$/
  const lastState = parts.length ? parts[parts.length - 1].match(stateRe)?.[1]?.toUpperCase() : undefined
  const cidades = parts.map((p) => (stateRe.test(p) || !lastState ? p : `${p} - ${lastState}`))
  return [...new Set(cidades)]
}

function mockPlaces(nicho: string, cidade: string): PlaceResult[] {
  const slug = `${nicho}-${cidade}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const sites = [null, 'https://instagram.com/exemplo', 'https://bit.ly/exemplo', 'https://exemplo-proprio.com.br', null, 'https://linktr.ee/exemplo']
  return sites.map((website, i) => ({
    placeId: `mock-${slug}-${i}`,
    nome: `${nicho} Modelo ${i + 1}`,
    endereco: `Rua Exemplo, ${100 + i} - ${cidade}`,
    addressComponents: null,
    telefone: i % 3 === 2 ? null : `(48) 99${String(100 + i).padStart(3, '0')}-${String(1000 + i * 7)}`,
    telefoneInternacional: null,
    website,
    avaliacao: 3.5 + (i % 4) * 0.4,
    numAvaliacoes: 10 + i * 13,
  }))
}

export async function searchPlaces(nicho: string, cidade: string): Promise<PlaceResult[]> {
  if (env.PLACES_MOCK === 'true') return mockPlaces(nicho, cidade)
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw Object.assign(new Error('GOOGLE_PLACES_API_KEY não configurada no backend'), { statusCode: 500 })
  }
  const res = await fetch(PLACES_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask': FIELD_MASK,
    },
    body: JSON.stringify({ textQuery: `${nicho} em ${cidade}`, languageCode: 'pt-BR' }),
  })
  if (!res.ok) {
    throw Object.assign(new Error(`Falha na busca do Google Places (${res.status})`), { statusCode: 502 })
  }
  const data = (await res.json()) as { places?: RawPlace[] }
  return (data.places ?? []).map((p) => ({
    placeId: p.id,
    nome: p.displayName?.text ?? '(sem nome)',
    endereco: p.formattedAddress ?? null,
    addressComponents: p.addressComponents ?? null,
    telefone: p.nationalPhoneNumber ?? null,
    telefoneInternacional: p.internationalPhoneNumber ?? null,
    website: p.websiteUri ?? null,
    avaliacao: p.rating ?? null,
    numAvaliacoes: p.userRatingCount ?? null,
  }))
}
