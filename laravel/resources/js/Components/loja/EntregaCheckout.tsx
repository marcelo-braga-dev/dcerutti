import { useEffect, useRef, useState } from 'react';
import { Box, Button, CircularProgress, InputAdornment, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { HomeOutlined, PlaceOutlined, StorefrontOutlined } from '@mui/icons-material';
import { formatarCep } from '@/lib/telefone';

export type Endereco = { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string };
export type EscolhaEntrega = { forma: 'retirada' | 'entrega'; salvo: boolean; endereco: Endereco };
export type EnderecoSalvo = { endereco: string | null; cidade: string | null; cep: string | null } | null;

const VAZIO: Endereco = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '' };

/** O que falta para enviar (null = pronto). */
export function faltaNaEntrega(e: EscolhaEntrega): string | null {
  if (e.forma === 'retirada' || e.salvo) return null;
  const d = e.endereco;
  if (d.cep.replace(/\D/g, '').length !== 8) return 'Digite o CEP de entrega (8 números).';
  if (!d.rua.trim()) return 'Informe a rua do endereço de entrega.';
  if (!d.numero.trim()) return 'Informe o número (ou "s/n").';
  if (!d.bairro.trim()) return 'Informe o bairro.';
  if (!d.cidade.trim()) return 'Informe a cidade.';
  return null;
}

/**
 * Entrega no checkout (docs/31): retirar na loja ou receber em casa. Em casa: CEP primeiro, e rua, bairro e cidade se
 * preenchem pelo ViaCEP; a cliente completa número e complemento. Endereço da última compra vem pronto para usar.
 * No condicional a entrega é obrigatória (as peças vão até ela).
 */
export function EntregaCheckout({ condicional, valor, mudar, salvo, cidadeCondicional }: {
  condicional: boolean; valor: EscolhaEntrega; mudar: (e: EscolhaEntrega) => void; salvo: EnderecoSalvo; cidadeCondicional: string;
}) {
  const [buscando, setBuscando] = useState(false);
  const [avisoCep, setAvisoCep] = useState<string | null>(null);
  const numero = useRef<HTMLInputElement>(null);
  // O ViaCEP responde depois: usa sempre o valor mais recente (não apaga o número que ela já digitou).
  const atual = useRef(valor);
  atual.current = valor;
  const temSalvo = !!(salvo?.endereco && salvo.cidade && salvo.cep);
  const forma = condicional ? 'entrega' : valor.forma;
  const d = valor.endereco;
  const set = (m: Partial<Endereco>) => mudar({ ...valor, endereco: { ...d, ...m } });

  // Condicional sempre entrega; com endereço salvo, começa usando ele.
  useEffect(() => { if (condicional && valor.forma !== 'entrega') mudar({ ...valor, forma: 'entrega' }); }, [condicional]); // eslint-disable-line react-hooks/exhaustive-deps

  const buscarCep = async (cep: string) => {
    const n = cep.replace(/\D/g, '');
    if (n.length !== 8) return;
    setBuscando(true); setAvisoCep(null);
    try {
      const r = await fetch(`https://viacep.com.br/ws/${n}/json/`).then(x => x.json());
      if (r?.erro) setAvisoCep('CEP não encontrado. Confira ou preencha o endereço à mão.');
      else {
        const v = atual.current; const e = v.endereco;
        if (e.cep.replace(/\D/g, '') !== n) return; // ela já trocou o CEP
        mudar({ ...v, endereco: { ...e, rua: e.rua || r.logradouro || '', bairro: e.bairro || r.bairro || '', cidade: e.cidade || (r.localidade ? `${r.localidade}/${r.uf}` : '') } });
        setTimeout(() => numero.current?.focus(), 50);
      }
    } catch { setAvisoCep('Não deu para buscar o CEP agora. Preencha o endereço à mão.'); }
    setBuscando(false);
  };

  return (
    <Stack spacing={1.5} sx={{ p: 2, borderRadius: 3, bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda-forte' }}>
      <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{condicional ? 'Onde entregar as peças' : 'Entrega'}</Typography>
      {!condicional && (
        <ToggleButtonGroup exclusive fullWidth value={forma} onChange={(_, v) => v && mudar({ ...valor, forma: v })} aria-label="Forma de entrega" sx={{ '& .MuiToggleButton-root': { py: 1.25, gap: 1, textTransform: 'none', fontWeight: 600 } }}>
          <ToggleButton value="retirada"><StorefrontOutlined fontSize="small" />Retirar na loja</ToggleButton>
          <ToggleButton value="entrega"><HomeOutlined fontSize="small" />Receber em casa</ToggleButton>
        </ToggleButtonGroup>
      )}
      {forma === 'retirada' && <Typography variant="body2" color="text.secondary">Sem frete. Quem te atende avisa quando estiver separado.</Typography>}
      {forma === 'entrega' && temSalvo && valor.salvo && (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', p: 1.5, borderRadius: 2, bgcolor: 'marca.bege' }}>
          <PlaceOutlined sx={{ color: 'secondary.main', mt: 0.25 }} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{salvo!.endereco}</Typography>
            <Typography variant="caption" color="text.secondary">{salvo!.cidade} · CEP {salvo!.cep}</Typography>
          </Box>
          <Button size="small" onClick={() => mudar({ ...valor, salvo: false, endereco: { ...VAZIO } })}>Trocar</Button>
        </Stack>
      )}
      {forma === 'entrega' && !(temSalvo && valor.salvo) && (
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
          <TextField label="CEP" name="cep" value={d.cep} autoComplete="postal-code" placeholder="00000-000" sx={{ gridColumn: '1 / -1' }}
            onChange={e => { const v = formatarCep(e.target.value); mudar({ ...valor, endereco: { ...d, cep: v, ...(v !== d.cep ? { rua: '', bairro: '', cidade: '' } : {}) } }); if (v.replace(/\D/g, '').length === 8) buscarCep(v); }}
            helperText={avisoCep ?? (condicional ? `Condicional disponível em ${cidadeCondicional}.` : <>Não sabe? <a href="https://buscacepinter.correios.com.br" target="_blank" rel="noopener">Buscar nos Correios</a></>)} error={!!avisoCep}
            slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { endAdornment: buscando ? <InputAdornment position="end"><CircularProgress size={18} /></InputAdornment> : undefined } }} />
          <TextField label="Rua" name="rua" value={d.rua} onChange={e => set({ rua: e.target.value })} autoComplete="address-line1" sx={{ gridColumn: '1 / -1' }} />
          <TextField label="Número" name="numero" inputRef={numero} value={d.numero} onChange={e => set({ numero: e.target.value })} placeholder="123 ou s/n" />
          <TextField label="Complemento (opcional)" name="complemento" value={d.complemento} onChange={e => set({ complemento: e.target.value })} placeholder="Apto, bloco…" autoComplete="address-line2" />
          <TextField label="Bairro" name="bairro" value={d.bairro} onChange={e => set({ bairro: e.target.value })} />
          <TextField label="Cidade" name="cidade" value={d.cidade} onChange={e => set({ cidade: e.target.value })} autoComplete="address-level2" />
          {temSalvo && <Button size="small" onClick={() => mudar({ ...valor, salvo: true })} sx={{ gridColumn: '1 / -1', justifySelf: 'start' }}>Usar o endereço salvo</Button>}
        </Box>
      )}
      {forma === 'entrega' && <Typography variant="caption" color="text.secondary">O endereço fica salvo na sua conta para a próxima compra.</Typography>}
    </Stack>
  );
}
