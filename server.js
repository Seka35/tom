import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import QRCode from 'qrcode';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3005;
const PASSWORD_ADMIN = process.env.PASSWORD_ADMIN;
const JWT_SECRET = process.env.JWT_SECRET || 'tom_saban_nfc_secure_jwt_key_2026';
const DOMAIN = process.env.DOMAIN || 'tomsaban.com';

const DATA_FILE = path.join(__dirname, 'data', 'config.json');
const ANALYTICS_FILE = path.join(__dirname, 'data', 'analytics.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');

// Ensure directories exist
if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'avatar-' + uniqueSuffix + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format.'));
    }
  }
});

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Disable static caching for HTML/JS/CSS so updates show immediately
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));
app.use('/uploads', express.static(UPLOADS_DIR));

// Helper: Read Config
function getConfig() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Error reading config file:', err);
  }
  return { profile: {}, links: [] };
}

// Helper: Save Config
function saveConfig(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error saving config file:', err);
    return false;
  }
}

// Helper: Read Visitor Scans
function getAnalytics() {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const raw = fs.readFileSync(ANALYTICS_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Error reading analytics file:', err);
  }
  return { visits: [] };
}

// Helper: Save Visitor Scans
function saveAnalytics(data) {
  try {
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error saving analytics file:', err);
    return false;
  }
}

// Helper: User-Agent & Geo Parsers
function parseUserAgent(ua = '') {
  let os = 'Unknown OS';
  let device = 'Desktop';
  let browser = 'Unknown';

  if (/iphone|ipad|ipod/i.test(ua)) {
    os = 'iOS (iPhone/iPad)';
    device = 'Mobile';
  } else if (/android/i.test(ua)) {
    os = 'Android';
    device = 'Mobile';
  } else if (/macintosh|mac os x/i.test(ua)) {
    os = 'macOS';
    device = 'Desktop';
  } else if (/windows/i.test(ua)) {
    os = 'Windows';
    device = 'Desktop';
  } else if (/linux/i.test(ua)) {
    os = 'Linux';
    device = 'Desktop';
  }

  if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) {
    browser = 'Chrome';
  } else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) {
    browser = 'Safari';
  } else if (/firefox|fxios/i.test(ua)) {
    browser = 'Firefox';
  } else if (/edg/i.test(ua)) {
    browser = 'Edge';
  }

  return { os, device, browser };
}

function getClientIp(req) {
  let ip = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress || '';
  if (ip.includes(',')) {
    ip = ip.split(',')[0].trim();
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }
  return ip;
}

async function fetchGeoIp(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
    return { country: 'Local / LAN', city: 'Dev Environment', countryCode: '' };
  }
  try {
    const res = await fetch(`http://ip-api.com/json/${ip}?fields=status,country,city,countryCode`, { signal: AbortSignal.timeout(2000) });
    const data = await res.json();
    if (data && data.status === 'success') {
      return {
        country: data.country || 'Unknown',
        city: data.city || 'Unknown',
        countryCode: data.countryCode || ''
      };
    }
  } catch (err) {
    // Silent fail
  }
  return { country: 'Unknown', city: 'Unknown', countryCode: '' };
}

async function recordVisitorLog(req, type = 'Card Scan') {
  const ip = getClientIp(req);
  const ua = req.headers['user-agent'] || '';
  const lang = (req.headers['accept-language'] || 'Unknown').split(',')[0].trim();
  const { os, device, browser } = parseUserAgent(ua);
  const geo = await fetchGeoIp(ip);

  const logEntry = {
    id: 'visit-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    timestamp: new Date().toISOString(),
    ip: ip || 'Hidden IP',
    country: geo.country,
    city: geo.city,
    countryCode: geo.countryCode,
    os,
    device,
    browser,
    language: lang,
    type
  };

  const analytics = getAnalytics();
  analytics.visits = analytics.visits || [];
  analytics.visits.unshift(logEntry);

  // Keep max 200 recent logs to keep performance optimal
  if (analytics.visits.length > 200) {
    analytics.visits = analytics.visits.slice(0, 200);
  }
  saveAnalytics(analytics);
}

// Auth Middleware
function requireAuth(req, reqRes, next) {
  const token = req.cookies.admin_token || req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return reqRes.status(401).json({ success: false, message: 'Unauthorized. Please log in.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.admin = decoded;
    next();
  } catch (err) {
    return reqRes.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
  }
}

// ----------------------------------------------------
// Public API Endpoints
// ----------------------------------------------------

// GET Config (Public)
app.get('/api/config', (req, res) => {
  const config = getConfig();
  if (req.query.trackView === 'true') {
    config.profile.views = (config.profile.views || 0) + 1;
    saveConfig(config);
    recordVisitorLog(req, 'QR Scan / Visit');
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({ success: true, config });
});

// Link Click Analytics (Public)
app.post('/api/analytics/click', (req, res) => {
  const { linkId } = req.body;
  if (!linkId) return res.status(400).json({ success: false });

  const config = getConfig();
  const link = config.links.find(l => l.id === linkId);
  if (link) {
    link.clicks = (link.clicks || 0) + 1;
    saveConfig(config);
    recordVisitorLog(req, `Link Click (${link.title})`);
  }
  res.json({ success: true, clicks: link ? link.clicks : 0 });
});

// Generate vCard (.vcf)
app.get('/api/vcard', (req, res) => {
  const config = getConfig();
  const { profile, links } = config;

  const fullName = profile.name || 'Tom Saban';
  const nameParts = fullName.trim().split(' ');
  const lastName = nameParts.length > 1 ? nameParts.pop() : '';
  const firstName = nameParts.join(' ');

  let vcard = `BEGIN:VCARD\r\nVERSION:3.0\r\n`;
  vcard += `N:${lastName};${firstName};;;;;\r\n`;
  vcard += `FN:${fullName}\r\n`;
  if (profile.company) vcard += `ORG:${profile.company}\r\n`;
  if (profile.title) vcard += `TITLE:${profile.title}\r\n`;
  if (profile.phone) vcard += `TEL;TYPE=CELL,VOICE:${profile.phone}\r\n`;
  if (profile.email) vcard += `EMAIL;TYPE=INTERNET,PREF:${profile.email}\r\n`;
  if (profile.website) vcard += `URL:${profile.website}\r\n`;
  if (profile.bio) vcard += `NOTE:${profile.bio.replace(/\n/g, '\\n')}\r\n`;

  // Add active social links
  links.filter(l => l.active).forEach(l => {
    if (l.url) {
      vcard += `X-SOCIALPROFILE;TYPE=${l.type || 'other'}:${l.url}\r\n`;
    }
  });

  vcard += `END:VCARD\r\n`;

  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fullName.replace(/[^a-zA-Z0-9]/g, '_')}_contact.vcf"`);
  res.send(vcard);
});

// Generate QR Code SVG
app.get('/api/qrcode', async (req, res) => {
  try {
    const url = `https://${DOMAIN}`;
    const qrSvg = await QRCode.toString(url, {
      type: 'svg',
      color: {
        dark: '#00f2fe',
        light: '#0b0f19'
      },
      margin: 1,
      width: 320
    });
    res.type('image/svg+xml');
    res.send(qrSvg);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ----------------------------------------------------
// Auth Endpoints
// ----------------------------------------------------

// Admin Login
app.post('/api/login', (req, res) => {
  const { password } = req.body;
  if (!password || password !== PASSWORD_ADMIN) {
    return res.status(401).json({ success: false, message: 'Invalid password.' });
  }

  const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '7d' });
  res.cookie('admin_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });

  res.json({ success: true, token, message: 'Login successful.' });
});

// Check Auth Status
app.get('/api/check-auth', (req, res) => {
  const token = req.cookies.admin_token || req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.json({ authenticated: false });
  }
  try {
    jwt.verify(token, JWT_SECRET);
    res.json({ authenticated: true });
  } catch (err) {
    res.json({ authenticated: false });
  }
});

// Logout
app.post('/api/logout', (req, res) => {
  res.clearCookie('admin_token');
  res.json({ success: true });
});

// ----------------------------------------------------
// Admin Protected API Endpoints
// ----------------------------------------------------

// GET Visitor Scan Analytics Log
app.get('/api/admin/analytics', requireAuth, (req, res) => {
  const analytics = getAnalytics();
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({ success: true, visits: analytics.visits || [] });
});

// CLEAR Visitor Scan Logs
app.delete('/api/admin/analytics', requireAuth, (req, res) => {
  saveAnalytics({ visits: [] });
  res.json({ success: true, message: 'Analytics logs cleared.' });
});

// Update Full Config
app.put('/api/config', requireAuth, (req, res) => {
  const { profile, links } = req.body;
  if (!profile || !Array.isArray(links)) {
    return res.status(400).json({ success: false, message: 'Invalid data provided.' });
  }

  const currentConfig = getConfig();
  const updatedConfig = {
    profile: { ...currentConfig.profile, ...profile },
    links: links
  };

  if (saveConfig(updatedConfig)) {
    res.json({ success: true, message: 'Changes saved successfully!', config: updatedConfig });
  } else {
    res.status(500).json({ success: false, message: 'Failed to save configuration.' });
  }
});

// Avatar Upload
app.post('/api/upload-avatar', requireAuth, upload.single('avatar'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No file provided.' });
  }

  const avatarUrl = `/uploads/${req.file.filename}`;
  const config = getConfig();
  config.profile.avatar = avatarUrl;
  saveConfig(config);

  res.json({ success: true, avatarUrl, message: 'Profile picture updated successfully!' });
});

// Serve admin page explicitly
app.get('/admin', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Fallback to main page
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🚀 Digital Business Card Server Online!`);
  console.log(`🌐 Public: http://localhost:${PORT}`);
  console.log(`🔒 Admin: http://localhost:${PORT}/admin`);
  console.log(`====================================================`);
});
