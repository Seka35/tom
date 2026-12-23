# 🚀 Digital Business Card & Admin Dashboard (tomsaban.com)

Ultra-modern, dark glassmorphic NFC & QR Code Digital Business Card web app with a dynamic Admin Dashboard and one-click SSL deployment for **tomsaban.com**.

---

## 🎨 Key Features

1. **Public Digital Business Card (`tomsaban.com`)**:
   - Obsidian dark glassmorphism theme with smooth ambient glowing background effects.
   - Dedicated **WhatsApp Direct** link with pre-filled messaging & custom phone number.
   - High-grade SVG vector icon library (WhatsApp, Instagram, Facebook, Website, Phone, Email, Telegram, TikTok, LinkedIn...).
   - **Save Contact (.vcf)** dynamic vCard download for iPhone & Android contacts.
   - **Share QR Modal** for phone-to-phone scanning.

2. **Admin Dashboard (`tomsaban.com/admin`)**:
   - Secured with password specified in `.env` (`PASSWORD_ADMIN=<your-admin-password>`).
   - Profile picture (Avatar) upload & preview tool.
   - Full Link CRUD (Add, Edit, Toggle Visibility, Reorder, Delete).
   - Profile info management (Name, Headline/Title, Bio, Phone, Email, Company, Website).
   - High-resolution SVG QR Code download for physical NFC card printing.
   - Card view counter and individual link click analytics.

---

## 💻 1-Command VPS Deployment Guide

### Step 1: Upload files to your VPS
Upload project files to your VPS (e.g., `/var/www/tomsaban.com` or `/root/TOM`).

### Step 2: Run the deployment script
SSH into your VPS terminal and execute:

```bash
cd /path/to/your/project
sudo bash deploy.sh
```

### What `deploy.sh` handles automatically:
1. Installs **Node.js 20 LTS**, **PM2**, **Nginx**, and **Certbot**.
2. Installs dependencies (`npm install --production`).
3. Starts app background daemon with **PM2** (with auto-restart on boot).
4. Configures **Nginx** reverse proxy to port 3000.
5. Obtains Let's Encrypt **HTTPS SSL Certificates** for `tomsaban.com` and `www.tomsaban.com`.
6. Configures UFW firewall rules.

---

## ⚙️ Environment Variables (.env)

```env
PASSWORD_ADMIN=<your-admin-password>
PORT=3000
DOMAIN=tomsaban.com
JWT_SECRET=tom_saban_nfc_secure_jwt_key_2026_x89f
```

---

## 🔍 Useful VPS Commands

- **Check logs**: `pm2 logs tomsaban-card`
- **Restart app**: `pm2 restart tomsaban-card`
- **Nginx status**: `systemctl status nginx`
- **Reload Nginx**: `sudo systemctl reload nginx`
