<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroNegocio;
use App\Models\WhatsAppMidia;
use finfo;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Imagick;
use ImagickException;

/** Arquivos das conversas: pasta privada, tipo conferido pelo conteúdo e nome que não vem de fora. */
class Midias
{
    /** Tipos aceitos → extensão. HTML, SVG e executáveis ficam de fora. */
    private const ACEITOS = [
        'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif',
        'audio/ogg' => 'ogg', 'application/ogg' => 'ogg', 'audio/mpeg' => 'mp3', 'audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'audio/aac' => 'aac', 'audio/amr' => 'amr', 'audio/x-hx-aac-adts' => 'aac',
        'video/mp4' => 'mp4', 'video/3gpp' => '3gp', 'video/quicktime' => 'mov', 'application/pdf' => 'pdf', 'text/plain' => 'txt', 'text/csv' => 'csv',
        'application/msword' => 'doc', 'application/vnd.ms-excel' => 'xls', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx', 'application/zip' => 'zip',
    ];

    /** Tipo da mensagem pelo conteúdo. Vídeo que o WhatsApp não toca vai como documento. */
    public static function tipoDe(string $dados): string
    {
        $tipo = (new finfo(FILEINFO_MIME_TYPE))->buffer($dados) ?: '';

        return match (true) {
            str_starts_with($tipo, 'image/') => 'imagem', $tipo === 'video/mp4' => 'video', str_starts_with($tipo, 'audio/'), $tipo === 'application/ogg' => 'audio', default => 'documento',
        };
    }

    /** O WhatsApp mostra JPG e PNG: foto em WebP ou GIF vira JPG, com até 1600 px. */
    public static function fotoParaEnvio(string $dados): string
    {
        try {
            $img = new Imagick;
            $img->readImageBlob($dados);
            if (in_array($img->getImageFormat(), ['JPEG', 'PNG'], true) && strlen($dados) < 4_000_000) {
                return $dados;
            }
            $img->setIteratorIndex(0);
            $img = $img->getImage();
            $img->setImageBackgroundColor('white');
            $img = $img->mergeImageLayers(Imagick::LAYERMETHOD_FLATTEN);
            if (max($img->getImageWidth(), $img->getImageHeight()) > 1600) {
                $img->thumbnailImage(1600, 1600, true);
            }
            $img->setImageFormat('jpeg');
            $img->setImageCompressionQuality(85);

            return $img->getImageBlob();
        } catch (ImagickException) {
            throw new ErroNegocio('Não foi possível ler esta foto. Tente outra.');
        }
    }

    /** Áudio gravado no navegador (WebM no Chrome, MP4 no Safari) vira OGG Opus, o formato de mensagem de voz. Até 5 minutos. */
    public static function vozParaEnvio(string $caminho): string
    {
        $saida = tempnam(sys_get_temp_dir(), 'voz');
        try {
            $r = Process::timeout(40)->run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file', '-i', $caminho, '-t', '300', '-vn', '-map_metadata', '-1', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-f', 'ogg', $saida]);
            $dados = $r->successful() ? (string) file_get_contents($saida) : '';
        } catch (ProcessTimedOutException) {
            $dados = '';
        } finally {
            @unlink($saida);
        }

        return $dados !== '' ? $dados : throw new ErroNegocio('Não foi possível preparar o áudio. Grave de novo.');
    }

    /**
     * Duração e desenho do som (40 alturas de 0 a 100), para o áudio aparecer na conversa como no celular.
     *
     * @return array{segundos: ?int, ondas: ?list<int>}
     */
    private static function som(string $caminho): array
    {
        $nada = ['segundos' => null, 'ondas' => null];
        try {
            $r = Process::timeout(30)->run(['ffmpeg', '-v', 'error', '-nostdin', '-protocol_whitelist', 'file', '-i', $caminho, '-t', '900', '-vn', '-ac', '1', '-ar', '1000', '-f', 'u8', '-']);
        } catch (ProcessTimedOutException) {
            return $nada;
        }
        $amostras = $r->successful() ? $r->output() : '';
        if (strlen($amostras) < 40) {
            return $nada;
        }
        $picos = array_map(fn (string $parte) => max(array_map(fn (int $b) => abs($b - 128), unpack('C*', $parte) ?: [128])), str_split($amostras, (int) ceil(strlen($amostras) / 40)));
        $maior = max(1, ...$picos);

        return ['segundos' => max(1, (int) round(strlen($amostras) / 1000)), 'ondas' => array_map(fn (int $p) => (int) round($p / $maior * 100), $picos)];
    }

    /** @return array{caminho: string, tipoReal: string, tamanho: int, segundos?: ?int, ondas?: ?list<int>}|null null = tipo recusado */
    public static function guardar(string $dados): ?array
    {
        $tipo = (new finfo(FILEINFO_MIME_TYPE))->buffer($dados) ?: '';
        if (! isset(self::ACEITOS[$tipo])) {
            return null;
        }
        $caminho = 'whatsapp/'.now()->format('Y-m').'/'.Str::uuid().'.'.self::ACEITOS[$tipo];
        Storage::disk('local')->put($caminho, $dados);

        $tipo = $tipo === 'application/ogg' ? 'audio/ogg' : $tipo;

        return ['caminho' => $caminho, 'tipoReal' => $tipo, 'tamanho' => strlen($dados), ...(str_starts_with($tipo, 'audio/') ? self::som(Storage::disk('local')->path($caminho)) : [])];
    }

    public static function abreNaTela(?string $tipo): bool
    {
        return (bool) preg_match('#^(image|audio|video)/#', (string) $tipo);
    }

    public static function apagar(?WhatsAppMidia $m): void
    {
        if (! $m) {
            return;
        }
        if ($m->caminho) {
            Storage::disk('local')->delete($m->caminho);
        }
        $m->update(['situacao' => 'apagada', 'caminho' => null]);
    }
}
