#!/usr/bin/env bash
# Atualiza a versão Laravel na VPS: bash laravel/deploy/deploy.sh (como root ou como dcerutti).
# Tudo roda como o usuário de sistema `dcerutti` (B-10), dono dos arquivos.
set -euo pipefail
cd "$(dirname "$0")/.."  # pasta laravel/
if [ "$(id -un)" != dcerutti ]; then exec sudo -u dcerutti -H env PATH=/opt/node-22/bin:/usr/local/bin:/usr/bin:/bin bash deploy/deploy.sh "$@"; fi
git -C .. pull --ff-only
composer install --no-dev --optimize-autoloader --no-interaction
npm ci
NODE_OPTIONS=--max-old-space-size=1536 npm run build
php artisan down --retry=15 || true
php artisan migrate --force
php artisan optimize        # config, rotas, views e eventos em cache
php artisan up
php artisan queue:restart   # a fila (PM2) recarrega o código novo depois do job atual
echo "Deploy concluído: $(git -C .. rev-parse --short HEAD)"
