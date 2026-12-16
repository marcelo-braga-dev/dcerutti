/**
 * A cor de cada número de WhatsApp, para a equipe ver de longe por qual está falando. As chaves são as de
 * NumeroWhatsApp::CORES; todas passam no contraste com texto branco. Vermelho fica de fora: no chat, é demora ou erro.
 */
export const CORES_NUMERO = {
  verde: ['Verde', '#187a48'], azul: ['Azul', '#1d5fa8'], roxo: ['Roxo', '#6d3fb0'], laranja: ['Laranja', '#b4500f'],
  turquesa: ['Turquesa', '#0b7480'], rosa: ['Rosa', '#b5306e'], grafite: ['Grafite', '#46525e'], marrom: ['Marrom', '#6d402a'],
} as const;
export type CorNumero = keyof typeof CORES_NUMERO;

export const hexDoNumero = (cor?: CorNumero) => CORES_NUMERO[cor ?? 'verde']?.[1] ?? CORES_NUMERO.verde[1];

/** Pinta tudo o que está dentro: quem usa `COR` acompanha o número. */
export const tomDoNumero = (cor?: CorNumero) => ({ '--numero': hexDoNumero(cor) }) as Record<string, string>;

const BASE = `var(--numero, ${CORES_NUMERO.verde[1]})`;
const mistura = (parte: number, com: string) => `color-mix(in srgb, ${BASE} ${parte}%, ${com})`;
export const COR = {
  principal: BASE, escura: mistura(74, '#000'), clara: mistura(13, '#fffdf9'), halo: mistura(18, 'transparent'),
  gradiente: `linear-gradient(135deg, ${BASE} 0%, ${mistura(78, '#000')} 60%, ${mistura(58, '#000')} 100%)`,
  balao: `linear-gradient(160deg, ${mistura(12, '#fffdf9')}, ${mistura(20, '#fffdf9')})`,
};
