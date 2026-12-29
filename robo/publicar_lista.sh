#!/bin/bash
# Leva moradores.json e jogo.json do robô para o site (ramo main, brasilia/dados/). Só grava se mudou.
# Uso: publicar_lista.sh <pasta dos dados> <clone do ramo main>
set -e
DE=$(realpath "$1"); cd "$2"
[ -s "$DE/moradores.json" ] && [ -s "$DE/jogo.json" ] || { echo "sem lista para publicar"; exit 0; }
git fetch -q origin main && git reset -q --hard origin/main   # parte sempre do site que está no ar
mkdir -p brasilia/dados && cp "$DE/moradores.json" "$DE/jogo.json" brasilia/dados/
git add brasilia/dados
git diff --cached --quiet && exit 0
git -c user.name="nave-aura[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "Lista de moradores"
git push -q origin HEAD:main   # se alguém publicou neste instante, falha e o próximo ciclo tenta de novo
# envio feito com o GITHUB_TOKEN não atualiza o GitHub Pages sozinho: é preciso pedir
[ -z "$GITHUB_REPOSITORY" ] || gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds" --silent || echo "não consegui pedir a atualização do site"
