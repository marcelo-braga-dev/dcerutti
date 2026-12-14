<?php

use App\Services\Arquivos;
use App\Services\Config;
use App\Services\ImportacaoEstoque;
use App\Services\Manutencao;
use App\Services\Pagamentos\Cobrancas;
use App\Services\Pagamentos\Modo;
use App\Services\Promocoes;
use App\Services\WhatsApp\Conexoes;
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

/** Importa a planilha de estoque (.xlsx do sistema da loja), o mesmo que Produtos → Importar estoque (docs/25). */
Artisan::command('estoque:importar {arquivo} {--confirmar : Grava (sem isto, só mostra o que faria)}', function (ImportacaoEstoque $imp, Config $config) {
    $arquivo = (string) $this->argument('arquivo');
    if (! is_file($arquivo)) {
        $this->error("Arquivo não encontrado: {$arquivo}");

        return 1;
    }
    $r = ImportacaoEstoque::ler($arquivo);
    if (! $r['linhas']) {
        $this->error($r['erros'][0] ?? 'Nenhuma peça na planilha.');

        return 1;
    }
    $salvas = $imp->salvas();
    $regras = ImportacaoEstoque::regras($r['linhas'], $salvas);
    $plano = $imp->planejar($r['linhas'], $regras, $salvas);
    $res = ImportacaoEstoque::resumir($plano, 15);
    $this->info("Aba \"{$r['aba']}\": {$res['linhas']} linhas, {$res['totais']['pecasPlanilha']} peças.");
    $this->line(json_encode($res['contagens'], JSON_UNESCAPED_UNICODE));
    $this->line("Peças no site: {$res['totais']['pecasSiteAntes']} → {$res['totais']['pecasSiteDepois']}");
    if (! $this->option('confirmar')) {
        $this->comment('Nada foi gravado. Rode de novo com --confirmar para importar.');

        return 0;
    }
    $imp->aplicar($plano, null, ImportacaoEstoque::guardar($arquivo), basename($arquivo));
    $config->salvar(['fornecedores' => [...$salvas, ...$regras]]);
    $this->info('Importação gravada.');

    return 0;
})->purpose('Importa a planilha de estoque do sistema da loja');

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

Artisan::command('fotos:variantes', function (Arquivos $arquivos) {
    $n = $arquivos->gerarVariantesQueFaltam(fn () => $this->output->write('.'));
    $this->newLine();
    $this->info($n ? "{$n} fotos ganharam os tamanhos menores (400 e 800 px)." : 'Todas as fotos já têm os tamanhos menores.');
})->purpose('Gera as versões de 400 e 800 px das fotos de produto que ainda não têm (docs/31, L3)');
