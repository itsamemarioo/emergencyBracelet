# Wristband backend

Backend for the wristband health monitoring project. Bracelets send heart rate, blood oxygen and
temperature here; the dashboard reads them and records status changes (green / yellow / red).

- API contract for the other teams: [API.md](API.md)
- Database schema: [db/schema.sql](db/schema.sql)

Stack: Node.js, Express, PostgreSQL (plain SQL through the `pg` driver).

## Requirements

- Node.js 20.12 or newer
- PostgreSQL 13 or newer (tested on 18)

## First-time setup

1. Install packages:

   ```
   npm install
   ```

2. Create two databases: one to work with and one for automated tests (it is wiped by every test run):

   ```
   psql -U postgres -c "CREATE DATABASE wristband"
   psql -U postgres -c "CREATE DATABASE wristband_test"
   ```

   If `psql` is not found, it is not on PATH. Use the full path (on Windows usually
   `"C:\Program Files\PostgreSQL\<version>\bin\psql.exe"`), or create the databases in pgAdmin.

3. Copy `.env.example` to `.env` and put your Postgres password into both URLs.

4. Create the tables and load demo data (3 patients, 4 bracelets):

   ```
   npm run db:reset
   ```

5. Start the server, then open http://localhost:4000/api/health in a browser:

   ```
   npm start
   ```

6. In a second terminal, start the bracelet simulator:

   ```
   npm run simulate
   ```

## Commands

| Command | What it does |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start the server and restart it on every code change |
| `npm run db:reset` | **Delete all data**, recreate the tables, load demo data (`-- --no-seed` to skip the data) |
| `npm run simulate` | Send fake bracelet readings (options are described at the top of `scripts/simulator.js`) |
| `npm run simulate:critical` | Send bad readings so patients turn red (low oxygen, high / low heart rate). Options at the top of `scripts/simulate-critical.js` |
| `npm test` | Run the API tests against `TEST_DATABASE_URL` |

## Project structure

```
db/schema.sql            tables, indexes, the current-status view
db/seed.sql              demo data
db/schema-checks.sql     12 SQL checks of the schema rules (how to run: see the top of the file)
src/server.js            entry point: connects to the database, starts listening
src/app.js               Express app: middleware, routes, error handling
src/routes/              one file per resource: readings, status changes, patients
src/validation.js        checks request data, produces 400 errors
src/db.js                database connection and type conversions
src/resetDatabase.js     drops and recreates the project tables
scripts/db-reset.js      command-line wrapper for resetDatabase
scripts/simulator.js     fake bracelets
test/api.test.js         API tests
```

## Connecting a real bracelet

- The bracelet and the computer running the server must be on the same network.
  When the server starts, it prints the addresses other devices can use (`On the network: http://...`).
- On the first start Windows may ask whether Node.js may use the network. Allow it for private networks.
- University and guest Wi-Fi often block devices from talking to each other. A phone hotspot is the
  simplest way around it.
- To check the connection, open `http://<that address>:4000/api/health` in a phone browser on the same network.

## Changing the database

Edit `db/schema.sql` (when adding a table, also add it to the drop list in `src/resetDatabase.js`),
then run `npm run db:reset`. This deletes the data, which is fine during development.
