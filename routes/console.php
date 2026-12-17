<?php

use App\Enums\ModoImportacao;
use App\Models\ImportacaoEstoque as RegistroImportacao;
use App\Models\Variante;
use App\Services\Arquivos;
use App\Services\Config;
use App\Services\FotosPorReferencia;
use App\Services\Importacao\ArquivosDaImportacao;
use App\Services\Importacao\Importacoes;
use App\Services\Manutencao;
use App\Services\Pagamentos\Cobrancas;
use App\Services\Pagamentos\Modo;
use App\Services\Promocoes;
use App\Services\WhatsApp\Conexoes;
use App\Support\OpcoesImportacao;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Schema;

/** Pagamento online (docs/27): consulta as cobranças abertas, cancela as vencidas e reprocessa avisos que falharam. */
Artisan::command('pagamentos:conciliar', function (Cobrancas $cobrancas, Config $config) {
    if (! $config->get('pagamentoOnline.ligado') || ! Modo::configurado()) {
        $this->info('Pagamento online desligado ou sem credenciais: nada a conciliar.');

        return;
    }
    $this->info(json_encode($cobrancas->conciliar()));
})->purpose('Concilia as cobranças do pagamento online com o Mercado Pago');

Schedule::command('pagamentos:conciliar')->everyTenMinutes()->withoutOverlapping();

/** Manutenção (D-18, D-26, D-28): retenção dos históricos, sacolas paradas e as verificações das notificações. */
Artisan::command('manutencao', function (Manutencao $m) {
    $this->info(json_encode($m->rodar()));
})->purpose('Retenção dos históricos, sacolas paradas e verificações das notificações');

Schedule::command('manutencao')->hourly()->withoutOverlapping();

/** Sacolas paradas (docs/31): o aviso é de 1 hora, então confere a cada 15 minutos (a manutenção de hora em hora atrasaria até 1 h). */
Artisan::command('sacolas:avisar', function (Manutencao $m) {
    $this->info('Avisadas: '.$m->avisarSacolasParadas(CarbonImmutable::now()));
})->purpose('Avisa a vendedora das sacolas paradas há o tempo de Configurações');

Schedule::command('sacolas:avisar')->everyFifteenMinutes()->withoutOverlapping();

/** Promoções agendadas (docs/06): liga as que chegaram ao início e volta os preços das que chegaram ao fim. */
Artisan::command('promocoes:agenda', function (Promocoes $promocoes) {
    $this->info(json_encode($promocoes->rodarAgenda()));
})->purpose('Liga e encerra as promoções agendadas');

Schedule::command('promocoes:agenda')->everyMinute()->withoutOverlapping();

/** WhatsApp (docs/33): a conexão de cada número, todo minuto; mensagens que os avisos não trouxeram, a cada 5 minutos. */
Artisan::command('whatsapp:conferir {--mensagens : Também busca mensagens que faltaram}', function (Conexoes $conexoes) {
    if (! config('services.whatsapp.url')) {
        return;
    }
    $this->info('Conectados: '.$conexoes->conferir());
    if ($this->option('mensagens')) {
        $this->info('Mensagens recuperadas: '.$conexoes->conferirMensagens());
    }
})->purpose('Confere os números de WhatsApp e recupera mensagens que faltaram');

Schedule::command('whatsapp:conferir')->everyMinute()->withoutOverlapping(10);
Schedule::command('whatsapp:conferir --mensagens')->everyFiveMinutes()->withoutOverlapping(10);

/** Importa a planilha de estoque (.xlsx do sistema da loja), o mesmo que Produtos → Importar planilha (docs/25). */
Artisan::command('estoque:importar {arquivo} {--modo=atualizacao : atualizacao (só o que está nela), fornecedores ou completa (zera o que falta); o relatório por referência é reconhecido sozinho} {--sem-precos : Não muda preços} {--confirmar : Grava (sem isto, só mostra o que faria)} {--zerar-o-que-falta : Aceita zerar e desativar o que falta na planilha (modos fornecedores e completa)} {--aceitar-antiga : Aceita uma planilha mais velha que a última importada}', function (Importacoes $importacoes) {
    $arquivo = (string) $this->argument('arquivo');
    if (! is_file($arquivo)) {
        $this->error("Arquivo não encontrado: {$arquivo}");

        return 1;
    }
    if (! ModoImportacao::tryFrom((string) $this->option('modo'))) {
        $this->error('Modo desconhecido. Use atualizacao, fornecedores, completa ou cadastro.');

        return 1;
    }
    $opcoes = OpcoesImportacao::de($this->option('modo'), ['precos' => ! $this->option('sem-precos')]);
    $c = $importacoes->receber($arquivo, basename($arquivo), $opcoes, null);
    if (isset($c['erro'])) {
        $this->error($c['erro']);

        return 1;
    }
    $res = $c['resumo'];
    $modo = ModoImportacao::from($res['modo']);
    $this->info("{$modo->rotulo()} · aba \"{$c['registro']->escolhas['aba']}\": {$res['linhas']} linhas, {$res['totais']['pecasPlanilha']} peças.");
    $this->line(json_encode($res['contagens'], JSON_UNESCAPED_UNICODE));
    $this->line("Peças no site: {$res['totais']['pecasSiteAntes']} → {$res['totais']['pecasSiteDepois']}");
    foreach ($res['marcas'] as $m) {
        $this->line("Marca na planilha: {$m['nome']} → ".($m['marca'] ?? 'sem marca')." ({$m['situacao']}, {$m['linhas']} linhas)");
    }
    foreach ($res['alertas'] as $a) {
        $this->warn($a['texto']);
    }
    if ($res['contagens']['vendasDescontadas']) {
        $this->line("Descontadas as vendas do site depois da planilha, em {$res['contagens']['vendasDescontadas']} tamanhos.");
    }
    if (! $this->option('confirmar')) {
        $importacoes->descartar($c['registro']);
        $this->comment('Nada foi gravado. Rode de novo com --confirmar para importar.');

        return 0;
    }
    if ($res['sai'] && ! $this->option('zerar-o-que-falta')) {
        $importacoes->descartar($c['registro']);
        $this->error("Nada foi gravado: {$res['contagens']['desativados']} produtos seriam desativados. Se é isso mesmo, use também --zerar-o-que-falta.");

        return 1;
    }
    if (in_array('antiga', $res['exige'], true) && ! $this->option('aceitar-antiga')) {
        $importacoes->descartar($c['registro']);
        $this->error('Nada foi gravado: a planilha é mais velha que a última importada. Se é isso mesmo, use também --aceitar-antiga.');

        return 1;
    }
    $r = $importacoes->confirmar($c['registro'], true, true, null);
    if (isset($r['erro'])) {
        $importacoes->descartar($c['registro']);
        $this->error($r['erro']);

        return 1;
    }
    $this->info('Importação gravada.');

    return 0;
})->purpose('Importa a planilha de estoque do sistema da loja');

/** Preenche a referência da loja nos tamanhos, com as planilhas já importadas (docs/25). As novas importações já guardam. */
Artisan::command('estoque:referencias', function () {
    $n = 0;
    foreach (RegistroImportacao::query()->valendo()->orderBy('concluidaEm')->pluck('arquivo') as $arquivo) {
        $caminho = ArquivosDaImportacao::caminho($arquivo);
        foreach ($caminho ? ArquivosDaImportacao::ler($caminho)['linhas'] : [] as $l) {
            if ($l['codigo'] !== '' && $l['referencia'] !== '') {
                $n += Variante::query()->where('codigoInterno', $l['codigo'])->where(fn ($q) => $q->whereNull('referenciaLoja')->orWhere('referenciaLoja', '<>', $l['referencia']))->update(['referenciaLoja' => mb_substr($l['referencia'], 0, 60)]);
            }
        }
    }
    $this->info("{$n} referências gravadas.");
})->purpose('Preenche a referência da loja nos tamanhos, com as planilhas já importadas');

/**
 * Depois da virada e de uma semana sem regressão (docs/29, fase 8): apaga o que só o Next usava. Fica `account` (onde
 * moram as senhas) e `verification` (links de "esqueci a senha"), que o Laravel continua usando.
 */
Artisan::command('virada:limpar {--confirmar : Apaga de verdade}', function () {
    $tabelas = array_values(array_filter(['session', '_prisma_migrations'], fn ($t) => Schema::hasTable($t)));
    if (! $tabelas) {
        $this->info('Nada a limpar.');

        return 0;
    }
    $this->line('Tabelas do sistema antigo: '.implode(', ', $tabelas));
    if (! $this->option('confirmar')) {
        $this->comment('Nada foi apagado. Faça o backup e rode de novo com --confirmar.');

        return 0;
    }
    foreach ($tabelas as $t) {
        Schema::drop($t);
        $this->info("Apagada: {$t}");
    }

    return 0;
})->purpose('Apaga as tabelas que só o sistema em Next usava (depois da virada)');

/** Sobe uma pasta de fotos: cada subpasta tem o nome da referência do produto (docs/25). Sem --confirmar, só mostra. */
Artisan::command('fotos:importar {pasta} {--fora= : Referências ou arquivos que não sobem, separados por vírgula} {--confirmar}', function (FotosPorReferencia $fotos) {
    $pasta = (string) $this->argument('pasta');
    if (! is_dir($pasta)) {
        $this->error('Pasta não encontrada.');

        return 1;
    }
    $plano = $fotos->planejar($pasta, array_filter(array_map(trim(...), explode(',', (string) $this->option('fora')))));
    foreach ($plano['fora'] as $f) {
        $this->line("FICA {$f['o']}: {$f['motivo']}");
    }
    $this->info(count($plano['subir']).' produtos, '.array_sum(array_map(fn ($x) => count($x['arquivos']), $plano['subir'])).' fotos para subir.');
    if (! $this->option('confirmar')) {
        $this->comment('Nada foi gravado. Rode de novo com --confirmar para subir.');

        return 0;
    }
    $r = $fotos->aplicar($plano['subir'], 'Pasta de fotos '.basename($pasta));
    foreach ($r['erros'] as $e) {
        $this->error($e);
    }
    $this->info("{$r['fotos']} fotos em {$r['produtos']} produtos.");

    return $r['erros'] ? 1 : 0;
})->purpose('Sobe uma pasta de fotos, com uma subpasta por referência de produto');

Artisan::command('fotos:variantes', function (Arquivos $arquivos) {
    $n = $arquivos->gerarVariantesQueFaltam(fn () => $this->output->write('.'));
    $this->newLine();
    $this->info($n ? "{$n} fotos ganharam os tamanhos menores (400 e 800 px)." : 'Todas as fotos já têm os tamanhos menores.');
})->purpose('Gera as versões de 400 e 800 px das fotos de produto que ainda não têm (docs/31, L3)');
