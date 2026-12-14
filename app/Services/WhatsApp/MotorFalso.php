<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroMotorWhatsApp;

/** Motor sem WhatsApp, para os testes e o ambiente local (WHATSAPP_MOTOR=falso): guarda o que seria enviado. */
class MotorFalso implements Motor
{
    /** @var list<array{jid: string, tipo: string, texto: ?string, chave: string}> */
    public array $enviadas = [];

    /** Erros que os próximos envios lançam, na ordem. @var list<ErroMotorWhatsApp> */
    public array $falhas = [];

    public ?string $jid = null;

    public bool $fora = false;

    /** @var list<array{jid: string, ultimaEm: string}> */
    public array $recentes = [];

    /** @var list<array<string, mixed>> */
    public array $historico = [];

    /** @var list<string> */
    public array $lidas = [];

    /** Foto de perfil que os contatos têm; `null` = sem foto. */
    public ?string $foto = null;

    public int $fotosPedidas = 0;

    public string $arquivo = "%PDF-1.4\n%fim";

    private function enviar(string $jid, string $tipo, ?string $texto, string $chave): string
    {
        if ($f = array_shift($this->falhas)) {
            throw $f;
        }
        foreach ($this->enviadas as $i => $e) {
            if ($e['chave'] === $chave) {
                return 'FALSO'.substr(sha1($chave), 0, 16);
            }
        }
        $this->enviadas[] = ['jid' => $jid, 'tipo' => $tipo, 'texto' => $texto, 'chave' => $chave];

        return 'FALSO'.substr(sha1($chave), 0, 16);
    }

    public function criarAparelho(string $aparelho): void {}

    public function qr(string $aparelho): array
    {
        return ['png' => (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC'), 'segundos' => 30];
    }

    public function situacao(string $aparelho): array
    {
        if ($this->fora) {
            throw new ErroMotorWhatsApp('O serviço de WhatsApp não respondeu.', true);
        }

        return ['conectado' => (bool) $this->jid, 'logado' => (bool) $this->jid, 'jid' => $this->jid];
    }

    public function sair(string $aparelho): void
    {
        $this->jid = null;
    }

    public function enviarTexto(string $aparelho, string $jid, string $texto, string $chave, ?string $respondeA = null): string
    {
        return $this->enviar($jid, 'texto', $texto, $chave);
    }

    public function enviarArquivo(string $aparelho, string $jid, string $tipo, string $caminho, string $nome, ?string $legenda, string $chave): string
    {
        return $this->enviar($jid, $tipo, $legenda, $chave);
    }

    public function baixar(string $aparelho, string $jid, string $externoId): array
    {
        return ['dados' => $this->arquivo, 'nome' => null];
    }

    public function foto(string $aparelho, string $jid, ?string $codigoAtual = null): ?array
    {
        $this->fotosPedidas++;

        return $this->foto === null ? null : ['codigo' => sha1($this->foto), 'dados' => sha1($this->foto) === $codigoAtual ? null : $this->foto];
    }

    public function marcarLida(string $aparelho, string $jid, string $externoId): void
    {
        $this->lidas[] = $externoId;
    }

    public function conversasRecentes(string $aparelho): array
    {
        return $this->recentes;
    }

    public function mensagensDesde(string $aparelho, string $jid, string $desde): array
    {
        return $this->historico;
    }
}
