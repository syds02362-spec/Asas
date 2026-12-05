/* ==========================================================================
   نظام سكن أساس - منطق واجهات الطباخ (عرض QR المطبخ ومتابعة وإشعارات السحب)
   ========================================================================== */

(function (global) {
  function requireCookSession() {
    const session = global.AsasData.getSession();
    if (!session || session.role !== 'cook') {
      const state = global.AsasData.loadState();
      const cook = state.staffUsers.find(u => u.role === 'cook');
      if (cook) {
        const auto = { id: cook.id, name: cook.name, role: 'cook', title: cook.title };
        global.AsasData.setSession(auto);
        return auto;
      }
      window.location.href = '../../index.html';
      return null;
    }
    return session;
  }

  function bindCookHeader(cook) {
    const nameEl = document.getElementById('cookHeaderName');
    if (nameEl) nameEl.textContent = cook.name;
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        global.AsasService.logout();
        window.location.href = '../../index.html';
      });
    }
  }

  function renderKitchenQrBox(containerId, size = 160) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = global.AsasQR.renderQrSvg(global.AsasData.KITCHEN_QR_CODE, size, '#10132F');
  }

  // 15. الصفحة الرئيسية للطباخ
  function initDashboard() {
    const cook = requireCookSession();
    if (!cook) return;
    bindCookHeader(cook);

    function render() {
      const state = global.AsasData.loadState();
      const today = global.AsasData.getTodayISO();
      const info = global.AsasService.getCurrentMealInfo();

      const mealNameEl = document.getElementById('cookCurrentMealName');
      const mealTimeEl = document.getElementById('cookCurrentMealTime');
      const mealStatusBadge = document.getElementById('cookCurrentMealBadge');

      if (info.active) {
        mealNameEl.textContent = `وجبة ${info.meal.name}`;
        mealTimeEl.textContent = `من ${global.AsasUI.formatTime12Ar(info.meal.startTime)} إلى ${global.AsasUI.formatTime12Ar(info.meal.endTime)} • المتبقي ${info.remainingFormatted}`;
        mealStatusBadge.className = 'badge badge-success';
        mealStatusBadge.textContent = 'مفتوحة للسحب الآن';
      } else if (info.meal) {
        mealNameEl.textContent = `الوجبة التالية/الأخيرة: ${info.meal.name}`;
        mealTimeEl.textContent = `${global.AsasUI.formatTime12Ar(info.meal.startTime)} — ${global.AsasUI.formatTime12Ar(info.meal.endTime)}`;
        mealStatusBadge.className = 'badge badge-warning';
        mealStatusBadge.textContent = 'خارج وقت السحب حالياً';
      }

      const todayDisps = state.disbursements.filter(d => d.date === today);
      const summaryStats = global.AsasService.getCookMealReceiptsSummary({ date: today });
      document.getElementById('cookTodayCount').textContent = summaryStats.totalDisbursementsCount;
      document.getElementById('cookBreakfastCount').textContent = todayDisps.filter(d => d.mealKey === 'breakfast').length;
      document.getElementById('cookLunchCount').textContent = todayDisps.filter(d => d.mealKey === 'lunch').length;
      document.getElementById('cookDinnerCount').textContent = todayDisps.filter(d => d.mealKey === 'dinner').length;

      const indDashEl = document.getElementById('cookDashIndividualCount');
      const grpDashEl = document.getElementById('cookDashGroupCount');
      const benDashEl = document.getElementById('cookDashBeneficiariesCount');
      if (indDashEl) indDashEl.textContent = summaryStats.individualCount;
      if (grpDashEl) grpDashEl.textContent = summaryStats.groupCount;
      if (benDashEl) benDashEl.textContent = summaryStats.uniqueBeneficiariesCount;

      renderKitchenQrBox('cookKitchenQrBox', 120);

      const summaryList = document.getElementById('cookRecentSummary');
      if (summaryList) {
        if (todayDisps.length === 0) {
          summaryList.innerHTML = '<div class="empty-state" style="padding:20px;">لم تُسجل عمليات سحب اليوم بعد.</div>';
        } else {
          summaryList.innerHTML = todayDisps.slice(0, 6).map(d => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-border);">
              <div>
                <div style="font-weight:700;font-size:0.9rem;color:var(--color-navy);">${global.AsasUI.escapeHtml(d.beneficiaryName)}</div>
                <div style="font-size:0.78rem;color:var(--color-text-muted);">${d.mealName} • ${d.time} • ${global.AsasUI.getMethodLabel(d.method)}</div>
              </div>
              <span class="badge badge-navy mono">${d.id}</span>
            </div>
          `).join('');
        }
      }
    }

    render();
    // تحديث تلقائي عند مسح الطلاب في تبويب آخر
    window.addEventListener('storage', render);
  }

  // 16. شاشة متابعة السحب الفردي و QR المطبخ الثابت
  function initIndividualMonitor() {
    const cook = requireCookSession();
    if (!cook) return;
    bindCookHeader(cook);

    function render() {
      renderKitchenQrBox('kitchenIndividualQrSvg', 180);
      const state = global.AsasData.loadState();
      const today = global.AsasData.getTodayISO();
      const list = state.disbursements.filter(d => d.date === today && d.method === 'individual');

      const countEl = document.getElementById('cookIndividualCount');
      const feedEl = document.getElementById('cookIndividualFeed');
      if (countEl) countEl.textContent = `${list.length} عملية`;

      if (feedEl) {
        if (list.length === 0) {
          feedEl.innerHTML = '<div class="empty-state" style="padding:18px;">لا توجد عمليات سحب فردي اليوم بعد.</div>';
        } else {
          feedEl.innerHTML = list.map(d => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-border);">
              <div>
                <div style="font-weight:700;color:var(--color-navy);font-size:0.9rem;">${global.AsasUI.escapeHtml(d.beneficiaryName)}</div>
                <div style="font-size:0.78rem;color:var(--color-text-muted);">وجبة ${d.mealName} • الساعة ${d.time}</div>
              </div>
              <span class="badge badge-success mono">${d.id}</span>
            </div>
          `).join('');
        }
      }
    }

    render();
    window.addEventListener('storage', render);
  }

  // 17. شاشة متابعة السحب الجماعي و QR المطبخ الثابت
  function initGroupMonitor() {
    const cook = requireCookSession();
    if (!cook) return;
    bindCookHeader(cook);

    function render() {
      renderKitchenQrBox('kitchenGroupQrSvg', 180);
      const state = global.AsasData.loadState();
      const today = global.AsasData.getTodayISO();
      const list = state.disbursements.filter(d => d.date === today && d.method === 'group');

      const countEl = document.getElementById('cookGroupCount');
      const feedEl = document.getElementById('cookGroupFeed');
      if (countEl) countEl.textContent = `${list.length} مستفيد`;

      if (feedEl) {
        if (list.length === 0) {
          feedEl.innerHTML = '<div class="empty-state" style="padding:18px;">لا توجد عمليات سحب جماعي اليوم بعد.</div>';
        } else {
          feedEl.innerHTML = list.map(d => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-border);">
              <div>
                <div style="font-weight:700;color:var(--color-navy);font-size:0.9rem;">${global.AsasUI.escapeHtml(d.beneficiaryName)}</div>
                <div style="font-size:0.78rem;color:var(--color-text-muted);">وجبة ${d.mealName} • ${d.time} • منفذ: ${global.AsasUI.escapeHtml(d.executorName)}</div>
              </div>
              <span class="badge badge-purple mono">${d.id}</span>
            </div>
          `).join('');
        }
      }
    }

    render();
    window.addEventListener('storage', render);
  }

  // 18. شاشة نتائج وإشعارات السحب للطباخ
  function initResultsPage() {
    const cook = requireCookSession();
    if (!cook) return;
    bindCookHeader(cook);

    function render() {
      const container = document.getElementById('scanResultContainer');
      const state = global.AsasData.loadState();
      const events = state.recentScanEvents || [];

      if (events.length === 0) {
        container.innerHTML = `
          <div class="result-hero-card">
            <div style="font-size:2.4rem;margin-bottom:10px;">📋</div>
            <h2 style="font-size:1.15rem;font-weight:800;color:var(--color-navy);margin-bottom:8px;">لا توجد إشعارات سحب حديثة</h2>
            <p style="font-size:0.9rem;color:var(--color-text-secondary);margin-bottom:18px;">
              عند قيام أي طالب بمسح رمز QR المطبخ لإتمام السحب الفردي أو الجماعي، ستظهر النتيجة والإشعار هنا فوراً.
            </p>
            <a href="dashboard.html" class="btn btn-primary">العودة للرئيسية</a>
          </div>
        `;
        return;
      }

      const latest = events[0];
      container.innerHTML = `
        <div class="result-hero-card ${latest.ok ? 'success' : 'danger'}">
          <div class="result-icon-circle">${latest.ok ? '✓' : '✕'}</div>
          <div class="badge ${latest.ok ? 'badge-success' : 'badge-danger'}" style="margin-bottom:8px;">
            إشعار مباشر للطباخ • ${latest.mode === 'group' ? 'سحب جماعي' : 'سحب فردي'}
          </div>
          <h2 style="font-size:1.25rem;font-weight:800;color:${latest.ok ? 'var(--color-success)' : 'var(--color-danger)'};margin-bottom:6px;">
            ${global.AsasUI.escapeHtml(latest.title)}
          </h2>
          <p style="font-size:0.9rem;color:var(--color-text-secondary);margin-bottom:14px;">
            ${global.AsasUI.escapeHtml(latest.message)}
          </p>
          <div style="text-align:right;background:#fff;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:12px;font-size:0.86rem;display:grid;gap:6px;">
            <div><strong>المستفيد:</strong> ${global.AsasUI.escapeHtml(latest.beneficiaryName)} (<span class="mono">${latest.beneficiaryCode}</span>)</div>
            <div><strong>الوجبة:</strong> ${global.AsasUI.escapeHtml(latest.mealName || '-')}</div>
            ${latest.ok ? `<div><strong>رقم العملية الفريد:</strong> <span class="badge badge-navy mono">${latest.disbursementId}</span></div>` : ''}
            <div><strong>الوقت:</strong> ${latest.date} • ${latest.time}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">سجل نتائج وإشعارات السحب الأخيرة</h3>
          </div>
          <div style="display:grid;gap:10px;">
            ${events.map(ev => `
              <div style="padding:10px 12px;border-radius:var(--radius-md);border:1px solid ${ev.ok ? 'var(--color-success-border)' : 'var(--color-danger-border)'};background:${ev.ok ? '#F7FEF9' : '#FFF9F9'};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:0.88rem;color:var(--color-navy);">${global.AsasUI.escapeHtml(ev.beneficiaryName)}</strong>
                  <span class="badge ${ev.ok ? 'badge-success' : 'badge-danger'}">${global.AsasUI.escapeHtml(ev.title)}</span>
                </div>
                <div style="font-size:0.78rem;color:var(--color-text-secondary);margin-top:4px;">
                  ${ev.mealName || '-'} • ${ev.time} • ${ev.ok ? `رقم: <span class="mono">${ev.disbursementId}</span>` : global.AsasUI.escapeHtml(ev.message)}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    render();
    window.addEventListener('storage', render);
  }

  // شاشة «عمليات استلام الوجبات» للطباخ
  function initMealReceiptsPage() {
    const cook = requireCookSession();
    if (!cook) return;
    bindCookHeader(cook);

    const searchInput = document.getElementById('receiptsSearchInput');
    const mealFilter = document.getElementById('receiptsMealFilter');
    const methodFilter = document.getElementById('receiptsMethodFilter');
    const dateFilter = document.getElementById('receiptsDateFilter');
    const listEl = document.getElementById('mealReceiptsList');

    function render() {
      const summary = global.AsasService.getCookMealReceiptsSummary({
        date: dateFilter.value === 'all' ? 'all' : global.AsasData.getTodayISO(),
        mealKey: mealFilter.value,
        method: methodFilter.value
      });

      const q = (searchInput.value || '').trim().toLowerCase();
      const filteredRows = summary.rows.filter(r =>
        !q ||
        r.beneficiaryName.toLowerCase().includes(q) ||
        r.beneficiaryCode.includes(q) ||
        (r.groupInitiatorDisplay && r.groupInitiatorDisplay.toLowerCase().includes(q))
      );

      // تحديث الإحصائيات الأربعة المطلوبة
      document.getElementById('statIndividualMeals').textContent = filteredRows.filter(r => r.method === 'individual').length;
      document.getElementById('statGroupMeals').textContent = filteredRows.filter(r => r.method === 'group').length;
      document.getElementById('statTotalBeneficiaries').textContent = new Set(filteredRows.map(r => r.beneficiaryId)).size;
      document.getElementById('statTotalDisbursements').textContent = filteredRows.length;

      if (filteredRows.length === 0) {
        listEl.innerHTML = '<div class="empty-state">لا توجد عمليات استلام وجبات مطابقة للتصفية الحالية.</div>';
        return;
      }

      listEl.innerHTML = filteredRows.map(r => {
        const isGroup = r.method === 'group';
        const isIndividual = r.method === 'individual';
        const methodText = isGroup ? 'جماعي' : isIndividual ? 'فردي' : 'صرف إداري';
        const methodBadge = isGroup ? 'badge-purple' : isIndividual ? 'badge-navy' : 'badge-warning';

        return `
          <div class="meal-card">
            <div class="meal-card-top">
              <div>
                <div style="font-weight:800;color:var(--color-navy);font-size:0.98rem;">
                  ${global.AsasUI.escapeHtml(r.beneficiaryName)}
                </div>
                <div style="font-size:0.78rem;color:var(--color-text-muted);">
                  الرقم التعريفي: <span class="mono">${r.beneficiaryCode}</span>
                </div>
              </div>
              <span class="badge badge-success">تم الاستلام</span>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;background:var(--color-bg);padding:10px 12px;border-radius:var(--radius-sm);font-size:0.82rem;">
              <div>
                <span style="color:var(--color-text-muted);">نوع الوجبة:</span>
                <strong style="color:var(--color-navy);">${r.mealName}</strong>
              </div>
              <div>
                <span style="color:var(--color-text-muted);">نوع السحب:</span>
                <span class="badge ${methodBadge}">${methodText}</span>
              </div>
              <div>
                <span style="color:var(--color-text-muted);">التاريخ والوقت:</span>
                <span class="mono">${r.date} • ${r.time}</span>
              </div>
              <div>
                <span style="color:var(--color-text-muted);">رقم العملية:</span>
                <span class="mono" style="font-weight:700;">${r.id}</span>
              </div>
              ${isGroup ? `
                <div style="grid-column:span 2;border-top:1px dashed var(--color-border-strong);padding-top:6px;">
                  <span style="color:var(--color-text-muted);">منفذ السحب الجماعي:</span>
                  <strong style="color:var(--color-purple);">${global.AsasUI.escapeHtml(r.groupInitiatorDisplay)}</strong>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');
    }

    [searchInput, mealFilter, methodFilter, dateFilter].forEach(el => {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    render();
    window.addEventListener('storage', render);
  }

  global.AsasCookPages = {
    initDashboard,
    initIndividualMonitor,
    initGroupMonitor,
    initResultsPage,
    initMealReceiptsPage
  };
})(window);
