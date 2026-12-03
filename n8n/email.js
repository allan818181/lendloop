// LendLoop email templates. Plain JavaScript with no imports: build_workflows.py pastes this
// file into the n8n Code nodes, and n8n/preview-emails.mjs renders every case to HTML for review.
//
// renderEmail(kind, d) -> { subject, preheader, html, text }
// Every value that came from a user (names, tool names) is HTML-escaped. Layout is table-based
// with inline styles so it holds up in Gmail, Outlook, Apple Mail and mobile clients, and every
// email has a plain-text twin for clients that block HTML.

const BRAND = {
  navy: "#171738",
  indigo: "#3423A6",
  periwinkle: "#B3C2FF",
  mist: "#EEF1FD",
  ink: "#1F1F3D",
  muted: "#5B5B7A",
  line: "#E3E6F3",
  red: "#B42318",
  amber: "#8A5A00",
};

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function fmtDay(iso) {
  const d = new Date(iso + "T00:00:00Z");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
function fmtRange(start, end) {
  const y = new Date(end + "T00:00:00Z").getUTCFullYear();
  return start === end ? `${fmtDay(start)} ${y}` : `${fmtDay(start)} to ${fmtDay(end)} ${y}`;
}
function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
function daysBetween(start, end) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
}

/** Shared frame: header, white card, details table, one button, footer. */
function frame({ preheader, eyebrow, eyebrowColor, title, intro, rows, note, cta, appUrl, footerReason }) {
  const logo = `${appUrl.replace(/\/app\/?$/, "")}/email/logo.png`;
  const rowsHtml = (rows || [])
    .map(
      ([k, v]) => `
          <tr>
            <td style="padding:10px 0;border-top:1px solid ${BRAND.line};font:500 13px/1.4 Arial,Helvetica,sans-serif;color:${BRAND.muted};width:120px;vertical-align:top">${esc(k)}</td>
            <td style="padding:10px 0;border-top:1px solid ${BRAND.line};font:600 14px/1.4 Arial,Helvetica,sans-serif;color:${BRAND.ink}">${esc(v)}</td>
          </tr>`,
    )
    .join("");
  const noteHtml = note
    ? `<tr><td style="padding:0 32px 8px"><div style="background:${BRAND.mist};border-left:3px solid ${BRAND.indigo};padding:12px 14px;font:400 14px/1.5 Arial,Helvetica,sans-serif;color:${BRAND.ink}">${note}</div></td></tr>`
    : "";
  const ctaHtml = cta
    ? `<tr><td style="padding:16px 32px 32px">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
          <td bgcolor="${BRAND.indigo}" style="background:${BRAND.indigo}">
            <a href="${esc(cta.url)}" style="display:inline-block;padding:13px 22px;font:700 15px/1 Arial,Helvetica,sans-serif;color:#ffffff;text-decoration:none">${esc(cta.label)}</a>
          </td></tr></table>
      </td></tr>`
    : `<tr><td style="padding:8px 32px 24px"></td></tr>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F6F7FC">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F6F7FC">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F6F7FC">
  <tr><td align="center" style="padding:24px 12px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
      <tr><td bgcolor="${BRAND.navy}" style="background:${BRAND.navy};padding:18px 32px">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
          <td style="vertical-align:middle"><img src="${esc(logo)}" width="28" height="28" alt="" style="display:block;border:0"></td>
          <td style="vertical-align:middle;padding-left:10px;font:400 20px/1 Georgia,'Times New Roman',serif;color:#F9FBFF;letter-spacing:-0.3px">lendloop</td>
        </tr></table>
      </td></tr>
      <tr><td bgcolor="#ffffff" style="background:#ffffff">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr><td style="padding:32px 32px 0;font:700 11px/1 Arial,Helvetica,sans-serif;letter-spacing:1.4px;text-transform:uppercase;color:${eyebrowColor || BRAND.indigo}">${esc(eyebrow)}</td></tr>
          <tr><td style="padding:12px 32px 0;font:400 26px/1.25 Georgia,'Times New Roman',serif;color:${BRAND.navy};letter-spacing:-0.3px">${esc(title)}</td></tr>
          <tr><td style="padding:14px 32px 20px;font:400 15px/1.6 Arial,Helvetica,sans-serif;color:${BRAND.ink}">${intro}</td></tr>
          ${rowsHtml ? `<tr><td style="padding:0 32px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rowsHtml}</table></td></tr>` : ""}
          ${noteHtml}
          ${ctaHtml}
        </table>
      </td></tr>
      <tr><td style="padding:20px 32px;font:400 12px/1.6 Arial,Helvetica,sans-serif;color:${BRAND.muted}">
        ${esc(footerReason)}<br>
        LendLoop is a neighbourhood tool-lending board. We only email you about your own loans.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

function textVersion({ greeting, lines, rows, cta, footerReason }) {
  const out = [greeting, "", ...lines];
  if (rows && rows.length) out.push("", ...rows.map(([k, v]) => `${k}: ${v}`));
  if (cta) out.push("", `${cta.label}: ${cta.url}`);
  out.push("", "--", footerReason, "LendLoop, a neighbourhood tool-lending board.");
  return out.join("\n");
}

/**
 * kind: one of the loan events (loan.requested ...), "due" or "overdue".
 * d: { name, other, tool, start, end, days?, daysOverdue?, appUrl }
 *    name  = recipient first name, other = the other person's first name
 */
function renderEmail(kind, d) {
  const app = d.appUrl || "https://lendloop.tanzaniteauto.com/app";
  const tool = d.tool;
  const range = fmtRange(d.start, d.end);
  const days = d.days || daysBetween(d.start, d.end);
  const when = `${range} (${plural(days, "day")})`;
  const T = esc(tool);
  const N = esc(d.name);
  const O = esc(d.other);
  let m;

  switch (kind) {
    case "loan.requested":
      m = {
        subject: `${d.other} would like to borrow your ${tool}`,
        preheader: `${range}. Approve or decline in one tap.`,
        eyebrow: "New borrow request",
        title: `${d.other} would like to borrow your ${tool}`,
        intro: `Hi ${N}, ${O} has asked to borrow your <b>${T}</b>. Have a look and let them know.`,
        lines: [`${d.other} has asked to borrow your ${tool}. Have a look and let them know.`],
        rows: [["Tool", tool], ["Dates", when], ["Borrower", d.other]],
        note: "If you approve, any other requests for the same days are declined for you automatically.",
        cta: { label: "Review the request", url: `${app}?tab=incoming` },
        reason: "You get this email because someone asked to borrow a tool you listed.",
      };
      break;
    case "loan.approved":
      m = {
        subject: `Approved: you can borrow the ${tool}`,
        preheader: `${d.other} said yes for ${range}.`,
        eyebrow: "Request approved",
        title: `Good news, the ${tool} is yours for ${plural(days, "day")}`,
        intro: `Hi ${N}, ${O} approved your request. Arrange a pickup time with them, and please bring it back by <b>${esc(fmtDay(d.end))}</b>.`,
        lines: [`${d.other} approved your request. Arrange a pickup time with them, and please bring it back by ${fmtDay(d.end)}.`],
        rows: [["Tool", tool], ["Dates", when], ["Lender", d.other]],
        note: "We will send you a reminder the day before it is due.",
        cta: { label: "View your loan", url: `${app}?tab=requests` },
        reason: "You get this email because you asked to borrow a tool.",
      };
      break;
    case "loan.declined":
      m = {
        subject: `Your request for the ${tool} was not approved`,
        preheader: "The tool is not free for those days. Other tools may be.",
        eyebrow: "Request declined",
        title: `The ${tool} is not available for those days`,
        intro: `Hi ${N}, your request for the <b>${T}</b> (${esc(range)}) was not approved. It may already be booked, or the lender needs it. Other neighbours may have something similar.`,
        lines: [`Your request for the ${tool} (${range}) was not approved. It may already be booked, or the lender needs it.`],
        rows: [["Tool", tool], ["Dates", when]],
        cta: { label: "Browse other tools", url: app },
        reason: "You get this email because you asked to borrow a tool.",
      };
      break;
    case "loan.cancelled":
      m = {
        subject: `${d.other} cancelled their request for your ${tool}`,
        preheader: "Nothing to do. The days are free again.",
        eyebrow: "Request cancelled",
        title: `${d.other} no longer needs your ${tool}`,
        intro: `Hi ${N}, ${O} cancelled their request for <b>${T}</b>. You do not need to do anything, and those days are free again.`,
        lines: [`${d.other} cancelled their request for your ${tool}. You do not need to do anything.`],
        rows: [["Tool", tool], ["Dates", when]],
        cta: null,
        reason: "You get this email because someone had asked to borrow a tool you listed.",
      };
      break;
    case "loan.withdrawn":
      m = {
        subject: `The ${tool} is no longer on the board`,
        preheader: "Your request or loan for it has been closed.",
        eyebrow: "Listing removed",
        title: `The ${tool} has been taken off the board`,
        intro: `Hi ${N}, the listing for the <b>${T}</b> was removed, so your request or loan for ${esc(range)} has been closed. If you are holding the tool, please return it to ${O}.`,
        lines: [`The listing for the ${tool} was removed, so your request or loan for ${range} has been closed. If you are holding the tool, please return it to ${d.other}.`],
        rows: [["Tool", tool], ["Dates", when]],
        cta: { label: "Find something similar", url: app },
        reason: "You get this email because you had a request or loan for this tool.",
      };
      break;
    case "loan.returned":
      m = {
        subject: `Thanks for returning the ${tool}`,
        preheader: `${d.other} confirmed it is back. Loan closed.`,
        eyebrow: "Loan complete",
        title: `Thanks, the ${tool} is back with ${d.other}`,
        intro: `Hi ${N}, ${O} confirmed the return and the loan is closed. Thanks for borrowing responsibly, it keeps the loop working for everyone.`,
        lines: [`${d.other} confirmed the return and the loan is closed. Thanks for borrowing responsibly.`],
        rows: [["Tool", tool], ["Dates", when]],
        cta: { label: "Lend something back", url: `${app}?tab=listings` },
        reason: "You get this email because you borrowed a tool.",
      };
      break;
    case "due":
      m = {
        subject: `Reminder: the ${tool} is due back tomorrow`,
        preheader: `Please return it to ${d.other} by ${fmtDay(d.end)}.`,
        eyebrow: "Due tomorrow",
        eyebrowColor: BRAND.amber,
        title: `The ${tool} is due back tomorrow`,
        intro: `Hi ${N}, a friendly heads-up: please return the <b>${T}</b> to ${O} by <b>${esc(fmtDay(d.end))}</b>. If you need a little longer, message ${O} today.`,
        lines: [`A friendly heads-up: please return the ${tool} to ${d.other} by ${fmtDay(d.end)}. If you need a little longer, message ${d.other} today.`],
        rows: [["Tool", tool], ["Due", fmtDay(d.end)], ["Lender", d.other]],
        cta: { label: "View your loan", url: `${app}?tab=requests` },
        reason: "You get this email because you are borrowing a tool.",
      };
      break;
    case "overdue": {
      const n = d.daysOverdue;
      const level = n >= 7 ? 3 : n >= 3 ? 2 : 1;
      const copy = {
        1: {
          subject: `The ${tool} was due back ${n === 1 ? "yesterday" : `${n} days ago`}`,
          title: `Time to return the ${tool}`,
          intro: `Hi ${N}, the <b>${T}</b> was due back on ${esc(fmtDay(d.end))}. Please return it to ${O} as soon as you can, or message them if you need more time.`,
        },
        2: {
          subject: `Please return the ${tool}, it is ${n} days late`,
          title: `${d.other} is waiting for the ${tool}`,
          intro: `Hi ${N}, the <b>${T}</b> is now <b>${plural(n, "day")} late</b>. ${O} may need it back, so please return it today or agree a new date with them.`,
        },
        3: {
          subject: `Important: the ${tool} is ${n} days overdue`,
          title: `The ${tool} is ${plural(n, "day")} overdue`,
          intro: `Hi ${N}, the <b>${T}</b> should have been back on ${esc(fmtDay(d.end))}. Please return it now. If it was lost or damaged, tell ${O} straight away so you can sort it out together.`,
        },
      }[level];
      m = {
        subject: copy.subject,
        preheader: `Due ${fmtDay(d.end)}. Lender: ${d.other}.`,
        eyebrow: level === 3 ? "Overdue, action needed" : "Overdue",
        eyebrowColor: BRAND.red,
        title: copy.title,
        intro: copy.intro,
        lines: [
          {
            1: `The ${tool} was due back on ${fmtDay(d.end)}. Please return it to ${d.other} as soon as you can, or message them if you need more time.`,
            2: `The ${tool} is now ${plural(n, "day")} late. ${d.other} may need it back, so please return it today or agree a new date with them.`,
            3: `The ${tool} should have been back on ${fmtDay(d.end)}. Please return it now. If it was lost or damaged, tell ${d.other} straight away.`,
          }[level],
        ],
        rows: [["Tool", tool], ["Was due", fmtDay(d.end)], ["Overdue by", plural(n, "day")], ["Lender", d.other]],
        note: level >= 2 ? "We send one reminder a day until the lender marks the tool as returned." : null,
        cta: { label: "View your loan", url: `${app}?tab=requests` },
        reason: "You get this email because you are borrowing a tool that is past its return date.",
      };
      break;
    }
    default:
      throw new Error("Unknown email kind: " + kind);
  }

  const html = frame({
    preheader: m.preheader,
    eyebrow: m.eyebrow,
    eyebrowColor: m.eyebrowColor,
    title: m.title,
    intro: m.intro,
    rows: m.rows,
    note: m.note ? esc(m.note) : null,
    cta: m.cta,
    appUrl: app,
    footerReason: m.reason,
  });
  const text = textVersion({ greeting: `Hi ${d.name},`, lines: m.lines, rows: m.rows, cta: m.cta, footerReason: m.reason });
  return { subject: m.subject, preheader: m.preheader, html, text };
}
