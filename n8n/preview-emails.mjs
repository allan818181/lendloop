// Renders every email case to n8n/email-preview/*.html (+ .txt) for review.
//   node n8n/preview-emails.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const dir = path.dirname(new URL(import.meta.url).pathname);
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(dir, "email.js"), "utf8") + "\nthis.renderEmail = renderEmail;", ctx);
const out = path.join(dir, "email-preview");
fs.mkdirSync(out, { recursive: true });

const base = { name: "Amina", other: "Peter", tool: 'Cordless drill <18V> & "bits"', start: "2026-12-04", end: "2026-12-06", appUrl: "https://lendloop.tanzaniteauto.com/app" };
const cases = [
  ["loan.requested", {}], ["loan.approved", {}], ["loan.declined", {}], ["loan.cancelled", {}],
  ["loan.withdrawn", {}], ["loan.returned", {}], ["due", {}],
  ["overdue", { daysOverdue: 1 }], ["overdue", { daysOverdue: 4 }], ["overdue", { daysOverdue: 9 }],
];
for (const [kind, extra] of cases) {
  const e = ctx.renderEmail(kind, { ...base, ...extra });
  const name = kind.replace(".", "-") + (extra.daysOverdue ? `-${extra.daysOverdue}d` : "");
  fs.writeFileSync(path.join(out, name + ".html"), e.html);
  fs.writeFileSync(path.join(out, name + ".txt"), `Subject: ${e.subject}\n\n${e.text}\n`);
  if (/<18V>|"bits"/.test(e.html.replace(/<title>.*<\/title>/, ""))) throw new Error("unescaped value in " + name);
  console.log(name.padEnd(22), e.subject);
}
