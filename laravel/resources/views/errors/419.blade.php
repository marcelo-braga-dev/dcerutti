@extends('errors.layout')
@section('codigo', 'Sessão expirada')
@section('titulo', 'Sua sessão expirou')
@section('texto', 'Por segurança, a página ficou aberta tempo demais. Volte e faça de novo; se pedir, entre na sua conta outra vez.')
@section('botoes')<a class="principal" href="javascript:history.back()">Voltar</a><a class="secundario" href="/entrar">Entrar</a>@endsection
