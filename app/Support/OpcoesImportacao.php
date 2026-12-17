<?php

namespace App\Support;

use App\Enums\ModoImportacao;
use DateTimeInterface;

/** Como importar a planilha de estoque: o modo e o que ela pode mudar. Sem nada escolhido, vale o modo mais seguro. */
final readonly class OpcoesImportacao
{
    public function __construct(
        public ModoImportacao $modo = ModoImportacao::Atualizacao,
        public bool $estoque = true,
        public bool $precos = true,
        public bool $novos = true,
        public bool $custos = true,
        public bool $marcas = true,
        public bool $gestor = true,
        /** Descontar o que o site vendeu depois que a planilha foi gerada. */
        public bool $vendas = true,
        public ?DateTimeInterface $geradaEm = null,
    ) {}

    /** Da tela: modo desconhecido vira atualização, que não mexe no que está fora da planilha. Corrigir é sempre com o estoque. */
    public static function de(mixed $modo, mixed $opcoes = [], bool $gestor = true, ?DateTimeInterface $geradaEm = null): self
    {
        $o = is_array($opcoes) ? $opcoes : [];
        $liga = fn (string $k): bool => filter_var($o[$k] ?? true, FILTER_VALIDATE_BOOL);

        $modo = is_string($modo) ? ModoImportacao::tryFrom($modo) ?? ModoImportacao::Atualizacao : ModoImportacao::Atualizacao;

        return new self($modo, $modo->corrige() || $liga('estoque'), $liga('precos'), $liga('novos'), $liga('custos'), $liga('marcas'), $gestor, $liga('vendas'), $geradaEm);
    }

    public function com(?DateTimeInterface $geradaEm): self
    {
        return new self($this->modo, $this->estoque, $this->precos, $this->novos, $this->custos, $this->marcas, $this->gestor, $this->vendas, $geradaEm);
    }

    /** Para o relatório por referência. O preço começa desligado: ele costuma ser mais velho que o do site. */
    public function paraCadastro(): self
    {
        return $this->modo === ModoImportacao::Cadastro ? $this : new self(ModoImportacao::Cadastro, false, false, $this->novos, $this->custos, $this->marcas, $this->gestor, $this->vendas, $this->geradaEm);
    }

    /** @return array{estoque: bool, precos: bool, novos: bool, custos: bool, marcas: bool, vendas: bool} */
    public function paraTela(): array
    {
        return ['estoque' => $this->estoque, 'precos' => $this->precos, 'novos' => $this->novos, 'custos' => $this->custos, 'marcas' => $this->marcas, 'vendas' => $this->vendas];
    }
}
