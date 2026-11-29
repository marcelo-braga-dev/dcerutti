<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>@yield('titulo') · D’Cerutti</title>
    <style>
        :root { --marrom: #2e2520; --creme: #f6f2ec; --areia: #ddcdb3; --texto: #3a2e27; --suave: #76685d; }
        * { box-sizing: border-box; }
        body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: var(--creme); color: var(--texto);
               font-family: "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif; }
        main { max-width: 520px; text-align: center; }
        img { height: 52px; width: auto; margin-bottom: 32px; }
        .codigo { font-size: 13px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: #6d402a; }
        h1 { font-family: Fraunces, Georgia, serif; font-weight: 500; font-size: clamp(32px, 6vw, 44px); line-height: 1.05; margin: 10px 0 14px; color: var(--marrom); }
        p { font-size: 16px; line-height: 1.65; color: var(--suave); margin: 0 0 28px; }
        .botoes { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
        a { display: inline-flex; align-items: center; height: 50px; padding: 0 26px; border-radius: 10px; font-weight: 600; text-decoration: none; }
        .principal { background: var(--marrom); color: var(--creme); }
        .secundario { border: 1px solid #cfc2b2; color: var(--marrom); }
    </style>
</head>
<body>
<main>
    <img src="/logo-dcerutti.png" alt="D’Cerutti">
    <div class="codigo">@yield('codigo')</div>
    <h1>@yield('titulo')</h1>
    <p>@yield('texto')</p>
    <div class="botoes">@yield('botoes')</div>
</main>
</body>
</html>
