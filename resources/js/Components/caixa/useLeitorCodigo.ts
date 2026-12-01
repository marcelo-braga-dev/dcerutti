import { useEffect, useRef } from 'react';

const ehCampo = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * Leitor de código de barras em qualquer lugar da tela (docs/32). O leitor "digita" muito rápido e termina com Enter:
 * fora de um campo de texto, junta os caracteres que chegam a menos de `intervalo` ms e entrega o código no Enter.
 * Digitação lenta fora de um campo (uma letra ou número) leva para a busca (`aoDigitar`), para ninguém precisar clicar.
 */
export function useLeitorCodigo({ ativo, aoLer, aoDigitar, intervalo = 45 }: { ativo: boolean; aoLer: (codigo: string) => void; aoDigitar?: (tecla: string) => void; intervalo?: number }) {
  const buffer = useRef('');
  const ultimo = useRef(0);
  const ler = useRef(aoLer);
  const digitar = useRef(aoDigitar);
  ler.current = aoLer;
  digitar.current = aoDigitar;

  useEffect(() => {
    if (!ativo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || ehCampo(e.target) || document.querySelector('[role="dialog"]')) return;
      const agora = performance.now();
      const rapido = agora - ultimo.current < intervalo;
      if (e.key === 'Enter') {
        if (buffer.current.length >= 3 && rapido) {
          e.preventDefault();
          ler.current(buffer.current);
        }
        buffer.current = '';
        return;
      }
      if (e.key.length !== 1) return;
      buffer.current = rapido ? buffer.current + e.key : e.key;
      ultimo.current = agora;
      e.preventDefault();
      // Só a primeira tecla de uma sequência lenta vai para a busca; o leitor continua juntando no buffer.
      const leitura = buffer.current;
      setTimeout(() => {
        if (buffer.current === leitura && performance.now() - ultimo.current >= intervalo) {
          buffer.current = '';
          digitar.current?.(leitura);
        }
      }, intervalo + 10);
    };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [ativo, intervalo]);
}
