<?php

namespace App\Support;

use RuntimeException;
use ZipArchive;

/** Gerador mínimo de .xlsx, o par do LeitorXlsx: cabeçalho em negrito e fixo, filtro e largura das colunas. */
class EscritorXlsx
{
    private const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

    private const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

    /**
     * Grava num arquivo temporário e devolve o caminho. A primeira linha de cada aba é o cabeçalho.
     *
     * @param  list<array{nome: string, linhas: list<list<string|int|float|null>>, larguras?: list<int>, filtro?: bool}>  $abas
     */
    public static function gerar(array $abas): string
    {
        $arquivo = (string) tempnam(sys_get_temp_dir(), 'xlsx');
        $z = new ZipArchive;
        if ($z->open($arquivo, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Não foi possível gerar a planilha.');
        }
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
        $tipos = $folhas = $rels = '';
        foreach ($abas as $i => $a) {
            $n = $i + 1;
            $tipos .= "<Override PartName=\"/xl/worksheets/sheet{$n}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
            $folhas .= '<sheet name="'.self::texto(mb_substr($a['nome'], 0, 31))."\" sheetId=\"{$n}\" r:id=\"rId{$n}\"/>";
            $rels .= "<Relationship Id=\"rId{$n}\" Type=\"".self::REL."/worksheet\" Target=\"worksheets/sheet{$n}.xml\"/>";
            $z->addFromString("xl/worksheets/sheet{$n}.xml", $xml.self::aba($a));
        }
        $estilos = count($abas) + 1;
        $z->addFromString('[Content_Types].xml', "{$xml}<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>{$tipos}</Types>");
        // A data em que foi gerada: a importação desconta as vendas do site feitas depois dela.
        $agora = now()->utc()->format('Y-m-d\TH:i:s\Z');
        $z->addFromString('docProps/core.xml', "{$xml}<cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" xmlns:dcterms=\"http://purl.org/dc/terms/\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"><dcterms:created xsi:type=\"dcterms:W3CDTF\">{$agora}</dcterms:created><dcterms:modified xsi:type=\"dcterms:W3CDTF\">{$agora}</dcterms:modified></cp:coreProperties>");
        $z->addFromString('_rels/.rels', "{$xml}<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"".self::REL.'/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
        $z->addFromString('xl/workbook.xml', "{$xml}<workbook xmlns=\"".self::NS.'" xmlns:r="'.self::REL."\"><sheets>{$folhas}</sheets></workbook>");
        $z->addFromString('xl/_rels/workbook.xml.rels', "{$xml}<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">{$rels}<Relationship Id=\"rId{$estilos}\" Type=\"".self::REL.'/styles" Target="styles.xml"/></Relationships>');
        $z->addFromString('xl/styles.xml', "{$xml}<styleSheet xmlns=\"".self::NS.'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1E7D8"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
        if (! $z->close()) {
            throw new RuntimeException('Não foi possível gerar a planilha.');
        }

        return $arquivo;
    }

    /** @param array{linhas: list<list<string|int|float|null>>, larguras?: list<int>, filtro?: bool} $a */
    private static function aba(array $a): string
    {
        $colunas = '';
        foreach ($a['larguras'] ?? [] as $i => $l) {
            $colunas .= '<col min="'.($i + 1).'" max="'.($i + 1)."\" width=\"{$l}\" customWidth=\"1\"/>";
        }
        $linhas = '';
        foreach ($a['linhas'] as $i => $linha) {
            $n = $i + 1;
            $celulas = '';
            foreach (array_values($linha) as $j => $v) {
                if ($v === null || $v === '') {
                    continue;
                }
                $ref = self::coluna($j).$n;
                $estilo = $i === 0 ? ' s="1"' : '';
                $celulas .= is_string($v)
                    ? "<c r=\"{$ref}\"{$estilo} t=\"inlineStr\"><is><t xml:space=\"preserve\">".self::texto($v).'</t></is></c>'
                    : "<c r=\"{$ref}\"{$estilo}><v>{$v}</v></c>";
            }
            $linhas .= "<row r=\"{$n}\">{$celulas}</row>";
        }
        $fim = self::coluna(max(1, count($a['linhas'][0] ?? [])) - 1).max(1, count($a['linhas']));

        return '<worksheet xmlns="'.self::NS.'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            .($colunas ? "<cols>{$colunas}</cols>" : '')."<sheetData>{$linhas}</sheetData>".(($a['filtro'] ?? false) ? "<autoFilter ref=\"A1:{$fim}\"/>" : '').'</worksheet>';
    }

    private static function coluna(int $i): string
    {
        $r = '';
        for ($n = $i + 1; $n > 0; $n = intdiv($n - 1, 26)) {
            $r = chr(65 + ($n - 1) % 26).$r;
        }

        return $r;
    }

    private static function texto(string $t): string
    {
        return htmlspecialchars((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $t), ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }
}
