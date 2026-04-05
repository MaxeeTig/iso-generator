# SmartVista H2H Generator UI

Dark-mode React + Tailwind UI with a Fastify API that loads YAML scenarios, logs to SQLite, and drives a **live TCP** session to a SmartVista-style host (or mock mode).

## Monorepo layout

| Path | Role |
|------|------|
| `src/`, `server/` | Vite UI + Fastify backend + scenario execution |
| `packages/iso8583-sv` | Shared ISO 8583 pack/unpack (length-prefixed frames) |
| `emulator/` | **sv-test-host** — TCP test host for local or VPS use |
| `data/scenarios/` | Scenario YAML (generator only; emulator does not read these) |
| `deploy/sv-test-host.service` | systemd unit template for the emulator |
| `docs/deploy/SV_TEST_HOST.md` | VPS deployment and firewall notes |

## Run (generator)

```bash
npm install
npm run dev
```

Production API + built UI:

```bash
npm run build
npm start
```

## Run (test host emulator)

```bash
npm run dev:emulator
```

Defaults: **port 19100**, bind **0.0.0.0**. Override with `SV_EMULATOR_PORT`, `SV_EMULATOR_HOST`, `SV_REQUIRE_SIGNON`, `SV_FIXTURES_PATH` (see [emulator/README.md](emulator/README.md)).

Point the app settings at the emulator `hostIp` / `hostPort`. For a remote VPS, prefer SSH port forwarding or a VPN; see [docs/deploy/SV_TEST_HOST.md](docs/deploy/SV_TEST_HOST.md).

## Features

- Sign-on / sign-off and keepalive to the host (MTI 1804 / 1814)
- Scenario list from `data/scenarios/*.yaml`
- Run selected scenarios against the host when signed on
- Results table and parsed ISO field viewer
- Settings persisted in SQLite under `data/runtime/`
