// access-map: one read-only pass over a 1Claw org that prints who can reach what, and flags the grants that surprised me.
import { createClient, type OneclawResponse } from "@1claw/sdk";

export const API = process.env.ONECLAW_BASE_URL || "https://api.1claw.co";
export type Client = ReturnType<typeof createClient>;

export function must<T>(label: string, res: OneclawResponse<T>): T {
  if (res.error) {
    const hint = res.meta?.status === 402 ? " (quota or payment: stop, do not retry)" : "";
    throw new Error(`${label} failed (${res.meta?.status})${hint}: ${res.error.detail ?? res.error.message}`);
  }
  return res.data as T;
}

export type Vault = { id: string; name: string };
export type Agent = { id: string; name: string; is_active: boolean; vault_ids?: string[]; token_ttl_seconds?: number | null };
export type Policy = { id: string; vault_id: string; principal_type: string; principal_id: string; secret_path_pattern: string; permissions: string[]; expires_at?: string };
export type Org = { vaults: Vault[]; agents: Agent[]; policies: Policy[] };

/** 2 + one call per vault. Nothing is written and no secret value is read. */
export async function collect(h: Client): Promise<Org> {
  const vaults = must("list vaults", await h.vault.list()).vaults;
  const agents = must("list agents", await h.agents.list()).agents as Agent[];
  const policies: Policy[] = [];
  for (const v of vaults) policies.push(...(must(`list policies of ${v.name}`, await h.access.listGrants(v.id)).policies as Policy[]));
  return { vaults, agents, policies };
}

export type Flag = { agent: string; kind: string; detail: string };
export type Grant = { vault: string; path: string; perms: string; expires?: string };
export type Row = { agent: string; active: boolean; pinned: string[]; grants: Grant[] };

const WIDE = /^\*\*?$|^\*\*\//; // "*", "**" or "**/..." at the root

/** Pure: the matrix and the flags. Each flag is a mistake 1Claw allows without an error. */
export function analyze(org: Org, now = new Date()): { rows: Row[]; flags: Flag[] } {
  const names = new Map(org.vaults.map((v) => [v.id, v.name]));
  const vname = { get: (id: string) => names.get(id) ?? `?${id.slice(0, 8)}` }; // a vault the list does not return, e.g. __agent-keys
  const byAgent = new Map<string, Policy[]>();
  for (const p of org.policies) if (p.principal_type === "agent") byAgent.set(p.principal_id, [...(byAgent.get(p.principal_id) ?? []), p]);
  const rows: Row[] = [];
  const flags: Flag[] = [];
  const known = new Set(org.agents.map((a) => a.id));
  for (const a of [...org.agents].sort((x, y) => x.name.localeCompare(y.name))) {
    const pol = byAgent.get(a.id) ?? [];
    const pinned = (a.vault_ids ?? []).map((id) => vname.get(id));
    const flag = (kind: string, detail: string) => flags.push({ agent: a.name, kind, detail });
    if (pinned.includes("default")) flag("default-vault", "bound to the default vault (agent create adds it unless skip_default_policy)");
    for (const p of pol) {
      const v = vname.get(p.vault_id);
      const where = `${v}:${p.secret_path_pattern}`;
      if (WIDE.test(p.secret_path_pattern) && p.permissions.some((x) => x === "write" || x === "delete")) flag("wide-write", `${where} ${p.permissions.join(",")}`);
      if (a.vault_ids?.length && !a.vault_ids.includes(p.vault_id)) flag("dead-policy", `${where}: vault not in vault_ids, so this policy never applies`);
      if (p.expires_at && Date.parse(p.expires_at) < now.getTime()) flag("expired", `${where} expired ${p.expires_at}`);
    }
    if (!a.is_active && pol.length) flag("inactive", `deactivated but still holds ${pol.length} polic${pol.length === 1 ? "y" : "ies"}`);
    rows.push({
      agent: a.name,
      active: a.is_active,
      pinned,
      grants: pol.map((p) => ({ vault: vname.get(p.vault_id), path: p.secret_path_pattern, perms: p.permissions.join(","), expires: p.expires_at })),
    });
  }
  for (const p of org.policies) {
    if (p.principal_type === "agent" && !known.has(p.principal_id))
      flags.push({ agent: p.principal_id.slice(0, 8), kind: "orphan", detail: `${vname.get(p.vault_id)}:${p.secret_path_pattern} points at an agent that no longer exists` });
  }
  return { rows, flags };
}

export function render(rows: Row[], flags: Flag[]): string {
  const w = Math.max(5, ...rows.map((r) => r.agent.length));
  const out = [`${"AGENT".padEnd(w)}  PINNED TO            GRANTS`];
  for (const r of rows) {
    const g = r.grants.length ? r.grants.map((x) => `${x.vault}:${x.path} [${x.perms}]${x.expires ? " until " + x.expires.slice(0, 16) : ""}`) : ["(none)"];
    const pin = (r.pinned.join(",") || "(any vault)").slice(0, 20).padEnd(20);
    out.push(`${(r.active ? r.agent : r.agent + "*").padEnd(w)}  ${pin} ${g[0]}`);
    for (const more of g.slice(1)) out.push(`${"".padEnd(w)}  ${"".padEnd(20)} ${more}`);
  }
  out.push("", flags.length ? `${flags.length} finding${flags.length === 1 ? "" : "s"}:` : "no findings");
  for (const f of flags) out.push(`  ! ${f.kind.padEnd(13)} ${f.agent}: ${f.detail}`);
  return out.join("\n");
}
