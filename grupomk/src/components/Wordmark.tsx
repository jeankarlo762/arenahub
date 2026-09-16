import type { Brand } from '../content';
import { useTheme } from '../theme';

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
// é adicionado em public/logos/. As cores trocam no tema claro (ver
// color1Light/color2Light/stroke1Light em content.ts) porque part1 costuma
// ser branco — invisível em fundo claro.
export default function Wordmark({ brand, size = 'lg' }: WordmarkProps) {
  const { theme } = useTheme();
  const { part1, part2, color1, color2, stroke1, color1Light, color2Light, stroke1Light } = brand.wordmark;
  const light = theme === 'light';
  const c1 = light ? (color1Light ?? color1) : color1;
  const c2 = light ? (color2Light ?? color2) : color2;
  const stroke = light ? stroke1Light : stroke1;

  return (
    <span
      className={`${SIZES[size]} font-black italic leading-none inline-flex flex-wrap gap-x-3`}
      style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
    >
      <span
        style={
          stroke
            ? { color: c1, WebkitTextStroke: `1.5px ${stroke}`, paintOrder: 'stroke fill' }
            : { color: c1 }
        }
      >
        {part1}
      </span>
      <span style={{ color: c2 }}>{part2}</span>
    </span>
  );
}
