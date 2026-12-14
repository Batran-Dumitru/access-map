import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, collect, render, type Org } from "../src/map.ts";

const V = { def: { id: "v-def", name: "default" }, app: { id: "v-app", name: "app" }, ops: { id: "v-ops", name: "ops" } };
const pol = (id: string, agent: string, vault: string, path: string, perms: string[], expires_at?: string) =>
  ({ id, vault_id: vault, principal_type: "agent", principal_id: agent, secret_path_pattern: path, permissions: perms, expires_at });
const now = new Date("2026-12-14T12:00:00Z");

const org: Org = {
  vaults: [V.def, V.app, V.ops],
  agents: [
    { id: "a1", name: "bot", is_active: true, vault_ids: ["v-app", "v-def"] },
    { id: "a2", name: "clean", is_active: true, vault_ids: ["v-app"] },
    { id: "a3", name: "retired", is_active: false, vault_ids: ["v-ops"] },
  ],
  policies: [
    pol("p1", "a1", "v-def", "**", ["read", "write"]),
    pol("p2", "a2", "v-app", "app/**", ["read"]),
    pol("p3", "a2", "v-ops", "ops/db", ["read"]),
    pol("p4", "a2", "v-app", "app/old", ["read"], "2026-12-01T00:00:00Z"),
    pol("p5", "a3", "v-ops", "ops/**", ["read"]),
    pol("p6", "gone", "v-app", "app/x", ["read"]),
    { ...pol("p7", "u1", "v-app", "**", ["read", "write", "delete"]), principal_type: "user" },
  ],
};

test("analyze flags exactly the mistakes 1Claw accepts silently", () => {
  const kinds = analyze(org, now).flags.map((f) => `${f.kind}:${f.agent}`).sort();
  assert.deepEqual(kinds, ["dead-policy:clean", "default-vault:bot", "expired:clean", "inactive:retired", "orphan:gone", "wide-write:bot"]);
});

test("a wide READ-only grant and human policies are not flagged; a future expiry is fine", () => {
  const o: Org = { vaults: [V.app], agents: [{ id: "a", name: "r", is_active: true, vault_ids: ["v-app"] }], policies: [pol("p", "a", "v-app", "**", ["read"], "2027-01-01T00:00:00Z")] };
  assert.deepEqual(analyze(o, now).flags, []);
});

test("wide means root globs only: app/** with write is a scoped grant", () => {
  const o: Org = { vaults: [V.app], agents: [{ id: "a", name: "w", is_active: true }], policies: [pol("p", "a", "v-app", "app/**", ["write"]), pol("q", "a", "v-app", "**/keys", ["delete"])] };
  assert.deepEqual(analyze(o, now).flags.map((f) => f.detail), ["app:**/keys delete"]);
});

test("rows carry vault names, and an agent with no vault_ids is not a dead-policy case", () => {
  const { rows, flags } = analyze({ vaults: [V.app], agents: [{ id: "a", name: "free", is_active: true }], policies: [pol("p", "a", "v-app", "x/*", ["read"])] }, now);
  assert.deepEqual(rows, [{ agent: "free", active: true, pinned: [], grants: [{ vault: "app", path: "x/*", perms: "read", expires: undefined }] }]);
  assert.deepEqual(flags, []);
});

test("render marks inactive agents and lists findings", () => {
  const { rows, flags } = analyze(org, now);
  const out = render(rows, flags);
  assert.match(out, /retired\*/);
  assert.match(out, /6 findings:/);
  assert.match(out, /! wide-write\s+bot: default:\*\* read,write/);
});

test("collect makes 2 + one call per vault, and a 402 stops it with a clear error", async () => {
  const calls: string[] = [];
  const ok = (data: unknown) => ({ data, error: null, meta: { status: 200 } });
  const h = {
    vault: { list: async () => (calls.push("vaults"), ok({ vaults: [V.app, V.ops] })) },
    agents: { list: async () => (calls.push("agents"), ok({ agents: [] })) },
    access: { listGrants: async (id: string) => (calls.push(id), ok({ policies: [] })) },
  };
  await collect(h as never);
  assert.deepEqual(calls, ["vaults", "agents", "v-app", "v-ops"]);
  const broke = { ...h, agents: { list: async () => ({ data: null, error: { message: "x", detail: "quota" }, meta: { status: 402 } }) } };
  await assert.rejects(collect(broke as never), /402\) \(quota or payment: stop/);
});

test("a pinned vault the list does not return shows as ?<id prefix>", () => {
  const { rows } = analyze({ vaults: [], agents: [{ id: "a", name: "k", is_active: true, vault_ids: ["42c9d7c4-0000"] }], policies: [] }, now);
  assert.deepEqual(rows[0].pinned, ["?42c9d7c4"]);
});
