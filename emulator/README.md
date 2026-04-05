# sv-test-host (SmartVista-style TCP emulator)

Minimal TCP host that speaks the same framing as the generator: **2-byte big-endian length** + **ISO 8583** body (see `packages/iso8583-sv`). It does **not** load generator scenario YAML; tune behavior with **fixtures** and env vars.

## Supported request → response MTI map

| Request MTI | Response MTI | Notes |
|-------------|--------------|--------|
| 1804 | 1814 | Network management (sign-on **801**, sign-off **802**, echo **831**, etc.) |
| 1100 | 1110 | Authorization |
| 1120 | 1130 | Authorization advice |
| 1200 | 1210 | Financial |
| 1220, 1221 | 1230 | Financial advice / repeat |
| 1420, 1421 | 1430 | Reversal / repeat |
| 1600 | 1610 | Administrative |
| Other | Derived | Third digit `0→1` or `2→3` when unlisted; fallback `1814` |

Default **field 39** is `000` (approve). Default **field 38** (auth code) is `123456` on financial responses. **Field 37** is echoed from the request or generated.

## Session model

One TCP connection = one session. After **1804 / 24=801** with an approved **39**, the session is **signed on**. Financial MTIs are answered with **39=096** if not signed on (unless `SV_REQUIRE_SIGNON=0`). **1804 / 24=802** clears sign-on after the response.

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `SV_EMULATOR_PORT` / `PORT` | `19100` | Listen port |
| `SV_EMULATOR_HOST` | `0.0.0.0` | Bind address (`127.0.0.1` on VPS behind SSH tunnel) |
| `SV_REQUIRE_SIGNON` | `1` | Set `0` or `false` to allow financial traffic without sign-on |
| `SV_FIXTURES_PATH` | `emulator/fixtures/overrides.json` | Optional absolute path to JSON rules file |

## Fixtures (`fixtures/overrides.json`)

```json
{
  "rules": [
    {
      "when": { "t": "1100", "3": "003000" },
      "merge": { "39": "051" }
    }
  ]
}
```

- **`when`**: all listed keys must match request fields (`t` = MTI). Use `"*"` for a wildcard value.
- **`merge`**: shallow merge into the built response (first matching rule wins).

## Run

From repo root (npm workspaces):

```bash
npm install
npm run dev:emulator
```

Or from this directory:

```bash
npm start
```

Point the generator API settings at `hostIp` / `hostPort` matching this listener.
