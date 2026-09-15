interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const sizes = {
  sm: { mk: 'text-lg', name: 'text-sm' },
  md: { mk: 'text-2xl', name: 'text-base' },
  lg: { mk: 'text-4xl', name: 'text-xl' },
};

export default function Logo({ size = 'md', onClick }: LogoProps) {
  const s = sizes[size];
  return (
    <div className="flex items-center gap-2 leading-none cursor-pointer" onClick={onClick}>
      <span
        className={`${s.mk} font-black italic text-brand-red`}
        style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.04em' }}
      >
        MK
      </span>
      <span
        className={`${s.name} font-semibold text-[#F8F8F8]`}
        style={{ fontFamily: '"Inter", sans-serif' }}
      >
        Grupo MK
      </span>
    </div>
  );
}
