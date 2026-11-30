@extends('errors.layout')
@section('codigo', 'Erro 500')
@section('titulo', 'Algo deu errado do nosso lado')
@section('texto', 'Já registramos o problema. Tente de novo em instantes; se continuar, fale com a loja pelo WhatsApp.')
@section('botoes')<a class="principal" href="javascript:location.reload()">Tentar de novo</a><a class="secundario" href="/">Ir para o início</a>@endsection
