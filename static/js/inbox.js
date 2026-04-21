// Inbox tab: sync contacts, search, sort, CSV export link.
(() => {
  const btnSync       = document.getElementById('btn-sync-inbox');
  const maxSel        = document.getElementById('inbox-max');
  const tbody         = document.getElementById('inbox-tbody');
  const search        = document.getElementById('inbox-search');
  const countEl       = document.getElementById('inbox-count');
  const exportA       = document.getElementById('btn-export-csv');
  const headers       = document.querySelectorAll('th[data-sort]');
  const btnToggle     = document.getElementById('btn-toggle-filters');
  const filtersPanel  = document.getElementById('filters-panel');
  const filtersCaret  = document.getElementById('filters-caret');
  const fFrom         = document.getElementById('filter-from');
  const fSubject      = document.getElementById('filter-subject');
  const fWithin       = document.getElementById('filter-date-within');
  const fDateFrom     = document.getElementById('filter-date-from');
  const fDateTo       = document.getElementById('filter-date-to');
  const btnClear      = document.getElementById('btn-clear-filters');
  const pageSizeSel   = document.getElementById('page-size');
  const pageRangeEl   = document.getElementById('page-range');
  const pageControls  = document.getElementById('page-controls');

  let contacts = [];
  let sortKey  = 'date';
  let sortDir  = 'desc';
  let filter   = '';
  let currentPage = 1;
  let pageSize    = parseInt(pageSizeSel.value, 10) || 25;

  const parseDate = (s) => {
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
  };

  const escapeHtml = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

  const getFilteredSortedRows = () => {
    const q        = filter.trim().toLowerCase();
    const qFrom    = (fFrom.value || '').trim().toLowerCase();
    const qSubject = (fSubject.value || '').trim().toLowerCase();
    const withinDays = parseInt(fWithin.value, 10);
    const dFromStr = fDateFrom.value;
    const dToStr   = fDateTo.value;

    let minDate = null;
    let maxDate = null;
    if (Number.isFinite(withinDays) && withinDays > 0) {
      minDate = Date.now() - withinDays * 86400000;
    }
    if (dFromStr) {
      const t = Date.parse(dFromStr + 'T00:00:00');
      if (Number.isFinite(t)) minDate = minDate == null ? t : Math.max(minDate, t);
    }
    if (dToStr) {
      const t = Date.parse(dToStr + 'T23:59:59');
      if (Number.isFinite(t)) maxDate = t;
    }

    let rows = contacts;
    if (q) {
      rows = rows.filter((c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.subject || '').toLowerCase().includes(q)
      );
    }
    if (qFrom) {
      rows = rows.filter((c) =>
        (c.name || '').toLowerCase().includes(qFrom) ||
        (c.email || '').toLowerCase().includes(qFrom)
      );
    }
    if (qSubject) {
      rows = rows.filter((c) => (c.subject || '').toLowerCase().includes(qSubject));
    }
    if (minDate != null || maxDate != null) {
      rows = rows.filter((c) => {
        const t = parseDate(c.date);
        if (t == null) return false;
        if (minDate != null && t < minDate) return false;
        if (maxDate != null && t > maxDate) return false;
        return true;
      });
    }
    rows = [...rows].sort((a, b) => {
      let av = a[sortKey] ?? '';
      let bv = b[sortKey] ?? '';
      if (sortKey === 'date') {
        av = Date.parse(av) || 0;
        bv = Date.parse(bv) || 0;
      } else {
        av = String(av).toLowerCase();
        bv = String(bv).toLowerCase();
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return rows;
  };

  const render = () => {
    const rows = getFilteredSortedRows();
    countEl.textContent = `${rows.length} contact${rows.length === 1 ? '' : 's'}`;

    const total = rows.length;
    const effectivePageSize = pageSize > 0 ? pageSize : (total || 1);
    const totalPages = Math.max(1, Math.ceil(total / effectivePageSize));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = (currentPage - 1) * effectivePageSize;
    const endIdx   = pageSize > 0 ? Math.min(startIdx + effectivePageSize, total) : total;
    const pageRows = rows.slice(startIdx, endIdx);

    pageRangeEl.textContent = total === 0
      ? '0-0 of 0'
      : `${startIdx + 1}-${endIdx} of ${total}`;

    if (!total) {
      tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-10 text-center text-slate-400">
        No contacts to show.
      </td></tr>`;
      renderPagination(totalPages);
      return;
    }

    tbody.innerHTML = pageRows.map((c, i) => `
      <tr class="hover:bg-slate-50">
        <td class="px-4 py-2 text-slate-400 text-xs">${startIdx + i + 1}</td>
        <td class="px-4 py-2 font-medium text-slate-800">${escapeHtml(c.name)}</td>
        <td class="px-4 py-2 text-slate-600">${escapeHtml(c.email)}</td>
        <td class="px-4 py-2 text-slate-600 truncate max-w-xs" title="${escapeHtml(c.subject)}">
          ${escapeHtml(c.subject)}
        </td>
        <td class="px-4 py-2 text-slate-500 text-xs whitespace-nowrap">${escapeHtml(c.date)}</td>
      </tr>
    `).join('');

    headers.forEach((h) => {
      h.classList.remove('sort-asc', 'sort-desc');
      if (h.dataset.sort === sortKey) {
        h.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
      }
    });

    renderPagination(totalPages);
  };

  const pageNumbers = (total, current) => {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const nums = new Set([1, total, current, current - 1, current + 1]);
    if (current <= 3) { nums.add(2); nums.add(3); nums.add(4); }
    if (current >= total - 2) { nums.add(total - 1); nums.add(total - 2); nums.add(total - 3); }
    const sorted = [...nums].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…');
      out.push(sorted[i]);
    }
    return out;
  };

  const renderPagination = (totalPages) => {
    const btnCls = 'px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
    const activeCls = 'px-2.5 py-1 rounded-lg border border-brand-500 bg-brand-500 text-white';
    const parts = [];

    parts.push(`<button class="${btnCls}" data-page="prev" ${currentPage <= 1 ? 'disabled' : ''}>‹ Prev</button>`);

    for (const n of pageNumbers(totalPages, currentPage)) {
      if (n === '…') {
        parts.push(`<span class="px-1 text-slate-400">…</span>`);
      } else {
        parts.push(`<button class="${n === currentPage ? activeCls : btnCls}" data-page="${n}">${n}</button>`);
      }
    }

    parts.push(`<button class="${btnCls}" data-page="next" ${currentPage >= totalPages ? 'disabled' : ''}>Next ›</button>`);

    pageControls.innerHTML = parts.join('');
  };

  pageControls.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.disabled) return;
    const v = btn.dataset.page;
    if (v === 'prev') currentPage = Math.max(1, currentPage - 1);
    else if (v === 'next') currentPage = currentPage + 1;
    else currentPage = parseInt(v, 10) || 1;
    render();
  });

  pageSizeSel.addEventListener('change', () => {
    pageSize = parseInt(pageSizeSel.value, 10);
    if (!Number.isFinite(pageSize)) pageSize = 25;
    currentPage = 1;
    render();
  });

  const resetToFirstPage = () => { currentPage = 1; };

  headers.forEach((h) => h.addEventListener('click', () => {
    const key = h.dataset.sort;
    if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    else { sortKey = key; sortDir = 'asc'; }
    resetToFirstPage();
    render();
  }));

  search.addEventListener('input', (e) => {
    filter = e.target.value;
    resetToFirstPage();
    render();
  });

  [fFrom, fSubject].forEach((el) =>
    el.addEventListener('input', () => { resetToFirstPage(); render(); })
  );
  [fWithin, fDateFrom, fDateTo].forEach((el) =>
    el.addEventListener('change', () => { resetToFirstPage(); render(); })
  );

  btnToggle.addEventListener('click', () => {
    const open = filtersPanel.classList.toggle('hidden') === false;
    filtersCaret.textContent = open ? '▴' : '▾';
  });

  btnClear.addEventListener('click', () => {
    fFrom.value = '';
    fSubject.value = '';
    fWithin.value = '';
    fDateFrom.value = '';
    fDateTo.value = '';
    search.value = '';
    filter = '';
    resetToFirstPage();
    render();
  });

  const csvEscape = (v) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const downloadFilteredCsv = () => {
    const rows = getFilteredSortedRows();
    const header = ['#', 'Name', 'Email', 'Subject', 'Date'];
    const lines = [header.map(csvEscape).join(',')];
    rows.forEach((c, i) => {
      lines.push([
        i + 1,
        c.name || '',
        c.email || '',
        c.subject || '',
        c.date || '',
      ].map(csvEscape).join(','));
    });
    // UTF-8 BOM so Excel opens non-ASCII (Bangla, emoji, etc.) correctly.
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });

    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inbox_contacts_${rows.length}_${ts}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  exportA.removeAttribute('href');
  exportA.setAttribute('role', 'button');
  exportA.style.cursor = 'pointer';
  exportA.addEventListener('click', (e) => {
    e.preventDefault();
    downloadFilteredCsv();
  });

  btnSync.addEventListener('click', async () => {
    btnSync.disabled = true;
    const orig = btnSync.textContent;
    btnSync.textContent = 'Syncing…';
    try {
      const data = await window.apiFetch(`/api/inbox/contacts?max=${encodeURIComponent(maxSel.value)}`);
      contacts = data.contacts || [];
      resetToFirstPage();
      render();
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-10 text-center text-red-500">
        Failed: ${String(e.message || e)}
      </td></tr>`;
    } finally {
      btnSync.disabled = false;
      btnSync.textContent = orig;
    }
  });
})();
