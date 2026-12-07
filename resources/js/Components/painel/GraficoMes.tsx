import { useId, useMemo, useState, type MouseEvent } from 'react';
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography, useTheme } from '@mui/material';
import { brl } from '@/lib/dinheiro';

/** O lucro só vem em Resultados (gestor); nas outras telas o servidor nem manda. */
export type PontoDia = { dia: number; valor: number; lucro?: number };

/** Valor curto para o eixo: "R$ 12 mil". */
const curto = (n: number) => (n >= 1000 ? `R$ ${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: n >= 10000 ? 0 : 1 })} mil` : brl(n).replace(',00', ''));

const acumular = (l: PontoDia[], campo: 'valor' | 'lucro') => l.reduce<number[]>((a, p) => [...a, (a.at(-1) ?? 0) + (p[campo] ?? 0)], []);

/**
 * Gráfico do mês (docs/31, P5), em SVG próprio (sem biblioteca): linha do acumulado do mês contra o mês anterior,
 * barras do que entrou em cada dia e, se houver, a linha da meta. Passe o mouse (ou toque) para ver o dia.
 */
export function GraficoMes({ atual, anterior, meta, titulo = 'Vendido no mês', comLucro = false }: { atual: PontoDia[]; anterior: PontoDia[]; meta?: number; titulo?: string; comLucro?: boolean }) {
  const tema = useTheme();
  const id = useId();
  const [campo, setCampo] = useState<'valor' | 'lucro'>('valor');
  const [foco, setFoco] = useState<number | null>(null);
  const L = 720, A = 240, M = { e: 56, d: 12, t: 16, b: 26 };
  const dados = useMemo(() => {
    const dias = Math.max(anterior.length, atual.length, 28);
    const acAtual = acumular(atual, campo);
    const acAnterior = acumular(anterior, campo);
    const metaAqui = campo === 'valor' ? meta ?? 0 : 0;
    const max = Math.max(1, ...acAtual, ...acAnterior, metaAqui) * 1.08;
    const maxDia = Math.max(1, ...atual.map(p => p[campo] ?? 0));
    const x = (d: number) => M.e + ((d - 1) / (dias - 1)) * (L - M.e - M.d);
    const y = (v: number) => A - M.b - (v / max) * (A - M.t - M.b);
    const linha = (ac: number[]) => ac.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return { dias, acAtual, acAnterior, max, maxDia, x, y, metaAqui, linhaAtual: linha(acAtual), linhaAnterior: linha(acAnterior) };
  }, [atual, anterior, meta, campo]); // eslint-disable-line react-hooks/exhaustive-deps
  const { dias, acAtual, acAnterior, max, maxDia, x, y, metaAqui, linhaAtual, linhaAnterior } = dados;
  const totalAtual = acAtual.at(-1) ?? 0;
  const mesmoDiaAnterior = acAnterior[Math.min(acAtual.length, acAnterior.length) - 1] ?? 0;
  const variacao = mesmoDiaAnterior ? (totalAtual - mesmoDiaAnterior) / mesmoDiaAnterior : null;
  const cor = tema.palette.secondary.main;
  const corForte = tema.palette.primary.main;
  const marcas = [0, 0.25, 0.5, 0.75, 1].map(f => f * max / 1.08);
  const mover = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * L;
    const d = Math.round(((px - M.e) / (L - M.e - M.d)) * (dias - 1)) + 1;
    setFoco(d >= 1 && d <= atual.length ? d : null);
  };
  const p = foco ? atual[foco - 1] : null;

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 1 }}>
        <Box>
          <Typography variant="overline" color="text.secondary">{titulo}</Typography>
          <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography sx={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(totalAtual)}</Typography>
            {variacao !== null && (
              <Typography variant="body2" sx={{ fontWeight: 700, color: variacao >= 0 ? 'success.main' : 'error.main' }}>
                {variacao >= 0 ? '▲' : '▼'} {Math.abs(Math.round(variacao * 100))}% <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>contra o mesmo dia do mês passado</Box>
              </Typography>
            )}
          </Stack>
        </Box>
        {comLucro && (
          <ToggleButtonGroup exclusive size="small" value={campo} onChange={(_, v) => v && setCampo(v)} aria-label="O que mostrar no gráfico">
            <ToggleButton value="valor">Faturamento</ToggleButton>
            <ToggleButton value="lucro">Lucro</ToggleButton>
          </ToggleButtonGroup>
        )}
      </Stack>
      <Box sx={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${L} ${A}`} width="100%" role="img" aria-label={`${titulo}: ${brl(totalAtual)} até o dia ${atual.length}${variacao !== null ? `, ${Math.round(variacao * 100)}% em relação ao mesmo dia do mês passado` : ''}.`}
          onMouseMove={mover} onMouseLeave={() => setFoco(null)} style={{ display: 'block', overflow: 'visible', touchAction: 'pan-y' }}>
          <defs>
            <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={cor} stopOpacity="0.28" /><stop offset="100%" stopColor={cor} stopOpacity="0" /></linearGradient>
          </defs>
          {marcas.map(v => (
            <g key={v}>
              <line x1={M.e} x2={L - M.d} y1={y(v)} y2={y(v)} stroke={tema.palette.divider} strokeDasharray={v ? '3 4' : undefined} />
              <text x={M.e - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={tema.palette.text.secondary}>{curto(v)}</text>
            </g>
          ))}
          {[1, 5, 10, 15, 20, 25, dias].filter((d, i, l) => l.indexOf(d) === i && d <= dias).map(d => (
            <text key={d} x={x(d)} y={A - 8} textAnchor="middle" fontSize="11" fill={tema.palette.text.secondary}>{d}</text>
          ))}
          {/* Barras: quanto entrou em cada dia (escala própria, ao fundo). */}
          {atual.map(p => {
            const h = ((p[campo] ?? 0) / maxDia) * (A - M.t - M.b) * 0.35;
            return <rect key={p.dia} x={x(p.dia) - 4} y={A - M.b - h} width={8} height={Math.max(0, h)} rx={2} fill={cor} opacity={foco === p.dia ? 0.55 : 0.18} />;
          })}
          {metaAqui > 0 && (
            <g>
              <line x1={M.e} x2={L - M.d} y1={y(metaAqui)} y2={y(metaAqui)} stroke={tema.palette.success.main} strokeWidth="1.5" strokeDasharray="6 4" />
              <text x={L - M.d} y={y(metaAqui) - 6} textAnchor="end" fontSize="11" fontWeight="700" fill={tema.palette.success.main}>Meta {curto(metaAqui)}</text>
            </g>
          )}
          {acAnterior.length > 1 && <path d={linhaAnterior} fill="none" stroke={tema.palette.text.disabled} strokeWidth="2" strokeDasharray="4 4" />}
          {acAtual.length > 1 && <path d={`${linhaAtual} L${x(acAtual.length).toFixed(1)},${y(0)} L${x(1)},${y(0)} Z`} fill={`url(#${id}-area)`} />}
          {acAtual.length > 0 && <path d={linhaAtual} fill="none" stroke={corForte} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {acAtual.length > 0 && <circle cx={x(acAtual.length)} cy={y(totalAtual)} r="4.5" fill={corForte} stroke="#fff" strokeWidth="2" />}
          {foco && (
            <g>
              <line x1={x(foco)} x2={x(foco)} y1={M.t} y2={A - M.b} stroke={tema.palette.text.secondary} strokeWidth="1" />
              <circle cx={x(foco)} cy={y(acAtual[foco - 1])} r="4" fill={corForte} />
            </g>
          )}
        </svg>
        {p && foco && (
          <Box sx={{ position: 'absolute', top: 4, left: `${Math.min(70, (x(foco) / L) * 100)}%`, transform: 'translateX(8px)', pointerEvents: 'none', bgcolor: 'primary.main', color: 'primary.contrastText', borderRadius: 1.5, px: 1.25, py: 0.75, fontSize: 12, boxShadow: 3, whiteSpace: 'nowrap' }}>
            <strong>Dia {foco}</strong> · {brl(p[campo])} no dia<br />Acumulado {brl(acAtual[foco - 1])}{acAnterior[foco - 1] !== undefined ? ` · mês passado ${brl(acAnterior[foco - 1])}` : ''}
          </Box>
        )}
      </Box>
      <Stack direction="row" sx={{ gap: 2.5, mt: 0.5, fontSize: 12, color: 'text.secondary', flexWrap: 'wrap' }}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 16, height: 3, borderRadius: 2, bgcolor: corForte }} />Este mês (acumulado)</Box>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 16, borderTop: '2px dashed', borderColor: 'text.disabled' }} />Mês passado</Box>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: cor, opacity: 0.35 }} />Cada dia</Box>
        {metaAqui > 0 && <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Box component="span" sx={{ width: 16, borderTop: '2px dashed', borderColor: 'success.main' }} />Meta</Box>}
      </Stack>
    </Box>
  );
}
