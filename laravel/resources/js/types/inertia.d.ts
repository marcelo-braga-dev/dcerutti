import type { Token } from '@/tema/cores';

export type Papel = 'cliente' | 'vendedor' | 'gestor';
export type UsuarioLogado = { id: string; nome: string; email: string; papel: Papel; foto?: string | null };
export type Imagem = { url: string; largura: number; altura: number };
/** Dados legais da empresa (Decreto 7.962/2013), no rodapé da loja e das páginas públicas. */
export type DadosEmpresa = { razaoSocial: string; cnpj: string; endereco: string; email: string; horario: string };
export type IdentidadePublica = { nome: string; slogan: string | null; cores: Partial<Record<Token, string>>; logo: Imagem; logoClara: Imagem; empresa: DadosEmpresa };

/** Props que toda página recebe (app/Http/Middleware/HandleInertiaRequests.php). */
export type PropsCompartilhadas = {
  usuario: UsuarioLogado | null;
  /** Equipe (id, nome e foto) nas telas do painel: avatar ao lado do nome. */
  equipe?: { id: string; nome: string; foto: string | null }[] | null;
  identidade: IdentidadePublica;
  flash: { sucesso: string | null; erro: string | null; avisarCliente?: boolean };
  /** Só para a equipe, nas telas do painel: contadores e áreas ligadas do menu (D-35). */
  /** Só nas telas da loja (app/Http/Middleware/AcessoLoja.php). */
  loja?: {
    atalhos: { rotulo: string; href: string }[];
    /** Menu grande do cabeçalho: categorias por gênero com quantidade e foto (App\Queries\Loja::menu). */
    menu: Record<'feminino' | 'masculino', { rotulo: string; href: string; n: number; foto: string | null }[]>;
    favoritos: number[]; cliente: boolean; rastrear: boolean; whatsapp: string; instagram: string;
    cidadeCondicional: string; parcelas: number; frete: { valor: number; gratisAcima: number } | null;
  };
  painel: { pendentes: number; notificacoes: number; atendimento: boolean; fila?: number; vitrines: boolean; pagamentos: boolean; avisos?: number } | null;
};

declare module '@inertiajs/core' {
  export interface InertiaConfig {
    sharedPageProps: PropsCompartilhadas;
  }
}
