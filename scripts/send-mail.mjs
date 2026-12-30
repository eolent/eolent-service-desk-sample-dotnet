// Posts one mail to the inbound-mail endpoint of the sample, as a mail provider's relay would (the neutral message of spec/mail.md section 7), so the walk through needs no mail server.
//
//   node scripts/send-mail.mjs [from] [subject] [text]
//
// EOLENT_BASE_URL is the host (default http://localhost:8080). The secret is the one the seed sets for Helpdesk.Mail.InboundSecret.
import { randomUUID } from "node:crypto";

const base = process.env.EOLENT_BASE_URL ?? "http://localhost:8080";
const secret = process.env.EOLENT_INBOUND_SECRET ?? "northwind-sample-inbound-secret";
const [from = "boris@northwind.example", subject = "I cannot sign in to the VPN", text = "Hello, the VPN client says my certificate has expired. What should I do?"] = process.argv.slice(2);

const message = {
  type: "mail.received",
  data: {
    messageId: `<${randomUUID()}@mail.northwind.example>`,
    from: { address: from, name: from.split("@")[0] },
    to: [{ address: "it@northwind.example" }],
    subject,
    receivedAt: new Date().toISOString(),
    text,
    attachments: [],
  },
};
const response = await fetch(`${base}/hooks/helpdesk/mail/northwind`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`sender:${secret}`).toString("base64")}` },
  body: JSON.stringify(message),
});
console.log(response.status, await response.text());
if (!response.ok) process.exit(1);
