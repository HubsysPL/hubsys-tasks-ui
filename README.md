# Hubsys Tasks UI — Kanban WebUI

Webowy interfejs Kanban dla terminalowego `tasks` (Hubsys Ecosystem Task Manager).
Czyta ten sam plik SQLite (`~/.hubsys-tasks/tasks.db`), więc CLI i WebUI są spójne.

## Stack
- **Frontend**: React 18 + Vite + TailwindCSS (drag & drop natywny HTML5)
- **Backend**: Express + better-sqlite3
- **DB**: SQLite (współdzielona z CLI `tasks`)

## Features
- Kanban board z 5 kolumnami (TODO / W toku / Recenzja / Zablokowane / Ukończone)
- Drag & drop tasków między kolumnami
- Filtrowanie per projekt (pills + dropdown)
- Modal edycji: tytuł, opis, projekt, priorytet, status, tagi, branch
- Notatki per task (z historią)
- Statystyki w nagłówku (% postępu, liczba ukończonych)
- Basic Auth w produkcji (hasło w env)

## Development

```bash
npm install
npm run dev    # startuje Vite (5173) + Express (8080) równolegle
```

## Produkcja (Docker / Coolify)

```bash
docker build -t hubsys-tasks-ui .
docker run -p 8080:8080 \
  -v /home/lukasz/.hubsys-tasks:/data \
  -e HUBSYS_TASKS_UI_USER=admin \
  -e HUBSYS_TASKS_UI_PASSWORD=twoje-haslo \
  hubsys-tasks-ui
```

W Coolify:
1. **New Resource → Application** z GitHub `HubsysPL/hubsys-tasks-ui`
2. **Build Pack**: Dockerfile
3. **Port**: 8080
4. **Domains**: `tasks.hubsys.pl`
5. **Persistent Volume**: `/data` → mount na `/home/lukasz/.hubsys-tasks` (host)
6. **Environment Variables**:
   - `HUBSYS_TASKS_UI_USER=admin`
   - `HUBSYS_TASKS_UI_PASSWORD=<silne-hasło>`

## Spójność z CLI `tasks`

WebUI czyta i pisze do tego samego pliku SQLite co CLI. Zmiany w WebUI są natychmiast
widoczne w `tasks list` i vice versa. Schemat DB jest tworzony idempotentnie przy
starcie serwera (zgodny ze schematem CLI).
