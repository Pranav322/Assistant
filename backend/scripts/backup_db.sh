#!/usr/bin/env bash
# Nightly Postgres backup -> Cloudflare R2 (same bucket as uploads, under backups/postgres/).
#
# Install on the VM (runs 03:17 UTC daily):
#   (crontab -l 2>/dev/null; echo '17 3 * * * /opt/Assistant/backend/scripts/backup_db.sh >> /var/log/contextly-backup.log 2>&1') | crontab -
#
# Restore into an empty database:
#   aws s3 cp s3://rag-chatbot/backups/postgres/<file>.sql.gz - --endpoint-url "$S3_ENDPOINT" \
#     | gunzip | docker compose exec -T postgres psql -U chatbot -d chatbot
#
# Credentials are read from backend/.env with grep (the file holds JSON values,
# so it is not safe to `source` in a shell).
set -euo pipefail
cd "$(dirname "$0")/.."

env_get() { grep -E "^$1=" .env | head -n1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'; }

S3_ENDPOINT="$(env_get S3_ENDPOINT)"
S3_BUCKET="$(env_get S3_BUCKET)"
S3_ACCESS_KEY_ID="$(env_get S3_ACCESS_KEY_ID)"
S3_SECRET_ACCESS_KEY="$(env_get S3_SECRET_ACCESS_KEY)"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
KEY="backups/postgres/${STAMP}.sql.gz"

docker compose exec -T postgres pg_dump -U chatbot -d chatbot --no-owner \
  | gzip -9 \
  | docker run --rm -i \
      -e AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" \
      -e AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" \
      -e AWS_DEFAULT_REGION=auto \
      amazon/aws-cli s3 cp - "s3://${S3_BUCKET}/${KEY}" --endpoint-url "$S3_ENDPOINT"

echo "$(date -u +%FT%TZ) backup ok: ${KEY}"
