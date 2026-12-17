<?php

namespace App\Services\Fotos\Provedores;

/** Serviço de busca de imagens da web (docs/34). Para um novo, implemente e ligue em BuscaNaWeb::provedor(). */
interface ProvedorDeImagens
{
    public function nome(): string;

    /**
     * @return list<array{url: string, titulo: string, link: ?string, dominio: string, largura: int, altura: int}>
     *
     * @throws ErroNaBusca quando o serviço recusa (chave, plano, cota)
     */
    public function buscar(string $consulta, int $quantas = 20): array;
}
