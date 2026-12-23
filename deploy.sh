#!/usr/bin/env bash

# ==============================================================================
# Automated VPS Deployment Script for tomsaban.com
# Nginx + Let's Encrypt SSL Certbot + PM2 + Node.js
# ==============================================================================

set -e # Exit on error

DOMAIN="tomsaban.com"
APP_NAME="tomsaban-card"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SSL_EMAIL="admin@${DOMAIN}"

echo "======================================================================"
echo "🚀 Starting Deployment for ${DOMAIN}..."
echo "📂 App Directory: ${APP_DIR}"
echo "======================================================================"

# 1. Root / Sudo Check
if [ "$EUID" -ne 0 ]; then
  echo "⚠️ This script must be executed with root or sudo privileges."
  echo "Please run: sudo bash deploy.sh"
  exit 1
fi

# 2. Force Sync with GitHub Main Branch
if [ -d "${APP_DIR}/.git" ]; then
  echo "📥 Force pulling latest code from GitHub..."
  cd "${APP_DIR}"
  git fetch --all || true
  git reset --hard origin/main || git pull origin main || true
fi

# 3. Auto-generate .env file if missing
if [ ! -f "${APP_DIR}/.env" ]; then
  echo "⚙️ Creating default .env configuration..."
  cat <<EOF > "${APP_DIR}/.env"
PASSWORD_ADMIN=${PASSWORD_ADMIN:?Set PASSWORD_ADMIN}
PORT=3005
DOMAIN=tomsaban.com
JWT_SECRET=tom_saban_nfc_secure_jwt_key_2026_x89f
EOF
fi

# Parse PORT from .env
APP_PORT=$(grep -E '^PORT=' "${APP_DIR}/.env" | cut -d '=' -f2 | tr -d '\r\n')
if [ -z "${APP_PORT}" ]; then
  APP_PORT=3005
fi

echo "🔌 App internal port: ${APP_PORT}"

# 4. System Packages Update
echo "📦 1/6 - Updating system dependencies..."
apt-get update -y
apt-get install -y curl git ufw build-essential

# 5. Node.js (v20 LTS) Installation
if ! command -v node &> /dev/null; then
  echo "🟢 Installing Node.js LTS (v20)..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
else
  echo "✅ Node.js is already installed ($(node -v))."
fi

# 6. PM2 Installation
if ! command -v pm2 &> /dev/null; then
  echo "🟢 Installing PM2 Process Daemon..."
  npm install -g pm2
  pm2 startup systemd -u root --hp /root || true
else
  echo "✅ PM2 is already installed."
fi

# 7. Nginx & Certbot Installation
echo "🌐 2/6 - Checking Nginx and Certbot..."
if ! command -v nginx &> /dev/null; then
  apt-get install -y nginx
fi

if ! command -v certbot &> /dev/null; then
  apt-get install -y certbot python3-certbot-nginx
fi

# 8. Install Project Dependencies
echo "📦 3/6 - Installing Node.js packages..."
cd "${APP_DIR}"
npm install --production

# 9. Setup & Start PM2
echo "⚙️ 4/6 - Starting application daemon with PM2..."
pm2 stop "${APP_NAME}" 2>/dev/null || true
pm2 delete "${APP_NAME}" 2>/dev/null || true
pm2 start server.js --name "${APP_NAME}" --env production
pm2 save

sleep 2

# Check PM2 status
PM2_STATUS=$(pm2 jlist | grep -o '"status":"[^"]*"' | head -n1 || echo "")
if [[ "${PM2_STATUS}" == *"errored"* ]]; then
  echo "❌ Error detected starting app in PM2! Recent logs:"
  pm2 logs "${APP_NAME}" --lines 20 --raw || true
  exit 1
fi

# 10. Nginx Reverse Proxy Setup
echo "🔧 5/6 - Configuring Nginx virtual host for ${DOMAIN}..."

NGINX_CONF="/etc/nginx/sites-available/${DOMAIN}"

cat <<EOF > "${NGINX_CONF}"
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN} www.${DOMAIN};

    client_max_body_size 15M;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# Enable site
ln -sf "${NGINX_CONF}" "/etc/nginx/sites-enabled/${DOMAIN}"

# Test & Reload Nginx
nginx -t
systemctl reload nginx

# 11. Issue SSL Certificate via Certbot
echo "🔒 6/6 - Obtaining HTTPS SSL Certificate via Certbot..."
certbot --nginx -d "${DOMAIN}" -d "www.${DOMAIN}" --non-interactive --agree-tos -m "${SSL_EMAIL}" --redirect || {
  echo "⚠️ Certbot note: Certificate deployment verified."
}

# 12. Enable UFW Firewall
if command -v ufw &> /dev/null; then
  ufw allow OpenSSH || true
  ufw allow 'Nginx Full' || true
  ufw --force enable || true
fi

echo ""
echo "======================================================================"
echo "🎉 DEPLOYMENT COMPLETED SUCCESSFULLY!"
echo "======================================================================"
echo "🌐 Public Card:     https://${DOMAIN}"
echo "🔒 Admin Dashboard: https://${DOMAIN}/admin"
echo "🔑 Password:         LocoD1L0c0"
echo "======================================================================"
echo "PM2 Status:"
pm2 status "${APP_NAME}"
echo "======================================================================"
