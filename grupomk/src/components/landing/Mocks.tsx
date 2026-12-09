import { Check, MessageCircle, CalendarDays, Receipt, Wallet, Users, Trophy, LayoutGrid } from 'lucide-react';
import { ArenaHubMark } from '../ui';

// Telas ilustrativas do Arena Hub (visual Pulso, sempre escuro), com dados fictícios.

type Slot = { kind: 'reserva' | 'mensalista' | 'rotativo' | 'aula' | 'livre'; label?: string };

const COURTS = ['Quadra 1 · Beach tennis', 'Quadra 2 · Futevôlei', 'Quadra 3 · Vôlei'];
const HOURS = ['17h', '18h', '19h', '20h', '21h', '22h'];
const AGENDA: Slot[][] = [
  [{ kind: 'reserva', label: 'Fernanda N.' }, { kind: 'aula', label: 'Aula · Prof. Ana' }, { kind: 'reserva', label: 'Diego P.' }],
  [{ kind: 'mensalista', label: 'Turma do Rafa' }, { kind: 'reserva', label: 'Lucas R.' }, { kind: 'livre' }],
  [{ kind: 'reserva', label: 'Beatriz L.' }, { kind: 'rotativo', label: 'Rotativo · 14/20' }, { kind: 'reserva', label: 'Juliana R.' }],
  [{ kind: 'livre' }, { kind: 'mensalista', label: 'Gabriel S.' }, { kind: 'reserva', label: 'Pedro A.' }],
  [{ kind: 'reserva', label: 'Thiago M.' }, { kind: 'reserva', label: 'Vanessa C.' }, { kind: 'livre' }],
  [{ kind: 'livre' }, { kind: 'reserva', label: 'Marcos T.' }, { kind: 'mensalista', label: 'Grupo da Sexta' }],
];

const SLOT_STYLE: Record<Slot['kind'], string> = {
  reserva: 'bg-mk-500 text-white',
  mensalista: 'bg-mk-500/25 text-white border border-mk-500/60',
  rotativo: 'border border-dashed border-mk-400 text-mk-300',
  aula: 'bg-white/10 text-white',
  livre: 'border border-dashed border-white/15 text-white/45',
};

const LEGEND: { kind: Slot['kind']; label: string }[] = [
  { kind: 'reserva', label: 'Reserva' },
  { kind: 'mensalista', label: 'Mensalista' },
  { kind: 'rotativo', label: 'Rotativo' },
  { kind: 'livre', label: 'Livre' },
];

const SIDE_ICONS = [CalendarDays, LayoutGrid, Users, Receipt, Wallet, Trophy];

export function AgendaMock() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-[#26262B] bg-[#0E0E11] text-white shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] overflow-hidden">
        {/* Barra superior */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <ArenaHubMark size={22} />
            <span className="italic font-bold text-sm">Agenda</span>
            <span className="hidden sm:inline text-[11px] text-white/70">Sábado, 12/12/2026</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[10px] text-emerald-300 bg-emerald-400/10 px-2 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mk-pulse" /> ao vivo
            </span>
            <span className="w-6 h-6 rounded-full bg-mk-500/30 border border-mk-500/60 text-[10px] font-bold grid place-items-center">JM</span>
          </div>
        </div>

        <div className="flex">
          {/* Menu lateral compacto */}
          <div className="hidden md:flex flex-col items-center gap-3 py-4 px-2.5 border-r border-white/10">
            {SIDE_ICONS.map((Icon, i) => (
              <span key={i} className={`w-8 h-8 grid place-items-center rounded-lg ${i === 0 ? 'bg-mk-500 text-white' : 'text-white/60'}`}>
                <Icon size={15} />
              </span>
            ))}
          </div>

          <div className="flex-1 min-w-0 p-3.5 md:p-4">
            {/* Indicadores */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Reservas hoje', value: '24' },
                { label: 'Receita do dia', value: 'R$ 2.340,00' },
                { label: 'Ocupação', value: '82%' },
              ].map((k) => (
                <div key={k.label} className="rounded-lg bg-white/[0.04] border border-white/10 px-2.5 py-2">
                  <p className="text-[9px] md:text-[10px] text-white/70 leading-tight">{k.label}</p>
                  <p className="italic font-extrabold text-xs md:text-base mt-0.5 whitespace-nowrap">{k.value}</p>
                </div>
              ))}
            </div>

            {/* Grade quadras × horários */}
            <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: '30px repeat(3, minmax(0, 1fr))' }}>
              <span />
              {COURTS.map((c) => (
                <span key={c} className="text-[9px] md:text-[10px] font-semibold text-white/85 truncate pb-0.5">{c}</span>
              ))}
              {AGENDA.map((row, r) => (
                <div key={HOURS[r]} className="contents">
                  <span className="text-[10px] text-white/60 self-center">{HOURS[r]}</span>
                  {row.map((slot, c) => (
                    <span
                      key={c}
                      className={`h-7 md:h-8 rounded-md px-1.5 flex items-center text-[9px] md:text-[10px] font-medium truncate ${SLOT_STYLE[slot.kind]}`}
                    >
                      {slot.label ?? 'Livre'}
                    </span>
                  ))}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 sm:pb-9">
              {LEGEND.map((l) => (
                <span key={l.kind} className="flex items-center gap-1.5 text-[9px] md:text-[10px] text-white/70">
                  <span className={`w-2.5 h-2.5 rounded-sm ${SLOT_STYLE[l.kind]}`} />
                  {l.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Avisos flutuantes */}
      <div className="hidden sm:flex mk-float absolute -left-4 lg:-left-10 -bottom-6 items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-xl">
        <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-500 grid place-items-center"><Check size={16} /></span>
        <span>
          <span className="block text-[11px] text-fg-2">Pix recebido · sinal 30%</span>
          <span className="block italic font-extrabold text-sm text-fg">R$ 36,00</span>
        </span>
      </div>
      <div className="hidden sm:flex mk-float-slow absolute -right-3 lg:-right-8 -bottom-12 items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-xl">
        <span className="w-8 h-8 rounded-full bg-[#25D366]/15 text-[#1DA851] grid place-items-center"><MessageCircle size={16} /></span>
        <span>
          <span className="block text-[11px] text-fg-2">WhatsApp enviado</span>
          <span className="block italic font-bold text-sm text-fg">Reserva confirmada · 19h</span>
        </span>
      </div>
    </div>
  );
}

const DAYS = [
  { d: 'Qui', n: '10' },
  { d: 'Sex', n: '11' },
  { d: 'Sáb', n: '12', active: true },
  { d: 'Dom', n: '13' },
];
const TIMES = [
  { t: '17:00', taken: true },
  { t: '18:00' },
  { t: '19:00', selected: true },
  { t: '20:00' },
  { t: '21:00', taken: true },
  { t: '22:00' },
];

export function PhoneBookingMock() {
  return (
    <div className="relative mx-auto w-[290px] rounded-[2.6rem] border-[10px] border-[#1B1B1F] bg-[#0E0E11] text-white shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] overflow-hidden">
      <div className="absolute top-2 left-1/2 -translate-x-1/2 w-20 h-5 rounded-full bg-[#1B1B1F]" aria-hidden />
      <div className="px-4 pt-10 pb-5">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-600 grid place-items-center italic font-extrabold text-xs">AE</span>
          <span>
            <span className="block text-sm font-bold">Arena Exemplo</span>
            <span className="block text-[10px] text-white/70">Reserve seu horário</span>
          </span>
        </div>

        <div className="flex gap-1.5 mt-4">
          {['Beach tennis', 'Futevôlei', 'Vôlei'].map((m, i) => (
            <span key={m} className={`text-[10px] px-2.5 py-1 rounded-full ${i === 0 ? 'bg-mk-500 text-white' : 'bg-white/[0.06] text-white/80'}`}>{m}</span>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5 mt-3">
          {DAYS.map((day) => (
            <span key={day.n} className={`rounded-lg py-1.5 text-center ${day.active ? 'bg-white text-[#0E0E11]' : 'bg-white/[0.06] text-white/80'}`}>
              <span className="block text-[9px]">{day.d}</span>
              <span className="block italic font-extrabold text-sm">{day.n}</span>
            </span>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 mt-3">
          {TIMES.map((slot) => (
            <span
              key={slot.t}
              className={`rounded-md py-1.5 text-center text-[11px] font-semibold ${
                slot.selected ? 'bg-mk-500 text-white' : slot.taken ? 'bg-white/[0.03] text-white/30 line-through' : 'border border-white/15 text-white/90'
              }`}
            >
              {slot.t}
            </span>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-white/[0.05] border border-white/10 p-3">
          <p className="text-[10px] text-white/75">Quadra 1 · Sáb 12/12 · 19:00–20:00</p>
          <div className="flex justify-between mt-2 text-xs">
            <span className="text-white/85">Total</span>
            <span className="font-semibold">R$ 120,00</span>
          </div>
          <div className="flex justify-between mt-1 text-xs">
            <span className="text-white/85">Valor da reserva (30%)</span>
            <span className="italic font-extrabold text-mk-300">R$ 36,00</span>
          </div>
        </div>

        <span className="mt-3 flex items-center justify-center rounded-lg bg-mk-500 py-2.5 italic font-semibold text-sm">Pagar e Reservar</span>
        <p className="text-center text-[9px] text-white/60 mt-2">Pagamento via Pix · confirmação automática</p>
      </div>
    </div>
  );
}
