import '@fontsource/archivo/600.css';
import '@fontsource/archivo/700.css';
import '@fontsource/hanken-grotesk/400.css';
import '@fontsource/hanken-grotesk/600.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '../css/progresso.css';
import '../css/loja.css';
import { createInertiaApp } from '@inertiajs/react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

/** Páginas da loja: entre elas, a troca usa View Transitions (docs/30). */
const ehLoja = (caminho: string) => /^\/($|\?|catalogo|produto\/|sacola|minha-conta)/.test(caminho);

createInertiaApp({
  defaults: {
    visitOptions: (href, opcoes) => {
      const destino = new URL(href, location.href);
      const navegacao = (opcoes.method ?? 'get') === 'get' && !opcoes.only?.length && opcoes.preserveState !== true;
      return navegacao && destino.origin === location.origin && ehLoja(location.pathname) && ehLoja(destino.pathname) ? { viewTransition: true } : {};
    },
  },
  title: titulo => (titulo ? `${titulo} · D’Cerutti` : 'D’Cerutti'),
  // Cada página num pedaço separado, carregado quando é aberta.
  resolve: nome => {
    const paginas = import.meta.glob('./Pages/**/*.tsx');
    const pagina = paginas[`./Pages/${nome}.tsx`];
    if (!pagina) throw new Error(`Página não encontrada: ${nome}`);
    return pagina() as never;
  },
  setup({ el, App, props }) {
    // A primeira página desenha de uma vez, antes do "load" (quem abre o link vê a página pronta, sem piscar).
    const raiz = createRoot(el!);
    flushSync(() => raiz.render(<App {...props} />));
  },
  // Sem o CSS embutido (ele traz seletores "custom", que a checagem de dados internos da loja acusa): progresso.css.
  progress: { color: '#6d402a', includeCSS: false, showSpinner: true, delay: 150 },
});
