#!/usr/bin/env python3
"""Generates the three n8n workflow exports in n8n/workflows/.

Kept as a generator so the HMAC code is identical in every Code node.
Run: python3 n8n/build_workflows.py
"""
import json
import uuid
import pathlib

OUT = pathlib.Path(__file__).parent / "workflows"
OUT.mkdir(exist_ok=True)

ERROR_WF_ID = "LendLoopErrorWf1"
SMTP = {"smtp": {"id": "LendLoopSmtp0001", "name": "LendLoop SMTP"}}

# Shared JS: sign(body) -> headers. Signature = hex HMAC-SHA256(secret, `${ts}.${body}`)
SIGN_JS = """const crypto = require('crypto');
const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (!secret) throw new Error('LENDLOOP_WEBHOOK_SECRET is not set in n8n');
function signed(body) {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
  return { 'X-LendLoop-Timestamp': ts, 'X-LendLoop-Signature': sig };
}
"""

# HTTP node that POSTs a pre-signed JSON body to Convex, retrying on failure.
def writeback_node(name, pos):
    return {
        "parameters": {
            "method": "POST",
            "url": "={{ $env.CONVEX_SITE_URL }}/n8n/automation-event",
            "sendHeaders": True,
            "headerParameters": {
                "parameters": [
                    {"name": "Content-Type", "value": "application/json"},
                    {"name": "X-LendLoop-Timestamp", "value": "={{ $json.headers['X-LendLoop-Timestamp'] }}"},
                    {"name": "X-LendLoop-Signature", "value": "={{ $json.headers['X-LendLoop-Signature'] }}"},
                ]
            },
            "sendBody": True,
            "contentType": "raw",
            "rawContentType": "application/json",
            "body": "={{ $json.body }}",
            "options": {"timeout": 10000},
        },
        "name": name,
        "type": "n8n-nodes-base.httpRequest",
        "typeVersion": 4.2,
        "position": pos,
        "retryOnFail": True,
        "maxTries": 5,
        "waitBetweenTries": 3000,
    }


def code_node(name, js, pos, **extra):
    return {
        "parameters": {"jsCode": js},
        "name": name,
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": pos,
        **extra,
    }


EMAIL_JS = (pathlib.Path(__file__).parent / "email.js").read_text()


def email_node(name, pos):
    """Sends the HTML + plain-text email prepared by the previous Code node."""
    return {
        "parameters": {
            "fromEmail": "={{ $env.LENDLOOP_MAIL_FROM }}",
            "toEmail": "={{ $json.to }}",
            "subject": "={{ $json.subject }}",
            "emailFormat": "both",
            "text": "={{ $json.text }}",
            "html": "={{ $json.html }}",
            "options": {"appendAttribution": False, "replyTo": "={{ $env.LENDLOOP_REPLY_TO || $env.LENDLOOP_MAIL_FROM }}"},
        },
        "name": name,
        "type": "n8n-nodes-base.emailSend",
        "typeVersion": 2.1,
        "position": pos,
        "credentials": SMTP,
        "retryOnFail": True,
        "maxTries": 3,
        "waitBetweenTries": 5000,
        "onError": "continueErrorOutput",
    }


def conn(*pairs):
    """pairs: (from, [[to,...] per output])"""
    c = {}
    for src, outputs in pairs:
        c[src] = {"main": [[{"node": t, "type": "main", "index": 0} for t in out] for out in outputs]}
    return c


def workflow(wid, name, nodes, connections, error_wf=True, tags=()):
    settings = {"executionOrder": "v1", "saveDataSuccessExecution": "none", "saveManualExecutions": False}
    if error_wf:
        settings["errorWorkflow"] = ERROR_WF_ID
    return {
        "id": wid,
        "versionId": str(uuid.uuid5(uuid.NAMESPACE_URL, "lendloop/" + wid)),
        "name": name,
        "active": False,
        "nodes": nodes,
        "connections": connections,
        "settings": settings,
        "pinData": {},
        "tags": [],
        "meta": {"templateCredsSetupCompleted": False},
    }


# ---------------------------------------------------------------- 1. request notification
VERIFY_JS = """const crypto = require('crypto');
const secret = $env.LENDLOOP_WEBHOOK_SECRET;
const item = $input.first();
const h = item.json.headers || {};
const ts = h['x-lendloop-timestamp'];
const sig = String(h['x-lendloop-signature'] || '');
// Verify against the exact bytes Convex signed (raw body), not a re-serialised object.
let raw;
try {
  raw = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
} catch (e) {
  raw = JSON.stringify(item.json.body);
}
let ok = !!secret && !!ts && !!sig;
if (ok) {
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  const expected = crypto.createHmac('sha256', secret).update(ts + '.' + raw).digest('hex');
  ok = age <= 300 && expected.length === sig.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
if (!ok) return [{ json: { valid: false } }];
const evt = JSON.parse(raw);
return [{ json: { valid: true, event: evt } }];
"""

MESSAGE_JS = EMAIL_JS + """
// One email per loan event. Only first names, tool and dates leave Convex.
const e = $json.event;
const mail = renderEmail(e.event, {
  name: e.recipient.firstName,
  other: e.counterpart?.firstName || 'A neighbour',
  tool: e.loan.toolName,
  start: e.loan.startDate,
  end: e.loan.endDate,
  days: e.loan.days,
  appUrl: $env.LENDLOOP_APP_URL,
});
return [{ json: { to: e.recipient.email, ...mail, eventId: e.eventId, loanId: e.loan.id } }];
"""

RESULT_JS_TMPL = SIGN_JS + """const src = $('Compose message').first().json;
const body = JSON.stringify({
  idempotencyKey: 'notify:' + src.eventId,
  loanId: src.loanId,
  kind: 'request_notification',
  status: '%s',
  detail: %s,
});
return [{ json: { body, headers: signed(body) } }];
"""

wf1_nodes = [
    {
        "parameters": {
            "httpMethod": "POST",
            "path": "lendloop-loan-event",
            "responseMode": "responseNode",
            "options": {"rawBody": True},
        },
        "name": "Loan event webhook",
        "type": "n8n-nodes-base.webhook",
        "typeVersion": 2,
        "position": [0, 300],
        "webhookId": "5b0f4d2c-6a1e-4f7b-9d3a-1e2d0a7c0001",
    },
    code_node("Verify HMAC signature", VERIFY_JS, [220, 300]),
    {
        "parameters": {
            "conditions": {
                "options": {"caseSensitive": True, "typeValidation": "strict", "version": 2},
                "conditions": [
                    {
                        "id": "valid-check",
                        "leftValue": "={{ $json.valid }}",
                        "rightValue": True,
                        "operator": {"type": "boolean", "operation": "true", "singleValue": True},
                    }
                ],
                "combinator": "and",
            },
            "options": {},
        },
        "name": "Signature valid?",
        "type": "n8n-nodes-base.if",
        "typeVersion": 2.2,
        "position": [440, 300],
    },
    {
        "parameters": {"respondWith": "json", "responseBody": '={"ok": false}', "options": {"responseCode": 401}},
        "name": "Reject 401",
        "type": "n8n-nodes-base.respondToWebhook",
        "typeVersion": 1.1,
        "position": [660, 420],
    },
    {
        "parameters": {"respondWith": "json", "responseBody": '={"ok": true}', "options": {"responseCode": 202}},
        "name": "Accept 202",
        "type": "n8n-nodes-base.respondToWebhook",
        "typeVersion": 1.1,
        "position": [660, 200],
    },
    code_node("Compose message", MESSAGE_JS, [880, 200]),
    email_node("Send email", [1100, 200]),
    code_node("Sign result: sent", RESULT_JS_TMPL % ("sent", "undefined"), [1320, 100]),
    code_node("Sign result: failed", RESULT_JS_TMPL % ("failed", "String($json.error?.message || $json.error || 'email failed').slice(0, 200)"), [1320, 320]),
    writeback_node("Write back: sent", [1540, 100]),
    writeback_node("Write back: failed", [1540, 320]),
]
wf1_conn = conn(
    ("Loan event webhook", [["Verify HMAC signature"]]),
    ("Verify HMAC signature", [["Signature valid?"]]),
    ("Signature valid?", [["Accept 202"], ["Reject 401"]]),
    ("Accept 202", [["Compose message"]]),
    ("Compose message", [["Send email"]]),
    ("Send email", [["Sign result: sent"], ["Sign result: failed"]]),
    ("Sign result: sent", [["Write back: sent"]]),
    ("Sign result: failed", [["Write back: failed"]]),
)

# ---------------------------------------------------------------- 2. daily reminders
SIGN_GET_JS = SIGN_JS + """// GET requests sign the path, so a signature cannot be replayed on another endpoint.
const path = '/n8n/daily-reminders';
return [{ json: { url: $env.CONVEX_SITE_URL + path, headers: signed(path) } }];
"""

SPLIT_JS = EMAIL_JS + """
// One email per loan: overdue first (tone grows with the days late), then due-tomorrow heads-ups.
// Convex already left out anything reminded today, so a re-run cannot send twice.
const app = $env.LENDLOOP_APP_URL;
const items = [];
for (const l of $json.overdue || []) {
  const mail = renderEmail('overdue', { name: l.borrower.firstName, other: l.lender.firstName, tool: l.toolName,
    start: l.startDate, end: l.endDate, daysOverdue: l.daysOverdue, appUrl: app });
  items.push({ json: { to: l.borrower.email, ...mail, kind: 'overdue_reminder', loanId: l.loanId,
    idempotencyKey: l.idempotencyKey, detail: 'day ' + l.daysOverdue } });
}
for (const l of $json.dueTomorrow || []) {
  const mail = renderEmail('due', { name: l.borrower.firstName, other: l.lender.firstName, tool: l.toolName,
    start: l.startDate, end: l.endDate, appUrl: app });
  items.push({ json: { to: l.borrower.email, ...mail, kind: 'due_reminder', loanId: l.loanId,
    idempotencyKey: l.idempotencyKey, detail: 'due ' + l.endDate } });
}
return items;
"""

OVERDUE_RESULT_TMPL = SIGN_JS + """return $input.all().map((it, i) => {
  const loan = $('Compose reminders').all()[it.pairedItem?.item ?? i].json;
  const body = JSON.stringify({
    idempotencyKey: loan.idempotencyKey,
    loanId: loan.loanId,
    kind: loan.kind,
    status: '%s',
    detail: %s,
  });
  return { json: { body, headers: signed(body) } };
});
"""

wf2_nodes = [
    {
        "parameters": {"rule": {"interval": [{"field": "cronExpression", "expression": "0 8 * * *"}]}},
        "name": "Every day 08:00",
        "type": "n8n-nodes-base.scheduleTrigger",
        "typeVersion": 1.2,
        "position": [0, 300],
    },
    {"parameters": {}, "name": "Run now (manual test)", "type": "n8n-nodes-base.manualTrigger", "typeVersion": 1, "position": [0, 480]},
    code_node("Sign request", SIGN_GET_JS, [220, 300]),
    {
        "parameters": {
            "url": "={{ $json.url }}",
            "sendHeaders": True,
            "headerParameters": {
                "parameters": [
                    {"name": "X-LendLoop-Timestamp", "value": "={{ $json.headers['X-LendLoop-Timestamp'] }}"},
                    {"name": "X-LendLoop-Signature", "value": "={{ $json.headers['X-LendLoop-Signature'] }}"},
                ]
            },
            "options": {"timeout": 15000},
        },
        "name": "Get today's reminders",
        "type": "n8n-nodes-base.httpRequest",
        "typeVersion": 4.2,
        "position": [440, 300],
        "retryOnFail": True,
        "maxTries": 5,
        "waitBetweenTries": 5000,
    },
    code_node("Compose reminders", SPLIT_JS, [660, 300]),
    email_node("Send reminder", [880, 300]),
    code_node("Sign result: sent", OVERDUE_RESULT_TMPL % ("sent", "loan.detail"), [1100, 200]),
    code_node(
        "Sign result: failed",
        OVERDUE_RESULT_TMPL % ("failed", "String(it.json.error?.message || it.json.error || 'email failed').slice(0, 200)"),
        [1100, 420],
    ),
    writeback_node("Write back: sent", [1320, 200]),
    writeback_node("Write back: failed", [1320, 420]),
]
wf2_conn = conn(
    ("Every day 08:00", [["Sign request"]]),
    ("Run now (manual test)", [["Sign request"]]),
    ("Sign request", [["Get today's reminders"]]),
    ("Get today's reminders", [["Compose reminders"]]),
    ("Compose reminders", [["Send reminder"]]),
    ("Send reminder", [["Sign result: sent"], ["Sign result: failed"]]),
    ("Sign result: sent", [["Write back: sent"]]),
    ("Sign result: failed", [["Write back: failed"]]),
)

# ---------------------------------------------------------------- 3. error workflow
ERROR_JS = SIGN_JS + """// Report any failed LendLoop execution to Convex so admins see it in the app.
// Only workflow/node names and the error message go out: no payload data.
const e = $json;
const execId = e.execution?.id ?? ('trigger-' + Date.now());
const where = (e.workflow?.name || 'workflow') +
  (e.execution?.lastNodeExecuted ? ' (node: ' + e.execution.lastNodeExecuted + ')' : '');
const detail = (where + ': ' + String(e.execution?.error?.message || e.trigger?.error?.message || 'unknown error')).slice(0, 280);
const body = JSON.stringify({
  idempotencyKey: 'wferr:' + execId,
  kind: 'workflow_error',
  status: 'failed',
  detail,
});
return [{ json: { body, headers: signed(body) } }];
"""

wf3_nodes = [
    {"parameters": {}, "name": "On workflow error", "type": "n8n-nodes-base.errorTrigger", "typeVersion": 1, "position": [0, 300]},
    code_node("Sign error report", ERROR_JS, [220, 300]),
    writeback_node("Report to Convex", [440, 300]),
]
wf3_conn = conn(("On workflow error", [["Sign error report"]]), ("Sign error report", [["Report to Convex"]]))

FILES = {
    "1-loan-request-notification.json": workflow("LendLoopNotifyW1", "LendLoop: loan event notification", wf1_nodes, wf1_conn),
    "2-daily-reminders.json": workflow("LendLoopOverdueW", "LendLoop: daily reminders (due tomorrow + overdue)", wf2_nodes, wf2_conn),
    "3-error-handler.json": workflow(ERROR_WF_ID, "LendLoop: error handler", wf3_nodes, wf3_conn, error_wf=False),
}
for fname, wf in FILES.items():
    (OUT / fname).write_text(json.dumps(wf, indent=2) + "\n")
    print("wrote", OUT / fname)
