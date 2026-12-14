<?php

namespace App\Services\WhatsApp;

use App\Jobs\AtualizarFotoContato;
use App\Models\WhatsAppConversa;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Imagick;
use ImagickException;

/** A foto que o contato usa no WhatsApp (docs/33): cópia pequena em pasta privada, conferida uma vez por dia. */
class FotosContato
{
    private const LADO = 480;

    /** Pede a foto se a última conferência tem mais de um dia. Duas telas abertas pedem uma vez só. */
    public static function pedir(WhatsAppConversa $c): void
    {
        $ontem = now()->subDay();
        if ($c->tipoContato === 'nao_cliente' || $c->fotoConferidaEm > $ontem) {
            return;
        }
        // Sem mexer em atualizadoEm: conferir a foto não é novidade na conversa.
        $n = WhatsAppConversa::query()->toBase()->where('id', $c->id)->where(fn ($q) => $q->whereNull('fotoConferidaEm')->orWhere('fotoConferidaEm', '<=', $ontem))
            ->update(['fotoConferidaEm' => now()->format('Y-m-d H:i:s.v')]);
        if ($n) {
            AtualizarFotoContato::dispatch($c->id);
        }
    }

    public function atualizar(Motor $motor, WhatsAppConversa $c): void
    {
        $r = $motor->foto($c->conexao->dispositivo, $c->contatoJid, $c->foto ? $c->fotoCodigo : null);
        if (! $r) {
            $this->trocar($c, null, null);

            return;
        }
        if ($r['dados'] === null) {
            return;
        }
        $imagem = $this->reduzir($r['dados']);
        if ($imagem === null) {
            return;
        }
        $caminho = 'whatsapp/contatos/'.Str::uuid().'.webp';
        Storage::disk('local')->put($caminho, $imagem);
        $this->trocar($c, $caminho, mb_substr($r['codigo'], 0, 80));
    }

    /** Tira a foto do painel: a pessoa ficou sem foto ou não é cliente. */
    public function trocar(WhatsAppConversa $c, ?string $caminho, ?string $codigo): void
    {
        $antiga = $c->foto;
        if ($antiga === $caminho) {
            return;
        }
        $c->update(['foto' => $caminho, 'fotoCodigo' => $codigo]);
        if ($antiga) {
            Storage::disk('local')->delete($antiga);
        }
    }

    /** Refeita aqui: o que não for imagem de verdade não é guardado. */
    private function reduzir(string $dados): ?string
    {
        try {
            $img = new Imagick;
            $img->readImageBlob($dados);
            $img->cropThumbnailImage(min(self::LADO, $img->getImageWidth()), min(self::LADO, $img->getImageHeight()));
            $img->stripImage();
            $img->setImageFormat('webp');
            $img->setImageCompressionQuality(82);

            return $img->getImageBlob();
        } catch (ImagickException) {
            return null;
        }
    }
}
