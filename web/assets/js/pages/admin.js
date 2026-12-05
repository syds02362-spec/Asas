/* ==========================================================================
   نظام سكن أساس - منطق لوحة تحكم المدير (جميع الصفحات الإدارية)
   ========================================================================== */

(function (global) {
  function requireAdminSession() {
    const session = global.AsasData.getSession();
    if (session) {
      if (session.role === 'cook') {
        window.location.href = '../cook/dashboard.html';
        return null;
      }
      if (session.role === 'student') {
        window.location.href = '../student/dashboard.html';
        return null;
      }
      if (session.role === 'admin') {
        return session;
      }
    }
    const state = global.AsasData.loadState();
    const admin = state.staffUsers.find(u => u.role === 'admin' && u.status !== 'suspended');
    if (admin) {
      const auto = { id: admin.id, name: admin.name, role: 'admin', title: admin.title };
      global.AsasData.setSession(auto);
      return auto;
    }
    window.location.href = '../../index.html';
    return null;
  }

  function bindAdminShell(admin) {
    const nameEl = document.getElementById('adminUserName');
    if (nameEl) nameEl.textContent = admin.name;

    const sidebar = document.querySelector('.admin-sidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    if (toggleBtn && sidebar) {
      toggleBtn.addEventListener('click', () => {
        sidebar.classList.toggle('open');
      });
    }

    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        global.AsasService.logout();
        window.location.href = '../../index.html';
      });
    }

    const resetDemoBtn = document.getElementById('resetDemoDataBtn');
    if (resetDemoBtn) {
      resetDemoBtn.addEventListener('click', () => {
        if (confirm('هل تريد استعادة البيانات التجريبية الافتراضية؟')) {
          global.AsasData.resetState();
          window.location.reload();
        }
      });
    }
  }

  // 7. الصفحة الرئيسية للوحة تحكم المدير
  function initDashboard() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const state = global.AsasData.loadState();
    const today = global.AsasData.getTodayISO();
    const bens = state.beneficiaries;
    const todayDisps = state.disbursements.filter(d => d.date === today);

    document.getElementById('kpiTotalBen').textContent = bens.length;
    document.getElementById('kpiActiveAcc').textContent = bens.filter(b => b.accountStatus === 'active').length;
    document.getElementById('kpiSuspendedAcc').textContent = bens.filter(b => b.accountStatus === 'suspended').length;
    document.getElementById('kpiBlockedCards').textContent = bens.filter(b => b.cardStatus === 'blocked').length;
    document.getElementById('kpiTodayDisps').textContent = todayDisps.length;

    const bfCount = todayDisps.filter(d => d.mealKey === 'breakfast').length;
    const lnCount = todayDisps.filter(d => d.mealKey === 'lunch').length;
    const dnCount = todayDisps.filter(d => d.mealKey === 'dinner').length;

    document.getElementById('statBreakfast').textContent = bfCount;
    document.getElementById('statLunch').textContent = lnCount;
    document.getElementById('statDinner').textContent = dnCount;

    // رسم بياني 1: توزيع عمليات اليوم حسب الوجبة
    const mealChartCanvas = document.getElementById('todayMealsChart');
    global.AsasUI.drawBarChart(
      mealChartCanvas,
      ['الإفطار', 'الغداء', 'العشاء'],
      [bfCount, lnCount, dnCount],
      ['#10132F', '#28132F', '#5B2E6B']
    );

    // رسم بياني 2: اتجاه الصرف لآخر 5 أيام
    const daysLabels = [];
    const daysValues = [];
    for (let i = 4; i >= 0; i--) {
      const iso = global.AsasData.getPastISO(i);
      daysLabels.push(i === 0 ? 'اليوم' : iso.slice(5));
      daysValues.push(state.disbursements.filter(d => d.date === iso).length);
    }
    const trendCanvas = document.getElementById('weeklyTrendChart');
    global.AsasUI.drawBarChart(trendCanvas, daysLabels, daysValues);

    // ملخص حالة التغذية اليومية
    const summaryEl = document.getElementById('dailyNutritionSummary');
    if (summaryEl) {
      const registeredCount = bens.filter(b => b.registered).length;
      const eligibleToday = bens.filter(b => b.accountStatus === 'active' && b.cardStatus === 'active').length;
      summaryEl.innerHTML = `
        <div style="display:grid;gap:12px;">
          <div style="display:flex;justify-content:space-between;padding:10px 14px;background:var(--color-bg);border-radius:var(--radius-md);">
            <span>المستفيدون المسجلون والمفعلون بالنظام</span>
            <strong>${registeredCount} من ${bens.length}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 14px;background:var(--color-bg);border-radius:var(--radius-md);">
            <span>المؤهلون للصرف الذاتي ببطاقة QR نشطة</span>
            <strong>${eligibleToday} مستفيد</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 14px;background:var(--color-bg);border-radius:var(--radius-md);">
            <span>عمليات الصرف الجماعي اليوم</span>
            <strong>${todayDisps.filter(d => d.method === 'group').length} عملية</strong>
          </div>
          <div style="display:flex;justify-content:space-between;padding:10px 14px;background:var(--color-bg);border-radius:var(--radius-md);">
            <span>عمليات الصرف اليدوي الاستثنائي اليوم</span>
            <strong>${todayDisps.filter(d => d.method === 'admin_manual').length} عملية</strong>
          </div>
        </div>
      `;
    }

    window.addEventListener('resize', () => {
      global.AsasUI.drawBarChart(mealChartCanvas, ['الإفطار', 'الغداء', 'العشاء'], [bfCount, lnCount, dnCount], ['#10132F', '#28132F', '#5B2E6B']);
      global.AsasUI.drawBarChart(trendCanvas, daysLabels, daysValues);
    });
  }

  // 8. إدارة المستفيدين + استيراد Excel
  function initBeneficiaries() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const searchInput = document.getElementById('benSearchInput');
    const regFilter = document.getElementById('benRegFilter');
    const tbody = document.getElementById('beneficiariesTableBody');

    function renderTable() {
      const state = global.AsasData.loadState();
      const q = (searchInput.value || '').trim().toLowerCase();
      const rf = regFilter.value;

      const filtered = state.beneficiaries.filter(b => {
        const matchQ = !q ||
          b.name.toLowerCase().includes(q) ||
          b.code.includes(q) ||
          b.nationalId.includes(q) ||
          b.phone.includes(q);
        const matchR = rf === 'all' ||
          (rf === 'registered' && b.registered) ||
          (rf === 'pending' && !b.registered);
        return matchQ && matchR;
      });

      document.getElementById('benTotalCount').textContent = `${filtered.length} مستفيد`;

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">لا توجد نتائج مطابقة للبحث.</div></td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(b => `
        <tr>
          <td class="mono">${b.code}</td>
          <td><strong>${global.AsasUI.escapeHtml(b.name)}</strong></td>
          <td class="mono">${global.AsasUI.escapeHtml(b.nationalId || '-')}</td>
          <td>${global.AsasUI.escapeHtml(b.room)}</td>
          <td>
            ${b.registered
              ? '<span class="badge badge-success">مسجل ومطابق</span>'
              : '<span class="badge badge-warning">معتمد في Excel (بانتظار التسجيل)</span>'}
          </td>
          <td>
            <span class="badge ${b.accountStatus === 'active' ? 'badge-navy' : 'badge-danger'}">
              ${b.accountStatus === 'active' ? 'حساب نشط' : 'حساب متوقف'}
            </span>
          </td>
          <td>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-sm btn-outline" data-view-id="${b.id}">عرض</button>
              <a href="beneficiary-form.html?id=${encodeURIComponent(b.id)}" class="btn btn-sm btn-outline">تعديل</a>
              <button type="button" class="btn btn-sm btn-danger-outline" data-del-id="${b.id}">حذف</button>
            </div>
          </td>
        </tr>
      `).join('');

      tbody.querySelectorAll('[data-view-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ben = state.beneficiaries.find(x => x.id === btn.dataset.viewId);
          if (!ben) return;
          document.getElementById('viewBenModalBody').innerHTML = `
            <div style="display:grid;gap:10px;font-size:0.92rem;">
              <div><strong>الاسم الكامل:</strong> ${global.AsasUI.escapeHtml(ben.name)}</div>
              <div><strong>الرقم التعريفي:</strong> <span class="mono">${ben.code}</span></div>
              <div><strong>رقم الهوية:</strong> <span class="mono">${ben.nationalId}</span></div>
              <div><strong>الجوال:</strong> <span class="mono">${ben.phone}</span></div>
              <div><strong>الغرفة / الجناح:</strong> ${global.AsasUI.escapeHtml(ben.room)}</div>
              <div><strong>الكلية / التخصص:</strong> ${global.AsasUI.escapeHtml(ben.university)}</div>
              <div><strong>حالة الحساب:</strong> ${ben.accountStatus === 'active' ? 'نشط' : 'متوقف'}</div>
              <div><strong>حالة البطاقة:</strong> ${ben.cardStatus === 'active' ? 'نشطة' : 'محجوبة'}</div>
              <div><strong>حالة المطابقة:</strong> ${ben.excelImported ? 'معتمد ضمن كشف Excel' : 'إضافة يدوية'}</div>
            </div>
          `;
          global.AsasUI.openModal('viewBenModal');
        });
      });

      tbody.querySelectorAll('[data-del-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (confirm('هل أنت متأكد من حذف هذا المستفيد من النظام؟')) {
            global.AsasService.deleteBeneficiary(btn.dataset.delId, admin);
            global.AsasUI.showToast('تم حذف المستفيد وتحديث السجل', 'success');
            renderTable();
          }
        });
      });
    }

    searchInput.addEventListener('input', renderTable);
    regFilter.addEventListener('change', renderTable);

    // استيراد Excel / CSV
    document.getElementById('openExcelModalBtn').addEventListener('click', () => {
      global.AsasUI.openModal('excelImportModal');
    });

    document.getElementById('importSampleExcelBtn').addEventListener('click', () => {
      const sampleRows = [
        { code: '20261008', nationalId: '1098234588', name: 'خالد بن عمر البلوي', phone: '0551234508', room: 'جناح د - غرفة 401', university: 'جامعة الملك سعود - القانون' },
        { code: '20261009', nationalId: '1098234599', name: 'عمر بن عبدالعزيز الحازمي', phone: '0551234509', room: 'جناح د - غرفة 403', university: 'جامعة الإمام - الاقتصاد' }
      ];
      const res = global.AsasService.importBeneficiariesBatch(sampleRows, admin);
      global.AsasUI.closeModal('excelImportModal');
      global.AsasUI.showToast(`تم استيراد الكشف: إضافة ${res.added} مستفيد وتحديث ${res.matchedUpdated}`, 'success');
      renderTable();
    });

    const csvFileInput = document.getElementById('excelFileInput');
    document.getElementById('processExcelFileBtn').addEventListener('click', () => {
      const file = csvFileInput.files[0];
      if (!file) {
        global.AsasUI.showToast('يرجى اختيار ملف CSV/Excel أولاً أو استخدام الكشف التجريبي', 'danger');
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const lines = String(ev.target.result || '').split(/\r?\n/).filter(Boolean);
        const rows = [];
        lines.slice(1).forEach(line => {
          const cols = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
          if (cols[0] && cols[1]) {
            rows.push({
              code: cols[0],
              name: cols[1],
              nationalId: cols[2] || '',
              phone: cols[3] || '',
              room: cols[4] || 'جناح عام',
              university: cols[5] || ''
            });
          }
        });
        if (rows.length === 0) {
          global.AsasUI.showToast('لم يتم العثور على صفوف صالحة داخل الملف', 'danger');
          return;
        }
        const res = global.AsasService.importBeneficiariesBatch(rows, admin);
        global.AsasUI.closeModal('excelImportModal');
        global.AsasUI.showToast(`تم استيراد ${res.added} مستفيد جديد ومطابقة ${res.matchedUpdated}`, 'success');
        renderTable();
      };
      reader.readAsText(file, 'UTF-8');
    });

    renderTable();
  }

  // 9. إضافة وتعديل المستفيدين
  function initBeneficiaryForm() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const params = new URLSearchParams(window.location.search);
    const editId = params.get('id');
    const form = document.getElementById('beneficiaryForm');
    const titleEl = document.getElementById('formPageTitle');

    if (editId) {
      const ben = global.AsasService.getBeneficiaryById(editId);
      if (ben) {
        titleEl.textContent = `تعديل بيانات المستفيد: ${ben.name}`;
        document.getElementById('benId').value = ben.id;
        document.getElementById('benName').value = ben.name;
        document.getElementById('benCode').value = ben.code;
        document.getElementById('benNationalId').value = ben.nationalId;
        document.getElementById('benPhone').value = ben.phone;
        document.getElementById('benRoom').value = ben.room;
        document.getElementById('benUniversity').value = ben.university;
        document.getElementById('autoRegisterGroup').style.display = 'none';
      }
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        id: document.getElementById('benId').value || null,
        name: document.getElementById('benName').value.trim(),
        code: document.getElementById('benCode').value.trim(),
        nationalId: document.getElementById('benNationalId').value.trim(),
        phone: document.getElementById('benPhone').value.trim(),
        room: document.getElementById('benRoom').value.trim(),
        university: document.getElementById('benUniversity').value.trim(),
        autoRegister: document.getElementById('benAutoRegister').checked
      };

      const res = global.AsasService.saveBeneficiary(payload, admin);
      if (!res.ok) {
        global.AsasUI.showToast(res.message, 'danger');
        return;
      }
      global.AsasUI.showToast('تم حفظ بيانات المستفيد بنجاح', 'success');
      setTimeout(() => {
        window.location.href = 'beneficiaries.html';
      }, 500);
    });
  }

  // 10. إدارة الحسابات والبطاقات (تفريق كامل بين الحساب والبطاقة)
  function initAccountsCards() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const searchInput = document.getElementById('accSearchInput');
    const statusFilter = document.getElementById('accStatusFilter');
    const tbody = document.getElementById('accountsCardsTableBody');

    function render() {
      const state = global.AsasData.loadState();
      const q = (searchInput.value || '').trim().toLowerCase();
      const f = statusFilter.value;

      const list = state.beneficiaries.filter(b => {
        const matchQ = !q || b.name.toLowerCase().includes(q) || b.code.includes(q);
        const matchF = f === 'all' ||
          (f === 'acc_suspended' && b.accountStatus === 'suspended') ||
          (f === 'card_blocked' && b.cardStatus === 'blocked') ||
          (f === 'all_active' && b.accountStatus === 'active' && b.cardStatus === 'active');
        return matchQ && matchF;
      });

      tbody.innerHTML = list.map(b => `
        <tr>
          <td class="mono">${b.code}</td>
          <td>
            <div style="font-weight:700;color:var(--color-navy);">${global.AsasUI.escapeHtml(b.name)}</div>
            <div style="font-size:0.78rem;color:var(--color-text-muted);">${global.AsasUI.escapeHtml(b.room)}</div>
          </td>
          <td>
            <span class="badge ${b.accountStatus === 'active' ? 'badge-success' : 'badge-danger'}">
              ${b.accountStatus === 'active' ? 'حساب نشط' : 'حساب متوقف (يمنع الدخول)'}
            </span>
          </td>
          <td>
            <span class="badge ${b.cardStatus === 'active' ? 'badge-success' : 'badge-danger'}">
              ${b.cardStatus === 'active' ? 'بطاقة نشطة' : 'بطاقة محجوبة (تمنع الصرف الذاتي)'}
            </span>
          </td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${b.accountStatus === 'active'
                ? `<button type="button" class="btn btn-sm btn-danger-outline" data-acc-toggle="${b.id}" data-val="suspended">إيقاف الحساب</button>`
                : `<button type="button" class="btn btn-sm btn-success-outline" data-acc-toggle="${b.id}" data-val="active">تفعيل الحساب</button>`
              }
              ${b.cardStatus === 'active'
                ? `<button type="button" class="btn btn-sm btn-outline" data-card-toggle="${b.id}" data-val="blocked">حجب البطاقة</button>`
                : `<button type="button" class="btn btn-sm btn-purple" data-card-toggle="${b.id}" data-val="active">رفع الحجب</button>`
              }
            </div>
          </td>
        </tr>
      `).join('');

      tbody.querySelectorAll('[data-acc-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val;
          global.AsasService.toggleAccountStatus(btn.dataset.accToggle, val, admin);
          global.AsasUI.showToast(val === 'active' ? 'تم تفعيل الحساب بنجاح' : 'تم إيقاف الحساب ومنع تسجيل الدخول', 'success');
          render();
        });
      });

      tbody.querySelectorAll('[data-card-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val;
          global.AsasService.toggleCardStatus(btn.dataset.cardToggle, val, admin);
          global.AsasUI.showToast(val === 'blocked' ? 'تم حجب البطاقة الإلكترونية' : 'تم رفع الحجب عن البطاقة', 'success');
          render();
        });
      });
    }

    searchInput.addEventListener('input', render);
    statusFilter.addEventListener('change', render);
    render();
  }

  // 11. إدارة الوجبات وأوقاتها
  function initMealsSchedule() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const grid = document.getElementById('mealsScheduleGrid');
    const form = document.getElementById('mealsScheduleForm');

    function render() {
      const state = global.AsasData.loadState();
      grid.innerHTML = state.meals.map(m => `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${m.name}</h3>
            <label class="switch-toggle">
              <input type="checkbox" name="enabled_${m.key}" ${m.enabled ? 'checked' : ''}>
              <span style="font-size:0.82rem;font-weight:700;">${m.enabled ? 'مفعّلة' : 'موقوفة'}</span>
            </label>
          </div>
          <div class="form-group">
            <label class="form-label">وقت البداية</label>
            <input type="time" class="form-control" name="start_${m.key}" value="${m.startTime}" required>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">وقت النهاية</label>
            <input type="time" class="form-control" name="end_${m.key}" value="${m.endTime}" required>
          </div>
        </div>
      `).join('');
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const state = global.AsasData.loadState();
      const updated = state.meals.map(m => ({
        ...m,
        startTime: form.querySelector(`[name="start_${m.key}"]`).value,
        endTime: form.querySelector(`[name="end_${m.key}"]`).value,
        enabled: form.querySelector(`[name="enabled_${m.key}"]`).checked
      }));
      global.AsasService.updateMealsSchedule(updated, admin);
      global.AsasUI.showToast('تم حفظ أوقات وحالات الوجبات الثلاث بنجاح', 'success');
      render();
    });

    render();
  }

  // 12. إدارة عمليات الصرف + الصرف اليدوي والاستثنائي
  function initDisbursements() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const searchInput = document.getElementById('dispSearchInput');
    const mealFilter = document.getElementById('dispMealFilter');
    const methodFilter = document.getElementById('dispMethodFilter');
    const dateFilter = document.getElementById('dispDateFilter');
    const tbody = document.getElementById('disbursementsTableBody');

    function render() {
      const state = global.AsasData.loadState();
      const q = (searchInput.value || '').trim().toLowerCase();
      const mf = mealFilter.value;
      const mtf = methodFilter.value;
      const df = dateFilter.value;

      const rows = state.disbursements.filter(d => {
        const matchQ = !q ||
          d.id.toLowerCase().includes(q) ||
          d.beneficiaryName.toLowerCase().includes(q) ||
          d.beneficiaryCode.includes(q);
        const matchM = mf === 'all' || d.mealKey === mf;
        const matchMt = mtf === 'all' || d.method === mtf;
        const matchD = !df || d.date === df;
        return matchQ && matchM && matchMt && matchD;
      });

      document.getElementById('dispCountBadge').textContent = `${rows.length} عملية`;

      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">لا توجد عمليات صرف مطابقة.</div></td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(d => `
        <tr>
          <td class="mono"><strong>${d.id}</strong></td>
          <td>${global.AsasUI.escapeHtml(d.beneficiaryName)} <span class="mono" style="color:var(--color-text-muted);">(${d.beneficiaryCode})</span></td>
          <td><span class="badge badge-purple">${d.mealName}</span></td>
          <td>${d.date} • ${d.time}</td>
          <td><span class="badge badge-navy">${global.AsasUI.getMethodLabel(d.method)}</span></td>
          <td>${global.AsasUI.escapeHtml(d.executorName)}</td>
          <td>
            ${d.overrideAfterEnd || d.overrideBlockedCard
              ? `<span class="badge badge-warning">صرف استثنائي</span>`
              : `<span class="badge badge-success">صرف نظامي</span>`
            }
          </td>
        </tr>
      `).join('');
    }

    // نافذة الصرف اليدوي بواسطة المدير
    const openManualBtn = document.getElementById('openManualDisburseBtn');
    const benSelect = document.getElementById('manualBenSelect');
    const mealSelect = document.getElementById('manualMealSelect');
    const manualForm = document.getElementById('manualDisburseForm');
    const manualAlert = document.getElementById('manualDisburseAlert');

    openManualBtn.addEventListener('click', () => {
      const state = global.AsasData.loadState();
      benSelect.innerHTML = state.beneficiaries.map(b =>
        `<option value="${b.id}">${b.name} (${b.code}) ${b.cardStatus === 'blocked' ? '- [بطاقة محجوبة]' : ''}</option>`
      ).join('');
      mealSelect.innerHTML = state.meals.map(m =>
        `<option value="${m.key}">${m.name} (${m.startTime} - ${m.endTime})</option>`
      ).join('');
      manualAlert.style.display = 'none';
      global.AsasUI.openModal('manualDisburseModal');
    });

    manualForm.addEventListener('submit', (e) => {
      e.preventDefault();
      manualAlert.style.display = 'none';
      const res = global.AsasService.adminManualDisburse({
        beneficiaryId: benSelect.value,
        mealKey: mealSelect.value,
        allowAfterEnd: document.getElementById('allowAfterEndCheck').checked,
        allowBlockedCard: document.getElementById('allowBlockedCardCheck').checked
      }, admin);

      if (!res.ok) {
        manualAlert.className = 'alert alert-danger';
        manualAlert.textContent = res.message;
        manualAlert.style.display = 'flex';
        return;
      }

      global.AsasUI.closeModal('manualDisburseModal');
      global.AsasUI.showToast(`تم تسجيل الصرف اليدوي برقم ${res.disbursement.id}`, 'success');
      render();
    });

    [searchInput, mealFilter, methodFilter, dateFilter].forEach(el => {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    render();
  }

  // 13. التقارير وتصدير PDF و Excel
  function initReports() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const typeSelect = document.getElementById('reportTypeSelect');
    const dateInput = document.getElementById('reportDateInput');
    const mealSelect = document.getElementById('reportMealSelect');
    const benSelect = document.getElementById('reportBenSelect');
    const tbody = document.getElementById('reportsTableBody');
    const theadRow = document.getElementById('reportsTableHead');

    const stateInit = global.AsasData.loadState();
    dateInput.value = global.AsasData.getTodayISO();
    benSelect.innerHTML = `<option value="all">جميع المستفيدين</option>` +
      stateInit.beneficiaries.map(b => `<option value="${b.id}">${b.name} (${b.code})</option>`).join('');

    let currentHeaders = [];
    let currentRows = [];

    function renderReport() {
      const state = global.AsasData.loadState();
      const type = typeSelect.value;
      const dVal = dateInput.value;
      const mVal = mealSelect.value;
      const bVal = benSelect.value;

      document.getElementById('reportBenWrap').style.display = type === 'by_beneficiary' ? 'block' : 'none';
      document.getElementById('reportMealWrap').style.display = type === 'by_meal' ? 'block' : 'none';
      document.getElementById('reportDateWrap').style.display = type === 'daily' ? 'block' : 'none';

      let filtered = state.disbursements;
      if (type === 'daily' && dVal) {
        filtered = filtered.filter(d => d.date === dVal);
      } else if (type === 'by_meal' && mVal !== 'all') {
        filtered = filtered.filter(d => d.mealKey === mVal);
      } else if (type === 'by_beneficiary' && bVal !== 'all') {
        filtered = filtered.filter(d => d.beneficiaryId === bVal);
      }

      document.getElementById('repTotalOps').textContent = filtered.length;
      document.getElementById('repBfOps').textContent = filtered.filter(d => d.mealKey === 'breakfast').length;
      document.getElementById('repLnOps').textContent = filtered.filter(d => d.mealKey === 'lunch').length;
      document.getElementById('repDnOps').textContent = filtered.filter(d => d.mealKey === 'dinner').length;

      currentHeaders = ['رقم العملية', 'التاريخ', 'الوقت', 'المستفيد', 'الرقم التعريفي', 'الوجبة', 'الطريقة', 'المنفذ'];
      theadRow.innerHTML = currentHeaders.map(h => `<th>${h}</th>`).join('');

      currentRows = filtered.map(d => [
        d.id, d.date, d.time, d.beneficiaryName, d.beneficiaryCode, d.mealName, global.AsasUI.getMethodLabel(d.method), d.executorName
      ]);

      if (currentRows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state">لا توجد بيانات مطابقة للتقرير المحدد.</div></td></tr>';
        return;
      }

      tbody.innerHTML = currentRows.map(r => `
        <tr>
          <td class="mono">${r[0]}</td>
          <td>${r[1]}</td>
          <td>${r[2]}</td>
          <td><strong>${global.AsasUI.escapeHtml(r[3])}</strong></td>
          <td class="mono">${r[4]}</td>
          <td><span class="badge badge-purple">${r[5]}</span></td>
          <td>${r[6]}</td>
          <td>${global.AsasUI.escapeHtml(r[7])}</td>
        </tr>
      `).join('');
    }

    [typeSelect, dateInput, mealSelect, benSelect].forEach(el => {
      el.addEventListener('change', renderReport);
    });

    document.getElementById('exportExcelBtn').addEventListener('click', () => {
      global.AsasUI.exportToExcelCSV(`تقرير_سكن_أساس_${global.AsasData.getTodayISO()}`, currentHeaders, currentRows);
    });

    document.getElementById('exportPdfBtn').addEventListener('click', () => {
      global.AsasUI.exportToPDFPrint();
    });

    renderReport();
  }

  // 14. سجل العمليات المهمة
  function initAuditLog() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const searchInput = document.getElementById('auditSearchInput');
    const tbody = document.getElementById('auditLogTableBody');

    function render() {
      const state = global.AsasData.loadState();
      const q = (searchInput.value || '').trim().toLowerCase();
      const rows = state.auditLogs.filter(l =>
        !q ||
        l.actorName.toLowerCase().includes(q) ||
        l.actionType.toLowerCase().includes(q) ||
        l.targetBeneficiary.toLowerCase().includes(q)
      );

      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state">لا توجد سجلات مطابقة.</div></td></tr>';
        return;
      }

      tbody.innerHTML = rows.map(l => `
        <tr>
          <td><strong>${global.AsasUI.escapeHtml(l.actorName)}</strong></td>
          <td><span class="badge badge-navy">${global.AsasUI.escapeHtml(l.actionType)}</span></td>
          <td>${global.AsasUI.escapeHtml(l.targetBeneficiary)}</td>
          <td>${l.date}</td>
          <td class="mono">${l.time}</td>
        </tr>
      `).join('');
    }

    searchInput.addEventListener('input', render);
    render();
  }

  // ==================== إدارة المستخدمين والصلاحيات ====================

  function renderPermissionsCard(containerId, role) {
    const box = document.getElementById(containerId);
    if (!box) return;
    const perms = global.AsasService.getRolePermissions(role);
    box.innerHTML = `
      <div style="font-weight:800;color:var(--color-navy);margin-bottom:10px;">${perms.title}</div>
      <div style="display:grid;gap:6px;">
        ${perms.allowed.map(item => `
          <div style="display:flex;align-items:center;gap:8px;font-size:0.86rem;color:var(--color-success);">
            <span>✓</span><span>${global.AsasUI.escapeHtml(item)}</span>
          </div>
        `).join('')}
        ${perms.restricted.map(item => `
          <div style="display:flex;align-items:center;gap:8px;font-size:0.86rem;color:var(--color-danger);">
            <span>✕</span><span>${global.AsasUI.escapeHtml(item)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  function initStaffListPage(role) {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const searchInput = document.getElementById('staffSearchInput');
    const statusFilter = document.getElementById('staffStatusFilter');
    const tbody = document.getElementById('staffTableBody');
    const countBadge = document.getElementById('staffCountBadge');
    const activeCountEl = document.getElementById('staffActiveCount');
    const suspendedCountEl = document.getElementById('staffSuspendedCount');

    const confirmTitle = document.getElementById('confirmModalTitle');
    const confirmBody = document.getElementById('confirmModalBody');
    const confirmBtn = document.getElementById('confirmActionBtn');
    let pendingAction = null;

    renderPermissionsCard('rolePermissionsBox', role);

    function openConfirm({ title, message, btnText, btnClass, onConfirm }) {
      confirmTitle.textContent = title;
      confirmBody.innerHTML = message;
      confirmBtn.textContent = btnText;
      confirmBtn.className = `btn ${btnClass}`;
      pendingAction = onConfirm;
      global.AsasUI.openModal('confirmStaffModal');
    }

    confirmBtn.addEventListener('click', () => {
      if (typeof pendingAction === 'function') {
        pendingAction();
      }
      pendingAction = null;
      global.AsasUI.closeModal('confirmStaffModal');
    });

    function render() {
      const allRoleUsers = global.AsasService.getStaffUsers(role);
      const q = (searchInput.value || '').trim().toLowerCase();
      const sf = statusFilter.value;

      if (activeCountEl) activeCountEl.textContent = allRoleUsers.filter(u => u.status === 'active').length;
      if (suspendedCountEl) suspendedCountEl.textContent = allRoleUsers.filter(u => u.status === 'suspended').length;

      const filtered = allRoleUsers.filter(u => {
        const matchQ = !q ||
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          (u.phone && u.phone.includes(q));
        const matchS = sf === 'all' || u.status === sf;
        return matchQ && matchS;
      });

      if (countBadge) countBadge.textContent = `${filtered.length} حساب`;

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">لا توجد حسابات مطابقة للبحث.</div></td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(u => {
        const isSelf = u.id === admin.id;
        return `
          <tr>
            <td>
              <div style="font-weight:700;color:var(--color-navy);">${global.AsasUI.escapeHtml(u.name)} ${isSelf ? '<span class="badge badge-purple">حسابك الحالي</span>' : ''}</div>
              <div style="font-size:0.78rem;color:var(--color-text-muted);">${global.AsasUI.escapeHtml(u.title || '')}</div>
            </td>
            <td class="mono">${global.AsasUI.escapeHtml(u.username)}</td>
            <td class="mono">${global.AsasUI.escapeHtml(u.phone || '-')}</td>
            <td>
              <span class="badge ${u.role === 'admin' ? 'badge-navy' : 'badge-purple'}">
                ${u.role === 'admin' ? 'مدير (صلاحيات كاملة)' : 'طباخ (واجهة المطبخ فقط)'}
              </span>
            </td>
            <td>
              <span class="badge ${u.status === 'active' ? 'badge-success' : 'badge-danger'}">
                ${u.status === 'active' ? 'حساب نشط' : 'حساب متوقف'}
              </span>
            </td>
            <td>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <a href="user-form.html?id=${encodeURIComponent(u.id)}" class="btn btn-sm btn-outline">تعديل</a>
                ${u.status === 'active'
                  ? `<button type="button" class="btn btn-sm btn-outline" data-toggle-id="${u.id}" data-next="suspended" ${isSelf ? 'disabled' : ''}>إيقاف</button>`
                  : `<button type="button" class="btn btn-sm btn-success-outline" data-toggle-id="${u.id}" data-next="active">تفعيل</button>`
                }
                <button type="button" class="btn btn-sm btn-danger-outline" data-del-id="${u.id}" ${isSelf ? 'disabled' : ''}>حذف</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('[data-toggle-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const target = allRoleUsers.find(x => x.id === btn.dataset.toggleId);
          if (!target) return;
          const nextStatus = btn.dataset.next;
          const isSusp = nextStatus === 'suspended';
          openConfirm({
            title: isSusp ? 'تأكيد إيقاف الحساب' : 'تأكيد تفعيل الحساب',
            message: isSusp
              ? `هل أنت متأكد من إيقاف حساب <strong>${global.AsasUI.escapeHtml(target.name)}</strong>؟<br><span style="font-size:0.84rem;color:var(--color-text-secondary);">لن يتمكن المستخدم من تسجيل الدخول إلى النظام أثناء إيقاف حسابه.</span>`
              : `هل تريد إعادة تفعيل حساب <strong>${global.AsasUI.escapeHtml(target.name)}</strong> والسماح له بتسجيل الدخول؟`,
            btnText: isSusp ? 'نعم، إيقاف الحساب' : 'نعم، تفعيل الحساب',
            btnClass: isSusp ? 'btn-danger-outline' : 'btn-primary',
            onConfirm: () => {
              const res = global.AsasService.toggleStaffStatus(target.id, nextStatus, admin);
              if (!res.ok) {
                global.AsasUI.showToast(res.message, 'danger');
                return;
              }
              global.AsasUI.showToast(isSusp ? 'تم إيقاف الحساب بنجاح' : 'تم تفعيل الحساب بنجاح', 'success');
              render();
            }
          });
        });
      });

      tbody.querySelectorAll('[data-del-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const target = allRoleUsers.find(x => x.id === btn.dataset.delId);
          if (!target) return;
          openConfirm({
            title: 'تأكيد حذف الحساب نهائياً',
            message: `هل أنت متأكد من حذف حساب <strong>${global.AsasUI.escapeHtml(target.name)}</strong> (<span class="mono">${global.AsasUI.escapeHtml(target.username)}</span>)؟<br><span style="font-size:0.84rem;color:var(--color-danger);">لا يمكن التراجع عن عملية الحذف بعد تأكيدها.</span>`,
            btnText: 'تأكيد الحذف',
            btnClass: 'btn-danger-outline',
            onConfirm: () => {
              const res = global.AsasService.deleteStaffUser(target.id, admin);
              if (!res.ok) {
                global.AsasUI.showToast(res.message, 'danger');
                return;
              }
              global.AsasUI.showToast('تم حذف الحساب وتحديث سجل العمليات', 'success');
              render();
            }
          });
        });
      });
    }

    searchInput.addEventListener('input', render);
    statusFilter.addEventListener('change', render);
    render();
  }

  function initManagersPage() {
    initStaffListPage('admin');
  }

  function initCooksPage() {
    initStaffListPage('cook');
  }

  function initUserFormPage() {
    const admin = requireAdminSession();
    if (!admin) return;
    bindAdminShell(admin);

    const params = new URLSearchParams(window.location.search);
    const editId = params.get('id');
    const preRole = params.get('role');

    const form = document.getElementById('staffUserForm');
    const titleEl = document.getElementById('userFormPageTitle');
    const roleSelect = document.getElementById('staffRole');
    const passInput = document.getElementById('staffPassword');
    const passConfirmInput = document.getElementById('staffPasswordConfirm');
    const passHint = document.getElementById('passwordEditHint');
    const alertBox = document.getElementById('staffFormAlert');

    if (preRole === 'admin' || preRole === 'cook') {
      roleSelect.value = preRole;
    }

    if (editId) {
      const user = global.AsasService.getStaffUserById(editId);
      if (user) {
        titleEl.textContent = `تعديل بيانات ${user.role === 'admin' ? 'المدير' : 'الطباخ'}: ${user.name}`;
        document.getElementById('staffId').value = user.id;
        roleSelect.value = user.role;
        document.getElementById('staffName').value = user.name;
        document.getElementById('staffUsername').value = user.username;
        document.getElementById('staffPhone').value = user.phone || '';
        document.getElementById('staffStatus').value = user.status || 'active';
        passInput.required = false;
        passConfirmInput.required = false;
        if (passHint) passHint.style.display = 'block';
      }
    }

    function updatePermPreview() {
      renderPermissionsCard('staffRolePermissionsPreview', roleSelect.value);
    }
    roleSelect.addEventListener('change', updatePermPreview);
    updatePermPreview();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      alertBox.style.display = 'none';

      const pass = passInput.value;
      const passConfirm = passConfirmInput.value;
      const isEdit = Boolean(document.getElementById('staffId').value);

      if ((!isEdit || pass.length > 0) && pass !== passConfirm) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = 'كلمة المرور وتأكيد كلمة المرور غير متطابقتين.';
        alertBox.style.display = 'flex';
        return;
      }

      const payload = {
        id: document.getElementById('staffId').value || null,
        role: roleSelect.value,
        name: document.getElementById('staffName').value,
        username: document.getElementById('staffUsername').value,
        phone: document.getElementById('staffPhone').value,
        status: document.getElementById('staffStatus').value,
        password: pass
      };

      const res = global.AsasService.saveStaffUser(payload, admin);
      if (!res.ok) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = res.message;
        alertBox.style.display = 'flex';
        return;
      }

      global.AsasUI.showToast('تم حفظ بيانات المستخدم والصلاحيات بنجاح', 'success');
      setTimeout(() => {
        window.location.href = payload.role === 'admin' ? 'managers.html' : 'cooks.html';
      }, 500);
    });
  }

  global.AsasAdminPages = {
    initDashboard,
    initBeneficiaries,
    initBeneficiaryForm,
    initAccountsCards,
    initMealsSchedule,
    initDisbursements,
    initReports,
    initAuditLog,
    initManagersPage,
    initCooksPage,
    initUserFormPage
  };
})(window);

