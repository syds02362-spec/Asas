/* ==========================================================================
   نظام سكن أساس - أدوات الواجهة والتنسيق والتصدير (UI Utilities)
   ========================================================================== */

(function (global) {
  function ensureToastContainer() {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, type = 'info', duration = 3500) {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'danger' ? 'toast-danger' : ''}`;
    const icon = type === 'success' ? '✓' : type === 'danger' ? '!' : 'ℹ';
    toast.innerHTML = `
      <span style="font-weight:800;font-size:1rem;">${icon}</span>
      <span style="flex:1;line-height:1.5;">${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(-12px)';
      toast.style.transition = '0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, duration);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.add('active');
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('active');
  }

  function formatTime12Ar(time24) {
    if (!time24) return '';
    const [hStr, mStr] = time24.split(':');
    let h = parseInt(hStr, 10);
    const period = h >= 12 ? 'م' : 'ص';
    if (h === 0) h = 12;
    else if (h > 12) h -= 12;
    return `${h}:${mStr} ${period}`;
  }

  function formatDateAr(isoDate) {
    if (!isoDate) return '';
    return isoDate;
  }

  function getMethodLabel(method) {
    switch (method) {
      case 'individual': return 'صرف فردي (QR)';
      case 'group': return 'صرف جماعي (QR)';
      case 'admin_manual': return 'صرف يدوي (المدير)';
      default: return method;
    }
  }

  /**
   * تصدير مصفوفة بيانات إلى ملف Excel متوافق (CSV بترميز UTF-8 BOM)
   */
  function exportToExcelCSV(filename, headers, rows) {
    const bom = '\uFEFF';
    const escapeCell = (val) => {
      const s = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
      return `"${s}"`;
    };
    const csvLines = [
      headers.map(escapeCell).join(','),
      ...rows.map(row => row.map(escapeCell).join(','))
    ];
    const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تصدير ملف التقرير بصيغة Excel بنجاح', 'success');
  }

  function exportToPDFPrint() {
    window.print();
  }

  /**
   * رسم رسم بياني شريطي نظيف باستخدام Canvas للوحة تحكم المدير
   */
  function drawBarChart(canvas, labels, values, colors) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    const width = rect.width || 420;
    const height = rect.height || 240;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const padTop = 26;
    const padBottom = 38;
    const padSide = 28;
    const chartW = width - padSide * 2;
    const chartH = height - padTop - padBottom;
    const maxVal = Math.max(5, ...values);

    // خطوط أفقية خفيفة
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padSide, y);
      ctx.lineTo(width - padSide, y);
      ctx.stroke();
    }

    const count = labels.length;
    const slotW = chartW / count;
    const barW = Math.min(46, slotW * 0.52);

    labels.forEach((label, idx) => {
      const val = values[idx] || 0;
      const barH = (val / maxVal) * chartH;
      const x = padSide + idx * slotW + (slotW - barW) / 2;
      const y = padTop + chartH - barH;

      // العمود
      ctx.fillStyle = (colors && colors[idx]) || (idx % 2 === 0 ? '#10132F' : '#28132F');
      ctx.beginPath();
      const r = 6;
      if (barH >= r) {
        ctx.moveTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r);
        ctx.arcTo(x + barW, y, x + barW, y + r, r);
        ctx.lineTo(x + barW, padTop + chartH);
        ctx.lineTo(x, padTop + chartH);
        ctx.closePath();
        ctx.fill();
      } else if (barH > 0) {
        ctx.fillRect(x, y, barW, barH);
      }

      // القيمة أعلى العمود
      ctx.fillStyle = '#10132F';
      ctx.font = 'bold 12px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(val), x + barW / 2, y - 7);

      // التسمية أسفل العمود
      ctx.fillStyle = '#4B5563';
      ctx.font = '600 11px Cairo, sans-serif';
      ctx.fillText(label, x + barW / 2, height - 14);
    });
  }

  global.AsasUI = {
    showToast,
    escapeHtml,
    openModal,
    closeModal,
    formatTime12Ar,
    formatDateAr,
    getMethodLabel,
    exportToExcelCSV,
    exportToPDFPrint,
    drawBarChart
  };
})(window);

