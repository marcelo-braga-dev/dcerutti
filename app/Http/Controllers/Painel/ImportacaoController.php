<?php

namespace App\Http\Controllers\Painel;

use App\Enums\AcaoEquipe;
use App\Enums\SituacaoImportacao;
use App\Http\Controllers\Controller;
use App\Models\ImportacaoEstoque as Registro;
use App\Models\Marca;
use App\Services\AlertaDePreco;
use App\Services\Classificacoes;
use App\Services\Equipe;
use App\Services\Importacao\ArquivosDaImportacao;
use App\Services\Importacao\DesfazerImportacao;
use App\Services\Importacao\Importacoes;
use App\Services\Importacao\MarcasDaPlanilha;
use App\Services\Importacao\PlanilhasDeEstoque;
use App\Support\Datas;
use App\Support\OpcoesImportacao;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Importação da planilha de estoque: envio, conferência, gravação, histórico, desfazer e planilhas para baixar (docs/25; gerente e gestor). */
class ImportacaoController extends Controller
{
    private const XLSX = ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

    private const CABECALHO = ['id', 'arquivo', 'nomeOriginal', 'modo', 'situacao', 'geradaEm', 'erro', 'usuarioId', 'criadoEm', 'concluidaEm', 'desfeitaEm', 'desfeitaPorId'];

    public function __construct(private Importacoes $importacoes, private Equipe $equipe, private AlertaDePreco $alertaDePreco) {}

    public function index(): Response
    {
        return Inertia::render('Painel/Produtos/Importar', ['abertas' => fn () => $this->abertas(), 'historico' => fn () => $this->historico()]);
    }

    /** Enviadas e ainda não gravadas: cada um vê as suas; o gestor, todas. @return list<array<string, mixed>> */
    private function abertas(): array
    {
        $u = auth()->user();

        return Registro::query()->with('usuario:id,name')->where('situacao', '<>', SituacaoImportacao::Concluida)->when(! $u->ehGestor(), fn ($q) => $q->where('usuarioId', $u->id))->orderByDesc('criadoEm')->get(self::CABECALHO)
            ->filter->podeSerVistaPor($u)->map(fn (Registro $r) => [...self::cabecalho($r, null), 'expiraEm' => $r->criadoEm->addDays(Importacoes::DIAS_DO_RASCUNHO)->toIso8601String()])->values()->all();
    }

    /** As últimas, sem as listas (o resumo inteiro e as mudanças são grandes). @return list<array<string, mixed>> */
    private function historico(): array
    {
        $pode = DesfazerImportacao::idQuePode();

        return Registro::query()->with(['usuario:id,name', 'desfeitaPor:id,name'])->where('situacao', SituacaoImportacao::Concluida)->orderByDesc('concluidaEm')->take(20)
            ->get([...self::CABECALHO, DB::raw("JSON_EXTRACT(resumo, '$.contagens') AS contagens"), DB::raw("JSON_EXTRACT(resumo, '$.totais') AS totais")])
            ->map(fn (Registro $h) => [...self::cabecalho($h, $pode), 'contagens' => json_decode($h->getAttribute('contagens'), true), 'totais' => json_decode($h->getAttribute('totais'), true)])->all();
    }

    /** @return array<string, mixed> */
    private static function cabecalho(Registro $h, ?string $podeDesfazer): array
    {
        $u = auth()->user();

        return [
            'id' => $h->id, 'nomeOriginal' => $h->nomeOriginal, 'modo' => $h->modo->value, 'situacao' => $h->situacao->value, 'erro' => $h->erro, 'criadoEm' => ($h->concluidaEm ?? $h->criadoEm)->toIso8601String(), 'geradaEm' => $h->geradaEm?->toIso8601String(), 'usuario' => $h->usuario?->name,
            'desfeitaEm' => $h->desfeitaEm?->toIso8601String(), 'desfeitaPor' => $h->desfeitaPor?->name, 'podeDesfazer' => $h->id === $podeDesfazer && $h->podeSerVistaPor($u), 'podeVer' => $h->podeSerVistaPor($u), 'temArquivo' => $h->podeSerBaixadaPor($u),
        ];
    }

    /** O registro, se a pessoa pode ver. @param list<string> $colunas */
    private static function achar(string $id, array $colunas = []): Registro
    {
        $r = Registro::query()->with(['usuario:id,name', 'desfeitaPor:id,name'])->findOrFail($id, [...self::CABECALHO, ...$colunas]);
        abort_unless($r->podeSerVistaPor(auth()->user()), 403);

        return $r;
    }

    /** A conferência, enquanto não foi gravada; depois, o que ela mudou. */
    public function show(string $id): Response
    {
        $h = self::achar($id, ['resumo', 'escolhas']);
        $dados = ['importacao' => [...self::cabecalho($h, DesfazerImportacao::idQuePode()), 'resumo' => $h->resumo]];
        if (! $h->situacao->aberta()) {
            return Inertia::render('Painel/Produtos/Importacao', $dados);
        }

        return Inertia::render('Painel/Produtos/ConferirImportacao', [
            ...$dados, 'aba' => $h->escolhas['aba'] ?? null, 'colunas' => $h->escolhas['colunas'] ?? [],
            'marcas' => fn () => Marca::query()->orderBy('nome')->get()->reject->ehNaoInformada()->pluck('nome')->values(),
        ]);
    }

    /** A planilha como foi enviada. */
    public function arquivo(string $id): BinaryFileResponse
    {
        $h = Registro::query()->findOrFail($id, ['id', 'arquivo', 'nomeOriginal', 'usuarioId']);
        $caminho = ArquivosDaImportacao::caminho($h->arquivo) ?? abort(404);
        abort_unless($h->podeSerBaixadaPor(auth()->user()), 403);

        return self::baixar($caminho, $h->nomeOriginal);
    }

    /** As linhas que ficaram de fora e os avisos, para corrigir na loja. */
    public function pendencias(string $id): BinaryFileResponse
    {
        $h = self::achar($id, ['resumo']);

        return self::baixar(PlanilhasDeEstoque::pendencias($h->resumo), 'pendencias-'.Str::slug(pathinfo($h->nomeOriginal, PATHINFO_FILENAME)).'.xlsx')->deleteFileAfterSend();
    }

    public function exportar(): BinaryFileResponse
    {
        return self::baixar(PlanilhasDeEstoque::atual(), 'estoque-do-site-'.now(Datas::FUSO)->format('Y-m-d').'.xlsx')->deleteFileAfterSend();
    }

    public function modelo(): BinaryFileResponse
    {
        return self::baixar(PlanilhasDeEstoque::modelo(), 'modelo-de-estoque.xlsx')->deleteFileAfterSend();
    }

    private static function baixar(string $caminho, string $nome): BinaryFileResponse
    {
        return response()->download($caminho, (string) preg_replace('/[\\\\\/%]+/', '-', $nome), [...self::XLSX, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }

    private static function opcoes(Request $request, ?CarbonImmutable $geradaEm = null): OpcoesImportacao
    {
        return OpcoesImportacao::de($request->input('modo'), $request->input('opcoes'), $request->user()->ehGestor(), $geradaEm);
    }

    /** Recebe a planilha e cria o rascunho com a prévia (nada é gravado no catálogo aqui). */
    public function enviar(Request $request): JsonResponse
    {
        $arquivo = $request->file('arquivo');
        if (! $arquivo || is_array($arquivo) || ! $arquivo->isValid() || ! $arquivo->getSize()) {
            return response()->json(['erro' => 'Escolha a planilha (.xlsx).'], 400);
        }
        if ($arquivo->getSize() > ArquivosDaImportacao::TAMANHO_MAXIMO) {
            return response()->json(['erro' => 'Planilha acima de 20 MB.'], 413);
        }
        if (! preg_match('/\.xlsx$/i', $arquivo->getClientOriginalName())) {
            return response()->json(['erro' => 'Envie a planilha no formato .xlsx (Excel).'], 400);
        }
        $r = $this->importacoes->receber($arquivo->getRealPath(), $arquivo->getClientOriginalName(), self::opcoes($request), $request->user()->id);

        return isset($r['erro']) ? response()->json($r, 400) : response()->json(['id' => $r['registro']->id, 'resumo' => $r['resumo']]);
    }

    /** Só aceita regras bem formadas vindas da tela. Marca em branco vira a "não informada". @return array<string, array{marca: string, ignorar: bool}> */
    private static function limparRegras(mixed $r): array
    {
        $out = [];
        foreach (is_array($r) ? $r : [] as $nome => $v) {
            $marca = is_array($v) && is_string($v['marca'] ?? null) ? mb_substr(trim((string) preg_replace('/\s+/', ' ', $v['marca'])), 0, 40) : '';
            if (is_array($v) && is_string($v['marca'] ?? null)) {
                $out[mb_substr((string) $nome, 0, 120)] = ['marca' => $marca ?: Marca::NAO_INFORMADA, 'ignorar' => ($v['ignorar'] ?? false) === true];
            }
        }

        return $out;
    }

    /** Nome da marca na planilha (a chave) → nome no site; em branco, sem marca. @return array<string, string> */
    private static function limparMarcas(mixed $m): array
    {
        $out = [];
        foreach (is_array($m) ? $m : [] as $nome => $marca) {
            if (is_string($marca) || $marca === null) {
                $out[MarcasDaPlanilha::chave((string) $nome)] = mb_substr(Str::squish((string) $marca), 0, Classificacoes::TAMANHO_MARCA);
            }
        }

        return $out;
    }

    /** Refaz a prévia com o modo, as opções, a data, as marcas e os fornecedores escolhidos na tela, e guarda as escolhas. */
    public function previa(Request $request, string $id): JsonResponse
    {
        $h = self::achar($id, ['hash', 'resumo', 'escolhas']);
        $geradaEm = $h->geradaEm ? CarbonImmutable::instance($h->geradaEm) : null;
        if ($request->filled('geradaEm')) {
            $geradaEm = rescue(fn () => CarbonImmutable::parse($request->string('geradaEm')->toString())->utc(), null, false);
            if (! $geradaEm?->isPast() || $geradaEm->year < 2020) {
                return response()->json(['ok' => false, 'erro' => 'Confira a data em que a planilha foi gerada.']);
            }
        }
        $r = $this->importacoes->conferir($h, self::opcoes($request, $geradaEm), self::limparRegras($request->input('regras')), self::limparMarcas($request->input('marcas')));

        return response()->json(isset($r['erro']) ? ['ok' => false, ...$r] : ['ok' => true, 'resumo' => $r['resumo'], 'geradaEm' => $r['registro']->geradaEm?->toIso8601String()]);
    }

    /** Importa o que está no rascunho, se o resultado ainda é o que a pessoa viu. */
    public function confirmar(Request $request, string $id): JsonResponse
    {
        $h = self::achar($id, ['hash', 'resumo', 'escolhas']);
        $r = $this->importacoes->confirmar($h, $request->string('assinatura')->toString(), $request->boolean('ciente'), $request->user()->id, $request->user()->ehGestor());
        if (isset($r['erro'])) {
            return response()->json(['ok' => false, ...$r]);
        }
        $n = $r['resumo']['contagens'];
        $this->equipe->registrar($request->user()->id, AcaoEquipe::PlanilhaImportada->value, [
            'descricao' => mb_substr($h->nomeOriginal, 0, 80)." · {$n['produtosNovos']} novos, {$n['precosAlterados']} preços, {$n['estoqueAlterado']} estoques".($n['desativados'] ? ", {$n['desativados']} desativados" : ''),
        ]);
        // Preços que a planilha mudou: alerta ao gestor dos que ficaram abaixo do custo ou da margem mínima.
        $precos = array_values(array_map(fn ($m) => (int) $m['id'], array_filter($r['plano']['produtosMudados'], fn ($m) => array_key_exists('preco', $m['dados']) || array_key_exists('precoCheio', $m['dados']))));
        rescue(fn () => $this->alertaDePreco->conferir($precos, $request->user(), 'pela planilha'));

        return response()->json(['ok' => true, 'resumo' => $r['resumo'], 'importacaoId' => $h->id]);
    }

    public function descartar(string $id): JsonResponse
    {
        return response()->json($this->importacoes->descartar(self::achar($id)) ? ['ok' => true] : ['ok' => false, 'erro' => 'Esta planilha já foi importada.']);
    }

    public function desfazer(Request $request, string $id, DesfazerImportacao $desfazer): JsonResponse
    {
        $h = self::achar($id);
        try {
            $r = $desfazer->desfazer($id, $request->user()->id);
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['ok' => false, 'erro' => 'Não foi possível desfazer, e nada mudou. Tente de novo.']);
        }
        if (isset($r['erro'])) {
            return response()->json(['ok' => false, ...$r]);
        }
        $this->equipe->registrar($request->user()->id, AcaoEquipe::PlanilhaImportada->value, ['descricao' => 'Desfez: '.mb_substr($h->nomeOriginal, 0, 80)]);

        return response()->json(['ok' => true, ...$r]);
    }
}
