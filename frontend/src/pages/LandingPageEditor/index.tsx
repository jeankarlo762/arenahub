import { useEffect, useState, useCallback } from 'react'
import { Loader2, Globe, ExternalLink, Download, Eye, Clock, BarChart3 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { LandingPageView } from '../../components/landing/sections/LandingPageView'
import * as landingPageApi from '../../api/landingPage.api'
import * as courtsApi from '../../api/courts.api'
import * as settingsApi from '../../api/settings.api'
import type { DayHours } from '../../api/settings.api'
import type { LandingPageStats } from '../../api/landingPage.api'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { LandingImagesField } from './LandingImagesField'
import { DifferentialsField } from './DifferentialsField'
import { TestimonialsField } from './TestimonialsField'
import type { LandingDifferential, LandingPageAdmin, LandingTestimonial, UpdateLandingPageInput } from '../../types/landingPage'
import type { LandingCourtPreview, LandingSectionsContent } from '../../components/landing/sections/types'

const DAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

type FormState = Omit<UpdateLandingPageInput, 'landingSlug'> & { landingSlug: string }

function toFormState(page: LandingPageAdmin): FormState {
  return {
    landingSlug: page.landingSlug ?? '',
    heroTitle: page.heroTitle ?? '',
    heroSubtitle: page.heroSubtitle ?? '',
    aboutText: page.aboutText ?? '',
    themeColor: page.themeColor ?? '#f97316',
    ctaLabel: page.ctaLabel ?? '',
    contactPhone: page.contactPhone ?? '',
    contactEmail: page.contactEmail ?? '',
    instagram: page.instagram ?? '',
    whatsapp: page.whatsapp ?? '',
    address: page.address ?? '',
    showCourtsHighlight: page.showCourtsHighlight,
    differentials: page.differentials,
    testimonials: page.testimonials,
  }
}

export default function LandingPageEditorPage() {
  const [page, setPage] = useState<LandingPageAdmin | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [courts, setCourts] = useState<LandingCourtPreview[]>([])
  const [businessHours, setBusinessHours] = useState<DayHours[]>([])
  const [stats, setStats] = useState<LandingPageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [savingHours, setSavingHours] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    try {
      const data = await landingPageApi.getLandingPage()
      setPage(data)
      setForm(toFormState(data))
    } catch {
      toast.error('Erro ao carregar a landing page')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    settingsApi.getBusinessHours().then(setBusinessHours).catch(() => setBusinessHours([]))
  }, [])

  useEffect(() => {
    landingPageApi.getLandingPageStats().then(setStats).catch(() => setStats(null))
  }, [])

  useEffect(() => {
    if (!form?.showCourtsHighlight) { setCourts([]); return }
    courtsApi.listCourts({ active: true })
      .then((list) => {
        setCourts(list.map((c) => ({ id: c.id, name: c.name, type: c.type, description: c.description ?? null, photoId: c.photos?.[0]?.id ?? null, pricePerSlot: c.pricePerSlot != null ? Number(c.pricePerSlot) : null })))
      })
      .catch(() => {})
  }, [form?.showCourtsHighlight])

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  async function handleSave() {
    if (!form) return
    setSaving(true)
    setFieldErrors({})
    try {
      const updated = await landingPageApi.updateLandingPage({
        ...form,
        landingSlug: form.landingSlug.trim() || null,
        contactEmail: form.contactEmail?.trim() || null,
      })
      setPage(updated)
      setForm(toFormState(updated))
      toast.success('Landing page salva')
    } catch (err) {
      const fe = getFieldErrors(err)
      if (fe) setFieldErrors(fe)
      toast.error((fe && Object.values(fe)[0]) ?? errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSaving(false)
    }
  }

  async function handleTogglePublish() {
    if (!page) return
    setPublishing(true)
    try {
      const updated = await landingPageApi.setLandingPagePublished(!page.published)
      setPage(updated)
      setForm(toFormState(updated))
      toast.success(updated.published ? 'Landing page publicada' : 'Landing page despublicada')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar publicação')
    } finally {
      setPublishing(false)
    }
  }

  async function handleExport() {
    if (!page) return
    setExporting(true)
    try {
      await landingPageApi.exportLandingPageProject(`landing-page-${page.landingSlug ?? 'arena'}.zip`)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao exportar projeto')
    } finally {
      setExporting(false)
    }
  }

  function updateHour<K extends keyof DayHours>(day: number, key: K, value: DayHours[K]) {
    setBusinessHours((prev) => prev.map((h) => (h.dayOfWeek === day ? { ...h, [key]: value } : h)))
  }

  // Mesma configuração usada em Settings → Estabelecimento (settingsApi
  // getBusinessHours/saveBusinessHours) — atalho aqui pra editar sem sair da
  // Landing Page, já que o horário aparece na seção Contato da página pública.
  async function handleSaveHours() {
    setSavingHours(true)
    try {
      const saved = await settingsApi.saveBusinessHours(businessHours)
      setBusinessHours(saved)
      toast.success('Horário de funcionamento salvo')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar horário')
    } finally {
      setSavingHours(false)
    }
  }

  if (loading || !page || !form) {
    return (
      <Layout title="Landing Page">
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-orange-500" /></div>
      </Layout>
    )
  }

  const publicUrl = page.landingSlug ? `${window.location.origin}/site/${page.landingSlug}` : null
  const photoUrlOfKind = (kind: string) => {
    const asset = page.assets.find((a) => a.kind === kind)
    return asset ? landingPageApi.landingPhotoUrl(asset.id) : null
  }

  const previewContent: LandingSectionsContent = {
    tenantName: page.tenantName,
    heroTitle: form.heroTitle || null,
    heroSubtitle: form.heroSubtitle || null,
    aboutText: form.aboutText || null,
    themeColor: form.themeColor || null,
    ctaLabel: form.ctaLabel || null,
    ctaUrl: page.bookingSlug ? `/agendamento/${page.bookingSlug}` : null,
    contactPhone: form.contactPhone || null,
    contactEmail: form.contactEmail || null,
    instagram: form.instagram || null,
    whatsapp: form.whatsapp || null,
    address: form.address || null,
    heroPhotoUrl: photoUrlOfKind('HERO'),
    logoPhotoUrl: photoUrlOfKind('LOGO'),
    aboutPhotoUrl: photoUrlOfKind('ABOUT'),
    differentialsPhotoUrl: photoUrlOfKind('DIFFERENTIALS'),
    galleryPhotoUrls: page.assets.filter((a) => a.kind === 'GALLERY').map((a) => landingPageApi.landingPhotoUrl(a.id)),
    showCourtsHighlight: !!form.showCourtsHighlight,
    courts,
    differentials: form.differentials ?? [],
    testimonials: form.testimonials ?? [],
    businessHours,
  }

  return (
    <Layout title="Landing Page">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Formulário */}
        <div className="flex flex-col gap-6">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-orange-500 rounded-xl flex items-center justify-center shrink-0">
                <Globe size={18} className="text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Endereço público</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 truncate">
                  {publicUrl ? publicUrl : 'Defina um endereço e publique para gerar o link'}
                </p>
              </div>
              {publicUrl && page.published && (
                <a href={publicUrl} target="_blank" rel="noreferrer" className="ml-auto text-gray-400 hover:text-orange-500 shrink-0">
                  <ExternalLink size={16} />
                </a>
              )}
            </div>

            {page.published && stats && (
              <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-xl px-3 py-2">
                <BarChart3 size={14} className="text-gray-400 dark:text-gray-500 shrink-0" />
                <span>
                  <strong className="text-gray-700 dark:text-gray-200">{stats.views}</strong> {stats.views === 1 ? 'visita' : 'visitas'} e{' '}
                  <strong className="text-gray-700 dark:text-gray-200">{stats.ctaClicks}</strong> {stats.ctaClicks === 1 ? 'clique' : 'cliques'} no botão de reservar
                  nos últimos {stats.days} dias
                </span>
              </div>
            )}

            <Input
              label="Slug (endereço)"
              value={form.landingSlug}
              onChange={(e) => update('landingSlug', e.target.value.toLowerCase())}
              placeholder="minha-arena"
              error={fieldErrors.landingSlug}
            />

            <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
              <div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {page.published ? 'Publicada' : 'Não publicada'}
                </p>
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  {page.published ? 'Visível no endereço público acima' : 'Só você vê o preview'}
                </p>
              </div>
              <Button variant={page.published ? 'secondary' : 'primary'} size="sm" onClick={handleTogglePublish} loading={publishing}>
                {page.published ? 'Despublicar' : 'Publicar'}
              </Button>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Hero</p>
            <Input label="Título" value={form.heroTitle ?? ''} onChange={(e) => update('heroTitle', e.target.value)} placeholder={page.tenantName} />
            <Input label="Subtítulo" value={form.heroSubtitle ?? ''} onChange={(e) => update('heroSubtitle', e.target.value)} />
            <div className="flex items-end gap-3">
              <Input label="Cor de destaque" type="color" value={form.themeColor ?? '#f97316'} onChange={(e) => update('themeColor', e.target.value)} className="h-10 p-1 w-16" />
              <Input label="Texto do botão" value={form.ctaLabel ?? ''} onChange={(e) => update('ctaLabel', e.target.value)} placeholder="Reservar horário" className="flex-1" />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Sobre</p>
            <Textarea rows={5} value={form.aboutText ?? ''} onChange={(e) => update('aboutText', e.target.value)} placeholder="Conte a história da arena, diferenciais, estrutura..." />
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Diferenciais</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 -mt-2">Cards de destaque exibidos logo após a seção "Sobre" (ex: quadra coberta, estacionamento).</p>
            <DifferentialsField
              items={form.differentials ?? []}
              onChange={(items: LandingDifferential[]) => update('differentials', items)}
            />
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Imagens</p>
            <LandingImagesField assets={page.assets} onChange={load} />
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.showCourtsHighlight}
                onChange={(e) => update('showCourtsHighlight', e.target.checked)}
                className="w-4 h-4 rounded accent-orange-500"
              />
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Mostrar quadras em destaque</span>
            </label>
            <p className="text-xs text-gray-400 dark:text-gray-500 -mt-2">Puxa automaticamente as quadras ativas cadastradas em Quadras (com preço) — sem precisar duplicar nada aqui.</p>
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Depoimentos</p>
            <p className="text-xs text-gray-400 dark:text-gray-500 -mt-2">Prova social exibida após as quadras em destaque.</p>
            <TestimonialsField
              items={form.testimonials ?? []}
              onChange={(items: LandingTestimonial[]) => update('testimonials', items)}
            />
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Contato</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Endereço" value={form.address ?? ''} onChange={(e) => update('address', e.target.value)} />
              <Input label="Telefone" value={form.contactPhone ?? ''} onChange={(e) => update('contactPhone', e.target.value)} />
              <Input label="E-mail" type="email" value={form.contactEmail ?? ''} onChange={(e) => update('contactEmail', e.target.value)} error={fieldErrors.contactEmail} />
              <Input label="WhatsApp" value={form.whatsapp ?? ''} onChange={(e) => update('whatsapp', e.target.value)} placeholder="5511999999999" />
              <Input label="Instagram" value={form.instagram ?? ''} onChange={(e) => update('instagram', e.target.value)} placeholder="@minhaarena" />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-gray-400 dark:text-gray-500" />
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Horário de funcionamento</p>
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 -mt-2">Exibido na seção Contato da página pública. Salva separado do resto — tem botão próprio abaixo.</p>
            <div className="flex flex-col gap-2">
              {businessHours.map((h) => (
                <div
                  key={h.dayOfWeek}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border flex-wrap ${
                    h.active ? 'bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700' : 'bg-gray-50/50 dark:bg-gray-800/40 border-gray-100 dark:border-gray-800'
                  }`}
                >
                  <label className="flex items-center gap-2 w-36 shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={h.active}
                      onChange={(e) => updateHour(h.dayOfWeek, 'active', e.target.checked)}
                      className="w-4 h-4 rounded accent-orange-500"
                    />
                    <span className={`text-sm ${h.active ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400 dark:text-gray-500'}`}>
                      {DAY_NAMES[h.dayOfWeek]}
                    </span>
                  </label>
                  {h.active ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={h.openTime}
                        onChange={(e) => updateHour(h.dayOfWeek, 'openTime', e.target.value)}
                        className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2.5 py-1 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                      />
                      <span className="text-gray-400 dark:text-gray-500 text-sm">até</span>
                      <input
                        type="time"
                        value={h.closeTime}
                        onChange={(e) => updateHour(h.dayOfWeek, 'closeTime', e.target.value)}
                        className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2.5 py-1 text-sm text-gray-900 dark:text-gray-100 focus:border-orange-400 focus:ring-1 focus:ring-orange-200 outline-none"
                      />
                    </div>
                  ) : (
                    <span className="text-sm text-gray-400 dark:text-gray-500">Fechado</span>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" size="sm" onClick={handleSaveHours} loading={savingHours}>
                Salvar horário
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sticky bottom-0 bg-gray-50 dark:bg-gray-950 py-3">
            <Button variant="secondary" onClick={handleExport} loading={exporting}>
              <Download size={15} /> Exportar projeto
            </Button>
            <Button onClick={handleSave} loading={saving}>
              {saving ? <Loader2 size={15} className="animate-spin" /> : null}
              Salvar alterações
            </Button>
          </div>
        </div>

        {/* Preview */}
        <div className="hidden xl:flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">
            <Eye size={13} /> Pré-visualização
          </div>
          <div className="border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden max-h-[calc(100vh-140px)] overflow-y-auto">
            <LandingPageView content={previewContent} />
          </div>
        </div>
      </div>
    </Layout>
  )
}
