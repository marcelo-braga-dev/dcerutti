import type { Papel } from '@/types/inertia';

/** Nome de cada papel na tela (App\Enums\Papel::rotulo). */
export const ROTULO_PAPEL: Record<Papel, string> = { cliente: 'Cliente', vendedor: 'Vendedor', gerente: 'Gerente', gestor: 'Gestor' };

export const rotuloPapel = (papel: string | null | undefined): string => ROTULO_PAPEL[papel as Papel] ?? 'Vendedor';

/** Tem carteira de clientes, meta, número de WhatsApp e rodízio (App\Enums\Papel::comCarteira): vendedor e gerente. */
export const temCarteira = (papel: string | null | undefined): boolean => papel === 'vendedor' || papel === 'gerente';
