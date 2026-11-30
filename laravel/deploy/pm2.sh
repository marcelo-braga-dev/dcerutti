#!/usr/bin/env bash
# PM2 do app (PHP-FPM, fila e agendador), como o usuário de sistema `dcerutti` (B-10).
# Uso (como root): bash laravel/deploy/pm2.sh ls | logs dcerutti-php | reload laravel/deploy/ecosystem.config.cjs | save
set -euo pipefail
cd "$(dirname "$0")/../.."  # raiz do projeto, para os caminhos relativos funcionarem
exec sudo -u dcerutti -H env PATH=/www/server/php/84/bin:/opt/node-22/bin:/usr/local/bin:/usr/bin:/bin pm2 "$@"
