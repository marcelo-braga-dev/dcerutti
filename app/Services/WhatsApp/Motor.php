<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroMotorWhatsApp;

/**
 * O que o painel precisa do WhatsApp, sem saber quem atende por trás (docs/33). Hoje é o GOWA (MotorGowa); a API
 * oficial entraria como outra implementação. Todo método pode lançar ErroMotorWhatsApp.
 *
 * @throws ErroMotorWhatsApp
 */
interface Motor
{
    public function criarAparelho(string $aparelho): void;

    /** Imagem PNG do QR code, e por quantos segundos vale. @return array{png: string, segundos: int} */
    public function qr(string $aparelho): array;

    /** @return array{conectado: bool, logado: bool, jid: ?string} */
    public function situacao(string $aparelho): array;

    public function sair(string $aparelho): void;

    /** Envia e devolve o código da mensagem no WhatsApp. A mesma chave nunca gera duas mensagens. */
    public function enviarTexto(string $aparelho, string $jid, string $texto, string $chave, ?string $respondeA = null): string;

    /** `tipo`: imagem, video, audio, voz (áudio gravado na hora) ou documento. */
    public function enviarArquivo(string $aparelho, string $jid, string $tipo, string $caminho, string $nome, ?string $legenda, string $chave): string;

    /** @return array{dados: string, nome: ?string} */
    public function baixar(string $aparelho, string $jid, string $externoId): array;

    /**
     * Foto de perfil do contato. `null`: não tem ou esconde. `dados` nulo: continua a mesma de `$codigoAtual`.
     *
     * @return array{codigo: string, dados: ?string}|null
     */
    public function foto(string $aparelho, string $jid, ?string $codigoAtual = null): ?array;

    public function marcarLida(string $aparelho, string $jid, string $externoId): void;

    /** Conversas com movimento recente. @return list<array{jid: string, ultimaEm: string}> */
    public function conversasRecentes(string $aparelho): array;

    /** Mensagens de uma conversa desde um horário, no mesmo formato dos avisos. @return list<array<string, mixed>> */
    public function mensagensDesde(string $aparelho, string $jid, string $desde): array;
}
