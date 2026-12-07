import type { Papel } from '@/types/inertia';

/** Nome de cada papel na tela (App\Enums\Papel::rotulo). */
export const ROTULO_PAPEL: Record<Papel, string> = { cliente: 'Cliente', vendedor: 'Vendedor', gerente: 'Gerente', gestor: 'Gestor' };

export const rotuloPapel = (papel: string | null | undefined): string => ROTULO_PAPEL[papel as Papel] ?? 'Vendedor';
