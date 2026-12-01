#!/usr/bin/env bash
# Sobe N ambientes totalmente isolados (banco + backend + frontend) do
# sistema, a partir do código mais recente da branch `main`, cada um exposto
# publicamente por um túnel Cloudflare (sem conta, sem tela de aviso), para
# várias pessoas testarem ao mesmo tempo sem interferir uma na outra.
#
# Pré-requisitos:
#   - docker (rodando)
#   - node/npm
#   - o binário `cloudflared` baixado na raiz do projeto (ou em $CLOUDFLARED,
#     se estiver em outro lugar). Pra baixar (uma vez só):
#       curl -L --output cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
#       chmod +x cloudflared
#
# Uso: ./scripts/setup-testes-isolados.sh [quantidade]
# (quantidade é opcional, padrão 5)
#
# Pra encerrar tudo depois do teste: ./scripts/parar-testes-isolados.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CLOUDFLARED="${CLOUDFLARED:-$ROOT_DIR/cloudflared}"
WORKTREE_DIR="/tmp/tcc-main-testes-isolados"
PIDFILE="$ROOT_DIR/.testes-isolados.pid"
LOGDIR="$ROOT_DIR/.testes-isolados-logs"
N="${1:-5}"

if [ ! -x "$CLOUDFLARED" ]; then
  echo "Não encontrei o binário cloudflared em $CLOUDFLARED."
  echo "Baixe assim (uma vez só):"
  echo "  curl -L --output cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
  echo "  chmod +x cloudflared"
  exit 1
fi

mkdir -p "$LOGDIR"
: > "$PIDFILE"
: > "$PIDFILE.containers"

echo "Preparando uma cópia limpa da branch main em $WORKTREE_DIR..."
cd "$ROOT_DIR"
git fetch origin main > /dev/null 2>&1
if [ -d "$WORKTREE_DIR" ]; then
  git worktree remove --force "$WORKTREE_DIR" > /dev/null 2>&1 || rm -rf "$WORKTREE_DIR"
fi
git worktree add "$WORKTREE_DIR" origin/main --detach > "$LOGDIR/worktree.log" 2>&1
echo "  usando commit: $(git -C "$WORKTREE_DIR" rev-parse --short HEAD) ($(git -C "$WORKTREE_DIR" log -1 --format=%s))"

# O seed-demo.ts é só uma ferramenta de teste, ainda não commitada na main:
# copia do checkout local (feature branch) para dentro do worktree.
mkdir -p "$WORKTREE_DIR/backend/scripts"
cp "$ROOT_DIR/backend/scripts/seed-demo.ts" "$WORKTREE_DIR/backend/scripts/seed-demo.ts"

echo "Instalando dependências e gerando o Prisma Client (uma vez só)..."
(cd "$WORKTREE_DIR" && npm install > "$LOGDIR/npm-install.log" 2>&1)
(cd "$WORKTREE_DIR/backend" && npx prisma generate > "$LOGDIR/prisma-generate.log" 2>&1)

# Espera uma URL https://...trycloudflare.com aparecer no log do túnel e a ecoa.
esperar_url_tunnel() {
  local logfile="$1"
  for _ in $(seq 1 30); do
    local url
    url=$(grep -o 'https://[a-zA-Z0-9.-]*\.trycloudflare\.com' "$logfile" | head -1)
    if [ -n "$url" ]; then
      echo "$url"
      return 0
    fi
    sleep 1
  done
  echo ""
}

echo
echo "Subindo $N ambientes isolados..."
echo

declare -a FRONTEND_URLS

for i in $(seq 1 "$N"); do
  DB_PORT=$((5439 + i))
  BACKEND_PORT=$((4000 + i))
  FRONTEND_PORT=$((3000 + i))
  DB_NAME="tcc_teste_$i"
  CONTAINER_NAME="tcc-teste-db-$i"

  echo "[$i/$N] Banco de dados (porta $DB_PORT)..."
  docker rm -f "$CONTAINER_NAME" > /dev/null 2>&1 || true
  docker run -d --name "$CONTAINER_NAME" \
    -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB="$DB_NAME" \
    -p "$DB_PORT:5432" postgres:16-alpine > /dev/null
  echo "$CONTAINER_NAME" >> "$PIDFILE.containers"

  for _ in $(seq 1 30); do
    docker exec "$CONTAINER_NAME" pg_isready -U postgres > /dev/null 2>&1 && break
    sleep 1
  done

  DB_URL="postgresql://postgres:postgres@localhost:$DB_PORT/$DB_NAME?schema=public"

  echo "[$i/$N] Aplicando schema e populando dados de exemplo..."
  (cd "$WORKTREE_DIR/backend" && DATABASE_URL="$DB_URL" DIRECT_URL="$DB_URL" npx prisma db push --accept-data-loss --skip-generate > "$LOGDIR/db-push-$i.log" 2>&1)
  (cd "$WORKTREE_DIR/backend" && DATABASE_URL="$DB_URL" DIRECT_URL="$DB_URL" npx tsx scripts/seed-demo.ts > "$LOGDIR/seed-$i.log" 2>&1)

  echo "[$i/$N] Subindo backend (porta $BACKEND_PORT)..."
  # FRONTEND_URL="*" libera CORS para qualquer origem: ambiente isolado e
  # descartável só para este teste, não há necessidade de travar numa única
  # origem (que, de qualquer forma, só existe depois de o frontend ser
  # tunelado, alguns passos adiante).
  (cd "$WORKTREE_DIR/backend" && \
    DATABASE_URL="$DB_URL" DIRECT_URL="$DB_URL" PORT="$BACKEND_PORT" \
    JWT_SECRET="teste-isolado-$i" FRONTEND_URL="*" \
    nohup npx tsx src/server.ts > "$LOGDIR/backend-$i.log" 2>&1) &
  echo $! >> "$PIDFILE"
  sleep 2

  echo "[$i/$N] Expondo o backend publicamente (Cloudflare Tunnel)..."
  nohup "$CLOUDFLARED" tunnel --url "http://localhost:$BACKEND_PORT" > "$LOGDIR/tunnel-backend-$i.log" 2>&1 &
  echo $! >> "$PIDFILE"
  BACKEND_URL=$(esperar_url_tunnel "$LOGDIR/tunnel-backend-$i.log")
  if [ -z "$BACKEND_URL" ]; then
    echo "    Não consegui pegar a URL do túnel do backend $i a tempo. Veja $LOGDIR/tunnel-backend-$i.log"
    continue
  fi
  echo "    Backend público: $BACKEND_URL"

  # Cada ambiente precisa da sua PRÓPRIA pasta de frontend: o NEXT_PUBLIC_API_URL
  # fica embutido no build (.next), e todos os ambientes rodam a partir do
  # mesmo worktree da main, então usar uma única pasta compartilhada faria
  # o build do último ambiente sobrescrever o dos anteriores. Não duplicamos
  # node_modules (não existe dentro de frontend/, é resolvido pelo workspace
  # na pasta raiz do worktree, então a cópia funciona sem reinstalar nada).
  echo "[$i/$N] Preparando pasta própria do frontend para este ambiente..."
  rm -rf "$WORKTREE_DIR/frontend-$i"
  cp -r "$WORKTREE_DIR/frontend" "$WORKTREE_DIR/frontend-$i"

  echo "[$i/$N] Compilando o frontend apontando para esse backend..."
  (cd "$WORKTREE_DIR/frontend-$i" && NEXT_PUBLIC_API_URL="$BACKEND_URL" npm run build > "$LOGDIR/frontend-build-$i.log" 2>&1)

  echo "[$i/$N] Subindo frontend (porta $FRONTEND_PORT)..."
  (cd "$WORKTREE_DIR/frontend-$i" && nohup env PORT="$FRONTEND_PORT" npm start > "$LOGDIR/frontend-$i.log" 2>&1) &
  echo $! >> "$PIDFILE"
  sleep 3

  echo "[$i/$N] Expondo o frontend publicamente (Cloudflare Tunnel)..."
  nohup "$CLOUDFLARED" tunnel --url "http://localhost:$FRONTEND_PORT" > "$LOGDIR/tunnel-frontend-$i.log" 2>&1 &
  echo $! >> "$PIDFILE"
  FRONTEND_URL=$(esperar_url_tunnel "$LOGDIR/tunnel-frontend-$i.log")
  FRONTEND_URLS[$i]="$FRONTEND_URL"

  echo "    Frontend público: $FRONTEND_URL"
  echo
done

echo "=============================================="
echo "Pronto! Envie para cada testador (um link por pessoa):"
echo
for i in $(seq 1 "$N"); do
  echo "Testador $i: ${FRONTEND_URLS[$i]}"
done
echo
echo "Login de gestão (igual em todos, cada ambiente é isolado):"
echo "  gestao@example.com / avaliacao2026"
echo "Login de professora (citada no roteiro):"
echo "  ana@example.com / avaliacao2026"
echo
echo "Pra encerrar tudo depois: ./scripts/parar-testes-isolados.sh"
echo "=============================================="
