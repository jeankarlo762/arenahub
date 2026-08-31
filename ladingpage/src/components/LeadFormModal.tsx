import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, CheckCircle2, Loader2 } from 'lucide-react';

// Aponta pro backend principal do ArenaHub — configurável via VITE_API_URL
// (build-time) pra facilitar apontar pra um ambiente diferente sem rebuild
// manual do domínio; sem a variável, cai no domínio de produção.
const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'https://api.grupomksistemas.com.br';

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
}

interface FormState {
  contactName: string;
  arenaName: string;
  address: string;
  phone: string;
  email: string;
}

const EMPTY_FORM: FormState = { contactName: '', arenaName: '', address: '', phone: '', email: '' };

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export default function LeadFormModal({ open, onClose }: LeadFormModalProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleClose() {
    onClose();
    // Reseta depois da animação de saída pra não "piscar" o form vazio antes de fechar.
    setTimeout(() => {
      setForm(EMPTY_FORM);
      setDone(false);
      setError(null);
    }, 300);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.contactName.trim() || !form.arenaName.trim() || !form.phone.trim() || !form.email.trim()) {
      setError('Preencha os campos obrigatórios.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/public/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactName: form.contactName.trim(),
          arenaName: form.arenaName.trim(),
          address: form.address.trim() || undefined,
          phone: form.phone.trim(),
          email: form.email.trim(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? 'Não foi possível enviar. Tente novamente.');
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            className="relative w-full max-w-md rounded-xl border border-white/10 p-6 md:p-8"
            style={{ background: '#0A0A0A' }}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <button
              type="button"
              onClick={handleClose}
              className="absolute top-4 right-4 text-white/50 hover:text-white transition-colors"
              aria-label="Fechar"
            >
              <X size={20} />
            </button>

            {done ? (
              <div className="flex flex-col items-center text-center gap-3 py-6">
                <div className="w-14 h-14 rounded-full bg-brand-red/15 flex items-center justify-center">
                  <CheckCircle2 size={28} className="text-brand-red" />
                </div>
                <h3
                  className="text-2xl font-black italic uppercase text-white"
                  style={{ fontFamily: '"Archivo", sans-serif' }}
                >
                  Recebemos seu contato!
                </h3>
                <p className="text-white/70 text-sm leading-relaxed">
                  Nossa equipe vai te chamar em breve. Se preferir, fale com a gente agora mesmo pelo WhatsApp.
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="mt-2 inline-flex items-center justify-center bg-brand-red text-white font-semibold px-6 py-2.5 rounded hover:bg-[#8F0000] transition-colors text-sm"
                >
                  Fechar
                </button>
              </div>
            ) : (
              <>
                <span
                  className="text-xs text-brand-red uppercase tracking-widest"
                  style={{ fontFamily: '"JetBrains Mono", monospace' }}
                >
                  // FALE COM A GENTE
                </span>
                <h3
                  className="text-2xl md:text-3xl font-black italic uppercase text-white mt-2 mb-6 leading-tight"
                  style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
                >
                  Quero conhecer<br />o ArenaHub
                </h3>

                <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                  <FormField label="Nome *">
                    <input
                      type="text"
                      value={form.contactName}
                      onChange={(e) => update('contactName', e.target.value)}
                      placeholder="Seu nome"
                      maxLength={120}
                      required
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Nome da arena *">
                    <input
                      type="text"
                      value={form.arenaName}
                      onChange={(e) => update('arenaName', e.target.value)}
                      placeholder="Nome do seu espaço esportivo"
                      maxLength={120}
                      required
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Localização">
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => update('address', e.target.value)}
                      placeholder="Cidade / bairro"
                      maxLength={200}
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="Telefone *">
                    <input
                      type="tel"
                      inputMode="tel"
                      value={form.phone}
                      onChange={(e) => update('phone', formatPhone(e.target.value))}
                      placeholder="(11) 99999-9999"
                      required
                      className={inputClass}
                    />
                  </FormField>

                  <FormField label="E-mail *">
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => update('email', e.target.value)}
                      placeholder="seu@email.com"
                      required
                      className={inputClass}
                    />
                  </FormField>

                  {error && <p className="text-sm text-brand-red">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 inline-flex items-center justify-center gap-2 bg-brand-red text-white font-semibold px-6 py-3.5 rounded hover:bg-[#8F0000] transition-colors text-base disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {submitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                    Enviar formulário
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const inputClass =
  'w-full rounded border border-white/15 bg-white/[0.03] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-brand-red/60 transition-colors';

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-white/60">{label}</span>
      {children}
    </label>
  );
}
