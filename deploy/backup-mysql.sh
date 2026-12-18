#!/usr/bin/env bash
# Backup diário do banco e dos arquivos (cron do root, às 3h). À mão, como root: bash deploy/backup-mysql.sh
# Credenciais do banco em /root/.my.cnf ([mysqldump] user=... password=...).
#
# Variáveis (opcionais): BANCO=dcerutti · BACKUP_REMOTO=remoto:pasta (destino fora do servidor, pelo rclone).
set -euo pipefail
export HOME=/root # o /root/.my.cnf vale mesmo quando o agendador não informa a pasta
umask 077 # os dumps têm dados pessoais e senhas cifradas: só o root lê
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
BANCO="${BANCO:-dcerutti}"
DIR=/var/backups/dcerutti
DIA="$(date +%F)"
GUARDAR=7
mkdir -p "$DIR"; chmod 700 "$DIR"
exec 9>"$DIR/.em-uso"; flock -n 9 || { echo "$(date '+%F %T') ERRO: outro backup está rodando." >&2; exit 1; }
trap 'rm -f "$DIR"/*.parte; echo "$(date "+%F %T") ERRO: o backup NÃO terminou." >&2' ERR

# Escreve em .parte e só troca o nome depois de conferir: backup pela metade nunca parece pronto.
mysqldump --single-transaction --routines "$BANCO" | gzip > "$DIR/banco.parte"
gunzip -c "$DIR/banco.parte" | tail -1 | grep -q 'Dump completed'
mv -f "$DIR/banco.parte" "$DIR/$BANCO-$DIA.sql.gz"

# Fotos e vídeos da loja (storage/app/public); planilhas e arquivos das conversas do WhatsApp (docs/33). A sessão do WhatsApp fica de fora
# de propósito: quem a copia usa o número. Se o servidor se perder, é só ler o QR code de novo.
tar -cf "$DIR/arquivos.parte" -C "$RAIZ" storage/app
tar -tf "$DIR/arquivos.parte" >/dev/null
mv -f "$DIR/arquivos.parte" "$DIR/$BANCO-fotos-$DIA.tar"

if [ -n "${BACKUP_REMOTO:-}" ] && command -v rclone >/dev/null; then
  rclone copy "$DIR/$BANCO-$DIA.sql.gz" "$BACKUP_REMOTO/diario/"
  rclone copy "$DIR/$BANCO-fotos-$DIA.tar" "$BACKUP_REMOTO/diario/"
  echo "$(date '+%F %T') backup de $BANCO pronto e enviado para $BACKUP_REMOTO"
else
  echo "$(date '+%F %T') backup de $BANCO pronto (só neste disco: falta BACKUP_REMOTO)"
fi

# Ficam os últimos 7 de cada tipo, pela contagem e não pela idade: se o backup parar, os antigos não somem.
# Só os diários (nome com a data); preservado/ e as cópias avulsas nunca entram.
for tipo in "$BANCO-20??-??-??.sql.gz" "$BANCO-fotos-20??-??-??.tar"; do
  find "$DIR" -maxdepth 1 -type f -name "$tipo" | sort -r | tail -n +$((GUARDAR + 1)) | while read -r velho; do rm -f -- "$velho"; done
done
