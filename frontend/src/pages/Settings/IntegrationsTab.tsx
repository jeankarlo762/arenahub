import { CheckCircle2, MessageCircle, Info } from 'lucide-react'

// As notificações de WhatsApp (confirmação, lembrete, aviso ao dono) saem pelo
// número oficial do Arena Hub — a arena não conecta nem escaneia nada.
export function IntegrationsTab() {
  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-surface border border-border rounded-xl shadow-card overflow-hidden">
        <div className="flex items-center justify-between flex-wrap gap-3 px-4 sm:px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-tone-green-solid rounded-xl flex items-center justify-center">
              <MessageCircle size={18} className="text-white" />
            </div>
            <div>
              <p className="text-base font-bold italic text-fg">WhatsApp</p>
              <p className="text-xs text-fg-muted">Notificações automáticas de agendamento</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold italic bg-tone-green-bg text-tone-green-fg">
            <CheckCircle2 size={12} />
            Ativo
          </span>
        </div>

        <div className="px-6 py-5 space-y-3 text-sm text-fg-muted">
          <p>
            As mensagens para os seus clientes e o aviso para você são enviados pelo <strong className="text-fg">número oficial do Arena Hub</strong> (API oficial do WhatsApp).
            Você não precisa conectar o seu WhatsApp nem ler QR Code, e o seu número não corre risco de bloqueio.
          </p>
          <p>
            Para receber os avisos de novo agendamento, informe o seu número em <strong className="text-fg">Configurações › Mensagens</strong>.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2 p-4 bg-tone-blue-bg border border-tone-blue-fg/20 rounded-xl">
        <Info size={15} className="text-tone-blue-fg shrink-0 mt-0.5" />
        <p className="text-sm text-tone-blue-fg">
          Os textos enviados pelo WhatsApp (confirmação, lembrete, aviso ao dono, rotativo…) ficam em <strong>Configurações › Mensagens</strong>.
        </p>
      </div>
    </div>
  )
}
