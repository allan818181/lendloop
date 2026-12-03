#!/bin/bash
# One-shot install/update of LendLoop on the shared Lightsail server (run as root via SSM).
# Secrets come from SSM Parameter Store (/lendloop/prod/*, SES SMTP from /tanzweb/prod/*).
set -euo pipefail
B=${LENDLOOP_BUNDLE:?set LENDLOOP_BUNDLE to the s3:// folder holding src.tgz}
D=/opt/lendloop
P() { aws ssm get-parameter --name "$1" --with-decryption --query Parameter.Value --output text; }

mkdir -p $D/src $D/n8n $D/workflows
aws s3 cp --quiet $B/src.tgz /tmp/lendloop-src.tgz
rm -rf $D/src/* && tar xzf /tmp/lendloop-src.tgz -C $D/src
cp $D/src/n8n/workflows/*.json $D/workflows/
cp $D/src/deploy/docker-compose.prod.yml $D/docker-compose.yml
chown -R 1000:1000 $D/n8n

# --- app image (public build values only)
docker build -q -t lendloop:latest \
  --build-arg NEXT_PUBLIC_CONVEX_URL=https://fabulous-oriole-789.convex.cloud \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="$(cat $D/src/deploy/clerk-publishable-key)" \
  $D/src

umask 077
printf 'CLERK_SECRET_KEY=%s\n' "$(P /lendloop/prod/CLERK_SECRET_KEY)" > $D/.env.app
if [ ! -f $D/.n8n-encryption-key ]; then openssl rand -hex 24 > $D/.n8n-encryption-key; fi
cat > $D/.env.n8n <<EOF
LENDLOOP_WEBHOOK_SECRET=$(P /lendloop/prod/LENDLOOP_WEBHOOK_SECRET)
CONVEX_SITE_URL=https://fabulous-oriole-789.convex.site
LENDLOOP_MAIL_FROM=LendLoop <noreply@tanzaniteauto.com>
LENDLOOP_REPLY_TO=$(P /lendloop/prod/REPLY_TO)
LENDLOOP_APP_URL=https://lendloop.tanzaniteauto.com/app
N8N_ENCRYPTION_KEY=$(cat $D/.n8n-encryption-key)
EOF
umask 022

cd $D && docker compose up -d
for i in $(seq 1 40); do curl -sf http://$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' lendloop-n8n):5678/healthz >/dev/null && break; sleep 3; done
N8N=http://$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' lendloop-n8n):5678

# --- SMTP credential (Amazon SES) + workflows
cat > $D/n8n/smtp.json <<EOF
[{"id":"LendLoopSmtp0001","name":"LendLoop SMTP","type":"smtp","data":{"host":"$(P /tanzweb/prod/SMTP_HOST)","port":$(P /tanzweb/prod/SMTP_PORT),"secure":false,"user":"$(P /tanzweb/prod/SMTP_USER)","password":"$(P /tanzweb/prod/SMTP_PASS)"}}]
EOF
chown 1000:1000 $D/n8n/smtp.json
docker exec lendloop-n8n n8n import:credentials --input=/home/node/.n8n/smtp.json >/dev/null 2>&1
rm -f $D/n8n/smtp.json
docker exec lendloop-n8n n8n import:workflow --separate --input=/workflows >/dev/null 2>&1

# --- owner account (password kept in SSM) and activation through the REST API
J=/tmp/lendloop-n8n.cookies; rm -f $J
if ! aws ssm get-parameter --name /lendloop/prod/N8N_OWNER_PASSWORD >/dev/null 2>&1; then
  aws ssm put-parameter --name /lendloop/prod/N8N_OWNER_PASSWORD --type SecureString --value "Ll$(openssl rand -hex 10)A1" >/dev/null
fi
PW=$(P /lendloop/prod/N8N_OWNER_PASSWORD)
OWNER=$(P /lendloop/prod/N8N_OWNER_EMAIL)
curl -s -o /dev/null -c $J -H 'Content-Type: application/json' \
  -d "{\"email\":\"$OWNER\",\"firstName\":\"LendLoop\",\"lastName\":\"Owner\",\"password\":\"$PW\"}" $N8N/rest/owner/setup || true
curl -s -o /dev/null -D $J -H 'Content-Type: application/json' \
  -d "{\"emailOrLdapLoginId\":\"$OWNER\",\"password\":\"$PW\"}" $N8N/rest/login
# n8n marks its cookie Secure (https) and curl drops those over plain http: read Set-Cookie by hand.
C="Cookie: $(grep -io 'n8n-auth=[^;]*' $J | head -1)"
for id in LendLoopNotifyW1 LendLoopOverdueW LendLoopErrorWf1; do
  curl -s -H "$C" $N8N/rest/workflows/$id > /tmp/wf.json
  python3 -c "import json;d=json.load(open('/tmp/wf.json'))['data'];print(json.dumps({k:d[k] for k in ['name','nodes','connections','settings','versionId']}))" > /tmp/patch.json
  V=$(curl -s -H "$C" -X PATCH -H 'Content-Type: application/json' --data @/tmp/patch.json $N8N/rest/workflows/$id | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["versionId"])')
  [ $id = LendLoopErrorWf1 ] && continue
  curl -s -H "$C" -X POST -H 'Content-Type: application/json' -d "{\"versionId\":\"$V\"}" $N8N/rest/workflows/$id/activate \
    | python3 -c 'import sys,json;d=json.load(sys.stdin);print("'$id' active:",d.get("data",{}).get("active"),d.get("message",""))'
done
rm -f $J /tmp/wf.json /tmp/patch.json /tmp/lendloop-src.tgz
docker ps --filter name=lendloop --format '{{.Names}} {{.Status}}'
