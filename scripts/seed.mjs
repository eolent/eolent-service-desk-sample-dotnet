// Seeds the content of the walk through of the IT service desk sample through its API, as the people of the company would: the settings, the lists, the teams, the saved replies and the rules, the
// knowledge base, and a few tickets in every state so that the reports show something on the first day. It is idempotent: a seeded desk (a team named "Service desk" exists) is left as it is.
//
//   EOLENT_BASE_URL=http://localhost:8080 EOLENT_SAMPLE_TOKENS_FILE=tokens.env node scripts/seed.mjs
//
// Everything is invented: Northwind Works, its people and the domain northwind.example.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const base = process.env.EOLENT_BASE_URL ?? "http://localhost:8080";
const tokensFile = process.env.EOLENT_SAMPLE_TOKENS_FILE ?? "tokens.env";
const tokens = Object.fromEntries(
  readFileSync(tokensFile, "utf8")
    .split("\n")
    .filter((line) => line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")).replace("EOLENT_TOKEN_", ""), line.slice(line.indexOf("=") + 1).trim()]),
);

// The ids of the people are fixed in Northwind.cs.
const people = {
  ANA: "a1000000-0000-4000-8000-000000000001",
  BORIS: "a1000000-0000-4000-8000-000000000002",
  CECILIE: "a1000000-0000-4000-8000-000000000003",
  DANIEL: "a1000000-0000-4000-8000-000000000004",
  EVA: "a1000000-0000-4000-8000-000000000005",
};

/** One call as a person. A change takes the entity tag of the record it changes (If-Match), a creation an idempotency key. */
async function call(who, method, path, body, { etag, expect } = {}) {
  const headers = { Authorization: `Bearer ${tokens[who]}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method === "POST" && !path.includes("/actions/") ) headers["Idempotency-Key"] = randomUUID();
  if (etag) headers["If-Match"] = etag;
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  const json = text === "" ? undefined : JSON.parse(text);
  if (!response.ok && !(expect ?? []).includes(response.status)) {
    throw new Error(`${method} ${path} as ${who}: ${response.status} ${text.slice(0, 400)}`);
  }
  return { status: response.status, body: json, etag: response.headers.get("etag") };
}

const get = (who, path) => call(who, "GET", path).then((r) => r.body);
const post = (who, path, body, options) => call(who, "POST", path, body, options).then((r) => r.body);

/** A change of a record: reads it for its entity tag first. */
async function change(who, method, path, body, readPath = path) {
  const { etag } = await call(who, "GET", readPath);
  return call(who, method, path, body, { etag }).then((r) => r.body);
}

const teams = await get("EVA", "/api/v1/helpdesk/teams");
if (teams.items.some((team) => team.name === "Service desk")) {
  console.log("The desk is seeded already; nothing to do.");
  process.exit(0);
}

console.log("Settings");
for (const [name, value] of [
  ["Helpdesk.Satisfaction.Enabled", true],
  ["Helpdesk.Portal.BaseUrl", "http://localhost:5173"],
  ["Helpdesk.Mail.InboundSecret", "northwind-sample-inbound-secret"],
]) {
  await call("EVA", "PUT", `/api/v1/settings/${encodeURIComponent(name)}`, { value });
}

console.log("Lists");
for (const [code, en, cs] of [
  ["hardware", "Hardware", "Hardware"],
  ["access", "Access and accounts", "Přístupy a účty"],
  ["software", "Software", "Software"],
  ["network", "Network", "Síť"],
  ["other", "Other", "Ostatní"],
]) {
  await post("EVA", "/api/v1/helpdesk/options/category", { code, names: { en, cs } }, { expect: [409] });
}

console.log("Teams");
const hours = Object.fromEntries(["mon", "tue", "wed", "thu", "fri"].map((day) => [day, ["08:00-17:00"]]));
const serviceDesk = await post("EVA", "/api/v1/helpdesk/teams", { name: "Service desk", timeZone: "Europe/Prague", calendar: "workingDays:CZ", openingHours: hours });
const infrastructure = await post("EVA", "/api/v1/helpdesk/teams", { name: "Infrastructure", timeZone: "Europe/Prague", calendar: "workingDays:CZ", openingHours: hours });
for (const who of ["CECILIE", "EVA"]) await post("EVA", `/api/v1/helpdesk/teams/${serviceDesk.id}/members`, { userId: people[who] });
await post("EVA", `/api/v1/helpdesk/teams/${infrastructure.id}/members`, { userId: people.DANIEL });
await post("EVA", "/api/v1/helpdesk/support-addresses", { address: "it@northwind.example", teamId: serviceDesk.id });

console.log("Saved replies");
const template = (name, language, subject, body) => post("EVA", "/api/v1/crm/email-templates", { name, language, subject, body });
const ack = await template("Received", "en", "We have your request", "Hello {{lead.name}}, we have your request, ticket {{helpdesk.ticketNumber}} ({{helpdesk.ticketSubject}}). The service desk will answer within one working day.");
await template("Received", "cs", "Máme váš požadavek", "Dobrý den {{lead.name}}, máme váš požadavek, tiket {{helpdesk.ticketNumber}} ({{helpdesk.ticketSubject}}). Service desk odpoví do jednoho pracovního dne.");
await post("EVA", "/api/v1/helpdesk/saved-replies", { name: "Request received", crmTemplateId: ack.id });

console.log("Rules");
// The arrival rule only assigns. A rule that sends a saved reply would run for a ticket that arrives by mail with no signed-in person, and the CRM renders a template only for a caller who holds Crm.Email.Send;
// the agents hold it, and insert the reply "Request received" by hand.
await post("EVA", "/api/v1/helpdesk/triggers", { name: "Assign to the service desk", event: "created", sortOrder: 1, actions: [{ type: "assignNext", teamId: serviceDesk.id }] });
await post("EVA", "/api/v1/helpdesk/triggers", { name: "Resolution due soon", event: "time", sortOrder: 2, condition: { time: { kind: "beforeDue", due: "resolution", hours: 4 } }, actions: [{ type: "addTag", label: "due-soon" }] });


console.log("Knowledge base");
const category = await post("EVA", "/api/v1/helpdesk/article-categories", { names: { en: "Accounts and access", cs: "Účty a přístupy" }, visibility: "public" });
const network = await post("EVA", "/api/v1/helpdesk/article-categories", { names: { en: "Network and VPN", cs: "Síť a VPN" }, visibility: "public" });
const hardware = await post("EVA", "/api/v1/helpdesk/article-categories", { names: { en: "Hardware", cs: "Hardware" }, visibility: "public" });
const articles = [
  [category, "Reset your password", "Open the sign-in page and choose Forgot password. A link arrives at your work address within a few minutes. If it does not, write to the service desk and say which application it is."],
  [category, "Set up two-step sign-in", "Install an authenticator app, open your profile, choose Two-step sign-in and scan the code. Keep the recovery codes where only you can read them."],
  [category, "Ask for access to a shared folder", "Open a ticket with the folder name and the reason. The owner of the folder approves, and the service desk grants access the same day."],
  [network, "Connect to the VPN from home", "Install the VPN client from the company portal, sign in with your work address and choose the Northwind profile. If the connection drops every few minutes, restart the client before you write to us."],
  [network, "The office wireless does not connect", "Forget the network and connect again with your work address. If the device was replaced recently, it needs to be registered first: open a ticket with its name."],
  [network, "Work with the VPN and a printer at home", "Printers on the office network are not reachable over the VPN. Save the file and print it at the office, or use the PDF export."],
  [hardware, "Order a laptop", "Open a ticket in the category Hardware with the model, the reason and your manager's name. Orders placed before Wednesday arrive in the following week."],
  [hardware, "Return a device", "Open a ticket and bring the device to the service desk. We wipe it and give you a receipt."],
  [hardware, "The laptop is slow", "Restart it first; most updates only finish then. If it is still slow after a day, open a ticket and tell us when it started."],
  [hardware, "Replace a broken keyboard or mouse", "Come to the service desk with the device. A spare is given at once and the broken one is collected."],
];
for (const [categoryId, title, body] of articles) {
  const made = await post("EVA", "/api/v1/helpdesk/articles", { categoryId: categoryId.id, title, body, language: "en", visibility: "public" });
  const { etag } = await call("EVA", "GET", `/api/v1/helpdesk/articles/${made.id}`);
  await call("EVA", "POST", `/api/v1/helpdesk/articles/${made.id}/actions/publish`, undefined, { etag });
}

console.log("Tickets");
const open = async (who, subject, body) => (await post(who, "/api/v1/helpdesk/portal/tickets", { subject, body }));
const reply = (who, id, body, status) => post(who, `/api/v1/helpdesk/tickets/${id}/messages`, status ? { body, status } : { body });
const note = (who, id, body) => post(who, `/api/v1/helpdesk/tickets/${id}/notes`, { body });
const requesterReply = (who, id, body) => post(who, `/api/v1/helpdesk/portal/tickets/${id}/messages`, { body });

const t1 = await open("ANA", "I cannot sign in to the HR portal", "Since this morning the portal says my password is wrong. I did not change it.");
await reply("CECILIE", t1.id, "Hello Ana, I reset the password; the link is in your mailbox. Please also read the article on two-step sign-in.", "waitingForRequester");
await requesterReply("ANA", t1.id, "It works now, thank you.");
await reply("CECILIE", t1.id, "Glad to hear it. I close the ticket as solved.", "solved");
await call("ANA", "PUT", `/api/v1/helpdesk/tickets/${t1.id}/rating`, { score: "good", comment: "Quick." });

const t2 = await open("BORIS", "VPN drops every few minutes", "At home the VPN connection drops about every five minutes. It started after the last update.");
await note("CECILIE", t2.id, "Same as two other reports this week; Infrastructure should look at the gateway.");
await reply("CECILIE", t2.id, "Hello Boris, we pass this to the infrastructure team and come back to you tomorrow.", "open");
await post("CECILIE", `/api/v1/helpdesk/tickets/${t2.id}/time-entries`, { minutes: 20, workDate: new Date().toISOString().slice(0, 10), note: "Read the gateway log", billable: false });

const t3 = await open("ANA", "New laptop for the new colleague", "A colleague starts on the first of the month and needs a laptop with the standard image.");
await reply("CECILIE", t3.id, "Ordered. It arrives next week and we set it up before the first day.", "waitingForThirdParty");

const t4 = await open("BORIS", "The printer on the second floor jams", "Every second page jams. Paper is dry and the tray is not full.");
await reply("DANIEL", t4.id, "A technician replaces the roller on Thursday.", "open");

const t5 = await open("ANA", "Access to the finance shared folder", "I need read access to the finance folder for the year-end report.");
await reply("CECILIE", t5.id, "The owner approved. Access is granted; sign out and in again.", "solved");

const t6 = await open("BORIS", "The wireless in meeting room 3 is slow", "Video calls in room 3 stutter, the other rooms are fine.");

console.log(`Done: 6 tickets, ${articles.length} articles, 2 teams, 2 rules.`);
