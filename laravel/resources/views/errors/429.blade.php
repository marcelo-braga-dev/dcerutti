@extends('errors.layout')
@section('codigo', 'Muitas tentativas')
@section('titulo', 'Vamos com calma')
@section('texto', 'Foram muitas tentativas seguidas. Espere um minuto e tente de novo.')
@section('botoes')<a class="principal" href="javascript:history.back()">Voltar</a>@endsection
