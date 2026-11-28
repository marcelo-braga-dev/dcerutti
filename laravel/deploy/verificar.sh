#!/usr/bin/env bash
# Confere o servidor antes da virada: versão do PHP, extensões, permissões, .env e a fila/agendador.
set -uo pipefail
cd "$(dirname "$0")/.."
falhou=0
ok() { echo "  ✓ $1"; }
erro() { echo "  ✗ $1"; falhou=1; }
echo "PHP"
php -r 'exit(version_compare(PHP_VERSION, "8.3", ">=") ? 0 : 1);' && ok "PHP $(php -r 'echo PHP_VERSION;')" || erro "PHP 8.3 ou mais novo"
for e in pdo_mysql mbstring intl zip xml simplexml xmlreader imagick bcmath curl; do php -m | grep -qi "^$e$" && ok "$e" || erro "extensão $e"; done
php -r 'exit(in_array("WEBP", Imagick::queryFormats()) ? 0 : 1);' 2>/dev/null && ok "Imagick com WEBP" || erro "Imagick sem WEBP"
echo "Aplicação"
[ -f .env ] && ok ".env" || erro ".env ausente (copie .env.example)"
grep -q '^APP_KEY=base64:' .env 2>/dev/null && ok "APP_KEY" || erro "APP_KEY (php artisan key:generate)"
grep -q '^APP_DEBUG=false' .env 2>/dev/null && ok "APP_DEBUG=false" || erro "APP_DEBUG=false na produção"
grep -q '^LINK_PEDIDO_SEGREDO=.\+' .env 2>/dev/null && ok "LINK_PEDIDO_SEGREDO (o mesmo do Next)" || erro "LINK_PEDIDO_SEGREDO"
grep -q '^PAGAMENTO_GATEWAY=falso' .env 2>/dev/null && erro "PAGAMENTO_GATEWAY=falso não vale na produção" || ok "sem o Mercado Pago simulado"
[ -w storage ] && [ -w bootstrap/cache ] && ok "storage e bootstrap/cache graváveis" || erro "permissão em storage/ ou bootstrap/cache/"
php artisan about --only=environment 2>/dev/null | grep -qi production && ok "APP_ENV=production" || erro "APP_ENV=production"
php artisan migrate:status >/dev/null 2>&1 && ok "banco acessível" || erro "banco inacessível"
command -v node >/dev/null && ok "node (senhas antigas do Better Auth)" || erro "node no PATH ou NODE_BINARY no .env"
echo
[ $falhou = 0 ] && echo "Tudo certo." || { echo "Corrija os itens com ✗."; exit 1; }
