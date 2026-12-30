// The walk through of the sample, as a check (plan section 2), against a host that has been seeded (scripts/seed.mjs):
// a mail opens a ticket and the next agent of the service desk gets it; the agent answers and the answer is queued as mail; a requester opens a ticket in the portal, it is solved and rated; the head of IT reads the reports.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const base = process.env.EOLENT_BASE_URL ?? "http://localhost:8080";
const tokens = Object.fromEntries(
  readFileSync(process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "tokens.env", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).replace("EOLENT_TOKEN_", ""), l.slice(l.indexOf("=") + 1).trim()]),
);
const serviceDesk = new Set(["a1000000-0000-4000-8000-000000000003", "a1000000-0000-4000-8000-000000000005"]);
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

async function call(who, method, path, body) {
  const headers = { Authorization: `Bearer ${tokens[who]}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method === "POST") headers["Idempotency-Key"] = randomUUID();
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text === "" ? undefined : JSON.parse(text), etag: response.headers.get("etag") };
}

// 1. A mail opens a ticket, and the next agent gets it.
const subject = `Walk through ${randomUUID().slice(0, 8)}`;
execFileSync("node", [join(dirname(fileURLToPath(import.meta.url)), "send-mail.mjs"), "boris@northwind.example", subject, "My certificate has expired."], { env: { ...process.env, EOLENT_BASE_URL: base }, stdio: "pipe" });
const list = await call("EVA", "GET", "/api/v1/helpdesk/tickets");
const ticket = list.body.items.find((t) => t.subject === subject);
check(ticket !== undefined, "the mail opened a ticket");
check(ticket?.channel === "email" && ticket?.requesterKind === "lead", "it came by e-mail from a contact the CRM created");
check(serviceDesk.has(ticket?.assigneeId), "the rule gave it to a member of the service desk");

// 2. The agent answers; the answer is queued as mail.
const answered = await call("CECILIE", "POST", `/api/v1/helpdesk/tickets/${ticket.id}/messages`, { body: "Hello Boris, please restart the VPN client; the certificate renews itself.", status: "waitingForRequester" });
check(answered.status === 201 || answered.status === 200, "the agent answered");
const outbox = (await call("CECILIE", "GET", "/dev/outbox")).body;
check(Array.isArray(outbox) && outbox.some((m) => m.subject?.includes(`${ticket.number}`) || m.subject?.includes(subject)), "the answer was queued as mail");

// 3. A requester opens a ticket in the portal; it is solved and rated.
const mine = await call("ANA", "POST", "/api/v1/helpdesk/portal/tickets", { subject: `Portal ${subject}`, body: "My keyboard has two dead keys." });
check(mine.status === 201, "Ana opened a ticket in the portal");
const solved = await call("CECILIE", "POST", `/api/v1/helpdesk/tickets/${mine.body.id}/messages`, { body: "A new keyboard is at the service desk.", status: "solved" });
check(solved.status === 201 || solved.status === 200, "it was solved");
const rated = await call("ANA", "PUT", `/api/v1/helpdesk/tickets/${mine.body.id}/rating`, { score: "good" });
check(rated.status === 200 || rated.status === 201, "Ana rated the answer");
check((await call("BORIS", "GET", `/api/v1/helpdesk/portal/tickets/${mine.body.id}`)).status === 404, "another employee cannot see Ana's ticket");

// 4. The head of IT reads the reports.
const volume = await call("EVA", "GET", `/api/v1/helpdesk/reports/volume?from=${new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`);
check(volume.status === 200, "the volume report answers");

if (failures > 0) {
  console.error(`${failures} check(s) failed.`);
  process.exit(1);
}
console.log("The walk through passes.");
