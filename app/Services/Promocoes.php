<?php

namespace App\Services;

use App\Enums\AcaoEquipe;
use App\Enums\OrigemPreco;
use App\Enums\SituacaoItemPromocao;
use App\Enums\StatusPromocao;
use App\Enums\TipoPromocao;
use App\Exceptions\ErroNegocio;
use App\Models\Categoria;
use App\Models\Marca;
use App\Models\Produto;
use App\Models\Promocao;
use App\Models\PromocaoItem;
use App\Models\User;
use App\Support\Datas;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Promoções e reajustes em lote (docs/06), para o gerente e o gestor:
 * - promoção: o "por" fica X% abaixo do preço cheio de cada peça escolhida, do início ao fim; a agenda liga no início e,
 *   no fim, volta cada peça ao preço de antes (se ninguém mexeu no preço nesse meio tempo);
 * - reajuste: preço e preço cheio mudam X% na hora (aumento ou baixa), sem data de fim.
 * Uma peça fica em uma promoção por vez. Tudo entra no histórico de preço e no acompanhamento da equipe; preço abaixo do
 * custo avisa o gestor (AlertaDePreco), sem revelar o custo a quem criou.
 */
class Promocoes
{
    public const MAX_PECAS = 1000;

    public function __construct(private Catalogo $catalogo, private Equipe $equipe, private AlertaDePreco $alertaDePreco) {}

    /**
     * Peças do catálogo pelos filtros da tela (só as ativas).
     *
     * @param  array{marcaId?: mixed, categoriaId?: mixed, fornecedor?: mixed, genero?: mixed, q?: mixed}  $f
     * @return Builder<Produto>
     */
    public static function filtrar(array $f): Builder
    {
        $q = trim((string) ($f['q'] ?? ''));

        return Produto::query()->where('ativo', true)
            ->when(! empty($f['marcaId']), fn ($x) => $x->where('marcaId', (int) $f['marcaId']))
            ->when(! empty($f['categoriaId']), fn ($x) => $x->where('categoriaId', (int) $f['categoriaId']))
            ->when(! empty($f['fornecedor']), fn ($x) => $x->where('fornecedor', (string) $f['fornecedor']))
            ->when(! empty($f['genero']), fn ($x) => $x->where('genero', (string) $f['genero']))
            ->when($q !== '', fn ($x) => $x->where(fn ($y) => $y->where('nome', 'like', "%{$q}%")->orWhere('referencia', 'like', "%{$q}%")));
    }

    /** Preço final: em centavos, ou terminado em ,90 (sempre para baixo, nunca abaixo de R$ 0,90). */
    public static function arredondar(float $valor, bool $final90): float
    {
        if (! $final90) {
            return round($valor, 2);
        }
        $r = floor($valor) + 0.9;
        if ($r > $valor + 1e-9) {
            $r -= 1;
        }

        return round(max(0.9, $r), 2);
    }

    /**
     * O que a promoção ou o reajuste fariam: as peças que entram (de → por) e as que ficam de fora, com o motivo.
     *
     * @param  array{tipo: TipoPromocao, percentual: float, final90: bool, filtros: array<string, mixed>, excluidos: list<int>}  $d
     * @return array{itens: list<array<string, mixed>>, pulados: list<array<string, mixed>>, total: int}
     */
    public function previa(array $d): array
    {
        $produtos = self::filtrar($d['filtros'])->whereNotIn('id', $d['excluidos'])->with('marca:id,nome')->orderBy('nome')->limit(self::MAX_PECAS + 1)
            ->get(['id', 'referencia', 'nome', 'marcaId', 'preco', 'precoCheio']);
        if ($produtos->count() > self::MAX_PECAS) {
            throw new ErroNegocio('Mais de '.self::MAX_PECAS.' peças: use mais filtros (marca, categoria, fornecedor).');
        }
        $ocupados = self::emPromocao($produtos->pluck('id')->all());
        $itens = [];
        $pulados = [];
        foreach ($produtos as $p) {
            $base = ['id' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome, 'marca' => $p->marca->nome, 'preco' => (float) $p->preco, 'precoCheio' => (float) $p->precoCheio];
            if (isset($ocupados[$p->id])) {
                $pulados[] = [...$base, 'motivo' => "Já está na promoção \"{$ocupados[$p->id]}\""];

                continue;
            }
            $pct = $d['percentual'] / 100;
            if ($d['tipo'] === TipoPromocao::Promocao) {
                $por = self::arredondar((float) $p->precoCheio * (1 - $pct), $d['final90']);
                if ($por >= (float) $p->preco - 0.004) {
                    $pulados[] = [...$base, 'motivo' => 'O preço atual já é menor ou igual'];

                    continue;
                }
                $itens[] = [...$base, 'de' => (float) $p->precoCheio, 'por' => $por];
            } else {
                $preco = self::arredondar((float) $p->preco * (1 + $pct), $d['final90']);
                $cheio = (float) $p->precoCheio > (float) $p->preco ? max($preco, self::arredondar((float) $p->precoCheio * (1 + $pct), $d['final90'])) : $preco;
                if ($preco <= 0) {
                    $pulados[] = [...$base, 'motivo' => 'O preço ficaria zerado'];

                    continue;
                }
                $itens[] = [...$base, 'de' => (float) $p->preco, 'por' => $preco, 'cheioPara' => $cheio];
            }
        }

        return ['itens' => $itens, 'pulados' => $pulados, 'total' => $produtos->count()];
    }

    /**
     * Cria a promoção (liga na hora se o início já chegou) ou aplica o reajuste.
     *
     * @param  array{tipo: TipoPromocao, nome: string, percentual: float, final90: bool, inicio: ?CarbonImmutable, fim: ?CarbonImmutable, filtros: array<string, mixed>, excluidos: list<int>, resumoFiltros: string}  $d
     */
    public function criar(User $u, array $d): Promocao
    {
        $previa = $this->previa($d);
        if (! $previa['itens']) {
            throw new ErroNegocio('Nenhuma peça entra: confira os filtros e o percentual.');
        }
        $agora = CarbonImmutable::now();
        $inicio = $d['tipo'] === TipoPromocao::Reajuste ? $agora : ($d['inicio'] ?? $agora);
        $promocao = DB::transaction(function () use ($u, $d, $previa, $inicio) {
            $p = Promocao::query()->create([
                'tipo' => $d['tipo'], 'nome' => $d['nome'], 'percentual' => $d['percentual'], 'final90' => $d['final90'], 'status' => StatusPromocao::Agendada,
                'inicioEm' => $inicio, 'fimEm' => $d['tipo'] === TipoPromocao::Promocao ? $d['fim'] : null, 'filtros' => mb_substr($d['resumoFiltros'], 0, 300), 'criadoPorId' => $u->id,
            ]);
            PromocaoItem::query()->insert(array_map(fn ($i) => [
                'promocaoId' => $p->id, 'produtoId' => $i['id'], 'precoDe' => $i['de'], 'precoPor' => $i['por'], 'situacao' => SituacaoItemPromocao::Pendente->value,
            ], $previa['itens']));

            return $p;
        });
        $n = count($previa['itens']);
        if ($d['tipo'] === TipoPromocao::Reajuste) {
            $this->reajustar($promocao, $previa['itens'], $u);
            $sinal = $d['percentual'] > 0 ? '+' : '';
            $this->equipe->registrar($u->id, AcaoEquipe::ReajusteAplicado->value, ['descricao' => "{$d['nome']}: {$sinal}".self::numero($d['percentual'])."% em {$n} peças"]);
        } else {
            $quando = $inicio <= $agora ? 'a partir de agora' : 'de '.self::dataHora($inicio);
            $ate = $d['fim'] ? ' até '.self::dataHora($d['fim']) : ', sem data de fim';
            $this->equipe->registrar($u->id, AcaoEquipe::PromocaoCriada->value, ['descricao' => "{$d['nome']}: -".self::numero($d['percentual'])."% em {$n} peças, {$quando}{$ate}"]);
            if ($inicio <= $agora) {
                $this->ativar($promocao);
            }
        }

        return $promocao->refresh();
    }

    /**
     * Agenda (a cada minuto): liga as promoções cujo início chegou e encerra as que chegaram ao fim.
     *
     * @return array{ativadas: int, encerradas: int}
     */
    public function rodarAgenda(?CarbonInterface $agora = null): array
    {
        $agora ??= now();
        $ativadas = 0;
        $encerradas = 0;
        foreach (Promocao::query()->where('tipo', TipoPromocao::Promocao)->where('status', StatusPromocao::Agendada)->where('inicioEm', '<=', $agora)->orderBy('inicioEm')->get() as $p) {
            if ($p->fimEm && $p->fimEm <= $agora) {
                $p->update(['status' => StatusPromocao::Encerrada, 'encerradaEm' => $agora]);
                $p->itens()->update(['situacao' => SituacaoItemPromocao::Pulado]);

                continue;
            }
            $this->ativar($p);
            $ativadas++;
        }
        foreach (Promocao::query()->where('status', StatusPromocao::Ativa)->whereNotNull('fimEm')->where('fimEm', '<=', $agora)->get() as $p) {
            $this->encerrar($p, null);
            $encerradas++;
        }

        return ['ativadas' => $ativadas, 'encerradas' => $encerradas];
    }

    /** Liga a promoção: cada peça vai para o "por", se ainda fizer sentido (o preço não baixou nesse meio tempo). */
    public function ativar(Promocao $p): void
    {
        $mudancas = [];
        DB::transaction(function () use ($p, &$mudancas) {
            $p = Promocao::query()->lockForUpdate()->find($p->id);
            if ($p->status !== StatusPromocao::Agendada) {
                return;
            }
            $itens = $p->itens()->where('situacao', SituacaoItemPromocao::Pendente)->get();
            $produtos = Produto::query()->whereIn('id', $itens->pluck('produtoId'))->lockForUpdate()->get(['id', 'preco', 'precoCheio'])->keyBy('id');
            foreach ($itens as $i) {
                $prod = $produtos[$i->produtoId] ?? null;
                if (! $prod || (float) $i->precoPor >= (float) $prod->preco - 0.004) {
                    $i->update(['situacao' => SituacaoItemPromocao::Pulado]);

                    continue;
                }
                $mudancas[] = ['produtoId' => $prod->id, 'de' => [(float) $prod->preco, (float) $prod->precoCheio], 'para' => [(float) $i->precoPor, (float) $prod->precoCheio]];
                $i->update(['situacao' => SituacaoItemPromocao::Aplicado, 'precoAntes' => $prod->preco]);
                $prod->update(['preco' => $i->precoPor]);
            }
            HistoricoDePreco::registrar($mudancas, OrigemPreco::Promocao, $p->criadoPorId, $p->id);
            $p->update(['status' => StatusPromocao::Ativa]);
        });
        $this->catalogo->invalidar();
        if ($mudancas) {
            rescue(fn () => $this->alertaDePreco->conferir(array_column($mudancas, 'produtoId'), $p->criadoPor, "pela promoção \"{$p->nome}\""));
        }
    }

    /**
     * Encerra: agendada vira cancelada (nada mudou de preço); ativa volta cada peça ao preço de antes, a não ser que
     * alguém tenha mudado o preço durante a promoção (aí o fim não mexe: "mantido").
     */
    public function encerrar(Promocao $p, ?User $quem): void
    {
        $voltaram = 0;
        $status = null;
        DB::transaction(function () use ($p, $quem, &$voltaram, &$status) {
            $p = Promocao::query()->lockForUpdate()->find($p->id);
            if ($p->status === StatusPromocao::Agendada) {
                $p->update(['status' => StatusPromocao::Cancelada, 'encerradaEm' => now()]);
                $status = StatusPromocao::Cancelada;

                return;
            }
            if ($p->status !== StatusPromocao::Ativa) {
                throw new ErroNegocio('Esta promoção já terminou.');
            }
            $itens = $p->itens()->where('situacao', SituacaoItemPromocao::Aplicado)->get();
            $produtos = Produto::query()->whereIn('id', $itens->pluck('produtoId'))->lockForUpdate()->get(['id', 'preco', 'precoCheio'])->keyBy('id');
            $mudancas = [];
            foreach ($itens as $i) {
                $prod = $produtos[$i->produtoId] ?? null;
                if (! $prod || round((float) $prod->preco, 2) !== round((float) $i->precoPor, 2)) {
                    $i->update(['situacao' => SituacaoItemPromocao::Mantido]);

                    continue;
                }
                $volta = min((float) ($i->precoAntes ?? $prod->precoCheio), (float) $prod->precoCheio);
                $mudancas[] = ['produtoId' => $prod->id, 'de' => [(float) $prod->preco, (float) $prod->precoCheio], 'para' => [$volta, (float) $prod->precoCheio]];
                $prod->update(['preco' => $volta]);
                $i->update(['situacao' => SituacaoItemPromocao::Voltou]);
            }
            HistoricoDePreco::registrar($mudancas, OrigemPreco::Promocao, $quem?->id, $p->id);
            $p->update(['status' => StatusPromocao::Encerrada, 'encerradaEm' => now(), ...($quem ? ['fimEm' => now()] : [])]);
            $voltaram = count($mudancas);
            $status = StatusPromocao::Encerrada;
        });
        $this->catalogo->invalidar();
        if ($quem) {
            $acao = $status === StatusPromocao::Cancelada ? 'cancelada antes de começar' : "encerrada; {$voltaram} peças voltaram ao preço de antes";
            $this->equipe->registrar($quem->id, AcaoEquipe::PromocaoEncerrada->value, ['descricao' => "{$p->nome}: {$acao}"]);
        }
    }

    /** @param list<array<string, mixed>> $itens */
    private function reajustar(Promocao $p, array $itens, User $u): void
    {
        DB::transaction(function () use ($p, $itens, $u) {
            $produtos = Produto::query()->whereIn('id', array_column($itens, 'id'))->lockForUpdate()->get(['id', 'preco', 'precoCheio'])->keyBy('id');
            $mudancas = [];
            foreach ($itens as $i) {
                $prod = $produtos[$i['id']];
                $mudancas[] = ['produtoId' => $prod->id, 'de' => [(float) $prod->preco, (float) $prod->precoCheio], 'para' => [$i['por'], $i['cheioPara']]];
                $prod->update(['preco' => $i['por'], 'precoCheio' => $i['cheioPara']]);
            }
            HistoricoDePreco::registrar($mudancas, OrigemPreco::Reajuste, $u->id, $p->id);
            $p->itens()->update(['situacao' => SituacaoItemPromocao::Aplicado]);
            $p->update(['status' => StatusPromocao::Encerrada, 'encerradaEm' => now()]);
        });
        $this->catalogo->invalidar();
        rescue(fn () => $this->alertaDePreco->conferir(array_column($itens, 'id'), $u, "pelo reajuste \"{$p->nome}\""));
    }

    /**
     * Peças que já estão numa promoção agendada ou ativa: id → nome da promoção.
     *
     * @param  list<int>  $ids
     * @return array<int, string>
     */
    public static function emPromocao(array $ids): array
    {
        if (! $ids) {
            return [];
        }

        return PromocaoItem::query()->whereIn('produtoId', $ids)->whereIn('situacao', [SituacaoItemPromocao::Pendente, SituacaoItemPromocao::Aplicado])
            ->whereHas('promocao', fn ($q) => $q->where('tipo', TipoPromocao::Promocao)->whereIn('status', [StatusPromocao::Agendada, StatusPromocao::Ativa]))
            ->with('promocao:id,nome')->get(['produtoId', 'promocaoId'])->mapWithKeys(fn ($i) => [$i->produtoId => $i->promocao->nome])->all();
    }

    /** Opções dos filtros da tela. @return array{marcas: Collection<int, mixed>, categorias: Collection<int, mixed>, fornecedores: list<string>} */
    public static function opcoes(): array
    {
        return [
            'marcas' => Marca::query()->orderBy('nome')->get(['id', 'nome']),
            'categorias' => Categoria::query()->orderBy('nome')->get(['id', 'nome']),
            'fornecedores' => Produto::query()->whereNotNull('fornecedor')->where('fornecedor', '<>', '')->distinct()->orderBy('fornecedor')->pluck('fornecedor')->all(),
        ];
    }

    public static function numero(float $n): string
    {
        return rtrim(rtrim(number_format($n, 2, ',', ''), '0'), ',');
    }

    public static function dataHora(CarbonInterface $d): string
    {
        return CarbonImmutable::instance($d)->setTimezone(Datas::FUSO)->format('d/m/Y H:i');
    }
}
