let entriesData = [];
let autocompleteData = {};

document.addEventListener('DOMContentLoaded', init);

function init() {
    fetchEntries();
    fetchAutocomplete();

    document.getElementById('add-form').addEventListener('submit', addEntry);
    document.getElementById('company').addEventListener('input', handleCompanyInput);
    document.getElementById('dismiss-banner').addEventListener('click', () => {
        document.getElementById('lock-banner').classList.add('hidden');
    });

    document.getElementById('edit-form').addEventListener('submit', saveEdit);
    document.getElementById('cancel-edit').addEventListener('click', () => {
        document.getElementById('edit-modal').classList.add('hidden');
    });

    // Close modal on backdrop click
    document.getElementById('edit-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('edit-modal')) {
            document.getElementById('edit-modal').classList.add('hidden');
        }
    });

    // Close suggestions on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.autocomplete-wrapper')) {
            document.getElementById('company-suggestions').classList.add('hidden');
        }
    });

    // Health check polling
    setInterval(checkHealth, 10000);
    checkHealth();
}

/* ── Data Fetching ──────────────────────────────────── */

async function fetchEntries() {
    try {
        const res = await fetch('/entries');
        if (!res.ok) throw new Error('Failed to fetch entries');
        entriesData = await res.json();
        renderTable(entriesData);
        renderStats(entriesData);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function fetchAutocomplete() {
    try {
        const res = await fetch('/autocomplete/companies');
        if (res.ok) {
            autocompleteData = await res.json();
        }
    } catch (err) {
        console.error('Failed to load autocomplete data', err);
    }
}

/* ── Rendering ──────────────────────────────────────── */

function renderTable(entries) {
    const tbody = document.getElementById('table-body');
    tbody.innerHTML = '';

    if (entries.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:3rem;color:var(--text-muted);">No applications yet. Add your first one above!</td></tr>`;
        return;
    }

    entries.forEach(entry => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-id', entry.id);
        tr.style.animation = 'fadeIn 0.3s ease forwards';

        const appliedDate = entry.applied_date ? formatDate(entry.applied_date) : '—';
        const lastUpdated = entry.last_updated ? formatDateTime(entry.last_updated) : '—';
        const notes = entry.notes || '';
        const company = entry.company || '';
        const role = entry.role || '';
        const statusClass = getStatusClass(entry.status);

        // Build status select
        const statuses = ['Applied', 'Under Review', 'Interview / Next Stage', 'Accepted', 'Rejected', 'Withdrawn'];
        const options = statuses.map(s =>
            `<option value="${s}" ${entry.status === s ? 'selected' : ''}>${s}</option>`
        ).join('');

        tr.innerHTML = `
            <td>${entry.s_no}</td>
            <td class="company-cell"><strong>${escapeHTML(company)}</strong></td>
            <td>${escapeHTML(role)}</td>
            <td>${appliedDate}</td>
            <td>
                <select class="status-select ${statusClass}" data-entry-id="${entry.id}" onchange="updateStatus(this)">
                    ${options}
                </select>
            </td>
            <td class="notes-cell" title="${escapeHTML(notes)}">${escapeHTML(notes)}</td>
            <td class="date-cell">${lastUpdated}</td>
            <td class="actions-cell">
                <button type="button" class="btn-icon" onclick="openEditModal('${entry.id}')" title="Edit">✏️</button>
                <button type="button" class="btn-icon btn-delete" onclick="deleteEntry('${entry.id}')" title="Delete">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function renderStats(entries) {
    const container = document.getElementById('stats-container');

    const statusList = ['Applied', 'Under Review', 'Interview / Next Stage', 'Accepted', 'Rejected', 'Withdrawn'];
    const counts = {};
    statusList.forEach(s => counts[s] = 0);
    entries.forEach(e => {
        if (counts[e.status] !== undefined) counts[e.status]++;
    });

    const statusColors = {
        'Applied': '#6b7280',
        'Under Review': '#3b82f6',
        'Interview / Next Stage': '#f59e0b',
        'Accepted': '#22c55e',
        'Rejected': '#ef4444',
        'Withdrawn': '#eab308'
    };

    let html = `<div class="stat-badge stat-total"><span class="stat-count">${entries.length}</span> Total</div>`;

    statusList.forEach(status => {
        const color = statusColors[status];
        html += `<div class="stat-badge">
            <span class="stat-dot" style="background:${color}"></span>
            <span class="stat-count">${counts[status]}</span> ${status}
        </div>`;
    });

    container.innerHTML = html;
}

/* ── CRUD Operations ────────────────────────────────── */

async function addEntry(e) {
    e.preventDefault();
    const form = e.target;

    const company = form.company.value.trim();
    if (!company) {
        showToast('Company is required', 'error');
        return;
    }

    const data = {
        company: company,
        role: form.role.value.trim() || null,
        applied_date: form.applied_date.value || null,
        status: form.status.value,
        notes: form.notes.value.trim() || null
    };

    try {
        const res = await fetch('/entries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.detail || 'Failed to add entry');
        }

        form.reset();
        document.getElementById('role-chips').classList.add('hidden');
        showToast('Application added successfully!', 'success');
        fetchEntries();
        fetchAutocomplete();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// Called directly from inline onchange on status <select>
window.updateStatus = async function(selectEl) {
    const id = selectEl.getAttribute('data-entry-id');
    const newStatus = selectEl.value;

    try {
        const res = await fetch(`/entries/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        if (!res.ok) throw new Error('Failed to update status');

        // Update class for styling
        selectEl.className = `status-select ${getStatusClass(newStatus)}`;
        showToast('Status updated', 'success');
        fetchEntries();
    } catch (err) {
        showToast(err.message, 'error');
        fetchEntries();
    }
}

window.openEditModal = function(id) {
    const entry = entriesData.find(e => e.id === id);
    if (!entry) return;

    document.getElementById('edit-id').value = entry.id;
    document.getElementById('edit-company').value = entry.company || '';
    document.getElementById('edit-role').value = entry.role || '';
    document.getElementById('edit-applied_date').value = entry.applied_date || '';
    document.getElementById('edit-status').value = entry.status;
    document.getElementById('edit-notes').value = entry.notes || '';

    document.getElementById('edit-modal').classList.remove('hidden');
}

async function saveEdit(e) {
    e.preventDefault();
    const id = document.getElementById('edit-id').value;

    const company = document.getElementById('edit-company').value.trim();
    if (!company) {
        showToast('Company is required', 'error');
        return;
    }

    const data = {
        company: company,
        role: document.getElementById('edit-role').value.trim() || null,
        applied_date: document.getElementById('edit-applied_date').value || null,
        status: document.getElementById('edit-status').value,
        notes: document.getElementById('edit-notes').value.trim() || null
    };

    try {
        const res = await fetch(`/entries/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!res.ok) throw new Error('Failed to update entry');

        document.getElementById('edit-modal').classList.add('hidden');
        showToast('Application updated', 'success');
        fetchEntries();
        fetchAutocomplete();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

window.deleteEntry = async function(id) {
    if (!confirm('Are you sure you want to delete this application?')) return;

    try {
        const res = await fetch(`/entries/${id}`, { method: 'DELETE' });
        if (!res.ok && res.status !== 204) throw new Error('Failed to delete entry');

        showToast('Application deleted', 'success');
        fetchEntries();
        fetchAutocomplete();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ── Autocomplete ───────────────────────────────────── */

function handleCompanyInput(e) {
    const val = e.target.value.toLowerCase().trim();
    const suggestionsBox = document.getElementById('company-suggestions');
    const chipsBox = document.getElementById('role-chips');

    if (!val) {
        suggestionsBox.classList.add('hidden');
        chipsBox.classList.add('hidden');
        return;
    }

    const matches = Object.keys(autocompleteData).filter(c => c.toLowerCase().includes(val));

    if (matches.length > 0) {
        suggestionsBox.innerHTML = matches.map(m =>
            `<div class="suggestion-item" onclick="selectCompany('${escapeAttr(m)}')">${escapeHTML(m)}</div>`
        ).join('');
        suggestionsBox.classList.remove('hidden');
    } else {
        suggestionsBox.classList.add('hidden');
    }

    // Also show role chips if there's an exact match
    const exactMatch = Object.keys(autocompleteData).find(c => c.toLowerCase() === val);
    if (exactMatch) {
        showRoleChips(exactMatch);
    } else {
        chipsBox.classList.add('hidden');
    }
}

window.selectCompany = function(company) {
    document.getElementById('company').value = company;
    document.getElementById('company-suggestions').classList.add('hidden');
    showRoleChips(company);
}

function showRoleChips(company) {
    const roles = autocompleteData[company] || [];
    const chipsBox = document.getElementById('role-chips');

    if (roles.length > 0) {
        chipsBox.innerHTML = `<span class="chips-label">Previously applied for:</span>` +
            roles.map(r =>
                `<span class="chip" onclick="selectRole('${escapeAttr(r)}')">${escapeHTML(r)}</span>`
            ).join('');
        chipsBox.classList.remove('hidden');
    } else {
        chipsBox.classList.add('hidden');
    }
}

window.selectRole = function(role) {
    document.getElementById('role').value = role;
}

/* ── Health Check ───────────────────────────────────── */

async function checkHealth() {
    try {
        const res = await fetch('/health');
        if (res.ok) {
            const data = await res.json();
            const banner = document.getElementById('lock-banner');
            if (data.locked) {
                banner.classList.remove('hidden');
            }
            // Don't auto-hide if user dismissed it
        }
    } catch (err) {
        // Silent fail for health check
    }
}

/* ── Utilities ──────────────────────────────────────── */

function showToast(message, type) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function getStatusClass(status) {
    const map = {
        'Applied': 'status-applied',
        'Under Review': 'status-under-review',
        'Interview / Next Stage': 'status-interview',
        'Accepted': 'status-accepted',
        'Rejected': 'status-rejected',
        'Withdrawn': 'status-withdrawn'
    };
    return map[status] || '';
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
        return dateStr;
    }
}

function formatDateTime(dtStr) {
    if (!dtStr) return '—';
    try {
        const d = new Date(dtStr);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' +
               d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch {
        return dtStr;
    }
}

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
    // Escape for use inside HTML attribute single-quoted strings
    if (!str) return '';
    return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}
