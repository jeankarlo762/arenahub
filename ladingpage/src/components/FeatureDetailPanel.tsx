import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import FeaturePreview from './FeaturePreview';

export interface FeatureDetail {
  icon: React.ElementType;
  title: string;
  explanation: string;
  preview: string;
}

interface FeatureDetailPanelProps {
  feature: FeatureDetail | null;
  onClose: () => void;
}

export default function FeatureDetailPanel({ feature, onClose }: FeatureDetailPanelProps) {
  const Icon = feature?.icon;

  return (
    <AnimatePresence>
      {feature && (
        <motion.div
          className="fixed inset-0 z-[100]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            className="absolute left-0 top-0 h-full w-full sm:w-[420px] overflow-y-auto border-r border-white/10 p-6 sm:p-8"
            style={{ background: '#0A0A0A' }}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.32, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute top-6 right-6 text-white/50 hover:text-white transition-colors"
              aria-label="Fechar"
            >
              <X size={20} />
            </button>

            {Icon && (
              <div className="w-11 h-11 flex items-center justify-center rounded-lg mb-5" style={{ background: 'rgba(242,183,5,0.12)' }}>
                <Icon size={20} className="text-brand-red" />
              </div>
            )}

            <span
              className="text-xs text-brand-red uppercase tracking-widest"
              style={{ fontFamily: '"JetBrains Mono", monospace' }}
            >
              // FUNCIONALIDADE
            </span>
            <h3
              className="text-2xl md:text-3xl font-black italic uppercase text-white mt-2 mb-4 leading-tight"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
            >
              {feature.title}
            </h3>

            <p className="text-white/70 text-sm leading-relaxed mb-6">{feature.explanation}</p>

            <FeaturePreview kind={feature.preview} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
