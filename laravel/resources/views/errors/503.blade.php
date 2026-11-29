@extends('errors.layout')
@section('codigo', 'Em manutenção')
@section('titulo', 'Voltamos já')
@section('texto', 'Estamos atualizando o catálogo para você. Em poucos minutos está tudo de volta: é só atualizar a página.')
@section('botoes')<a class="principal" href="javascript:location.reload()">Atualizar a página</a>@endsection
