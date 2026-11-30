#!/usr/bin/env bash
# Roda um comando do projeto como o usuário de sistema `dcerutti` (B-10), com o PHP 8.4 e o Node em /opt/node-22.
# Uso (como root): bash laravel/deploy/app.sh php artisan migrate:status | bash laravel/deploy/app.sh npm run build
set -euo pipefail
cd "$(dirname "$0")/.."  # pasta laravel/
exec sudo -u dcerutti -H env PATH=/www/server/php/84/bin:/opt/node-22/bin:/usr/local/bin:/usr/bin:/bin "$@"
