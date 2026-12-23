#!/usr/bin/env bash
# RentIT backend deploy helper
# Usage: ./deploy.sh <backend-url> <github-pages-domain>
# Example: ./deploy.sh https://rentit-backend.up.railway.app https://rentit.github.io

set -euo pipefail

BACKEND_URL="${1:?Pass backend URL as first arg}"
PAGES_DOMAIN="${2:?Pass GitHub Pages domain as second arg}"

echo "==> Installing Python dependencies"
pip install -r requirements.txt

echo "==> Running migrations"
python manage.py migrate

echo "==> Collecting static files"
python manage.py collectstatic --noinput

echo "==> Updating frontend apiBase to $BACKEND_URL"
node -e "
const fs = require('fs');
const p = '../Frontend/script.js';
let s = fs.readFileSync(p, 'utf8');
s = s.replace(/apiBase:\s*'[^']*'/, \"apiBase: '$BACKEND_URL'\");
fs.writeFileSync(p, s);
"

echo "==> Setting CORS_ALLOWED_ORIGINS in Backend/.env"
cat > .env <<EOF
DJANGO_SECRET_KEY=$(python -c 'import secrets; print(secrets.token_urlsafe(50))')
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=$BACKEND_URL,localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=https://$PAGES_DOMAIN
DB_NAME=
EOF

echo "==> Done. Next steps:"
echo "  1. Set DB_* env vars in your cloud provider for your managed MySQL"
echo "  2. Set RAZORPAY_* keys if you use payments"
echo "  3. Push to GitHub and connect your repo to Railway/Render"
echo "  4. Run: python manage.py createsuperuser (via platform shell)"
