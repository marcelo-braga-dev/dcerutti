# Projeto

O sistema é só o app **Laravel 13 + Inertia 3 + React 19 + MUI**, na pasta `laravel/` (instruções em `laravel/CLAUDE.md`). A versão antiga em Next.js foi removida em 30/11/2026; o histórico dela fica no git. A raiz guarda só a documentação (`docs/`), o CI (`.github/`) e, fora do git, `armazenamento/` (fotos e arquivos enviados, lidos pelo Laravel em `ARMAZENAMENTO_DIR`) e `backup/`.

# Desenvolvimento

Tudo a partir de `laravel/`, com o Sail (app em http://localhost:8000, MySQL na porta 3308):

- `./vendor/bin/sail artisan test --compact` · `vendor/bin/pint --dirty --format agent`
- `NODE_OPTIONS=--max-old-space-size=1536 npx tsc --noEmit -p .` · `NODE_OPTIONS=--max-old-space-size=1536 npm run build`
- Testes ponta a ponta: `npm run test:e2e` (precisa do app rodando e de `SEED_SENHA` no `laravel/.env`). Não rode o build enquanto o e2e roda: os arquivos trocam no meio.

# Servidor

O servidor (`/www/wwwroot/dcerutti/site`, dcerutti.com.br) é de **desenvolvimento e teste**, não de produção; os dados no banco são de teste. O app roda como o usuário de sistema `dcerutti` (dono dos arquivos), com o Node em `/opt/node-22` e o PHP-FPM próprio (`laravel/deploy/php-fpm-dcerutti.conf`). Atualizar: `bash laravel/deploy/deploy.sh` (pull, composer, npm, build, migrations e cache, tudo como `dcerutti`). Conferir: `bash laravel/deploy/verificar.sh`. A virada do nginx para o Laravel segue o roteiro em `docs/29-migracao-laravel.md`.
