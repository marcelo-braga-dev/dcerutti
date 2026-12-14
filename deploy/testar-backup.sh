#!/usr/bin/env bash
# Prova que o backup restaura (docs/31, O6): carrega o último dump num banco à parte, compara as contagens com o banco em
# uso, confere o arquivo das fotos e apaga a cópia. Rode uma vez por mês e antes da virada (como root, com /root/.my.cnf).
#   BANCO=dcerutti  DIR=/var/backups/dcerutti  bash deploy/testar-backup.sh
set -euo pipefail
# O mesmo usuário do backup; ele só pode criar bancos com nome começando em test_.
umask 077
CRED="$(mktemp)"; trap 'rm -f "$CRED"' EXIT
sed 's/^\[mysqldump\]/[client]/' /root/.my.cnf > "$CRED"
mysql() { command mysql --defaults-extra-file="$CRED" "$@"; }
BANCO="${BANCO:-dcerutti}"
DIR="${DIR:-/var/backups/dcerutti}"
TESTE="test_${BANCO}_restauracao"
DUMP="$(ls -1t "$DIR/$BANCO"-2*.sql.gz 2>/dev/null | head -1 || true)"
[ -n "$DUMP" ] || { echo "✗ nenhum backup do banco em $DIR (rode deploy/backup-mysql.sh)"; exit 1; }
echo "Backup: $DUMP ($(du -h "$DUMP" | cut -f1), de $(date -r "$DUMP" '+%d/%m/%Y %H:%M'))"

mysql -e "DROP DATABASE IF EXISTS \`$TESTE\`; CREATE DATABASE \`$TESTE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
trap 'mysql -e "DROP DATABASE IF EXISTS \`$TESTE\`;"; rm -f "$CRED"' EXIT
inicio=$(date +%s)
gunzip -c "$DUMP" | mysql "$TESTE"
echo "✓ restaurado em $(( $(date +%s) - inicio )) s"

falhou=0
for t in pedido pedido_item cliente produto variante cobranca pagamento user whatsapp_conversa whatsapp_mensagem; do
  copia=$(mysql -N -e "SELECT COUNT(*) FROM \`$TESTE\`.\`$t\`" 2>/dev/null || echo "?")
  atual=$(mysql -N -e "SELECT COUNT(*) FROM \`$BANCO\`.\`$t\`" 2>/dev/null || echo "?")
  # O banco em uso pode ter crescido desde o backup: a cópia não pode ter MAIS linhas nem estar vazia.
  problema=0
  if [ "$copia" = "?" ]; then problema=1
  elif [ "$atual" != "?" ] && [ "$copia" -gt "$atual" ]; then problema=1
  elif [ "$copia" = 0 ] && [ "$atual" != 0 ]; then problema=1
  fi
  if [ $problema = 1 ]; then echo "  ✗ $t: cópia $copia, em uso $atual"; falhou=1; else echo "  ✓ $t: cópia $copia, em uso $atual"; fi
done

FOTOS="$(ls -1t "$DIR/$BANCO"-fotos-*.tar 2>/dev/null | head -1 || true)"
if [ -n "$FOTOS" ]; then
  tar -tf "$FOTOS" >/dev/null && echo "✓ fotos: $(tar -tf "$FOTOS" | grep -c '\.webp$') arquivos em $FOTOS" || { echo "✗ arquivo das fotos corrompido: $FOTOS"; falhou=1; }
else
  echo "✗ nenhum backup das fotos em $DIR"; falhou=1
fi
echo
[ $falhou = 0 ] && echo "Backup confere: dá para restaurar." || { echo "Backup com problema: corrija antes de seguir."; exit 1; }
