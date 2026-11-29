import type { DadosEmpresa } from '@/types/inertia';

const escapar = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/**
 * Comprovante em impressora térmica de 80 mm (docs/31, C3): o mesmo texto do WhatsApp, sem os asteriscos de negrito,
 * com o cabeçalho da loja (nome, razão social e CNPJ). Usa um iframe escondido e a impressão do navegador.
 */
export function imprimirComprovante(texto: string, loja: string, empresa?: DadosEmpresa) {
  const cabecalho = [empresa?.razaoSocial, empresa?.cnpj && `CNPJ ${empresa.cnpj}`, empresa?.endereco].filter(Boolean).map(l => `<div>${escapar(String(l))}</div>`).join('');
  const corpo = escapar(texto.replace(/\*([^*\n]+)\*/g, '$1').replace(/_([^_\n]+)_/g, '$1'));
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante</title><style>
    @page { size: 80mm auto; margin: 3mm; }
    body { width: 74mm; margin: 0; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; color: #000; }
    h1 { font-size: 15px; text-align: center; margin: 0 0 2px; }
    .cab { text-align: center; font-size: 10px; margin-bottom: 6px; }
    pre { white-space: pre-wrap; word-break: break-word; font: inherit; margin: 0; border-top: 1px dashed #000; padding-top: 6px; }
    .fim { text-align: center; font-size: 10px; margin-top: 8px; border-top: 1px dashed #000; padding-top: 4px; }
  </style></head><body><h1>${escapar(loja)}</h1><div class="cab">${cabecalho}</div><pre>${corpo}</pre><div class="fim">Obrigada pela compra!</div></body></html>`;
  const quadro = document.createElement('iframe');
  quadro.setAttribute('aria-hidden', 'true');
  Object.assign(quadro.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(quadro);
  const doc = quadro.contentWindow!.document;
  doc.open(); doc.write(html); doc.close();
  setTimeout(() => { quadro.contentWindow!.focus(); quadro.contentWindow!.print(); setTimeout(() => quadro.remove(), 1000); }, 150);
}
