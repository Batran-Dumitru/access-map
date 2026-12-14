// Usage: access-map [--json] [--strict]   (needs ONECLAW_API_KEY: a human key, read-only use)
import { analyze, API, collect, render } from "./map.ts";
import { createClient } from "@1claw/sdk";

const args = new Set(process.argv.slice(2));
for (const a of args) if (!["--json", "--strict"].includes(a)) throw new Error(`unknown option ${a}. Usage: access-map [--json] [--strict]`);
const key = process.env.ONECLAW_API_KEY;
if (!key) throw new Error("set ONECLAW_API_KEY (a human 1ck_ key) in .env");
const { rows, flags } = analyze(await collect(createClient({ baseUrl: API, apiKey: key })));
console.log(args.has("--json") ? JSON.stringify({ rows, flags }, null, 2) : render(rows, flags));
if (args.has("--strict") && flags.length) process.exit(1); // CI gate: any finding fails the job
