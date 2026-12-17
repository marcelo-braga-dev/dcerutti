<?php

namespace Tests\Unit;

use App\Support\EscritorXlsx;
use App\Support\LeitorXlsx;
use App\Support\PlanilhaInvalida;
use Closure;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;
use ZipArchive;

/** O leitor recusa arquivo feito para derrubar o servidor e não quebra com o que o Excel deixa na planilha (docs/25). */
class LeitorXlsxTest extends TestCase
{
    /** @var list<string> */
    private array $arquivos = [];

    protected function tearDown(): void
    {
        array_map(unlink(...), $this->arquivos);
        parent::tearDown();
    }

    private function planilha(?Closure $mexer = null): string
    {
        $this->arquivos[] = $arquivo = EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [['Código', 'Estoq.'], ['A1', 3]]]]);
        if ($mexer) {
            $z = new ZipArchive;
            $z->open($arquivo);
            $mexer($z);
            $z->close();
        }

        return $arquivo;
    }

    private static function trocar(ZipArchive $z, string $de, string $para): void
    {
        $aba = 'xl/worksheets/sheet1.xml';
        $z->addFromString($aba, str_replace($de, $para, (string) $z->getFromName($aba)));
    }

    /** Um arquivo só de zeros, que some ao ser compactado. */
    private static function incharCom(ZipArchive $z): void
    {
        $zeros = (string) tempnam(sys_get_temp_dir(), 'zeros');
        $f = fopen($zeros, 'r+');
        ftruncate($f, LeitorXlsx::MAXIMO_ABERTO + 1);
        fclose($f);
        $z->addFile($zeros, 'xl/lixo.bin');
        register_shutdown_function(unlink(...), $zeros);
    }

    /** @return array<string, array{Closure, string}> */
    public static function perigosas(): array
    {
        return [
            'enorme depois de aberta' => [self::incharCom(...), 'grande demais'],
            'com DTD' => [fn (ZipArchive $z) => self::trocar($z, '<worksheet', '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><worksheet'), 'não é uma planilha'],
            'linhas demais' => [fn (ZipArchive $z) => self::trocar($z, '</sheetData>', '<row r="900000"><c r="A900000"><v>1</v></c></row></sheetData>'), 'limite de 50.000 linhas'],
            'sem a pasta de trabalho' => [fn (ZipArchive $z) => $z->deleteName('xl/workbook.xml'), 'não é uma planilha'],
        ];
    }

    #[DataProvider('perigosas')]
    public function test_recusa_arquivo_perigoso(Closure $mexer, string $mensagem): void
    {
        $arquivo = $this->planilha($mexer);
        $this->expectException(PlanilhaInvalida::class);
        $this->expectExceptionMessage($mensagem);
        iterator_to_array(LeitorXlsx::abas($arquivo));
    }

    public function test_planilha_com_senha_diz_o_que_fazer(): void
    {
        $this->arquivos[] = $arquivo = (string) tempnam(sys_get_temp_dir(), 'xls');
        file_put_contents($arquivo, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1");
        $this->expectExceptionMessage('tem senha');
        iterator_to_array(LeitorXlsx::abas($arquivo));
    }

    public function test_celula_com_erro_e_linha_vazia_formatada_nao_contam(): void
    {
        $arquivo = $this->planilha(fn (ZipArchive $z) => self::trocar($z, '</sheetData>', '<row r="3"><c r="A3" t="e"><v>#N/A</v></c><c r="B3"><v>7</v></c></row><row r="1048576"><c r="A1048576" s="1"/></row></sheetData>'));
        $this->assertSame([['Código', 'Estoq.'], ['A1', 3.0], [null, 7.0]], iterator_to_array(LeitorXlsx::abas($arquivo))[0]['matriz']);
    }
}
