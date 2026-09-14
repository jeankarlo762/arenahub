import { motion } from 'framer-motion';
import { Flame, Tag, Phone } from 'lucide-react';

// Pequenos "prints" estilizados do painel, um por funcionalidade — mesma
// linguagem visual do MockupDashboard/MockupBooking (moldura escura com
// barra de título de 3 pontinhos), só compactos o bastante pra caber no
// painel lateral de detalhe.

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="w-full rounded-xl overflow-hidden border border-white/10" style={{ background: '#1A1B1F' }}>
      <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-white/10" style={{ background: '#131416' }}>
        <div className="flex gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
          <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
        </div>
        <span className="text-[10px] text-white/30 mx-auto" style={{ fontFamily: '"JetBrains Mono", monospace' }}>
          {label}
        </span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function Mono({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={className} style={{ fontFamily: '"JetBrains Mono", monospace' }}>{children}</span>;
}

function StatCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-lg p-2.5 border border-white/8" style={{ background: '#0A0A0A' }}>
      <p className="text-[9px] text-white/40 uppercase tracking-wide mb-1" style={{ fontFamily: '"JetBrains Mono", monospace' }}>{label}</p>
      <p className={`text-sm font-semibold leading-none ${accent ? 'text-brand-red' : 'text-white'}`}>{value}</p>
    </div>
  );
}

const AGENDA_ROWS = [
  { time: '08:00', name: 'João Henrique', status: 'ok' as const },
  { time: '09:00', name: 'Marina Costa', status: 'ok' as const },
  { time: '10:00', name: 'Pedro Alves', status: 'pending' as const },
  { time: '11:00', name: 'Time Alpha', status: 'ok' as const },
];

function AgendaPreview() {
  return (
    <Frame label="arenahub · agenda">
      <div className="grid grid-cols-3 gap-2 mb-3">
        <StatCard label="Ocupação" value="78%" accent />
        <StatCard label="Hoje" value="10" />
        <StatCard label="Livres" value="4" />
      </div>
      <div className="rounded-lg border border-white/8 divide-y divide-white/5 overflow-hidden" style={{ background: '#0A0A0A' }}>
        {AGENDA_ROWS.map((r, i) => (
          <motion.div key={r.time} className="px-3 py-2 flex items-center gap-3" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
            <Mono className="text-[10px] text-white/40 w-9 shrink-0">{r.time}</Mono>
            <span className="text-xs text-white flex-1 truncate">{r.name}</span>
            <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.status === 'ok' ? 'bg-emerald-400' : 'bg-red-400'}`} />
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

const RECEIPT_ITEMS = [
  { name: 'Quadra Beach Tennis 2 · 1h', price: 90 },
  { name: '2x Água mineral', price: 12 },
  { name: '1x Isotônico', price: 9 },
];

function ReceiptPreview() {
  const total = RECEIPT_ITEMS.reduce((s, i) => s + i.price, 0);
  return (
    <Frame label="arenahub · comanda #17">
      <div className="rounded-lg border border-white/8 overflow-hidden" style={{ background: '#0A0A0A' }}>
        <div className="divide-y divide-white/5">
          {RECEIPT_ITEMS.map((item, i) => (
            <motion.div key={item.name} className="px-3 py-2 flex items-center justify-between gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.08 }}>
              <span className="text-xs text-white/80 truncate">{item.name}</span>
              <Mono className="text-xs text-white/50 shrink-0">R$ {item.price}</Mono>
            </motion.div>
          ))}
        </div>
        <div className="px-3 py-2.5 flex items-center justify-between border-t border-white/10">
          <span className="text-xs font-semibold text-white">Total</span>
          <Mono className="text-sm font-semibold text-brand-red">R$ {total}</Mono>
        </div>
      </div>
      <button className="w-full mt-3 bg-brand-red text-white text-xs font-semibold py-2.5 rounded">Fechar comanda</button>
    </Frame>
  );
}

function FinancePreview() {
  return (
    <Frame label="arenahub · financeiro">
      <div className="grid grid-cols-2 gap-2 mb-3">
        <StatCard label="Recebido" value="R$ 15.350" />
        <StatCard label="Pendente" value="R$ 2.460" accent />
      </div>
      <div className="rounded-lg border border-white/8 p-3 flex items-end gap-1.5 h-20" style={{ background: '#0A0A0A' }}>
        {[40, 65, 35, 55, 80, 60, 72].map((h, i) => (
          <motion.div key={i} className="flex-1 rounded-sm bg-brand-red/70" initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ delay: i * 0.05, duration: 0.4 }} />
        ))}
      </div>
      <p className="text-[10px] text-white/30 mt-2" style={{ fontFamily: '"JetBrains Mono", monospace' }}>receita diária · últimos 7 dias</p>
    </Frame>
  );
}

const REPORT_ROWS = [
  { court: 'Beach Tennis 1', pct: 92 },
  { court: 'Society A', pct: 74 },
  { court: 'Vôlei de Praia', pct: 61 },
];

function ReportsPreview() {
  return (
    <Frame label="arenahub · relatórios">
      <p className="text-[10px] text-white/40 uppercase tracking-wide mb-2" style={{ fontFamily: '"JetBrains Mono", monospace' }}>Ocupação por quadra</p>
      <div className="flex flex-col gap-2.5">
        {REPORT_ROWS.map((r, i) => (
          <div key={r.court}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-white/80">{r.court}</span>
              <Mono className="text-[10px] text-white/40">{r.pct}%</Mono>
            </div>
            <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
              <motion.div className="h-full bg-brand-red rounded-full" initial={{ width: 0 }} animate={{ width: `${r.pct}%` }} transition={{ delay: i * 0.1, duration: 0.5 }} />
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

const BAR_PRODUCTS = [
  { name: 'Água mineral', price: 6 },
  { name: 'Isotônico', price: 9 },
  { name: 'Cerveja long neck', price: 12 },
  { name: 'Barra de cereal', price: 7 },
];

function BarPreview() {
  return (
    <Frame label="arenahub · bar">
      <div className="grid grid-cols-2 gap-2">
        {BAR_PRODUCTS.map((p, i) => (
          <motion.div key={p.name} className="rounded-lg border border-white/8 p-2.5" style={{ background: '#0A0A0A' }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.06 }}>
            <div className="w-full aspect-square rounded mb-2 bg-white/5" />
            <p className="text-[11px] text-white/80 leading-tight truncate">{p.name}</p>
            <Mono className="text-[11px] text-brand-red font-semibold">R$ {p.price}</Mono>
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

const BOOKING_SLOTS = [
  { time: '08:00', status: 'taken' },
  { time: '09:00', status: 'taken' },
  { time: '10:00', status: 'free' },
  { time: '11:00', status: 'selected' },
  { time: '12:00', status: 'free' },
  { time: '13:00', status: 'taken' },
  { time: '14:00', status: 'free' },
  { time: '15:00', status: 'free' },
];

const bookingSlotStyle: Record<string, string> = {
  free: 'border border-white/20 text-white/60',
  taken: 'bg-white/5 text-white/20 line-through',
  selected: 'bg-brand-red text-white font-semibold',
};

function BookingPreview() {
  return (
    <Frame label="arenahub · link público">
      <p className="text-[10px] uppercase tracking-widest text-white/40 mb-2" style={{ fontFamily: '"JetBrains Mono", monospace' }}>Sábado · Quadra 1</p>
      <div className="grid grid-cols-4 gap-1.5 mb-3">
        {BOOKING_SLOTS.map((slot, i) => (
          <motion.div key={slot.time} className={`rounded px-1.5 py-2 text-center text-[11px] transition-colors ${bookingSlotStyle[slot.status]}`} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }} style={{ fontFamily: '"JetBrains Mono", monospace' }}>
            {slot.time}
          </motion.div>
        ))}
      </div>
      <button className="w-full bg-brand-red text-white text-xs font-semibold py-2.5 rounded">Confirmar reserva — 11:00</button>
    </Frame>
  );
}

function WhatsAppPreview() {
  return (
    <Frame label="whatsapp · confirmação">
      <div className="rounded-lg p-3" style={{ background: '#0A0A0A' }}>
        <div className="rounded-xl rounded-tl-sm bg-[#25D366]/15 border border-[#25D366]/25 p-3 max-w-[85%]">
          <p className="text-xs text-white/90 leading-relaxed">
            ✅ <strong>Agendamento confirmado!</strong><br />
            Olá, João! 🎾 Beach Tennis 1<br />
            📅 Sábado, 20:00 às 21:00<br />
            💰 Total: R$ 90,00
          </p>
        </div>
        <p className="text-[9px] text-white/25 mt-1.5 text-right" style={{ fontFamily: '"JetBrains Mono", monospace' }}>enviado automaticamente</p>
      </div>
    </Frame>
  );
}

const RENTAL_ROWS = [
  { name: 'Gabriel Souza', day: 'Ter · 19h', status: 'late' as const },
  { name: 'Fernanda Nascimento', day: 'Qua · 13h', status: 'ok' as const },
  { name: 'Beatriz Lima', day: 'Qui · 11h', status: 'ok' as const },
];

function RentalsPreview() {
  return (
    <Frame label="arenahub · mensalistas">
      <div className="rounded-lg border border-white/8 divide-y divide-white/5 overflow-hidden" style={{ background: '#0A0A0A' }}>
        {RENTAL_ROWS.map((r, i) => (
          <motion.div key={r.name} className="px-3 py-2.5 flex items-center justify-between gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.07 }}>
            <div className="min-w-0">
              <p className="text-xs text-white truncate">{r.name}</p>
              <Mono className="text-[10px] text-white/40">{r.day}</Mono>
            </div>
            <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0 ${r.status === 'ok' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
              {r.status === 'ok' ? 'Em dia' : 'Atrasado'}
            </span>
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

const CLIENT_ROWS = [
  { name: 'Rodrigo Teixeira', visits: 14, phone: '(48) 99806-1042' },
  { name: 'Camila Rocha', visits: 9, phone: '(48) 99817-1119' },
  { name: 'Lucas Almeida', visits: 21, phone: '(48) 99811-1077' },
];

function ClientsPreview() {
  return (
    <Frame label="arenahub · clientes">
      <div className="rounded-lg border border-white/8 divide-y divide-white/5 overflow-hidden" style={{ background: '#0A0A0A' }}>
        {CLIENT_ROWS.map((c, i) => (
          <motion.div key={c.name} className="px-3 py-2.5 flex items-center gap-2.5" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }}>
            <div className="w-7 h-7 rounded-full bg-brand-red/15 flex items-center justify-center text-[10px] font-bold text-brand-red shrink-0">
              {c.name[0]}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-white truncate">{c.name}</p>
              <span className="text-[10px] text-white/40 flex items-center gap-1"><Phone size={9} />{c.phone}</span>
            </div>
            <Mono className="text-[10px] text-white/40 shrink-0">{c.visits}x</Mono>
          </motion.div>
        ))}
      </div>
    </Frame>
  );
}

function CouponsPreview() {
  return (
    <Frame label="arenahub · marketing">
      <div className="flex flex-col gap-2">
        {[{ code: 'ARENA50', pct: '50%', active: true }, { code: 'VERAO10', pct: '10%', active: true }].map((c, i) => (
          <motion.div key={c.code} className="rounded-lg border border-white/8 p-2.5 flex items-center justify-between gap-2" style={{ background: '#0A0A0A' }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <div className="flex items-center gap-2 min-w-0">
              <Tag size={13} className="text-brand-red shrink-0" />
              <Mono className="text-xs text-white truncate">{c.code}</Mono>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-emerald-400">{c.pct}</span>
              <span className="text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 rounded-full">Ativo</span>
            </div>
          </motion.div>
        ))}
        <div className="mt-1 rounded-lg border border-amber-400/30 bg-amber-400/10 p-2.5 flex items-center gap-2">
          <Flame size={13} className="text-amber-400 shrink-0" />
          <span className="text-[11px] text-white/80">Terça à tarde: <strong className="text-amber-400">−20%</strong> na Quadra 2</span>
        </div>
      </div>
    </Frame>
  );
}

const PREVIEWS: Record<string, React.ComponentType> = {
  agenda: AgendaPreview,
  receipt: ReceiptPreview,
  finance: FinancePreview,
  reports: ReportsPreview,
  bar: BarPreview,
  booking: BookingPreview,
  whatsapp: WhatsAppPreview,
  rentals: RentalsPreview,
  clients: ClientsPreview,
  coupons: CouponsPreview,
};

export default function FeaturePreview({ kind }: { kind: string }) {
  const Component = PREVIEWS[kind];
  if (!Component) return null;
  return <Component />;
}
