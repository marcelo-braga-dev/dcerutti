#!/usr/bin/env bash
# Instala o motor de WhatsApp (GOWA) como serviço próprio da loja (docs/33). Como root: bash deploy/whatsapp-instalar.sh
# Pode rodar de novo: mantém as senhas e a sessão. Para trocar a versão, mude VERSAO e SHA256 (e o título da unit),
# faça antes uma cópia de /opt/dcerutti-whatsapp/storages e teste no número de testes.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
VERSAO=10.1.0
SHA256=9e14b2fca03aac1173c5262ae5a21aacef9fb1e63221f00fdab09fbce6b3db4c
PASTA=/opt/dcerutti-whatsapp
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

curl -fsSL -o "$TMP/gowa.zip" "https://github.com/aldinokemal/go-whatsapp-web-multidevice/releases/download/v$VERSAO/whatsapp_${VERSAO}_linux_amd64.zip"
echo "$SHA256  $TMP/gowa.zip" | sha256sum -c -
python3 -I -m zipfile -e "$TMP/gowa.zip" "$TMP/gowa"

id dcerutti-wa >/dev/null 2>&1 || useradd --system --home-dir "$PASTA" --shell /usr/sbin/nologin dcerutti-wa
install -d -o dcerutti-wa -g dcerutti-wa -m 700 "$PASTA"
install -o root -g dcerutti-wa -m 750 "$TMP/gowa/linux-amd64" "$PASTA/whatsapp.novo"
mv -f "$PASTA/whatsapp.novo" "$PASTA/whatsapp"

# Senhas: criadas uma vez, no arquivo do serviço e no .env do app.
if [ ! -f "$PASTA/gateway.env" ]; then
  SITE="$(grep '^APP_URL=' "$RAIZ/.env" | cut -d= -f2- | tr -d '"')"
  SENHA="$(openssl rand -hex 24)"; SEGREDO="$(openssl rand -hex 32)"
  ( umask 077; printf 'APP_BASIC_AUTH=dcerutti:%s\nWHATSAPP_WEBHOOK=%s/api/whatsapp/aviso\nWHATSAPP_WEBHOOK_SECRET=%s\n' "$SENHA" "${SITE%/}" "$SEGREDO" > "$PASTA/gateway.env" )
  sed -i '/^WHATSAPP_\(URL\|USUARIO\|SENHA\|SEGREDO\)=/d' "$RAIZ/.env"
  printf '\nWHATSAPP_URL=http://127.0.0.1:3020\nWHATSAPP_USUARIO=dcerutti\nWHATSAPP_SENHA=%s\nWHATSAPP_SEGREDO=%s\n' "$SENHA" "$SEGREDO" >> "$RAIZ/.env"
fi
install -m 644 "$RAIZ/deploy/whatsapp.service" /etc/systemd/system/dcerutti-whatsapp.service
install -o root -g root -m 755 "$RAIZ/deploy/whatsapp-limpeza.sh" /etc/cron.daily/dcerutti-whatsapp
systemctl daemon-reload
systemctl enable dcerutti-whatsapp
systemctl restart dcerutti-whatsapp
for _ in $(seq 20); do curl -fsS http://127.0.0.1:3020/health >/dev/null 2>&1 && { echo "GOWA $VERSAO no ar em 127.0.0.1:3020."; exit 0; }; sleep 1; done
echo "O serviço não respondeu: journalctl -u dcerutti-whatsapp -n 50"; exit 1
