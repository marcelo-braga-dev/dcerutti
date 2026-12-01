/**
 * Bipes do caixa (docs/32): confirmação ao pôr uma peça e erro quando o código não existe ou acabou o estoque.
 * WebAudio, sem arquivo de som. Mudo fica guardado no navegador.
 */

const CHAVE = 'dcerutti-caixa:mudo';
let contexto: AudioContext | null = null;

export function estaMudo(): boolean {
  try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; }
}

export function definirMudo(mudo: boolean) {
  try { localStorage.setItem(CHAVE, mudo ? '1' : '0'); } catch { /* sem armazenamento */ }
}

function tocar(notas: [freq: number, ms: number][], volume = 0.08) {
  if (estaMudo() || typeof window === 'undefined') return;
  try {
    contexto ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    let t = contexto.currentTime;
    for (const [freq, ms] of notas) {
      const osc = contexto.createOscillator();
      const ganho = contexto.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      ganho.gain.setValueAtTime(volume, t);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      osc.connect(ganho).connect(contexto.destination);
      osc.start(t);
      osc.stop(t + ms / 1000);
      t += ms / 1000;
    }
  } catch { /* navegador sem áudio */ }
}

export const bip = {
  ok: () => tocar([[1320, 70]]),
  erro: () => tocar([[220, 140], [180, 160]], 0.1),
  venda: () => tocar([[880, 90], [1175, 90], [1568, 160]]),
};
