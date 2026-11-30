#!/usr/bin/env bash
# Confere o servidor antes da virada: versão do PHP, extensões, permissões, .env e a fila/agendador.
set -uo pipefail
cd "$(dirname "$0")/.."
falhou=0
ok() { echo "  ✓ $1"; }
erro() { echo "  ✗ $1"; falhou=1; }
echo "PHP"
php -r 'exit(version_compare(PHP_VERSION, "8.3", ">=") ? 0 : 1);' && ok "PHP $(php -r 'echo PHP_VERSION;')" || erro "PHP 8.3 ou mais novo"
for e in pdo_mysql mbstring intl zip xml simplexml xmlreader imagick bcmath curl; do php -m 2>/dev/null | grep -i "^$e$" >/dev/null && ok "$e" || erro "extensão $e"; done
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
grep -q '^MAIL_MAILER=smtp' .env 2>/dev/null && ok "e-mail por SMTP" || erro "MAIL_MAILER=smtp (redefinir senha e avisos da equipe)"
grep -q '^LOG_STACK=daily' .env 2>/dev/null && ok "log diário com rotação" || erro "LOG_STACK=daily (o log único enche o disco)"
grep -q '^APP_URL=https://' .env 2>/dev/null && [ -f public/build/manifest.json ] && ok "build do front gerado" || erro "rode o deploy (falta public/build ou APP_URL com https)"
echo "Pagamento online"
grep -q '^QUEUE_CONNECTION=\(database\|redis\)' .env 2>/dev/null && ok "fila em database/redis (o aviso do Mercado Pago responde na hora)" || erro "QUEUE_CONNECTION=database (com sync o aviso espera a consulta à API)"
grep -q '^MP_ACCESS_TOKEN=.\+' .env 2>/dev/null && ! grep -q '^MP_ACCESS_TOKEN=TEST-' .env && ok "MP_ACCESS_TOKEN (credencial de produção)" || erro "MP_ACCESS_TOKEN de produção (não use a de teste, TEST-…)"
grep -q '^MP_WEBHOOK_SECRET=.\+' .env 2>/dev/null && ok "MP_WEBHOOK_SECRET" || erro "MP_WEBHOOK_SECRET (a chave secreta dos avisos, no painel do Mercado Pago)"
grep -q '^MP_AMBIENTE=producao' .env 2>/dev/null && ok "MP_AMBIENTE=producao" || erro "MP_AMBIENTE=producao (avisos de teste são ignorados e avisados)"
grep -q '^APP_URL=https://' .env 2>/dev/null && ok "APP_URL com https (endereço do aviso e da volta do checkout)" || erro "APP_URL precisa começar com https://"
command -v pm2 >/dev/null && pm2 jlist 2>/dev/null | grep -q '"name":"dcerutti-fila"' && ok "PM2: fila rodando" || erro "PM2: dcerutti-fila (pm2 start deploy/ecosystem.config.cjs)"
command -v pm2 >/dev/null && pm2 jlist 2>/dev/null | grep -q '"name":"dcerutti-agenda"' && ok "PM2: agendador rodando (conciliação a cada 10 min)" || erro "PM2: dcerutti-agenda"
echo
[ $falhou = 0 ] && echo "Tudo certo." || { echo "Corrija os itens com ✗."; exit 1; }
