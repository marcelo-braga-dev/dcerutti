#!/usr/bin/env bash
# Limpeza diária do histórico interno do GOWA (docs/33, seção 8): o motor guarda tudo, inclusive de grupos, e não apaga
# nada sozinho. As conversas da loja ficam no banco do painel; aqui só sobram 30 dias. Instalado em /etc/cron.daily.
set -euo pipefail
PASTA=/opt/dcerutti-whatsapp
BANCO="$PASTA/storages/chatstorage.db"
[ -f "$BANCO" ] || exit 0
runuser -u dcerutti-wa -- python3 -I - "$BANCO" <<'PY'
import sqlite3, sys
b = sqlite3.connect(sys.argv[1], timeout=30)
b.execute("DELETE FROM messages WHERE timestamp < datetime('now', '-30 days')")
b.commit()
PY
# Fotos e áudios já copiados para o painel, e imagens de QR antigas.
find "$PASTA/statics" -type f -mtime +2 -delete 2>/dev/null || true
