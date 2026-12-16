<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMidia;
use App\Queries\ConversasWhatsApp;
use App\Queries\Cupons;
use App\Queries\IndicadoresWhatsApp;
use App\Services\Arquivos;
use App\Services\Atendimentos;
use App\Services\Config;
use App\Services\InteressePublico;
use App\Services\Sugestoes;
use App\Services\WhatsApp\Conversas;
use App\Services\WhatsApp\Envio;
use App\Services\WhatsApp\FotosContato;
use App\Services\WhatsApp\Midias;
use App\Services\WhatsApp\Motor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

use function Illuminate\Support\defer;

/** Conversas do WhatsApp (docs/33): cada pessoa entra nos números a que está ligada; o supervisor vê todas as conversas do número, e os outros, as suas. */
class ConversaController extends Controller
{
    private const ARQUIVO_MAXIMO_KB = 16_384;

    public function __construct(private Conversas $conversas, private Envio $envio, private ConversasWhatsApp $consulta) {}

    public function index(Request $request, Config $config): Response
    {
        $u = $request->user();
        $f = ConversasWhatsApp::filtros($request);

        return Inertia::render('Painel/Conversas/Index', $this->dadosDaTela($u, $f, $config));
    }

    /** A mesma tela, para a janela que abre por cima de qualquer página do painel e do caixa. */
    public function janela(Request $request, Config $config): JsonResponse
    {
        return response()->json(['ok' => true, ...$this->dadosDaTela($request->user(), ConversasWhatsApp::filtros($request), $config)]);
    }

    /** @param array{filtro: string, quem: string, q: string, c: ?int, n: ?int, ate: int} $f @return array<string, mixed> */
    private function dadosDaTela(User $u, array $f, Config $config): array
    {
        $tela = $this->consulta->tela($u, $f);

        return [
            // O que abriu de verdade: o número escolhido e a conversa, se a pessoa ainda pode vê-la.
            'filtros' => [...$f, 'n' => $tela['numero'], 'c' => $tela['aberta']['id'] ?? null], 'versao' => $this->consulta->versao($u), 'tela' => $tela, 'respostas' => AtendimentoController::respostasPara($u), 'loja' => $config->nomeDaLoja()['nome'],
            'pagamentoOnline' => (bool) $config->get('pagamentoOnline.ligado'), 'atendimentoLigado' => (bool) $config->get('atendimento.ligado'),
        ];
    }

    private function conversa(Request $request, int $id): WhatsAppConversa
    {
        return $this->tentar(fn () => Conversas::doEscopo($request->user(), $id));
    }

    /** Todo botão de WhatsApp do painel e do caixa passa por aqui: acha ou começa a conversa deste telefone. */
    public function doTelefone(Request $request): JsonResponse
    {
        $d = $request->validate(['telefone' => ['required', 'string', 'max:30'], 'numeroId' => ['nullable', 'integer']]);
        $c = $this->tentar(fn () => $this->conversas->comecar($request->user(), $d['telefone'], isset($d['numeroId']) ? (int) $d['numeroId'] : null));

        return response()->json(['ok' => true, 'id' => $c->id]);
    }

    /** O que dá para mandar a esta cliente: condicionais abertos e cupons que valem para ela. */
    public function ofertas(Request $request, int $id, Sugestoes $sugestoes, Cupons $cupons, Config $config): JsonResponse
    {
        $u = $request->user();
        $c = $this->conversa($request, $id);
        if (! $c->clienteId || (! $u->ehGestor() && $c->cliente?->vendedorId !== $u->id)) {
            return response()->json(['ok' => true, 'condicionais' => [], 'cupons' => []]);
        }

        return response()->json([
            'ok' => true,
            'condicionais' => collect($sugestoes->listar($u, ['cliente' => $c->clienteId, 'pagina' => 1])['lista'])->filter(fn ($s) => Sugestoes::aberta($s['situacao']))->take(5)->values()->all(),
            'cupons' => $config->get('cupons.ligados') ? collect($cupons->paraDivulgar($u))->filter(fn ($x) => $x['situacao'] === 'ativo' && (! $x['especifico'] || in_array($c->clienteId, array_column($x['clientes'], 'id'), true)))
                ->take(12)->map(fn ($x) => ['codigo' => $x['codigo'], 'regra' => $x['regra'], 'naSacola' => $x['quemAplica'] !== 'equipe'])->values()->all() : [],
        ]);
    }

    /** Como a equipe atende pelo WhatsApp (só o gestor). */
    public function indicadores(Request $request, IndicadoresWhatsApp $indicadores): Response
    {
        $dias = in_array((int) $request->query('dias'), [7, 30, 90], true) ? (int) $request->query('dias') : 30;

        return Inertia::render('Painel/Conversas/Indicadores', ['dias' => $dias, 'r' => $indicadores->calcular($dias)]);
    }

    public function antigas(Request $request, int $id): JsonResponse
    {
        return response()->json(['ok' => true, ...$this->consulta->mensagens($this->conversa($request, $id), (int) $request->query('antes') ?: null)]);
    }

    /** Texto, arquivo com legenda, ou os dois. */
    public function enviar(Request $request, int $id): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $d = $request->validate([
            'chave' => ['required', 'uuid'], 'texto' => ['nullable', 'string', 'max:4000'], 'respondeA' => ['nullable', 'string', 'max:80'], 'arquivo' => ['nullable', 'file', 'max:'.self::ARQUIVO_MAXIMO_KB], 'voz' => ['nullable', 'boolean'],
        ], ['texto.max' => 'A mensagem passa de 4.000 letras.', 'arquivo.*' => 'O arquivo pode ter até 16 MB.']);
        $m = $this->tentar(function () use ($request, $conversa, $d) {
            $arquivo = null;
            $f = $request->file('arquivo');
            if ($f && $request->boolean('voz')) {
                $arquivo = ['tipo' => 'audio', 'dados' => Midias::vozParaEnvio($f->getRealPath()), 'nome' => 'voz.ogg'];
                $d = [...$d, 'texto' => null, 'contexto' => ['voz' => true]];
            } elseif ($f) {
                $dados = (string) $f->get();
                $tipo = Midias::tipoDe($dados);
                $arquivo = ['tipo' => $tipo, 'dados' => $tipo === 'imagem' ? Midias::fotoParaEnvio($dados) : $dados, 'nome' => $f->getClientOriginalName()];
            }

            return $this->envio->enviar($request->user(), $conversa, $d, $arquivo);
        });

        return response()->json(['ok' => true, 'mensagem' => ConversasWhatsApp::mensagem($m->load(['autor:id,name', 'midia']))]);
    }

    /** Peça do catálogo: a foto de capa com o texto pronto e o link assinado de quem envia. */
    public function peca(Request $request, int $id, InteressePublico $interesse): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $d = $request->validate(['chave' => ['required', 'uuid'], 'referencia' => ['required', 'string', 'max:20'], 'texto' => ['nullable', 'string', 'max:2000']]);
        $u = $request->user();
        $p = $interesse->prepararEnvio($u, $d['referencia'], rtrim((string) config('app.url'), '/'));
        if (! $p) {
            $this->falhar('Peça não encontrada no catálogo.');
        }
        $caminho = isset($p['fotos'][0]) ? Arquivos::caminhoDaUrl($p['fotos'][0]) : null;
        $m = $this->tentar(fn () => $this->envio->enviar($u, $conversa, ['chave' => $d['chave'], 'texto' => ($d['texto'] ?? null) ?: $p['texto'], 'contexto' => ['referencia' => $p['referencia'], 'preco' => $p['preco']]],
            $caminho && is_file($caminho) ? ['tipo' => 'imagem', 'dados' => Midias::fotoParaEnvio((string) file_get_contents($caminho)), 'nome' => "{$p['referencia']}.jpg"] : null));
        if ($m->wasRecentlyCreated) {
            $a = $this->conversas->atendimentoAberto($conversa);
            $interesse->avisarEnvio($u, $p['referencia'], $a?->id);
        }

        return response()->json(['ok' => true, 'mensagem' => ConversasWhatsApp::mensagem($m->load(['autor:id,name', 'midia']))]);
    }

    public function nota(Request $request, int $id): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $d = $request->validate(['chave' => ['required', 'uuid'], 'texto' => ['required', 'string', 'max:2000']], ['texto.*' => 'Escreva a nota, com até 2.000 letras.']);

        return response()->json(['ok' => true, 'mensagem' => ConversasWhatsApp::mensagem($this->envio->nota($request->user(), $conversa, $d['texto'], $d['chave'])->load(['autor:id,name', 'midia']))]);
    }

    public function tentarDeNovo(Request $request, int $id, int $mensagemId): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $this->tentar(fn () => $this->envio->tentarDeNovo($request->user(), $conversa, $mensagemId));

        return response()->json(['ok' => true]);
    }

    /** Só quem atende marca como lida: o gestor olhando não apaga o aviso da vendedora nem mostra o risco azul. */
    public function lida(Request $request, int $id, Motor $motor): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        if ($conversa->naoLidas > 0 && $conversa->responsavelId === $request->user()->id) {
            $conversa->update(['naoLidas' => 0]);
            $ultima = $conversa->mensagens()->where('direcao', 'entrada')->latest('horarioEm')->value('externoId');
            if ($ultima && $conversa->conexao->modo === 'completo') {
                defer(fn () => rescue(fn () => $motor->marcarLida($conversa->conexao->dispositivo, $conversa->contatoJid, $ultima), report: false));
            }
        }

        return response()->json(['ok' => true]);
    }

    /** Os botões de status: esperando resposta, atendendo ou resolvida. */
    public function status(Request $request, int $id): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $status = $request->validate(['status' => ['required', Rule::in(WhatsAppConversa::STATUS)]])['status'];
        $this->tentar(fn () => $this->conversas->mudarStatus($conversa, $status));

        return response()->json(['ok' => true]);
    }

    /** A foto do contato, só para quem vê a conversa. O endereço muda quando a foto muda. */
    public function foto(Request $request, int $id): BinaryFileResponse
    {
        $c = Conversas::escopo($request->user())->whereNotNull('foto')->findOrFail($id);
        $caminho = Storage::disk('local')->path((string) $c->foto);
        abort_unless(is_file($caminho), 404);

        return response()->file($caminho, ['Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, max-age=604800']);
    }

    public function assumir(Request $request, int $id): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $this->tentar(fn () => $this->conversas->assumir($request->user(), $conversa));

        return response()->json(['ok' => true]);
    }

    public function passar(Request $request, int $id): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $this->tentar(fn () => $this->conversas->passar($request->user(), $conversa, (string) $request->input('para')));

        return response()->json(['ok' => true]);
    }

    /** "Não é cliente" (fornecedor, família): sai da lista e para de guardar arquivos; em 30 dias a conversa é apagada. */
    public function contato(Request $request, int $id, FotosContato $fotos): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        $tipo = $request->validate(['tipo' => ['required', 'in:contato,nao_cliente']])['tipo'];
        if ($tipo === 'nao_cliente' && $conversa->clienteId) {
            $this->falhar('Esta pessoa tem ficha de cliente.');
        }
        $conversa->update(['tipoContato' => $tipo, ...($tipo === 'nao_cliente' ? ['esperandoDesde' => null, 'naoLidas' => 0] : [])]);
        if ($tipo === 'nao_cliente') {
            $fotos->trocar($conversa, null, null);
        }

        return response()->json(['ok' => true]);
    }

    /** Abre o atendimento desta conversa (ou acha o que já está aberto). */
    public function atendimento(Request $request, int $id, Atendimentos $atendimentos, Config $config): JsonResponse
    {
        $conversa = $this->conversa($request, $id);
        if (! $config->get('atendimento.ligado')) {
            $this->falhar('O atendimento está desligado em Configurações.');
        }
        $u = $request->user();
        // O atendimento e a ficha ficam com quem abre: a conversa de colega precisa trocar de mãos antes.
        if (! $u->ehGestor() && $conversa->responsavelId && $conversa->responsavelId !== $u->id) {
            $this->falhar('Quem atende esta conversa é '.explode(' ', (string) $conversa->responsavel?->name)[0].'. Passe a conversa para você antes de abrir o atendimento.');
        }
        $nome = trim(mb_substr((string) $request->input('nome'), 0, 120)) ?: ($conversa->cliente?->nome ?? $conversa->nome ?? 'Cliente do WhatsApp');
        $telefone = $conversa->telefone && ! str_starts_with($conversa->telefone, '+') ? $conversa->telefone : null;
        if (! $telefone) {
            $this->falhar('O WhatsApp não informou o telefone desta pessoa. Peça o número com DDD e cadastre pelo quadro de atendimento.');
        }
        $a = $this->tentar(fn () => $atendimentos->criar($u, ['nome' => $nome, 'telefone' => $telefone, 'instagram' => null, 'canal' => 'whatsapp', 'nota' => null, 'responsavelId' => $u->ehGestor() ? $conversa->responsavelId : null]));
        $this->conversas->achar($conversa->conexao, $conversa->contatoJid, null, null)->touch();

        return response()->json(['ok' => true, 'id' => $a['id'], 'codigo' => $a['codigo'], 'para' => $a['para'] ?? null]);
    }

    /** Arquivo de uma mensagem, só para quem vê a conversa. Documento baixa; foto, áudio e vídeo abrem. */
    public function arquivo(Request $request, int $midiaId): BinaryFileResponse
    {
        $m = WhatsAppMidia::query()->where('situacao', 'pronta')->with('mensagem:id,conversaId')->findOrFail($midiaId);
        abort_unless(Conversas::escopo($request->user())->whereKey($m->mensagem->conversaId)->exists(), 404);
        $caminho = Storage::disk('local')->path((string) $m->caminho);
        abort_unless($m->caminho && is_file($caminho), 404);
        $nome = Str::ascii(str_replace(['/', '\\', '%', '"'], '-', $m->nome ?: basename($caminho)));
        $cabecalhos = ['Content-Type' => $m->tipoReal, 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "sandbox; default-src 'none'", 'Cache-Control' => 'private, max-age=86400'];

        return Midias::abreNaTela($m->tipoReal) ? response()->file($caminho, $cabecalhos) : response()->download($caminho, $nome, $cabecalhos);
    }
}
