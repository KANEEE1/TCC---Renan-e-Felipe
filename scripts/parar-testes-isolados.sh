#!/usr/bin/env bash
# Encerra tudo que o setup-testes-isolados.sh deixou rodando: processos
# (backends, frontends, túneis), os containers de banco de dados, e o
# worktree temporário da main usado para o teste.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIDFILE="$ROOT_DIR/.testes-isolados.pid"
WORKTREE_DIR="/tmp/tcc-main-testes-isolados"

if [ -f "$PIDFILE" ]; then
  echo "Encerrando processos..."
  while read -r pid; do
    # Mata também os processos filhos (o PID salvo às vezes é só o subshell
    # que deu origem ao processo real, tipo tsx/next/cloudflared).
    pkill -P "$pid" > /dev/null 2>&1 || true
    kill "$pid" > /dev/null 2>&1 || true
  done < "$PIDFILE"
  rm -f "$PIDFILE"
fi

# Rede de segurança: o processo "next-server" não mostra o caminho original
# no nome (pkill -f por padrão de texto não acha), então mata por PORTA em
# vez de por nome, cobrindo qualquer coisa órfã que tenha sobrado de execuções
# anteriores.
for port in 3001 3002 3003 3004 3005 4001 4002 4003 4004 4005; do
  pid=$(ss -tlnp 2>/dev/null | grep ":$port " | grep -oP 'pid=\K[0-9]+' | head -1)
  [ -n "$pid" ] && kill -9 "$pid" > /dev/null 2>&1 || true
done
pkill -f "cloudflared tunnel --url http://localhost:4" > /dev/null 2>&1 || true
pkill -f "cloudflared tunnel --url http://localhost:3" > /dev/null 2>&1 || true

if [ -f "$PIDFILE.containers" ]; then
  echo "Removendo containers de banco de dados de teste..."
  while read -r container; do
    docker rm -f "$container" > /dev/null 2>&1 || true
  done < "$PIDFILE.containers"
  rm -f "$PIDFILE.containers"
fi

if [ -d "$WORKTREE_DIR" ]; then
  echo "Removendo a cópia temporária da main..."
  cd "$ROOT_DIR" && git worktree remove --force "$WORKTREE_DIR" > /dev/null 2>&1 || rm -rf "$WORKTREE_DIR"
fi

echo "Tudo encerrado."
