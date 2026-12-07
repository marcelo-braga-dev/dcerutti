/** Promoções e reajustes em lote (App\Services\Promocoes). */
export type StatusPromocao = 'agendada' | 'ativa' | 'encerrada' | 'cancelada';
export type ResumoPromocao = {
  id: number; tipo: 'promocao' | 'reajuste'; nome: string; percentual: number; final90: boolean; status: StatusPromocao;
  inicio: string; fim: string | null; encerrada: string | null; filtros: string | null; pecas: number; criadoPor: string | null; contagem: Record<string, number>;
};

export const ROTULO_STATUS: Record<StatusPromocao, string> = { agendada: 'Agendada', ativa: 'No ar', encerrada: 'Encerrada', cancelada: 'Cancelada' };
export const COR_STATUS = { agendada: 'caramelo', ativa: 'oliva', encerrada: 'cinza', cancelada: 'cinza' } as const;

/** "-20%" na promoção; "+8%" ou "-5%" no reajuste. */
export const percentualTexto = (p: Pick<ResumoPromocao, 'tipo' | 'percentual'>) => {
  const n = String(Math.abs(p.percentual)).replace('.', ',');
  return p.tipo === 'promocao' ? `-${n}%` : `${p.percentual > 0 ? '+' : '-'}${n}%`;
};

/** O período em palavras. */
export const periodoTexto = (p: ResumoPromocao) => {
  if (p.tipo === 'reajuste') return `Aplicado em ${p.inicio}`;
  if (p.status === 'cancelada') return `Cancelada em ${p.encerrada ?? ''}`;
  if (p.status === 'encerrada') return `De ${p.inicio} a ${p.encerrada ?? p.fim ?? ''}`;
  return `${p.status === 'agendada' ? 'Começa' : 'Desde'} ${p.inicio}${p.fim ? ` · termina ${p.fim}` : ' · sem data de fim'}`;
};
