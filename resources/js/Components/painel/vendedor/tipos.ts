/** Pessoa da equipe no perfil (VendedorController::show). */
export type PessoaDaEquipe = {
  id: string; nome: string; email: string; telefone: string | null; papel: 'vendedor' | 'gerente' | 'gestor'; ativo: boolean; clientes: number; pendentes: number;
  online: boolean; ultimoAcessoEm: string | null; ultimoLoginEm: string | null; numero: { apelido: string; telefone: string } | null; metas: { id: string; mes: string; valor: number }[];
};
