<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Throwable;
use XMLReader;
use ZipArchive;

/**
 * Leitor mínimo de .xlsx (um zip de XMLs): devolve as abas como matriz de células, com números como float e textos como
 * string. Lê em fluxo, para aguentar a planilha inteira da loja com pouca memória, e tem limites: um arquivo pequeno
 * feito para estourar ao ser aberto (zip bomb) é recusado antes de ocupar a memória do servidor.
 */
class LeitorXlsx
{
    /** Tudo descompactado; a planilha inteira da loja tem 1,5 MB. */
    public const MAXIMO_ABERTO = 150 * 1024 * 1024;

    public const MAXIMO_LINHAS = 50000;

    public const MAXIMO_COLUNAS = 200;

    private const MAXIMO_CELULAS = 2000000;

    private const MAXIMO_ARQUIVOS = 1000;

    private const OPCOES_XML = LIBXML_NONET | LIBXML_COMPACT | LIBXML_NOERROR | LIBXML_NOWARNING;

    /** Uma aba por vez, na ordem do arquivo. @return iterable<array{nome: string, matriz: list<list<mixed>>}> */
    public static function abas(string $caminho): iterable
    {
        $zip = self::abrir($caminho);
        try {
            $abas = self::listaDeAbas($zip);
            $textos = $zip->locateName('xl/sharedStrings.xml') === false ? [] : self::textosCompartilhados($caminho);
            foreach ($abas as [$nome, $arquivo]) {
                if ($zip->locateName($arquivo) !== false) {
                    yield ['nome' => $nome, 'matriz' => self::lerAba($caminho, $arquivo, $textos)];
                }
            }
        } finally {
            $zip->close();
        }
    }

    /** Quando o arquivo foi criado e salvo, pelas propriedades dele. @return array{0: ?CarbonImmutable, 1: ?CarbonImmutable} */
    public static function datas(string $caminho): array
    {
        $zip = self::abrir($caminho);
        $xml = (string) $zip->getFromName('docProps/core.xml', 100000);
        $zip->close();
        $data = function (string $campo) use ($xml): ?CarbonImmutable {
            if (! preg_match("~<dcterms:{$campo}\b[^>]*>\s*(\d{4}-\d\d-\d\dT\d\d:\d\d[^<]{0,12})<~", $xml, $m)) {
                return null;
            }
            try {
                return CarbonImmutable::parse(trim($m[1]), 'UTC')->utc();
            } catch (Throwable) {
                return null;
            }
        };

        return [$data('created'), $data('modified')];
    }

    private static function abrir(string $caminho): ZipArchive
    {
        if ((string) @file_get_contents($caminho, length: 4) === "\xD0\xCF\x11\xE0") {
            throw new PlanilhaInvalida('A planilha tem senha ou está no formato antigo (.xls). Abra no Excel, tire a senha e salve como .xlsx.');
        }
        $zip = new ZipArchive;
        if ($zip->open($caminho, ZipArchive::RDONLY) !== true) {
            throw self::invalida();
        }
        $total = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $total += (int) ($zip->statIndex($i)['size'] ?? 0);
        }
        if ($zip->numFiles > self::MAXIMO_ARQUIVOS || $total > self::MAXIMO_ABERTO) {
            $zip->close();
            throw new PlanilhaInvalida('A planilha é grande demais depois de aberta. Copie só os dados para uma planilha nova e envie de novo.');
        }

        return $zip;
    }

    private static function invalida(): PlanilhaInvalida
    {
        return new PlanilhaInvalida('O arquivo não é uma planilha .xlsx válida.');
    }

    private static function xml(string $caminho, string $arquivo): XMLReader
    {
        $r = new XMLReader;
        if (! @$r->open("zip://{$caminho}#{$arquivo}", null, self::OPCOES_XML)) {
            throw self::invalida();
        }

        return $r;
    }

    /** Avança no XML. Planilha de verdade não declara tipos (DTD): quem declara quer esticar ou ler arquivos do servidor. */
    private static function avancar(XMLReader $r): bool
    {
        $tem = @$r->read();
        if ($tem && $r->nodeType === XMLReader::DOC_TYPE) {
            throw self::invalida();
        }

        return $tem;
    }

    /** @return list<string> */
    private static function textosCompartilhados(string $caminho): array
    {
        $r = self::xml($caminho, 'xl/sharedStrings.xml');
        $textos = [];
        $atual = null;
        while (self::avancar($r)) {
            if ($r->nodeType === XMLReader::ELEMENT && $r->localName === 'si') {
                $atual = '';
                if ($r->isEmptyElement) {
                    $textos[] = '';
                }
            } elseif ($r->nodeType === XMLReader::ELEMENT && $r->localName === 't' && $atual !== null) {
                $atual .= $r->readString();
            } elseif ($r->nodeType === XMLReader::END_ELEMENT && $r->localName === 'si') {
                $textos[] = (string) $atual;
                $atual = null;
                if (count($textos) > self::MAXIMO_CELULAS) {
                    throw self::grandeDemais();
                }
            }
        }

        return $textos;
    }

    private static function grandeDemais(): PlanilhaInvalida
    {
        return new PlanilhaInvalida('A planilha passa do limite de '.number_format(self::MAXIMO_LINHAS, 0, ',', '.').' linhas. Divida em duas e envie uma de cada vez.');
    }

    /** @return list<array{0: string, 1: string}> nome da aba e caminho do XML, na ordem do arquivo */
    private static function listaDeAbas(ZipArchive $zip): array
    {
        $ler = fn (string $nome) => ($t = (string) $zip->getFromName($nome, 1000000)) !== '' && ! str_contains($t, '<!DOCTYPE') ? @simplexml_load_string($t, options: self::OPCOES_XML) : false;
        $wb = $ler('xl/workbook.xml');
        $rels = $ler('xl/_rels/workbook.xml.rels');
        if (! $wb || ! $rels) {
            throw self::invalida();
        }
        $alvo = [];
        foreach ($rels->Relationship as $rel) {
            $alvo[(string) $rel['Id']] = ltrim(str_replace('/xl/', '', (string) $rel['Target']), '/');
        }
        $abas = [];
        foreach ($wb->sheets->sheet as $s) {
            $id = (string) ($s->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'] ?? '');
            if (isset($alvo[$id])) {
                $abas[] = [(string) $s['name'], 'xl/'.$alvo[$id]];
            }
        }

        return $abas;
    }

    private static function coluna(string $ref): int
    {
        $letras = preg_replace('/\d+/', '', $ref);
        $n = 0;
        foreach (str_split((string) $letras) as $c) {
            $n = $n * 26 + (ord($c) - 64);
        }

        return $n - 1;
    }

    /**
     * Linhas e colunas além do limite só passam se estiverem vazias (o Excel guarda a formatação delas).
     *
     * @param  list<string>  $textos
     * @return list<list<mixed>>
     */
    private static function lerAba(string $caminho, string $arquivo, array $textos): array
    {
        $r = self::xml($caminho, $arquivo);
        $celulas = 0;
        $matriz = [];
        $linha = -1;
        $col = 0;
        $tipo = '';
        $valor = null;
        $dentro = false;
        while (self::avancar($r)) {
            if ($r->nodeType === XMLReader::ELEMENT) {
                if ($r->localName === 'row') {
                    $linha = ((int) $r->getAttribute('r') ?: $linha + 2) - 1;
                    $col = 0;
                } elseif ($r->localName === 'c') {
                    $ref = (string) $r->getAttribute('r');
                    $col = $ref !== '' ? self::coluna($ref) : $col + 1;
                    $tipo = (string) $r->getAttribute('t');
                    $valor = null;
                    $dentro = ! $r->isEmptyElement;
                } elseif ($dentro && ($r->localName === 'v' || $r->localName === 't')) {
                    $valor = ($valor ?? '').$r->readString();
                }
            } elseif ($r->nodeType === XMLReader::END_ELEMENT && $r->localName === 'c' && $dentro) {
                $v = match ($tipo) {
                    's' => $textos[(int) $valor] ?? '',
                    'inlineStr', 'str' => (string) $valor,
                    'b' => $valor === '1',
                    // Fórmula com erro (#N/D, #REF!): é como se a célula estivesse vazia.
                    'e' => null,
                    default => $valor === null || $valor === '' ? null : (is_numeric($valor) ? (float) $valor : $valor),
                };
                if ($v !== null && $v !== '' && $col >= 0 && $col < self::MAXIMO_COLUNAS) {
                    if ($linha >= self::MAXIMO_LINHAS || ++$celulas > self::MAXIMO_CELULAS) {
                        throw self::grandeDemais();
                    }
                    $matriz[$linha][$col] = $v;
                }
                $dentro = false;
            }
        }
        if (! $matriz) {
            return [];
        }
        $resultado = [];
        $ultima = max(array_keys($matriz));
        for ($i = 0; $i <= $ultima; $i++) {
            $l = $matriz[$i] ?? [];
            $resultado[] = $l ? array_replace(array_fill(0, max(array_keys($l)) + 1, null), $l) : [];
        }

        return $resultado;
    }
}
