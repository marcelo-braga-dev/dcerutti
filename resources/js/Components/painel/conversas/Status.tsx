import { useEffect, useState } from 'react';
import { Box, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { CheckCircle, HourglassTop, QuestionAnswer } from '@mui/icons-material';
import { ha, type Linha, type Status } from './tipos';

/** Nome, cor e ícone de cada status, iguais na lista, na conversa e no resumo. O texto sempre acompanha a cor. */
export const STATUS: Record<Status, { rotulo: string; plural: string; dica: string; cor: string; fundo: string; Icone: typeof CheckCircle }> = {
  esperando: { rotulo: 'Esperando', plural: 'Esperando', dica: 'A pessoa espera uma resposta da loja', cor: '#8a5a00', fundo: '#fdeccb', Icone: HourglassTop },
  atendendo: { rotulo: 'Atendendo', plural: 'Atendendo', dica: 'Já respondida, com o assunto ainda aberto', cor: '#1f5a8c', fundo: '#e0ecf7', Icone: QuestionAnswer },
  resolvida: { rotulo: 'Resolvida', plural: 'Resolvidas', dica: 'Assunto encerrado. Volta sozinha se a pessoa escrever', cor: '#11613a', fundo: '#dcf1e3', Icone: CheckCircle },
};
const DEMORA = { cor: '#9c2f1b', fundo: '#fbe3dd' };

/** Na lista: o status e, para quem espera, há quanto tempo. Depois de 30 minutos, em vermelho. */
export function EtiquetaStatusConversa({ c }: { c: Linha }) {
  const { rotulo, Icone, ...s } = STATUS[c.status];
  const demora = !!c.esperandoDesde && Date.now() - new Date(c.esperandoDesde).getTime() > 30 * 60_000;
  const { cor, fundo } = demora ? DEMORA : s;
  const tempo = c.esperandoDesde ? ha(c.esperandoDesde) : null;
  return <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 22, px: 0.9, borderRadius: 9, bgcolor: fundo, color: cor, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}><Icone sx={{ fontSize: 13 }} />{tempo && tempo !== 'agora' ? `${rotulo} há ${tempo}` : rotulo}</Box>;
}

/** Os três botões da conversa aberta. O escolhido muda na hora; se o servidor recusar, volta. */
export function BotoesStatus({ status, mudar }: { status: Status; mudar: (s: Status) => Promise<boolean> }) {
  const [marcado, setMarcado] = useState(status);
  useEffect(() => setMarcado(status), [status]);
  const escolher = async (s: Status | null) => {
    if (!s || s === marcado) return;
    setMarcado(s);
    if (!await mudar(s)) setMarcado(status);
  };
  return (
    <ToggleButtonGroup exclusive value={marcado} onChange={(_, s: Status | null) => void escolher(s)} aria-label="Status da conversa"
      sx={{ p: 0.4, gap: 0.4, borderRadius: 99, bgcolor: 'background.default', border: 1, borderColor: 'divider', '& .MuiToggleButton-root': { border: 0, m: 0, borderRadius: '99px !important', height: 34, px: { xs: 1.25, sm: 1.6 }, gap: 0.6, textTransform: 'none', fontSize: 13, fontWeight: 600, color: 'text.secondary', whiteSpace: 'nowrap' } }}>
      {(Object.keys(STATUS) as Status[]).map(s => {
        const { rotulo, dica, cor, fundo, Icone } = STATUS[s];
        return (
          <Tooltip key={s} title={dica} describeChild arrow>
            <ToggleButton value={s} sx={{ '&.Mui-selected, &.Mui-selected:hover': { bgcolor: fundo, color: cor, fontWeight: 700, boxShadow: '0 1px 2px rgba(58,46,39,.16)' } }}><Icone sx={{ fontSize: 16 }} />{rotulo}</ToggleButton>
          </Tooltip>
        );
      })}
    </ToggleButtonGroup>
  );
}
