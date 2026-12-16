import type { CorNumero } from '@/lib/cor-numero';
import type { StatusNumero } from '@/lib/numeros';

/** O que o servidor manda para o quadro de números (App\Http\Controllers\Painel\NumeroController::index). */
export type Situacao = 'desconectado' | 'conectado' | 'reconectando' | 'restrito';
export type Vinculo = { id: number; usuarioId: string; nome: string; papel: string; supervisor: boolean; conexao: 'aguardando' | 'conectado'; principal: boolean; conversas: number; esperando: number; ultimoUso: string | null };
export type ResumoWhatsApp = {
  situacao: Situacao; modo: 'completo' | 'leitura'; conectadaEm: string; restritoAte: string | null; conversas: number; esperando: number; semResponsavel: number; esperaMaisAntiga: string | null; ultimaMensagemEm: string | null;
};
/** `whatsapp`: null = o número nunca foi conectado ao painel. */
export type Numero = { id: number; telefone: string; apelido: string; cor: CorNumero; observacao: string | null; status: StatusNumero; padrao: boolean; clientes: number; vinculos: Vinculo[]; whatsapp: ResumoWhatsApp | null };
export type Pessoa = { id: string; nome: string; papel: string; clientes: number; semNumero: boolean };
export type Pendencia = { id: number; nome: string; numero: string; telefone: string; desde: string };

/** Tudo o que dá para fazer com um número ou com uma pessoa dele, a partir do cartão. */
export type Acoes = {
  ligar: (n: Numero, usuarioId: string) => void; supervisor: (v: Vinculo, sim: boolean) => void; principal: (n: Numero, v: Vinculo) => void; aparelho: (v: Vinculo) => void;
  mover: (origem: Numero, destino: Numero, v: Vinculo) => void; remover: (n: Numero, v: Vinculo) => void; conectar: (n: Numero) => void; padrao: (n: Numero) => void; status: (n: Numero, s: StatusNumero) => void;
};
