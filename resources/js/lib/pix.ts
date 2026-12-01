/**
 * Pix copia e cola (BR Code estático, Manual de Padrões para Iniciação do Pix do Banco Central) com o valor da venda,
 * para o QR do caixa (docs/32). Campos EMV "ID + tamanho + valor"; fecha com o CRC16-CCITT (0x1021, início 0xFFFF).
 */

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

/** Sem acento e só o que o padrão aceita (nome e cidade do recebedor). */
const limpo = (t: string, max: number) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .\-@]/g, '').trim().slice(0, max).toUpperCase();

export function crc16(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Celular sem o +55 vira +55DDDNÚMERO; CPF/CNPJ com pontuação ficam só com os números. E-mail e aleatória como vieram. */
export function normalizarChave(chave: string): string {
  const c = chave.trim();
  if (c.includes('@') || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(c)) return c;
  const d = c.replace(/\D/g, '');
  if (c.startsWith('+')) return `+${d}`;
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$|^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(c)) return d;
  if (d.length === 11 && /^\(?\d{2}\)?\s?9/.test(c)) return `+55${d}`;
  return d.length >= 11 ? d : c;
}

/**
 * Payload do Pix com o valor. `txid` identifica a venda no extrato (até 25 letras e números; "***" = sem identificação).
 */
export function payloadPix({ chave, nome, cidade, valor, txid = '***' }: { chave: string; nome: string; cidade: string; valor: number; txid?: string }): string {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(chave));
  const id = txid === '***' ? txid : txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  const corpo = [
    campo('00', '01'),
    campo('26', conta),
    campo('52', '0000'),
    campo('53', '986'),
    ...(valor > 0 ? [campo('54', valor.toFixed(2))] : []),
    campo('58', 'BR'),
    campo('59', limpo(nome, 25) || 'LOJA'),
    campo('60', limpo(cidade, 15) || 'BRASIL'),
    campo('62', campo('05', id)),
  ].join('');
  const semCrc = `${corpo}6304`;
  return semCrc + crc16(semCrc);
}
