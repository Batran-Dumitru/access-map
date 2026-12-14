// Live check against the real 1Claw API: npm run smoke (needs ONECLAW_API_KEY in .env). Opt-in via ONECLAW_SMOKE=1. Read-only, about 8 calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@1claw/sdk";
import { analyze, API, collect } from "../src/map.ts";

test("smoke: the live org maps without errors and every agent gets a row", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const org = await collect(createClient({ baseUrl: API, apiKey: process.env.ONECLAW_API_KEY! }));
  assert.ok(org.vaults.length > 0);
  assert.equal(analyze(org).rows.length, org.agents.length);
});
