import { Head } from '@inertiajs/react';

/**
 * 404 (porta de (loja)/not-found.tsx e painel/not-found.tsx). Sem layout nem props compartilhadas: a página também
 * aparece para endereços que nenhuma rota atende, quando os middlewares do Inertia não rodaram.
 */
export default function NaoEncontrado({ painel }: { painel: boolean }) {
  const botao = { display: 'inline-flex', alignItems: 'center', height: 48, padding: '0 24px', borderRadius: 999, fontWeight: 600, textDecoration: 'none', fontFamily: 'inherit' } as const;
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#f6f2ec', color: '#3a2e27', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center' }}>
      <Head title={painel ? 'Não encontrado' : 'Página não encontrada'} />
      <div>
        {!painel && <div style={{ fontSize: 88, fontWeight: 700, color: 'rgba(109,64,42,.4)' }}>404</div>}
        <h1 style={{ fontSize: 34, margin: '8px 0 0', color: '#2e2520' }}>{painel ? 'Não encontrado' : 'Página não encontrada'}</h1>
        <p style={{ color: '#76685d', marginTop: 12, maxWidth: 440 }}>{painel ? 'Este registro não existe, foi removido ou pertence a outro vendedor.' : 'A peça pode ter saído do catálogo. Que tal ver as novidades?'}</p>
        <div style={{ marginTop: 32, display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {painel
            ? <a href="/painel" style={{ ...botao, background: '#2e2520', color: '#f6f2ec' }}>Voltar ao painel</a>
            : <><a href="/catalogo?ordem=novidades" style={{ ...botao, background: '#2e2520', color: '#f6f2ec' }}>Ver novidades</a><a href="/catalogo" style={{ ...botao, border: '1px solid #cfc2b2', color: '#2e2520' }}>Voltar ao catálogo</a></>}
        </div>
      </div>
    </main>
  );
}
