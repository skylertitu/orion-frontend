# Docker en Orion Frontend — no rompe lo existente
#
## Qué hace
- Añade `Dockerfile` + `docker-compose.yml` para servir Next en contenedor.
- `output: 'standalone'` **solo** cuando `DOCKER=1` (build de imagen).
- **No cambia** `npm run dev`, Vercel, ni el desk en local.

## Arranque
```bash
# API debe estar arriba (local, Docker backend, o Render)
docker compose up --build
```
Web: http://localhost:3000

Pasa Firebase y backend por env (o `.env` / compose `environment`).

## Desarrollo normal (sin Docker)
```bash
npm install
npm run dev
```
Igual que antes.
