import { getIconSvg } from './icons.js';
import { applyAccentColor } from './app.js';
import { TechParticles } from './particles.js';

let adminData = {
  profile: {},
  links: []
};
let techBg = null;

// Pagination state
let allVisits = [];
let currentPage = 1;
const itemsPerPage = 5;

document.addEventListener('DOMContentLoaded', () => {
  techBg = new TechParticles('bg-tech-canvas');
  checkAuth();
  setupLoginListener();
});

async function checkAuth() {
  try {
    const res = await fetch('/api/check-auth');
    const data = await res.json();

    if (data.authenticated) {
      showAdminDashboard();
    } else {
      showLoginView();
    }
  } catch (err) {
    showLoginView();
  }
}

function showLoginView() {
  document.getElementById('login-section').style.display = 'flex';
  document.getElementById('dashboard-section').style.display = 'none';
  document.getElementById('admin-nav').style.display = 'none';
}

async function showAdminDashboard() {
  document.getElementById('login-section').style.display = 'none';
  document.getElementById('dashboard-section').style.display = 'grid';
  document.getElementById('admin-nav').style.display = 'flex';

  await loadAdminData();
  await loadAnalyticsData();
  setupDashboardListeners();
}

function setupLoginListener() {
  const loginForm = document.getElementById('login-form');
  if (!loginForm) return;

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('admin-password').value;
    const errorEl = document.getElementById('login-error');

    errorEl.textContent = '';

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await res.json();

      if (data.success) {
        showToast('🔓 Login successful!');
        showAdminDashboard();
      } else {
        errorEl.textContent = data.message || 'Invalid password.';
      }
    } catch (err) {
      errorEl.textContent = 'Server connection error.';
    }
  });
}

async function loadAdminData() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();

    if (data.success && data.config) {
      adminData = data.config;
      const color = adminData.profile.accentColor || '#00f2fe';
      applyAccentColor(color);
      updateColorUI(color);
      renderProfileForm(adminData.profile);
      renderLinksManager(adminData.links);
      renderStats(adminData);
      loadQrPreview();
    }
  } catch (err) {
    showToast('Error loading configuration.');
  }
}

async function loadAnalyticsData() {
  try {
    const res = await fetch('/api/admin/analytics');
    const data = await res.json();

    if (data.success) {
      allVisits = data.visits || [];
      currentPage = 1;
      calculateAnalyticsStats(allVisits);
      renderAnalyticsFeedPage();
    }
  } catch (err) {
    console.error('Failed to load analytics:', err);
  }
}

function renderStats(data) {
  const viewsEl = document.getElementById('stat-views');
  const totalClicksEl = document.getElementById('stat-total-clicks');

  if (viewsEl) viewsEl.textContent = data.profile.views || 0;

  const clicksSum = data.links.reduce((acc, l) => acc + (l.clicks || 0), 0);
  if (totalClicksEl) totalClicksEl.textContent = clicksSum;
}

function calculateAnalyticsStats(visits) {
  const topLocationEl = document.getElementById('stat-top-location');
  const topDeviceEl = document.getElementById('stat-top-device');

  if (!visits || visits.length === 0) {
    if (topLocationEl) topLocationEl.textContent = '-';
    if (topDeviceEl) topDeviceEl.textContent = '-';
    return;
  }

  const locCounts = {};
  const deviceCounts = {};

  visits.forEach(v => {
    const loc = v.city && v.city !== 'Unknown' ? `${v.city}, ${v.country}` : (v.country || 'Unknown');
    locCounts[loc] = (locCounts[loc] || 0) + 1;

    const os = v.os || 'Unknown';
    deviceCounts[os] = (deviceCounts[os] || 0) + 1;
  });

  const topLoc = Object.keys(locCounts).reduce((a, b) => locCounts[a] > locCounts[b] ? a : b, '-');
  const topDev = Object.keys(deviceCounts).reduce((a, b) => deviceCounts[a] > deviceCounts[b] ? a : b, '-');

  if (topLocationEl) topLocationEl.textContent = topLoc.length > 14 ? topLoc.substring(0, 12) + '...' : topLoc;
  if (topDeviceEl) topDeviceEl.textContent = topDev;
}

function renderAnalyticsFeedPage() {
  const feedContainer = document.getElementById('scan-activity-feed');
  const pageInfoEl = document.getElementById('scan-page-info');
  const btnPrev = document.getElementById('btn-prev-page');
  const btnNext = document.getElementById('btn-next-page');

  if (!feedContainer) return;

  feedContainer.innerHTML = '';

  if (!allVisits || allVisits.length === 0) {
    feedContainer.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:24px;">No scan activity recorded yet. Scan your QR code to see live activity!</div>`;
    if (pageInfoEl) pageInfoEl.textContent = 'Page 1 of 1 (0 total scans)';
    if (btnPrev) btnPrev.disabled = true;
    if (btnNext) btnNext.disabled = true;
    return;
  }

  const totalPages = Math.ceil(allVisits.length / itemsPerPage) || 1;
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIndex = (currentPage - 1) * itemsPerPage;
  const pageVisits = allVisits.slice(startIndex, startIndex + itemsPerPage);

  pageVisits.forEach(v => {
    const card = document.createElement('div');
    card.className = 'scan-item-card';

    const dateStr = formatDate(v.timestamp);
    const osIcon = getOsIcon(v.os);
    const locStr = v.city && v.city !== 'Unknown' ? `${v.city}, ${v.country}` : (v.country || 'Unknown');

    card.innerHTML = `
      <div class="scan-item-left">
        <div class="scan-icon-box">
          ${osIcon}
        </div>
        <div class="scan-item-details">
          <div class="scan-location">
            📍 ${escapeHtml(locStr)}
          </div>
          <div class="scan-meta">
            <span>📅 ${dateStr}</span>
            <span>•</span>
            <span>🌐 IP: ${escapeHtml(v.ip || 'Hidden')}</span>
            <span>•</span>
            <span>🗣️ ${escapeHtml(v.language || 'Unknown')}</span>
          </div>
        </div>
      </div>

      <div style="display:flex; align-items:center; gap:8px;">
        <span class="scan-badge-pill">
          ${escapeHtml(v.type || 'QR Scan')}
        </span>
      </div>
    `;

    feedContainer.appendChild(card);
  });

  // Update Pagination Controls
  if (pageInfoEl) {
    pageInfoEl.textContent = `Page ${currentPage} of ${totalPages} (${allVisits.length} total scans)`;
  }
  if (btnPrev) btnPrev.disabled = currentPage <= 1;
  if (btnNext) btnNext.disabled = currentPage >= totalPages;
}

function getOsIcon(os = '') {
  const lower = os.toLowerCase();
  if (lower.includes('ios') || lower.includes('iphone') || lower.includes('ipad')) return '📱';
  if (lower.includes('android')) return '🤖';
  if (lower.includes('mac')) return '💻';
  if (lower.includes('windows')) return '🪟';
  if (lower.includes('linux')) return '🐧';
  return '📲';
}

function formatDate(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}/${month} ${hours}:${mins}`;
  } catch (err) {
    return isoStr;
  }
}

function renderProfileForm(profile) {
  if (!profile) return;
  document.getElementById('prof-name').value = profile.name || '';
  document.getElementById('prof-title').value = profile.title || '';
  document.getElementById('prof-bio').value = profile.bio || '';
  document.getElementById('prof-phone').value = profile.phone || '';
  document.getElementById('prof-email').value = profile.email || '';
  document.getElementById('prof-company').value = profile.company || '';
  document.getElementById('prof-website').value = profile.website || '';

  const currentColor = profile.accentColor || '#00f2fe';
  updateColorUI(currentColor);

  const avatarPreview = document.getElementById('avatar-preview');
  if (avatarPreview && profile.avatar) {
    avatarPreview.src = profile.avatar;
  }
}

function updateColorUI(color) {
  document.getElementById('prof-accent-color').value = color;
  
  const dot = document.getElementById('current-color-dot');
  if (dot) dot.style.background = color;

  const orb = document.getElementById('color-preview-orb');
  if (orb) orb.style.background = color;

  const picker = document.getElementById('modal-color-picker');
  if (picker) picker.value = color;

  updateActiveSwatch(color);
}

function updateActiveSwatch(color) {
  const swatches = document.querySelectorAll('.color-swatch');
  swatches.forEach(sw => {
    if (sw.dataset.color.toLowerCase() === color.toLowerCase()) {
      sw.classList.add('active');
    } else {
      sw.classList.remove('active');
    }
  });
}

function renderLinksManager(links) {
  const container = document.getElementById('admin-links-list');
  if (!container) return;

  container.innerHTML = '';

  if (!links || links.length === 0) {
    container.innerHTML = `<div style="text-align:center; color: var(--text-muted); padding:20px;">No links added yet. Click "Add New Link" above.</div>`;
    return;
  }

  links.forEach((link, index) => {
    const card = document.createElement('div');
    card.className = `admin-link-card ${link.active === false ? 'inactive' : ''}`;
    card.dataset.id = link.id;

    const iconType = link.icon || link.type || 'custom';
    const iconSvg = getIconSvg(iconType);

    card.innerHTML = `
      <div class="admin-link-header">
        <div class="admin-link-info">
          <div class="link-icon-box icon-${iconType}">
            ${iconSvg}
          </div>
          <div>
            <div style="font-weight:700; color:#fff;">${escapeHtml(link.title)}</div>
            <div style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(link.subtitle || link.url || '')}</div>
          </div>
        </div>

        <div class="link-actions">
          <span style="font-size:0.75rem; color:var(--accent-cyan); margin-right:4px;">👆 ${link.clicks || 0} clicks</span>
          
          <label class="switch" title="Toggle Visibility">
            <input type="checkbox" class="toggle-active" ${link.active !== false ? 'checked' : ''}>
            <span class="slider"></span>
          </label>

          <button class="btn-icon btn-edit" title="Edit Link">✏️</button>
          <button class="btn-icon btn-up" ${index === 0 ? 'disabled' : ''} title="Move Up">⬆️</button>
          <button class="btn-icon btn-down" ${index === links.length - 1 ? 'disabled' : ''} title="Move Down">⬇️</button>
          <button class="btn-icon btn-delete" title="Delete Link">🗑️</button>
        </div>
      </div>
    `;

    // Event listeners
    card.querySelector('.toggle-active').addEventListener('change', (e) => {
      link.active = e.target.checked;
      saveCurrentConfig();
      renderLinksManager(adminData.links);
    });

    card.querySelector('.btn-edit').addEventListener('click', () => {
      openEditModal(link);
    });

    card.querySelector('.btn-up').addEventListener('click', () => {
      if (index > 0) {
        const temp = adminData.links[index];
        adminData.links[index] = adminData.links[index - 1];
        adminData.links[index - 1] = temp;
        saveCurrentConfig();
      }
    });

    card.querySelector('.btn-down').addEventListener('click', () => {
      if (index < adminData.links.length - 1) {
        const temp = adminData.links[index];
        adminData.links[index] = adminData.links[index + 1];
        adminData.links[index + 1] = temp;
        saveCurrentConfig();
      }
    });

    card.querySelector('.btn-delete').addEventListener('click', () => {
      if (confirm(`Delete link "${link.title}"?`)) {
        adminData.links = adminData.links.filter(l => l.id !== link.id);
        saveCurrentConfig();
      }
    });

    container.appendChild(card);
  });
}

async function saveCurrentConfig() {
  try {
    const res = await fetch('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: adminData.profile,
        links: adminData.links
      })
    });
    const data = await res.json();
    if (data.success) {
      showToast('💾 Saved successfully!');
      renderLinksManager(adminData.links);
      renderStats(adminData);
    } else {
      showToast('❌ Error: ' + data.message);
    }
  } catch (err) {
    showToast('❌ Network error');
  }
}

function setupDashboardListeners() {
  // Pagination Listeners
  const btnPrev = document.getElementById('btn-prev-page');
  const btnNext = document.getElementById('btn-next-page');

  if (btnPrev) {
    btnPrev.addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage--;
        renderAnalyticsFeedPage();
      }
    });
  }

  if (btnNext) {
    btnNext.addEventListener('click', () => {
      const totalPages = Math.ceil(allVisits.length / itemsPerPage) || 1;
      if (currentPage < totalPages) {
        currentPage++;
        renderAnalyticsFeedPage();
      }
    });
  }

  // Color Modal Listeners
  const btnOpenColorModal = document.getElementById('btn-open-color-modal');
  const colorModal = document.getElementById('color-modal');
  const colorModalClose = document.getElementById('color-modal-close');
  const btnApplyModalColor = document.getElementById('btn-apply-modal-color');

  if (btnOpenColorModal && colorModal) {
    btnOpenColorModal.addEventListener('click', () => {
      colorModal.classList.add('active');
    });
  }

  if (colorModalClose && colorModal) {
    colorModalClose.addEventListener('click', () => {
      colorModal.classList.remove('active');
    });
  }

  if (colorModal) {
    colorModal.addEventListener('click', (e) => {
      if (e.target === colorModal) colorModal.classList.remove('active');
    });
  }

  // Modal Color Pickers & Swatches
  const modalColorPicker = document.getElementById('modal-color-picker');
  if (modalColorPicker) {
    modalColorPicker.addEventListener('input', (e) => {
      const color = e.target.value;
      adminData.profile.accentColor = color;
      updateColorUI(color);
      applyAccentColor(color);
    });
  }

  const modalSwatches = document.querySelectorAll('#modal-color-swatches .color-swatch');
  modalSwatches.forEach(sw => {
    sw.addEventListener('click', () => {
      const color = sw.dataset.color;
      adminData.profile.accentColor = color;
      updateColorUI(color);
      applyAccentColor(color);
    });
  });

  if (btnApplyModalColor) {
    btnApplyModalColor.addEventListener('click', async () => {
      colorModal.classList.remove('active');
      await saveCurrentConfig();
      showToast('🎨 Theme color updated and saved!');
    });
  }

  // Refresh Analytics Button
  const btnRefresh = document.getElementById('btn-refresh-analytics');
  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => {
      loadAnalyticsData();
      showToast('🔄 Scan feed updated!');
    });
  }

  // Clear Analytics Button
  const btnClear = document.getElementById('btn-clear-analytics');
  if (btnClear) {
    btnClear.addEventListener('click', async () => {
      if (confirm('Clear all visitor scan activity logs?')) {
        await fetch('/api/admin/analytics', { method: 'DELETE' });
        showToast('🗑️ Activity log cleared!');
        loadAnalyticsData();
      }
    });
  }

  // Profile Form Save
  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      adminData.profile = {
        ...adminData.profile,
        name: document.getElementById('prof-name').value,
        title: document.getElementById('prof-title').value,
        bio: document.getElementById('prof-bio').value,
        phone: document.getElementById('prof-phone').value,
        email: document.getElementById('prof-email').value,
        company: document.getElementById('prof-company').value,
        website: document.getElementById('prof-website').value,
        accentColor: document.getElementById('prof-accent-color').value || '#00f2fe'
      };
      await saveCurrentConfig();
    });
  }

  // Avatar Upload
  const avatarInput = document.getElementById('avatar-file-input');
  if (avatarInput) {
    avatarInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('avatar', file);

      showToast('⏳ Uploading picture...');
      try {
        const res = await fetch('/api/upload-avatar', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          adminData.profile.avatar = data.avatarUrl;
          document.getElementById('avatar-preview').src = data.avatarUrl;
          showToast('📸 Profile picture updated!');
        } else {
          showToast('❌ Error: ' + data.message);
        }
      } catch (err) {
        showToast('❌ Upload failed.');
      }
    });
  }

  // Add Link Modal Button
  const btnAddLink = document.getElementById('btn-add-link');
  if (btnAddLink) {
    btnAddLink.addEventListener('click', () => {
      openEditModal(null);
    });
  }

  // Link Form Modal Save
  const linkModalForm = document.getElementById('link-modal-form');
  if (linkModalForm) {
    linkModalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveLinkFromModal();
    });
  }

  // Type change listener for smart helpers
  const linkTypeSelect = document.getElementById('modal-link-type');
  if (linkTypeSelect) {
    linkTypeSelect.addEventListener('change', () => {
      onLinkTypeChange(linkTypeSelect.value);
    });
  }

  // Modal Close
  const linkModalClose = document.getElementById('link-modal-close');
  if (linkModalClose) {
    linkModalClose.addEventListener('click', () => {
      document.getElementById('link-modal').classList.remove('active');
    });
  }

  // Logout Button
  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await fetch('/api/logout', { method: 'POST' });
      showToast('Logged out.');
      showLoginView();
    });
  }
}

function onLinkTypeChange(type) {
  const waGroup = document.getElementById('wa-fields-group');
  const platformGroup = document.getElementById('platform-helper-group');
  const urlGroup = document.getElementById('url-fields-group');
  const iconSelect = document.getElementById('modal-link-icon');

  const titleEl = document.getElementById('platform-helper-title');
  const labelEl = document.getElementById('platform-input-label');
  const prefixEl = document.getElementById('platform-input-prefix');
  const inputEl = document.getElementById('modal-platform-value');

  if (iconSelect) iconSelect.value = type;

  if (type === 'whatsapp') {
    if (waGroup) waGroup.style.display = 'block';
    if (platformGroup) platformGroup.style.display = 'none';
    if (urlGroup) urlGroup.style.display = 'none';
  } else if (['instagram', 'facebook', 'tiktok', 'telegram', 'linkedin', 'phone', 'email'].includes(type)) {
    if (waGroup) waGroup.style.display = 'none';
    if (platformGroup) platformGroup.style.display = 'block';
    if (urlGroup) urlGroup.style.display = 'none';

    if (type === 'instagram') {
      titleEl.textContent = '📸 Instagram Profile';
      labelEl.textContent = 'Username / Handle';
      prefixEl.textContent = 'instagram.com/';
      inputEl.placeholder = 'tomsaban';
    } else if (type === 'facebook') {
      titleEl.textContent = '📘 Facebook Profile or Page';
      labelEl.textContent = 'Username / Page ID';
      prefixEl.textContent = 'facebook.com/';
      inputEl.placeholder = 'tomsaban';
    } else if (type === 'tiktok') {
      titleEl.textContent = '🎵 TikTok Profile';
      labelEl.textContent = 'Handle';
      prefixEl.textContent = 'tiktok.com/@';
      inputEl.placeholder = 'tomsaban';
    } else if (type === 'telegram') {
      titleEl.textContent = '✈️ Telegram Direct Chat';
      labelEl.textContent = 'Username';
      prefixEl.textContent = 't.me/';
      inputEl.placeholder = 'tomsaban';
    } else if (type === 'linkedin') {
      titleEl.textContent = '💼 LinkedIn Profile';
      labelEl.textContent = 'Profile Handle';
      prefixEl.textContent = 'linkedin.com/in/';
      inputEl.placeholder = 'tomsaban';
    } else if (type === 'phone') {
      titleEl.textContent = '📞 Direct Phone Call';
      labelEl.textContent = 'Phone Number (International)';
      prefixEl.textContent = 'tel:';
      inputEl.placeholder = '+33600000000';
    } else if (type === 'email') {
      titleEl.textContent = '✉️ Direct Email';
      labelEl.textContent = 'Email Address';
      prefixEl.textContent = 'mailto:';
      inputEl.placeholder = 'contact@tomsaban.com';
    }
  } else {
    if (waGroup) waGroup.style.display = 'none';
    if (platformGroup) platformGroup.style.display = 'none';
    if (urlGroup) urlGroup.style.display = 'block';
  }
}

function openEditModal(link) {
  const modal = document.getElementById('link-modal');
  const titleEl = document.getElementById('modal-title');
  const idEl = document.getElementById('modal-link-id');

  if (!modal) return;

  if (link) {
    titleEl.textContent = 'Edit Link';
    idEl.value = link.id;
    document.getElementById('modal-link-type').value = link.type || 'custom';
    document.getElementById('modal-link-title').value = link.title || '';
    document.getElementById('modal-link-subtitle').value = link.subtitle || '';
    document.getElementById('modal-link-icon').value = link.icon || link.type || 'custom';

    if (link.type === 'whatsapp') {
      document.getElementById('wa-phone').value = link.value || '';
      document.getElementById('wa-message').value = link.message || '';
    } else if (['instagram', 'facebook', 'tiktok', 'telegram', 'linkedin', 'phone', 'email'].includes(link.type)) {
      document.getElementById('modal-platform-value').value = link.value || extractHandle(link.url, link.type);
    } else {
      document.getElementById('modal-link-url').value = link.url || '';
    }
  } else {
    titleEl.textContent = 'Add New Link';
    idEl.value = '';
    document.getElementById('modal-link-type').value = 'whatsapp';
    document.getElementById('modal-link-title').value = 'My WhatsApp';
    document.getElementById('modal-link-subtitle').value = 'Chat directly with me';
    document.getElementById('modal-link-url').value = '';
    document.getElementById('modal-link-icon').value = 'whatsapp';
    document.getElementById('wa-phone').value = '+33600000000';
    document.getElementById('wa-message').value = 'Hi Tom, I just scanned your NFC business card!';
  }

  onLinkTypeChange(document.getElementById('modal-link-type').value);
  modal.classList.add('active');
}

function extractHandle(url = '', type = '') {
  if (!url) return '';
  if (type === 'phone') return url.replace('tel:', '');
  if (type === 'email') return url.replace('mailto:', '');

  let clean = url.replace('https://', '').replace('http://', '').replace('www.', '');
  const parts = clean.split('/');
  return parts[parts.length - 1] || parts[parts.length - 2] || clean;
}

function saveLinkFromModal() {
  const linkId = document.getElementById('modal-link-id').value;
  const type = document.getElementById('modal-link-type').value;
  const title = document.getElementById('modal-link-title').value;
  const subtitle = document.getElementById('modal-link-subtitle').value;
  const icon = document.getElementById('modal-link-icon').value;

  let url = '';
  let value = '';
  let message = '';

  if (type === 'whatsapp') {
    const rawPhone = document.getElementById('wa-phone').value.trim();
    message = document.getElementById('wa-message').value.trim();
    const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
    value = rawPhone;
    url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  } else if (['instagram', 'facebook', 'tiktok', 'telegram', 'linkedin', 'phone', 'email'].includes(type)) {
    const rawVal = document.getElementById('modal-platform-value').value.trim();
    value = rawVal;

    if (rawVal.startsWith('http://') || rawVal.startsWith('https://')) {
      url = rawVal;
    } else {
      if (type === 'instagram') url = `https://instagram.com/${rawVal.replace('@', '')}`;
      else if (type === 'facebook') url = `https://facebook.com/${rawVal}`;
      else if (type === 'tiktok') url = `https://tiktok.com/@${rawVal.replace('@', '')}`;
      else if (type === 'telegram') url = `https://t.me/${rawVal.replace('@', '')}`;
      else if (type === 'linkedin') url = `https://linkedin.com/in/${rawVal}`;
      else if (type === 'phone') url = `tel:${rawVal}`;
      else if (type === 'email') url = `mailto:${rawVal}`;
    }
  } else {
    url = document.getElementById('modal-link-url').value.trim();
    value = url;
  }

  if (!title) {
    showToast('⚠️ Please enter a title.');
    return;
  }

  if (linkId) {
    // Edit existing
    const existing = adminData.links.find(l => l.id === linkId);
    if (existing) {
      existing.type = type;
      existing.title = title;
      existing.subtitle = subtitle;
      existing.icon = icon;
      existing.url = url;
      existing.value = value;
      existing.message = message;
    }
  } else {
    // Add new
    const newLink = {
      id: 'link-' + Date.now(),
      type,
      title,
      subtitle,
      icon,
      url,
      value,
      message,
      active: true,
      clicks: 0
    };
    adminData.links.push(newLink);
  }

  document.getElementById('link-modal').classList.remove('active');
  saveCurrentConfig();
}

async function loadQrPreview() {
  const qrBox = document.getElementById('admin-qr-preview');
  if (!qrBox) return;

  try {
    const res = await fetch('/api/qrcode');
    const svgText = await res.text();
    qrBox.innerHTML = svgText;
  } catch (err) {
    qrBox.innerHTML = `<p style="color:#ff4757;">Failed to load QR</p>`;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>"']/g, function(m) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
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
