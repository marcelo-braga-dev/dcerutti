# Projeto

O sistema é só o app **Laravel 13 + Inertia 3 + React 19 + MUI**, na pasta `laravel/` (instruções em `laravel/CLAUDE.md`). A versão antiga em Next.js foi removida em 30/11/2026; o histórico dela fica no git. A raiz guarda só a documentação (`docs/`), o CI (`.github/`) e, fora do git, `armazenamento/` (fotos e arquivos enviados, lidos pelo Laravel em `ARMAZENAMENTO_DIR`) e `backup/`.

# Desenvolvimento

Tudo a partir de `laravel/`, com o Sail (app em http://localhost:8000, MySQL na porta 3308):

- `./vendor/bin/sail artisan test --compact` · `vendor/bin/pint --dirty --format agent`
- `NODE_OPTIONS=--max-old-space-size=1536 npx tsc --noEmit -p .` · `NODE_OPTIONS=--max-old-space-size=1536 npm run build`
- Testes ponta a ponta: `npm run test:e2e` (precisa do app rodando e de `SEED_SENHA` no `laravel/.env`). Não rode o build enquanto o e2e roda: os arquivos trocam no meio.

# Servidor

O servidor (`/www/wwwroot/dcerutti/site`, dcerutti.com.br) é de **desenvolvimento e teste**, não de produção; os dados no banco são de teste. O Laravel está no ar desde 30/11/2026 (o Next foi desligado). Tudo roda como o usuário de sistema `dcerutti` (dono dos arquivos), com o PHP 8.4 do aaPanel (`/www/server/php/84`) e o Node em `/opt/node-22`. Como root, use os atalhos (senão arquivos ficam com dono root):

- `bash laravel/deploy/deploy.sh`: pull, composer, npm, build, migrations, cache e reload do PM2
- `bash laravel/deploy/app.sh <comando>` (roda em `laravel/`): ex. `bash laravel/deploy/app.sh php artisan migrate:status`
- `bash laravel/deploy/pm2.sh <comando>`: ex. `bash laravel/deploy/pm2.sh ls`, `bash laravel/deploy/pm2.sh logs dcerutti-php`
- `bash laravel/deploy/app.sh bash deploy/verificar.sh`: confere o servidor

PM2 (`laravel/deploy/ecosystem.config.cjs`): `dcerutti-php` (PHP-FPM próprio em 127.0.0.1:9084, `laravel/deploy/php-fpm-pm2.conf`, sem o php.ini do aaPanel), `dcerutti-fila` e `dcerutti-agenda`. O nginx é o vhost do aaPanel (`/www/server/panel/vhost/nginx/dcerutti.com.br.conf`, raiz em `laravel/public`). O desafio do Let's Encrypt fica em `public/.well-known` (atalho em `laravel/public/.well-known`).
