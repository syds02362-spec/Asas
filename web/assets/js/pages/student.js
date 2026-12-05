/* ==========================================================================
   نظام سكن أساس - منطق واجهات المستفيد (الطالب)
   ========================================================================== */

(function (global) {
  function requireStudentSession() {
    const session = global.AsasData.getSession();
    if (!session || session.role !== 'student') {
      // توفير جلسة تجريبية تلقائية إذا فُتحت الصفحة مباشرة أثناء العرض، أو التحويل لتسجيل الدخول
      const state = global.AsasData.loadState();
      const fallback = state.beneficiaries.find(b => b.registered && b.accountStatus === 'active');
      if (fallback) {
        const autoSession = { id: fallback.id, code: fallback.code, name: fallback.name, role: 'student' };
        global.AsasData.setSession(autoSession);
        return fallback;
      }
      window.location.href = '../../index.html';
      return null;
    }

    const ben = global.AsasService.getBeneficiaryById(session.id);
    if (!ben || ben.accountStatus === 'suspended') {
      global.AsasService.logout();
      window.location.href = '../../index.html';
      return null;
    }
    return ben;
  }

  function renderStudentHeader(ben) {
    const nameEl = document.getElementById('studentHeaderName');
    const metaEl = document.getElementById('studentHeaderMeta');
    if (nameEl) nameEl.textContent = ben.name;
    if (metaEl) metaEl.textContent = `الرقم التعريفي: ${ben.code} • ${ben.room}`;

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        global.AsasService.logout();
        window.location.href = '../../index.html';
      });
    }
  }

  function getMealEmoji(key) {
    if (key === 'breakfast') return '☀️';
    if (key === 'lunch') return '🍽️';
    return '🌙';
  }

  // 3. الصفحة الرئيسية للمستفيد
  function initDashboard() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    const state = global.AsasData.loadState();
    const today = global.AsasData.getTodayISO();

    // حالة الحساب وحالة البطاقة
    const accountEl = document.getElementById('studentAccountStatus');
    const cardEl = document.getElementById('studentCardStatus');
    const idEl = document.getElementById('studentCodeValue');
    if (idEl) idEl.textContent = ben.code;

    if (accountEl) {
      accountEl.innerHTML = ben.accountStatus === 'active'
        ? '<span class="badge badge-success">حساب نشط</span>'
        : '<span class="badge badge-danger">حساب متوقف</span>';
    }
    if (cardEl) {
      cardEl.innerHTML = ben.cardStatus === 'active'
        ? '<span class="badge badge-success">بطاقة نشطة</span>'
        : '<span class="badge badge-danger">البطاقة محجوبة</span>';
    }

    const blockedNotice = document.getElementById('blockedCardNotice');
    if (blockedNotice) {
      blockedNotice.style.display = ben.cardStatus === 'blocked' ? 'flex' : 'none';
    }

    // الوجبات الثلاث اليومية
    const mealsContainer = document.getElementById('todayMealsList');
    if (mealsContainer) {
      mealsContainer.innerHTML = state.meals.map(meal => {
        const info = global.AsasService.getMealStatusForBeneficiary(meal, ben.id, today);
        return `
          <div class="meal-card">
            <div class="meal-card-top">
              <div class="meal-card-title-wrap">
                <div class="meal-icon">${getMealEmoji(meal.key)}</div>
                <div>
                  <div style="font-weight:800;color:var(--color-navy);">${meal.name}</div>
                  <div style="font-size:0.8rem;color:var(--color-text-muted);">
                    ${global.AsasUI.formatTime12Ar(meal.startTime)} — ${global.AsasUI.formatTime12Ar(meal.endTime)}
                  </div>
                </div>
              </div>
              <span class="badge ${info.badgeClass}">${info.label}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    // سجل عمليات الصرف الأخيرة
    const recentContainer = document.getElementById('recentDisbursementsList');
    if (recentContainer) {
      const myDisps = state.disbursements.filter(d => d.beneficiaryId === ben.id).slice(0, 4);
      if (myDisps.length === 0) {
        recentContainer.innerHTML = '<div class="empty-state" style="padding:20px;">لا توجد عمليات صرف مسجلة بعد.</div>';
      } else {
        recentContainer.innerHTML = myDisps.map(d => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--color-border);">
            <div>
              <div style="font-weight:700;font-size:0.92rem;color:var(--color-navy);">وجبة ${d.mealName}</div>
              <div style="font-size:0.78rem;color:var(--color-text-muted);">${d.date} • ${d.time}</div>
            </div>
            <div style="text-align:left;">
              <span class="badge badge-navy mono">${d.id}</span>
            </div>
          </div>
        `).join('');
      }
    }
  }

  // 4. البطاقة الإلكترونية QR (تتجدد تلقائياً كل 30 ثانية)
  function initCardPage() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    document.getElementById('cardHolderName').textContent = ben.name;
    document.getElementById('cardHolderCode').textContent = ben.code;
    document.getElementById('cardHolderRoom').textContent = ben.room;

    const statusBadge = document.getElementById('cardStatusBadge');
    const qrBox = document.getElementById('qrContainer');
    const timerWrap = document.getElementById('qrTimerWrap');
    const tokenDisplay = document.getElementById('qrTokenPreview');
    const copyBtn = document.getElementById('copyQrTokenBtn');

    if (ben.cardStatus === 'blocked') {
      statusBadge.className = 'badge badge-danger';
      statusBadge.textContent = 'البطاقة محجوبة';
      qrBox.innerHTML = `
        <div class="qr-blocked-overlay">
          <div style="font-size:2rem;margin-bottom:8px;">⛔</div>
          <div>البطاقة محجوبة</div>
          <div style="font-size:0.78rem;font-weight:500;margin-top:6px;">
            لا يمكنك استخدام البطاقة أو طلب الوجبة ذاتياً. يرجى مراجعة إدارة السكن.
          </div>
        </div>
      `;
      if (timerWrap) timerWrap.style.display = 'none';
      if (copyBtn) copyBtn.style.display = 'none';
      return;
    }

    statusBadge.className = 'badge badge-success';
    statusBadge.textContent = 'بطاقة نشطة ومعتمدة';

    let lastSlot = null;
    let currentToken = '';

    function refreshQrView() {
      const slot = global.AsasQR.getCurrentSlot();
      const rem = global.AsasQR.getSecondsRemaining();
      const pct = Math.round((rem / global.AsasQR.REFRESH_SECONDS) * 100);

      if (slot !== lastSlot) {
        lastSlot = slot;
        currentToken = global.AsasQR.generateBeneficiaryQrToken(ben);
        qrBox.innerHTML = global.AsasQR.renderQrSvg(currentToken, 188, '#10132F');
        if (tokenDisplay) tokenDisplay.textContent = currentToken;
      }

      document.getElementById('qrCountdownText').textContent = `${rem} ثانية`;
      document.getElementById('qrProgressFill').style.width = `${pct}%`;
    }

    refreshQrView();
    setInterval(refreshQrView, 1000);

    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(currentToken);
        }
        global.AsasUI.showToast('تم نسخ رمز QR الحالي للمحاكاة والاختبار', 'success');
      });
    }
  }

  // 5. صفحة الوجبات اليومية والعد التنازلي
  function initMealsPage() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    const container = document.getElementById('dailyMealsDetailed');
    const todayLabel = document.getElementById('mealsTodayDate');
    if (todayLabel) todayLabel.textContent = global.AsasData.getTodayISO();

    function render() {
      const state = global.AsasData.loadState();
      const today = global.AsasData.getTodayISO();

      container.innerHTML = state.meals.map(meal => {
        const info = global.AsasService.getMealStatusForBeneficiary(meal, ben.id, today);
        let extraBlock = '';

        if (info.status === 'available') {
          extraBlock = `
            <div class="meal-countdown-box">
              <span>⏳ الوقت المتبقي لصرف الوجبة</span>
              <span class="mono" style="font-size:0.95rem;">${info.remainingFormatted}</span>
            </div>
            ${ben.cardStatus === 'active'
              ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                   <a href="withdraw-individual.html" class="btn btn-primary btn-sm">سحب فردي (QR المطبخ)</a>
                   <a href="withdraw-group.html" class="btn btn-purple btn-sm">سحب جماعي</a>
                 </div>`
              : `<div class="alert alert-danger" style="padding:8px 12px;font-size:0.82rem;">بطاقتك محجوبة حالياً ولا يمكنك طلب الوجبة ذاتياً</div>`
            }
          `;
        } else if (info.status === 'disbursed') {
          extraBlock = `
            <div class="alert alert-success" style="padding:8px 12px;font-size:0.82rem;">
              ✓ تم استلام الوجبة الساعة ${info.disbursement.time} (رقم العملية: <span class="mono">${info.disbursement.id}</span>)
            </div>
          `;
        } else if (info.status === 'expired') {
          extraBlock = `
            <div style="font-size:0.8rem;color:var(--color-danger);font-weight:600;">
              انتهى الوقت المحدد لصرف هذه الوجبة دون استلامها.
            </div>
          `;
        }

        return `
          <div class="meal-card">
            <div class="meal-card-top">
              <div class="meal-card-title-wrap">
                <div class="meal-icon">${getMealEmoji(meal.key)}</div>
                <div>
                  <div style="font-weight:800;font-size:1.05rem;color:var(--color-navy);">${meal.name}</div>
                  <div style="font-size:0.82rem;color:var(--color-text-muted);">
                    من ${global.AsasUI.formatTime12Ar(meal.startTime)} إلى ${global.AsasUI.formatTime12Ar(meal.endTime)}
                  </div>
                </div>
              </div>
              <span class="badge ${info.badgeClass}">${info.label}</span>
            </div>
            ${extraBlock}
          </div>
        `;
      }).join('');
    }

    render();
    setInterval(render, 1000);
  }

  // 6. سجل الوجبات للمستفيد
  function initHistoryPage() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    const filterMeal = document.getElementById('historyMealFilter');
    const listEl = document.getElementById('studentHistoryList');
    const countEl = document.getElementById('historyCountBadge');

    function render() {
      const state = global.AsasData.loadState();
      const selected = filterMeal ? filterMeal.value : 'all';
      const rows = state.disbursements.filter(
        d => d.beneficiaryId === ben.id && (selected === 'all' || d.mealKey === selected)
      );

      if (countEl) countEl.textContent = `${rows.length} عملية`;

      if (rows.length === 0) {
        listEl.innerHTML = '<div class="empty-state">لا توجد وجبات مصروفة مطابقة للتصفية.</div>';
        return;
      }

      listEl.innerHTML = rows.map(r => `
        <div class="meal-card">
          <div class="meal-card-top">
            <div>
              <div style="font-weight:800;color:var(--color-navy);">وجبة ${r.mealName}</div>
              <div style="font-size:0.82rem;color:var(--color-text-muted);">${r.date} • الساعة ${r.time}</div>
            </div>
            <span class="badge badge-success">تم الصرف</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding-top:8px;border-top:1px solid var(--color-border);font-size:0.82rem;">
            <span style="color:var(--color-text-secondary);">رقم عملية الصرف:</span>
            <span class="badge badge-navy mono">${r.id}</span>
          </div>
        </div>
      `).join('');
    }

    if (filterMeal) filterMeal.addEventListener('change', render);
    render();
  }

  function setupStudentCamera(btnId, videoId) {
    const btn = document.getElementById(btnId);
    const video = document.getElementById(videoId);
    if (!btn || !video) return;
    let stream = null;

    btn.addEventListener('click', async () => {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
        video.style.display = 'none';
        btn.textContent = 'تشغيل كاميرا الهاتف للمسح';
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        global.AsasUI.showToast('المتصفح لا يدعم الوصول للكاميرا، استخدم أزرار المسح التجريبية بالأسفل.', 'danger');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream;
        video.style.display = 'block';
        await video.play();
        btn.textContent = 'إيقاف الكاميرا';
      } catch (err) {
        global.AsasUI.showToast('تعذر فتح الكاميرا، يمكنك تجربة المسح عبر أزرار المحاكاة بالأسفل.', 'danger');
      }
    });
  }

  function populateMealSelectForStudent(selectEl) {
    const state = global.AsasData.loadState();
    const info = global.AsasService.getCurrentMealInfo();
    selectEl.innerHTML = state.meals.map(m => `
      <option value="${m.key}" ${info.meal && info.meal.key === m.key ? 'selected' : ''}>
        ${m.name} (${global.AsasUI.formatTime12Ar(m.startTime)} - ${global.AsasUI.formatTime12Ar(m.endTime)})
      </option>
    `).join('');
  }

  // السحب الفردي للطالب (يفتح كاميرا هاتفه ويمسح QR الثابت الموجود في المطبخ)
  function initWithdrawIndividual() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    const mealSelect = document.getElementById('indMealSelect');
    const kitchenInput = document.getElementById('indKitchenQrInput');
    const scanBtn = document.getElementById('indSubmitScanBtn');
    const simValidBtn = document.getElementById('simValidKitchenQrBtn');
    const simInvalidBtn = document.getElementById('simInvalidKitchenQrBtn');
    const resultCard = document.getElementById('indResultCard');
    const kitchenPreview = document.getElementById('indKitchenQrPreview');

    populateMealSelectForStudent(mealSelect);
    setupStudentCamera('indCamBtn', 'indScannerVideo');

    if (kitchenPreview) {
      kitchenPreview.innerHTML = global.AsasQR.renderQrSvg(global.AsasData.KITCHEN_QR_CODE, 86, '#10132F');
    }

    function executeScan(token) {
      kitchenInput.value = token;
      const res = global.AsasService.executeStudentIndividualWithdrawal(token, mealSelect.value, ben);

      resultCard.style.display = 'block';
      if (res.ok) {
        global.AsasUI.showToast(`تم تسجيل سحب وجبة ${res.disbursement.mealName} بنجاح`, 'success');
        resultCard.innerHTML = `
          <div class="result-hero-card success">
            <div class="result-icon-circle">✓</div>
            <h3 style="font-size:1.15rem;font-weight:800;color:var(--color-success);margin-bottom:6px;">${res.title}</h3>
            <p style="font-size:0.88rem;color:var(--color-text-secondary);margin-bottom:14px;">${res.message}</p>
            <div style="text-align:right;background:#fff;border:1px solid var(--color-border);border-radius:var(--radius-md);padding:12px;font-size:0.86rem;display:grid;gap:6px;">
              <div><strong>المستفيد:</strong> ${global.AsasUI.escapeHtml(ben.name)} (<span class="mono">${ben.code}</span>)</div>
              <div><strong>الوجبة:</strong> ${res.disbursement.mealName}</div>
              <div><strong>رقم العملية الفريد:</strong> <span class="badge badge-navy mono">${res.disbursement.id}</span></div>
              <div><strong>التاريخ والوقت:</strong> ${res.disbursement.date} • ${res.disbursement.time}</div>
            </div>
          </div>
        `;
      } else {
        const isWarn = res.code === 'meal_ended' || res.code === 'already_disbursed';
        global.AsasUI.showToast(res.title, 'danger');
        resultCard.innerHTML = `
          <div class="result-hero-card ${isWarn ? 'warning' : 'danger'}">
            <div class="result-icon-circle">${isWarn ? '!' : '✕'}</div>
            <h3 style="font-size:1.15rem;font-weight:800;color:${isWarn ? 'var(--color-warning)' : 'var(--color-danger)'};margin-bottom:6px;">
              ${global.AsasUI.escapeHtml(res.title)}
            </h3>
            <p style="font-size:0.88rem;color:var(--color-text-secondary);">${global.AsasUI.escapeHtml(res.message)}</p>
          </div>
        `;
      }
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    scanBtn.addEventListener('click', () => executeScan(kitchenInput.value));
    if (simValidBtn) simValidBtn.addEventListener('click', () => executeScan(global.AsasData.KITCHEN_QR_CODE));
    if (simInvalidBtn) simInvalidBtn.addEventListener('click', () => executeScan('INVALID-QR-000'));
  }

  // السحب الجماعي للطالب (يمسح رموز QR زملائه ثم يمسح QR المطبخ الثابت)
  function initWithdrawGroup() {
    const ben = requireStudentSession();
    if (!ben) return;
    renderStudentHeader(ben);

    const mealSelect = document.getElementById('grpMealSelect');
    const includeSelfCheck = document.getElementById('grpIncludeSelfCheck');
    const selfNameLabel = document.getElementById('grpSelfNameLabel');
    const peerInput = document.getElementById('grpPeerQrInput');
    const addPeerBtn = document.getElementById('grpAddPeerBtn');
    const peersPresetBox = document.getElementById('grpPeerPresets');
    const queueList = document.getElementById('grpQueueList');
    const queueCountBadge = document.getElementById('grpQueueCount');
    const kitchenInput = document.getElementById('grpKitchenQrInput');
    const simKitchenBtn = document.getElementById('grpSimKitchenBtn');
    const submitGroupBtn = document.getElementById('grpSubmitBtn');
    const resultCard = document.getElementById('grpResultCard');
    const kitchenPreview = document.getElementById('grpKitchenQrPreview');

    populateMealSelectForStudent(mealSelect);
    setupStudentCamera('grpCamBtn', 'grpScannerVideo');
    if (selfNameLabel) selfNameLabel.textContent = `${ben.name} (${ben.code})`;
    if (kitchenPreview) {
      kitchenPreview.innerHTML = global.AsasQR.renderQrSvg(global.AsasData.KITCHEN_QR_CODE, 86, '#28132F');
    }

    const peerQueue = []; // لا يوجد حد أقصى

    function renderPeerQueue() {
      const totalCount = peerQueue.length + (includeSelfCheck.checked ? 1 : 0);
      queueCountBadge.textContent = `${totalCount} مستفيد`;

      if (peerQueue.length === 0) {
        queueList.innerHTML = '<div class="empty-state" style="padding:14px;">لم يتم مسح رموز QR للزملاء بعد. امسح رمز QR الخاص بكل زميل من هاتفه.</div>';
        return;
      }

      const state = global.AsasData.loadState();
      queueList.innerHTML = peerQueue.map((item, idx) => {
        const parsed = global.AsasQR.parseAndVerifyBeneficiaryToken(item.token, state.beneficiaries);
        const label = parsed.valid && parsed.beneficiary
          ? `${global.AsasUI.escapeHtml(parsed.beneficiary.name)} (${parsed.beneficiary.code})`
          : `رمز غير معروف (${item.token.slice(0, 16)}...)`;
        return `
          <div class="group-queue-item">
            <div>
              <div style="font-weight:700;font-size:0.86rem;color:var(--color-navy);">${idx + 1}. ${label}</div>
              <div class="mono" style="font-size:0.7rem;color:var(--color-text-muted);">${global.AsasUI.escapeHtml(item.token)}</div>
            </div>
            <button type="button" class="btn btn-sm btn-danger-outline" data-rm-peer="${idx}">حذف</button>
          </div>
        `;
      }).join('');

      queueList.querySelectorAll('[data-rm-peer]').forEach(btn => {
        btn.addEventListener('click', () => {
          peerQueue.splice(Number(btn.dataset.rmPeer), 1);
          renderPeerQueue();
        });
      });
    }

    function addPeerToken(token) {
      const clean = (token || '').trim();
      if (!clean) {
        global.AsasUI.showToast('يرجى مسح أو إدخال رمز QR الشخصي للزميل', 'danger');
        return;
      }
      if (clean === global.AsasData.KITCHEN_QR_CODE) {
        kitchenInput.value = clean;
        global.AsasUI.showToast('هذا رمز المطبخ الثابت — تم وضعه في المرحلة النهائية', 'info');
        return;
      }
      peerQueue.push({ token: clean });
      peerInput.value = '';
      renderPeerQueue();
      global.AsasUI.showToast('تمت إضافة الزميل إلى قائمة السحب الجماعي', 'success', 1600);
    }

    // أزرار محاكاة لمسح رموز QR الخاصة بالزملاء
    const state = global.AsasData.loadState();
    const peers = state.beneficiaries.filter(b => b.registered && b.id !== ben.id);
    if (peersPresetBox) {
      peersPresetBox.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${peers.map(p => {
            const tag = p.accountStatus === 'suspended' ? 'حساب متوقف' : p.cardStatus === 'blocked' ? 'بطاقة محجوبة' : 'نشط';
            return `<button type="button" class="demo-chip" data-peer-id="${p.id}">
              ${global.AsasUI.escapeHtml(p.name.split(' ')[0])} (${tag})
            </button>`;
          }).join('')}
          <button type="button" class="demo-chip" data-peer-invalid="1" style="background:var(--color-danger-bg);color:var(--color-danger);">
            QR غير صالح
          </button>
        </div>
      `;

      peersPresetBox.querySelectorAll('[data-peer-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const p = state.beneficiaries.find(x => x.id === btn.dataset.peerId);
          if (p) addPeerToken(global.AsasQR.generateBeneficiaryQrToken(p));
        });
      });
      const inv = peersPresetBox.querySelector('[data-peer-invalid]');
      if (inv) inv.addEventListener('click', () => addPeerToken('ASAS-INVALID-PEER-99'));
    }

    includeSelfCheck.addEventListener('change', renderPeerQueue);
    addPeerBtn.addEventListener('click', () => addPeerToken(peerInput.value));
    if (simKitchenBtn) {
      simKitchenBtn.addEventListener('click', () => {
        kitchenInput.value = global.AsasData.KITCHEN_QR_CODE;
        global.AsasUI.showToast('تم مسح QR المطبخ الثابت', 'success', 1500);
      });
    }

    submitGroupBtn.addEventListener('click', () => {
      const res = global.AsasService.executeStudentGroupWithdrawal({
        initiatorBeneficiary: ben,
        includeSelf: includeSelfCheck.checked,
        peerQrTokens: peerQueue.map(x => x.token),
        kitchenQrToken: kitchenInput.value,
        mealKey: mealSelect.value
      });

      if (!res.ok) {
        global.AsasUI.showToast(res.message, 'danger');
        return;
      }

      if (res.successCount > 0) {
        global.AsasUI.showToast(`تم تسجيل ${res.successCount} عملية سحب جماعي بنجاح`, 'success');
      } else {
        global.AsasUI.showToast('لم تنجح أي عملية في السحب الجماعي', 'danger');
      }

      resultCard.style.display = 'grid';
      resultCard.innerHTML = `
        <div class="result-hero-card ${res.successCount > 0 ? 'success' : 'danger'}" style="margin-bottom:12px;">
          <div class="result-icon-circle">${res.successCount > 0 ? '✓' : '!'}</div>
          <h3 style="font-size:1.15rem;font-weight:800;color:var(--color-navy);margin-bottom:6px;">نتيجة عملية السحب الجماعي</h3>
          <div class="mini-stats-grid" style="margin-top:12px;">
            <div class="mini-stat-box">
              <div class="mini-stat-label">العمليات الناجحة</div>
              <div class="mini-stat-value" style="color:var(--color-success);">${res.successCount}</div>
            </div>
            <div class="mini-stat-box">
              <div class="mini-stat-label">العمليات المرفوضة</div>
              <div class="mini-stat-value" style="color:var(--color-danger);">${res.failedCount}</div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <h4 class="card-title">تفاصيل المستفيدين في السحب الجماعي</h4>
          </div>
          <div style="display:grid;gap:8px;">
            ${res.results.map(item => `
              <div style="padding:10px 12px;border-radius:var(--radius-md);border:1px solid ${item.ok ? 'var(--color-success-border)' : 'var(--color-danger-border)'};background:${item.ok ? '#F7FEF9' : '#FFF9F9'};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                  <strong style="color:var(--color-navy);font-size:0.88rem;">${global.AsasUI.escapeHtml(item.beneficiaryName)} (${item.roleNote})</strong>
                  <span class="badge ${item.ok ? 'badge-success' : 'badge-danger'}">${item.statusLabel}</span>
                </div>
                <div style="font-size:0.78rem;color:var(--color-text-secondary);">
                  ${item.ok
                    ? `رقم العملية: <span class="mono">${item.disbursementId}</span> • وجبة ${item.mealName}`
                    : global.AsasUI.escapeHtml(item.message)
                  }
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    renderPeerQueue();
  }

  global.AsasStudentPages = {
    initDashboard,
    initCardPage,
    initMealsPage,
    initHistoryPage,
    initWithdrawIndividual,
    initWithdrawGroup
  };
})(window);

