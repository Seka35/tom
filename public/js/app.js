import { getIconSvg } from './icons.js';
import { TechParticles } from './particles.js';

let appConfig = null;
let techBg = null;

document.addEventListener('DOMContentLoaded', () => {
  techBg = new TechParticles('bg-tech-canvas');
  initApp();
  setupEventListeners();
});

async function initApp() {
  try {
    const res = await fetch('/api/config?trackView=true');
    const data = await res.json();

    if (data.success && data.config) {
      appConfig = data.config;
      applyAccentColor(data.config.profile?.accentColor);
      renderProfile(data.config.profile);
      renderLinks(data.config.links);
    }
  } catch (err) {
    console.error('Error loading profile:', err);
    showToast('Failed to load profile data.');
  }
}

export function applyAccentColor(color) {
  if (!color) color = '#00f2fe';
  const root = document.documentElement;

  if (techBg) {
    techBg.setAccentColor(color);
  }

  const secondaryColor = adjustBrightness(color, -25);

  root.style.setProperty('--accent-cyan', color);
  root.style.setProperty('--accent-blue', secondaryColor);
  root.style.setProperty('--border-glow', color + '55');
  root.style.setProperty('--shadow-glow', `0 10px 30px -10px ${color}66`);

  // Update background orbs
  const orb1 = document.querySelector('.bg-orb-1');
  const orb2 = document.querySelector('.bg-orb-2');
  if (orb1) orb1.style.background = `radial-gradient(circle, ${color} 0%, rgba(7, 9, 14, 0.9) 70%)`;
  if (orb2) orb2.style.background = `radial-gradient(circle, ${secondaryColor} 0%, rgba(7, 9, 14, 0.95) 75%)`;
}

function adjustBrightness(hex, percent) {
  try {
    let num = parseInt(hex.replace('#', ''), 16);
    let amt = Math.round(2.55 * percent);
    let R = (num >> 16) + amt;
    let G = (num >> 8 & 0x00FF) + amt;
    let B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 + (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 + (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 + (B < 255 ? (B < 1 ? 0 : B) : 255)).toString(16).slice(1);
  } catch (err) {
    return hex;
  }
}

function renderProfile(profile) {
  if (!profile) return;

  const nameEl = document.getElementById('profile-name');
  const titleEl = document.getElementById('profile-title');
  const bioEl = document.getElementById('profile-bio');
  const avatarEl = document.getElementById('profile-avatar');

  if (nameEl) nameEl.textContent = profile.name || 'Tom Saban';
  if (titleEl) titleEl.textContent = profile.title || 'Entrepreneur & Consultant';
  if (bioEl) bioEl.textContent = profile.bio || '';
  if (avatarEl && profile.avatar) {
    avatarEl.src = profile.avatar;
    avatarEl.onerror = () => {
      avatarEl.src = '/uploads/default-avatar.svg';
    };
  }

  // Update page title
  document.title = `${profile.name || 'Tom Saban'} | Digital Business Card`;
}

function renderLinks(links) {
  const container = document.getElementById('links-container');
  if (!container) return;

  container.innerHTML = '';
  const activeLinks = (links || []).filter(l => l.active !== false);

  if (activeLinks.length === 0) {
    container.innerHTML = `<div style="text-align:center; color: var(--text-muted); padding: 20px;">No links active at the moment.</div>`;
    return;
  }

  activeLinks.forEach(link => {
    const card = document.createElement('a');
    card.className = 'link-card';
    card.href = link.url || '#';
    card.target = link.url && (link.url.startsWith('http') || link.url.startsWith('https')) ? '_blank' : '_self';
    card.rel = 'noopener noreferrer';

    // Handle analytics tracking
    card.addEventListener('click', () => {
      trackLinkClick(link.id);
    });

    const iconType = link.icon || link.type || 'custom';
    const svgIcon = getIconSvg(iconType);

    card.innerHTML = `
      <div class="link-icon-box icon-${iconType}">
        ${svgIcon}
      </div>
      <div class="link-details">
        <div class="link-title">${escapeHtml(link.title)}</div>
        <div class="link-subtitle">${escapeHtml(link.subtitle || link.value || '')}</div>
      </div>
      <div class="link-arrow">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="9 18 15 12 9 6"/>
        </svg>
      </div>
    `;

    container.appendChild(card);
  });
}

async function trackLinkClick(linkId) {
  try {
    fetch('/api/analytics/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linkId })
    });
  } catch (err) {
    // Silent fail
  }
}

function setupEventListeners() {
  // Save Contact VCF Button
  const saveBtn = document.getElementById('btn-save-vcard');
  if (saveBtn) {
    saveBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/api/vcard';
      showToast('📥 Contact card (.vcf) downloaded!');
    });
  }

  // Share / QR Modal
  const shareBtn = document.getElementById('btn-share-qr');
  const qrModal = document.getElementById('qr-modal');
  const modalClose = document.getElementById('modal-close');

  if (shareBtn && qrModal) {
    shareBtn.addEventListener('click', async () => {
      const qrContainer = document.getElementById('qr-container');
      if (qrContainer) {
        try {
          const res = await fetch('/api/qrcode');
          const svgText = await res.text();
          qrContainer.innerHTML = svgText;
        } catch (err) {
          qrContainer.innerHTML = `<p style="color:#ff4757;">Failed to load QR Code</p>`;
        }
      }
      qrModal.classList.add('active');
    });
  }

  if (modalClose && qrModal) {
    modalClose.addEventListener('click', () => {
      qrModal.classList.remove('active');
    });
  }

  if (qrModal) {
    qrModal.addEventListener('click', (e) => {
      if (e.target === qrModal) {
        qrModal.classList.remove('active');
      }
    });
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, function(m) {
    return {
      '&': '&amp;',
      '<': '&lt;',
       me: '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[m];
  });
}

function showToast(message) {
  let toastContainer = document.querySelector('.toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}
