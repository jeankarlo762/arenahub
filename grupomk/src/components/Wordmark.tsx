import type { Brand } from '../content';

interface WordmarkProps {
  brand: Brand;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZES = {
  sm: 'text-2xl',
  md: 'text-4xl',
  lg: 'text-5xl md:text-6xl',
  xl: 'text-6xl md:text-8xl',
};

// Imita o estilo em duas cores das logos reais de cada marca (MK branco +
// nome colorido, em itálico bold) enquanto o arquivo de imagem da logo não
// é adicionado em public/logos/.
export default function Wordmark({ brand, size = 'lg' }: WordmarkProps) {
  const { part1, part2, color1, color2, stroke1 } = brand.wordmark;
  return (
    <span
      className={`${SIZES[size]} font-black italic leading-none inline-flex flex-wrap gap-x-3`}
      style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
    >
      <span
        style={
          stroke1
            ? { color: color1, WebkitTextStroke: `1.5px ${stroke1}`, paintOrder: 'stroke fill' }
            : { color: color1 }
        }
      >
        {part1}
      </span>
      <span style={{ color: color2 }}>{part2}</span>
    </span>
  );
}
