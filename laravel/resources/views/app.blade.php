<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    {{-- D-09: catálogo privado, nenhuma página é indexada (o robots.txt diz o mesmo). --}}
    <meta name="robots" content="noindex, nofollow">
    {{-- Ícone de app e cor da barra do navegador (docs/31, L7). --}}
    <meta name="theme-color" content="#2e2520">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="apple-touch-icon" href="/icones/apple-touch-icon.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/icones/icone-192.png">
    {{-- Prévia de link (WhatsApp, Instagram) nas páginas públicas: o controller passa `og` para a view (docs/29, 3.6). --}}
    @isset($og)
        <meta property="og:title" content="{{ $og['titulo'] }}">
        @isset($og['descricao'])<meta property="og:description" content="{{ $og['descricao'] }}">@endisset
        @isset($og['imagem'])<meta property="og:image" content="{{ $og['imagem'] }}">@endisset
        <meta property="og:type" content="website">
    @endisset
    @viteReactRefresh
    {{-- A página atual vai junto como módulo: chega e roda antes do "load", sem esperar o import dinâmico. --}}
    @vite(['resources/js/app.tsx', "resources/js/Pages/{$page['component']}.tsx"])
    <x-inertia::head>
        <title>{{ config('app.name') }}</title>
    </x-inertia::head>
</head>
<body data-recolhido="{{ request()->cookie('menu-recolhido') === '1' ? 'true' : 'false' }}">
    <x-inertia::app />
</body>
</html>
