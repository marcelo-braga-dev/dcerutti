import type { Token } from '@/tema/cores';

export type Papel = 'cliente' | 'vendedor' | 'gerente' | 'gestor';
/**
 * O que a pessoa pode fazer (App\Models\User::permissoes): verTudo = gestor (sem escopo de carteira, gestão);
 * carteira = atende clientes (vendedor e gerente); catalogo e cupons = gerente e gestor; custo = só o gestor.
 */
export type Permissoes = { verTudo: boolean; carteira: boolean; catalogo: boolean; cupons: boolean; custo: boolean; desconto: boolean };
export type UsuarioLogado = { id: string; nome: string; email: string; papel: Papel; foto?: string | null; permissoes: Permissoes };
export type Imagem = { url: string; largura: number; altura: number };
/** Dados legais da empresa (Decreto 7.962/2013), no rodapé da loja e das páginas públicas. */
export type DadosEmpresa = { razaoSocial: string; cnpj: string; endereco: string; email: string; horario: string };
export type IdentidadePublica = { nome: string; slogan: string | null; cores: Partial<Record<Token, string>>; logo: Imagem; logoClara: Imagem; empresa: DadosEmpresa };

export type LinkDoMenu = { rotulo: string; href: string };
export type GeneroDoMenu = { foto: string | null; grupos: { rotulo: string; itens: LinkDoMenu[] }[] };
export type MenuDaLoja = { feminino: GeneroDoMenu; masculino: GeneroDoMenu; unissex: boolean; marcas: LinkDoMenu[] };

/** Props que toda página recebe (app/Http/Middleware/HandleInertiaRequests.php). */
export type PropsCompartilhadas = {
  usuario: UsuarioLogado | null;
  /** A pessoa atende por um número conectado: os botões de WhatsApp do painel e do caixa enviam por aqui (docs/33). */
  enviaWhatsApp: boolean;
  /** Quem espera resposta no WhatsApp; null = a pessoa não atende por nenhum número conectado. */
  esperandoWhatsApp: number | null;
  /** Equipe (id, nome e foto) nas telas do painel: avatar ao lado do nome. */
  equipe?: { id: string; nome: string; foto: string | null }[] | null;
  identidade: IdentidadePublica;
  flash: { sucesso: string | null; erro: string | null; avisarCliente?: boolean };
  /** Só para a equipe, nas telas do painel: contadores e áreas ligadas do menu (D-35). */
  /** Só nas telas da loja (app/Http/Middleware/AcessoLoja.php). */
  loja?: {
    atalhos: { rotulo: string; href: string }[];
    /** Menu da loja: categorias em grupos por gênero, e marcas (App\Queries\Loja::menu). */
    menu: MenuDaLoja;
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
