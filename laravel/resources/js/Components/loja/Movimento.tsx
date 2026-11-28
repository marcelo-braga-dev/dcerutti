import type { ReactNode } from 'react';
import { MotionConfig, motion, type Variants } from 'motion/react';

/** Curva padrão da loja: sai rápido e assenta devagar. */
export const SUAVE = [0.2, 0.8, 0.2, 1] as const;

/** Movimento da loja: segue a preferência do sistema (quem pede menos movimento vê tudo parado). */
export function MovimentoLoja({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user" transition={{ duration: 0.5, ease: SUAVE }}>{children}</MotionConfig>;
}

/** Aparece ao entrar na tela (uma vez): sobe um pouco e ganha opacidade. */
export function Revelar({ children, atraso = 0, y = 24, className, comoSecao = false }: { children: ReactNode; atraso?: number; y?: number; className?: string; comoSecao?: boolean }) {
  const Comp = comoSecao ? motion.section : motion.div;
  return (
    <Comp className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.6, ease: SUAVE, delay: atraso }} style={{ minWidth: 0 }}>
      {children}
    </Comp>
  );
}

const grupo: Variants = { escondido: {}, visivel: { transition: { staggerChildren: 0.07 } } };
const item: Variants = { escondido: { opacity: 0, y: 18 }, visivel: { opacity: 1, y: 0, transition: { duration: 0.55, ease: SUAVE } } };

/** Filhos aparecem em sequência ao entrar na tela. Use `ItemEscalonado` em cada filho. */
export function Escalonar({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <motion.div className={className} style={style} variants={grupo} initial="escondido" whileInView="visivel" viewport={{ once: true, amount: 0.1 }}>{children}</motion.div>;
}

export function ItemEscalonado({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  return <motion.div variants={item} style={{ minWidth: 0, ...style }}>{children}</motion.div>;
}
