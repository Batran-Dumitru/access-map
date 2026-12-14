# access-map

A read-only map of **who can reach what** in a [1Claw](https://1claw.co) org: every agent, the vaults it is pinned to, and every policy it holds. It also flags the grants that 1Claw accepts without an error but that are almost never what you meant. `--strict` turns any finding into a failing CI job.

![demo](docs/demo.gif)

## Why I built this

_Build log #10._

- **Goal:** One look at what every agent in my 1Claw org can actually reach, without clicking through each vault.
- **Snag:** The first run flagged report-bot: still bound to the `default` vault with an `examples/**` write policy, the exact gotcha I wrote about in build log #03.
- **Fix:** A read-only pass (vaults, agents, policies) that prints the matrix and flags the patterns behind my past mistakes, with `--strict` for CI.
- **What I learned:** My own org drifted. Audit what exists, not what you meant to create.

## How 1Claw is used

| Feature | File | Endpoint |
|---|---|---|
| List vaults | `src/map.ts` `collect` | `GET /v1/vaults` (`client.vault.list`) |
| List agents with their `vault_ids` pin and active state | `src/map.ts` `collect` | `GET /v1/agents` (`client.agents.list`) |
| Every policy per vault (path glob, permissions, `expires_at`) | `src/map.ts` `collect` | `GET /v1/vaults/:id/policies` (`client.access.listGrants`) |
| Error handling: a 402 stops the run with "do not retry" | `src/map.ts` `must` | all of the above |

Nothing is written and no secret value is read. One run is 2 calls plus one per vault.

## What it flags

| Flag | Meaning |
|---|---|
| `default-vault` | The agent is bound to the vault named `default`. `1claw agent create` adds this unless you pass `skip_default_policy`. |
| `wide-write` | A root glob (`*`, `**`, `**/…`) with `write` or `delete`. |
| `dead-policy` | A policy on a vault outside the agent's `vault_ids`. The pin wins, so the policy never applies. |
| `expired` | A policy whose `expires_at` has passed. It is still listed. |
| `inactive` | A deactivated agent that still holds policies. |
| `orphan` | A policy that points at an agent that no longer exists. |

A vault that the list does not return (for example the hidden `__agent-keys` vault) is shown as `?<id prefix>`.

## Setup

Node 22.18 or newer.

```bash
npm install
cp .env.example .env   # put a human 1Claw key (1ck_...) in ONECLAW_API_KEY
npm run map            # the matrix and the findings
npm run map -- --json  # the same as JSON
npm run map -- --strict  # exit 1 on any finding (CI)
```

In CI, store the key as a secret, preferably a key with an expiry (`POST /v1/auth/api-keys` with `expires_at`).

## Tests

```bash
npm test         # mocked, no API calls
npm run smoke    # one live, read-only run (ONECLAW_SMOKE=1, about 8 calls)
```

## License

MIT
