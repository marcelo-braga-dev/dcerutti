import type { CorNumero } from '@/lib/cor-numero';
import { diaDe, formatarData } from '@/lib/datas';

/** Esperando resposta da loja, respondida com o assunto aberto, ou encerrada. */
export type Status = 'esperando' | 'atendendo' | 'resolvida';
/** O que o servidor manda para a tela de conversas (App\Queries\ConversasWhatsApp). */
export type Linha = {
  id: number; foto: string | null; nome: string; telefone: string | null; clienteId: string | null; responsavel: { id: string; nome: string } | null; resumo: string | null; resumoNosso: boolean; naoLidas: number; status: Status;
  esperandoDesde: string | null; ultimaEm: string | null; numero: string; tipoContato: 'contato' | 'nao_cliente';
};
export type Situacao = 'na_fila' | 'enviando' | 'enviada' | 'entregue' | 'lida' | 'falhou' | 'nao_confirmada' | 'recebida' | 'interna';
export type Mensagem = {
  id: number; direcao: 'entrada' | 'saida' | 'nota'; tipo: 'texto' | 'imagem' | 'video' | 'audio' | 'documento' | 'figurinha'; texto: string | null; situacao: Situacao; motivoFalha: string | null; autor: string | null;
  horarioEm: string; responde: string | null; externoId: string | null; reacoes: string[]; editada: boolean; apagada: boolean; repetivel: boolean; automatica: boolean;
  midia: { url: string | null; situacao: 'baixando' | 'pronta' | 'falhou' | 'recusada' | 'apagada'; nome: string | null; naTela: boolean; tamanho: number | null; segundos: number | null; ondas: number[] | null } | null;
};
export type Ficha = { id: string; nome: string; cidade: string | null; preferencias: string | null; totalComprado: number; pedidos: { id: string; codigo: string; tipo: string; status: 'pendente' | 'confirmado' | 'cancelado'; total: number }[] };
export type Aberta = Linha & { mensagens: Mensagem[]; temAntigas: boolean; naoEnvia: string | null; telefoneLink: string | null; atendimento: { id: string; codigo: string } | null; ficha: Ficha | null;
  /** Para quem dá para passar a conversa; null = quem vê não supervisiona o número. */
  equipe: { id: string; nome: string }[] | null };
export type Rascunho = { texto: string; nota: boolean };
/** Um número a que a pessoa está ligada. `supervisor`: vê todas as conversas dele; sem isso, só as suas. */
export type ConexaoDaTela = { numeroId: number; apelido: string; cor: CorNumero; telefone: string; supervisor: boolean; esperando: number; situacao: 'desconectado' | 'pareando' | 'conectado' | 'reconectando' | 'restrito'; modo: string; restritoAte: string | null };
/** Texto (e imagem) que um botão de outra tela põe no campo de escrever, para conferir e enviar. `saudacao`: só se a conversa ainda está vazia. */
export type Pronto = { texto: string; arquivo?: File | null; saudacao?: boolean };
/** `numero`: de qual número são as conversas da lista; null = a pessoa não atende por nenhum número conectado. */
export type Tela = { numero: number | null; conversas: Linha[]; temMais: boolean; pessoas: { nome: string; telefone: string }[]; contagens: Record<Filtro | 'novas', number>; aberta: Aberta | null; conexoes: ConexaoDaTela[] };
export type Filtro = 'todas' | Status;
export type Quem = 'todas' | 'novas' | 'minhas' | 'fora';
/** `ate`: quantas conversas a lista mostra. */
export type Filtros = { filtro: Filtro; quem: Quem; q: string; c: number | null; n: number | null; ate: number };
export const SEM_FILTRO: Filtros = { filtro: 'todas', quem: 'todas', q: '', c: null, n: null, ate: 80 };
/** Os filtros como o servidor os lê. O que está no padrão fica de fora. */
export const buscaDe = (f: Filtros) => new URLSearchParams(Object.entries(f).filter(([k, v]) => v && v !== SEM_FILTRO[k as keyof Filtros]).map(([k, v]) => [k, String(v)]));

export type Resultado = { ok: boolean; erro?: string };

/** "5 min", "3 h", "2 d": há quanto tempo. */
export function ha(iso: string, agora = Date.now()) {
  const min = Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / 1440)} d`;
}

const FUSO = 'America/Sao_Paulo';
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
const diasAtras = (iso: string) => Math.round((Date.parse(diaDe()) - Date.parse(diaDe(new Date(iso)))) / 86_400_000);

/** Na lista, como no celular: hora de hoje, "ontem", dia da semana ou data. */
export function quando(iso: string) {
  const d = diasAtras(iso);
  if (d <= 0) return hora(iso);
  if (d === 1) return 'ontem';
  return d < 7 ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'short' }).replace('.', '') : formatarData(iso);
}
/** Grupos da lista, da mais recente para a mais antiga. */
export function periodo(iso: string) {
  const d = diasAtras(iso);
  return d <= 0 ? 'Hoje' : d === 1 ? 'Ontem' : d < 7 ? 'Últimos 7 dias' : 'Mais antigas';
}
/** Separador de dias da conversa. */
export function rotuloDia(iso: string) {
  const d = diasAtras(iso);
  if (d <= 0) return 'Hoje';
  if (d === 1) return 'Ontem';
  return d < 7 ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long' }) : formatarData(iso);
}
export const relogio = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const tamanho = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

/** Sem conexão vira resposta de erro comum: a tela mostra o aviso e o texto não se perde. */
export const semQueda = <T extends Resultado>(p: Promise<T>): Promise<T> => p.catch(() => ({ ok: false, erro: 'Sem conexão. Confira a internet e tente de novo.' }) as T);
