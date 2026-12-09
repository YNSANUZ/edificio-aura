# Palco do Grito — robô do @comenteaura

Comentários dos posts "PALCO DO GRITO" viram gritos de bonecos num palco 3D; os mais curtidos sobem ao palco
e o robô grava e posta o Reel sozinho (workflow `.github/workflows/palco.yml` no ramo main).

- `robo.py` — ciclo: coleta, filtro, fila, horário do show, postagem
- `filtro.py` — regras (ver REGRAS_FILTRO.md)
- `instagram.py` — leitura de comentários e postagem de Reel (upload direto)
- `palco.html` / `palco.js` — cena; `gravar_reel.py` grava quadro a quadro; `preparar.py` vozes; `som.py` áudio
- `estado/` — memória do robô (fila, shows, log)
