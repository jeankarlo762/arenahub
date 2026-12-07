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
import type { Shift } from '../../api/settings.api'
import type { LandingPageStats } from '../../api/landingPage.api'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { LandingImagesField } from './LandingImagesField'
import { ImportedSiteCard } from './ImportedSiteCard'
import { DifferentialsField } from './DifferentialsField'
import { TestimonialsField } from './TestimonialsField'
import type { LandingDifferential, LandingPageAdmin, LandingTestimonial, UpdateLandingPageInput } from '../../types/landingPage'
import type { LandingCourtPreview, LandingSectionsContent } from '../../components/landing/sections/types'
import { formatPhone } from '../../utils/format'

const SHIFT_NAMES: Record<Shift['key'], string> = { MANHA: 'Manhã', TARDE: 'Tarde', NOITE: 'Noite' }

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
  const [shifts, setShifts] = useState<Shift[]>([])
  const [stats, setStats] = useState<LandingPageStats | null>(null)
  const [sitePreviewSrc, setSitePreviewSrc] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [exporting, setExporting] = useState(false)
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
    settingsApi.getShifts().then(setShifts).catch(() => setShifts([]))
  }, [])

  useEffect(() => {
    landingPageApi.getLandingPageStats().then(setStats).catch(() => setStats(null))
  }, [])

  // Prévia do site importado (iframe): o endereço leva um token de 30 min, renovado a cada nova importação.
  const showingImported = page?.mode === 'IMPORTED' && !!page.importedSite
  const importedAt = page?.importedSite?.importedAt ?? null
  useEffect(() => {
    if (!showingImported) { setSitePreviewSrc(null); return }
    let cancelled = false
    landingPageApi.getImportedSitePreviewUrl()
      .then((url) => { if (!cancelled) setSitePreviewSrc(url) })
      .catch(() => { if (!cancelled) setSitePreviewSrc(null) })
    return () => { cancelled = true }
  }, [showingImported, importedAt])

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

  if (loading || !page || !form) {
    return (
      <Layout title="Site da arena" subtitle="Página pública com fotos, quadras e botão de reserva">
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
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
    shifts: shifts.filter((s) => s.active).map((s) => ({ key: s.key, name: s.name, startTime: s.startTime, endTime: s.endTime })),
  }

  return (
    <Layout title="Site da arena">
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="inline-flex rounded-lg border border-border p-0.5 bg-surface-hover" role="tablist">
          {([['EDITOR', 'Editor'], ['IMPORTED', 'Site importado']] as const).map(([value, label]) => (
            <span
              key={value}
              role="tab"
              aria-selected={(page.mode ?? 'EDITOR') === value}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                (page.mode ?? 'EDITOR') === value ? 'bg-primary-500 text-on-brand' : 'text-fg-muted'
              }`}
            >
              {label}
            </span>
          ))}
        </div>
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${page.published ? 'bg-tone-green-bg text-tone-green-fg' : 'bg-tone-gray-bg text-tone-gray-fg'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${page.published ? 'bg-tone-green-solid' : 'bg-tone-gray-solid'}`} />
          {page.published ? 'Publicado' : 'Rascunho'}
        </span>
        <p className="text-xs text-fg-muted">A prévia ao vivo ao lado atualiza enquanto você edita.</p>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Formulário */}
        <div className="flex flex-col gap-6">
          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-primary-500 rounded-lg flex items-center justify-center shrink-0">
                <Globe size={18} className="text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight text-fg">Endereço público</p>
                <p className="text-xs text-fg-muted truncate">
                  {publicUrl ? publicUrl : 'Defina um endereço e publique para gerar o link'}
                </p>
              </div>
              {publicUrl && page.published && (
                <a href={publicUrl} target="_blank" rel="noreferrer" className="ml-auto text-fg-muted hover:text-link shrink-0">
                  <ExternalLink size={16} />
                </a>
              )}
            </div>

            {page.published && stats && (
              <div className="flex items-center gap-2 text-xs text-fg-muted bg-surface-hover rounded-xl px-3 py-2">
                <BarChart3 size={14} className="text-fg-muted shrink-0" />
                <span>
                  <strong className="text-fg-muted">{stats.views}</strong> {stats.views === 1 ? 'visita' : 'visitas'} e{' '}
                  <strong className="text-fg-muted">{stats.ctaClicks}</strong> {stats.ctaClicks === 1 ? 'clique' : 'cliques'} no botão de reservar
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

            <div className="flex items-center justify-between pt-2 border-t border-border">
              <div>
                <p className="text-sm font-medium text-fg-muted">
                  {page.published ? 'Publicada' : 'Não publicada'}
                </p>
                <p className="text-xs text-fg-muted">
                  {page.published ? 'Visível no endereço público acima' : 'Só você vê o preview'}
                </p>
              </div>
              <Button variant={page.published ? 'secondary' : 'primary'} size="sm" onClick={handleTogglePublish} loading={publishing}>
                {page.published ? 'Despublicar' : 'Publicar'}
              </Button>
            </div>
          </div>

          <ImportedSiteCard page={page} onChanged={load} />

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Hero</p>
            <Input label="Título" value={form.heroTitle ?? ''} onChange={(e) => update('heroTitle', e.target.value)} placeholder={page.tenantName} />
            <Input label="Subtítulo" value={form.heroSubtitle ?? ''} onChange={(e) => update('heroSubtitle', e.target.value)} />
            <div className="flex items-end gap-3">
              <Input label="Cor de destaque" type="color" value={form.themeColor ?? '#f97316'} onChange={(e) => update('themeColor', e.target.value)} className="h-10 p-1 w-16" />
              <Input label="Texto do botão" value={form.ctaLabel ?? ''} onChange={(e) => update('ctaLabel', e.target.value)} placeholder="Reservar horário" className="flex-1" />
            </div>
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Sobre</p>
            <Textarea rows={5} value={form.aboutText ?? ''} onChange={(e) => update('aboutText', e.target.value)} placeholder="Conte a história da arena, diferenciais, estrutura..." />
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Diferenciais</p>
            <p className="text-xs text-fg-muted -mt-2">Cards de destaque exibidos logo após a seção "Sobre" (ex: quadra coberta, estacionamento).</p>
            <DifferentialsField
              items={form.differentials ?? []}
              onChange={(items: LandingDifferential[]) => update('differentials', items)}
            />
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Imagens</p>
            <LandingImagesField assets={page.assets} onChange={load} />
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.showCourtsHighlight}
                onChange={(e) => update('showCourtsHighlight', e.target.checked)}
                className="w-4 h-4 rounded accent-primary-500"
              />
              <span className="text-sm font-medium text-fg-muted">Mostrar quadras em destaque</span>
            </label>
            <p className="text-xs text-fg-muted -mt-2">Puxa automaticamente as quadras ativas cadastradas em Quadras (com preço) — sem precisar duplicar nada aqui.</p>
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Depoimentos</p>
            <p className="text-xs text-fg-muted -mt-2">Prova social exibida após as quadras em destaque.</p>
            <TestimonialsField
              items={form.testimonials ?? []}
              onChange={(items: LandingTestimonial[]) => update('testimonials', items)}
            />
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-4">
            <p className="text-sm font-semibold tracking-tight text-fg">Contato</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Endereço" value={form.address ?? ''} onChange={(e) => update('address', e.target.value)} />
              <Input label="Telefone" inputMode="tel" placeholder="(48) 3333-4444" value={formatPhone(form.contactPhone)} onChange={(e) => update('contactPhone', formatPhone(e.target.value))} />
              <Input label="E-mail" type="email" value={form.contactEmail ?? ''} onChange={(e) => update('contactEmail', e.target.value)} error={fieldErrors.contactEmail} />
              <Input label="WhatsApp" inputMode="tel" value={formatPhone(form.whatsapp)} onChange={(e) => update('whatsapp', formatPhone(e.target.value))} placeholder="(48) 99999-9999" />
              <Input label="Instagram" value={form.instagram ?? ''} onChange={(e) => update('instagram', e.target.value)} placeholder="@minhaarena" />
            </div>
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-card p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-fg-muted" />
              <p className="text-sm font-semibold tracking-tight text-fg">Horários (Turnos)</p>
            </div>
            <p className="text-xs text-fg-muted -mt-1">
              A arena fica aberta todos os dias, dentro dos turnos ativos abaixo. Exibido na seção
              Contato da página pública. Editado em um só lugar (evita ficar desatualizado) —
              clique abaixo pra ajustar.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {shifts.filter((s) => s.active).map((s) => (
                <span
                  key={s.key}
                  className="text-xs px-2.5 py-1 rounded-full border bg-surface-hover border-border text-fg-muted"
                >
                  {SHIFT_NAMES[s.key]}: {s.startTime}–{s.endTime}
                </span>
              ))}
              {shifts.every((s) => !s.active) && (
                <span className="text-xs text-fg-muted">Nenhum turno ativo — arena fechada.</span>
              )}
            </div>
            <a href="/settings?tab=schedules" className="text-sm font-medium text-link hover:text-link self-start">
              Editar em Configurações →
            </a>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 sticky bottom-0 bg-background py-3">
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
        <div className="hidden xl:flex flex-col gap-2 xl:sticky xl:top-20 self-start">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-fg-muted uppercase tracking-wider">
            <Eye size={13} /> Pré-visualização{showingImported ? ' — site importado' : ''}
          </div>
          {showingImported ? (
            <div className="border border-border rounded-2xl overflow-hidden bg-surface">
              {sitePreviewSrc ? (
                <iframe
                  title="Pré-visualização do site importado"
                  src={sitePreviewSrc}
                  sandbox={landingPageApi.LANDING_SITE_IFRAME_SANDBOX}
                  className="w-full h-[calc(100vh-140px)] border-0 bg-surface"
                />
              ) : (
                <div className="flex justify-center py-16"><Spinner size="md" className="text-link" /></div>
              )}
            </div>
          ) : (
            <div className="border border-border rounded-2xl overflow-hidden max-h-[calc(100vh-140px)] overflow-y-auto">
              <LandingPageView content={previewContent} />
            </div>
          )}
        </div>
      </div>
    </Layout>
  )
}
