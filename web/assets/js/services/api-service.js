/* ==========================================================================
   نظام سكن أساس - طبقة الخدمات ومنطق الأعمال (جاهزة للربط مع Laravel API)
   ========================================================================== */

(function (global) {
  function nowHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function timeToSeconds(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 3600 + m * 60;
  }

  function nowTotalSeconds() {
    const d = new Date();
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  }

  function formatRemainingSeconds(sec) {
    if (sec <= 0) return '00:00:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  function addAuditLog(state, actorName, actionType, targetBeneficiary) {
    const seq = String((state.auditLogs.length || 0) + 1).padStart(3, '0');
    state.auditLogs.unshift({
      id: `LOG-${seq}`,
      actorName,
      actionType,
      targetBeneficiary,
      date: global.AsasData.getTodayISO(),
      time: nowHHMM()
    });
  }

  function generateNextDisbursementId(state) {
    state.lastDisbursementSeq = (state.lastDisbursementSeq || 0) + 1;
    const year = new Date().getFullYear();
    return `DSP-${year}-${String(state.lastDisbursementSeq).padStart(4, '0')}`;
  }

  const Service = {
    // 1. تسجيل الدخول (POST /api/auth/login)
    login(role, identifier, password) {
      const state = global.AsasData.loadState();
      const idTrim = (identifier || '').trim();
      const passTrim = (password || '').trim();

      if (role === 'student') {
        const ben = state.beneficiaries.find(
          b => b.code === idTrim || b.nationalId === idTrim || b.phone === idTrim
        );
        if (!ben || !ben.registered) {
          return { ok: false, message: 'بيانات المستفيد غير مسجلة. تأكد من الرقم أو أنشئ حسابك أولاً.' };
        }
        if (ben.accountStatus === 'suspended') {
          return { ok: false, message: 'تم إيقاف هذا الحساب من قبل الإدارة، لا يمكنك تسجيل الدخول.' };
        }
        if (ben.password !== passTrim) {
          return { ok: false, message: 'كلمة المرور غير صحيحة.' };
        }
        const sessionUser = { id: ben.id, code: ben.code, name: ben.name, role: 'student' };
        global.AsasData.setSession(sessionUser);
        return { ok: true, user: sessionUser };
      }

      const staff = state.staffUsers.find(
        u => u.role === role && u.username === idTrim && u.password === passTrim
      );
      if (!staff) {
        return { ok: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة.' };
      }
      if (staff.status === 'suspended') {
        return { ok: false, message: 'تم إيقاف هذا الحساب من قبل الإدارة، لا يمكنك تسجيل الدخول.' };
      }
      const sessionUser = { id: staff.id, name: staff.name, role: staff.role, title: staff.title };
      global.AsasData.setSession(sessionUser);
      return { ok: true, user: sessionUser };
    },

    logout() {
      global.AsasData.clearSession();
    },

    // مطابقة بيانات المستفيد مع ملف Excel المعتمد (POST /api/auth/verify-excel)
    verifyExcelEligibility(codeOrNationalId, phone) {
      const state = global.AsasData.loadState();
      const q = (codeOrNationalId || '').trim();
      const ph = (phone || '').trim();

      const ben = state.beneficiaries.find(
        b => b.excelImported && (b.code === q || b.nationalId === q)
      );

      if (!ben) {
        return {
          ok: false,
          message: 'بياناتك غير موجودة ضمن كشف المستفيدين المعتمد (ملف Excel). يرجى مراجعة إدارة السكن.'
        };
      }

      if (ph && ben.phone && ben.phone !== ph) {
        return {
          ok: false,
          message: 'رقم الجوال المدخل لا يطابق المسجل في كشف الإدارة.'
        };
      }

      if (ben.registered) {
        return {
          ok: false,
          message: 'هذا المستفيد يملك حساباً مفعّلاً بالفعل، يمكنك تسجيل الدخول مباشرة.'
        };
      }

      return { ok: true, beneficiary: ben };
    },

    // تسجيل حساب مستفيد لأول مرة (POST /api/auth/register)
    registerBeneficiary(beneficiaryId, password) {
      const state = global.AsasData.loadState();
      const ben = state.beneficiaries.find(b => b.id === beneficiaryId);
      if (!ben || !ben.excelImported) {
        return { ok: false, message: 'تعذر إتمام التسجيل: غير موجود في الكشف المعتمد.' };
      }
      if (ben.registered) {
        return { ok: false, message: 'الحساب مسجل مسبقاً.' };
      }
      ben.registered = true;
      ben.password = password;
      ben.accountStatus = 'active';
      ben.cardStatus = 'active';
      addAuditLog(state, ben.name, 'تفعيل تسجيل حساب مستفيد جديد', `${ben.name} (${ben.code})`);
      global.AsasData.saveState(state);

      const sessionUser = { id: ben.id, code: ben.code, name: ben.name, role: 'student' };
      global.AsasData.setSession(sessionUser);
      return { ok: true, user: sessionUser };
    },

    // جلب بيانات المستفيد الحالي
    getBeneficiaryById(id) {
      const state = global.AsasData.loadState();
      return state.beneficiaries.find(b => b.id === id) || null;
    },

    // حالة كل وجبة بالنسبة لمستفيد معين في اليوم الحالي
    getMealStatusForBeneficiary(meal, beneficiaryId, targetDate = null) {
      const state = global.AsasData.loadState();
      const dateStr = targetDate || global.AsasData.getTodayISO();

      const existing = state.disbursements.find(
        d => d.date === dateStr && d.mealKey === meal.key && d.beneficiaryId === beneficiaryId && d.status === 'success'
      );
      if (existing) {
        return {
          status: 'disbursed',
          label: 'تم الصرف',
          badgeClass: 'badge-success',
          disbursement: existing,
          remainingSeconds: 0
        };
      }

      if (!meal.enabled) {
        return {
          status: 'unavailable',
          label: 'غير متاحة',
          badgeClass: 'badge-neutral',
          remainingSeconds: 0
        };
      }

      const nowSec = nowTotalSeconds();
      const startSec = timeToSeconds(meal.startTime);
      const endSec = timeToSeconds(meal.endTime);

      if (nowSec < startSec) {
        return {
          status: 'unavailable',
          label: 'غير متاحة (لم يبدأ الوقت)',
          badgeClass: 'badge-neutral',
          remainingSeconds: 0
        };
      }

      if (nowSec >= startSec && nowSec <= endSec) {
        return {
          status: 'available',
          label: 'متاحة للصرف',
          badgeClass: 'badge-purple',
          remainingSeconds: endSec - nowSec,
          remainingFormatted: formatRemainingSeconds(endSec - nowSec)
        };
      }

      // القاعدة 7: انتهاء وقت الوجبة دون صرفها لا يعني أنها صُرفت
      return {
        status: 'expired',
        label: 'انتهى وقت الصرف',
        badgeClass: 'badge-danger',
        remainingSeconds: 0
      };
    },

    // الوجبة الحالية للطباخ
    getCurrentMealInfo() {
      const state = global.AsasData.loadState();
      const nowSec = nowTotalSeconds();
      for (const meal of state.meals) {
        if (!meal.enabled) continue;
        const s = timeToSeconds(meal.startTime);
        const e = timeToSeconds(meal.endTime);
        if (nowSec >= s && nowSec <= e) {
          return {
            active: true,
            meal,
            remainingSeconds: e - nowSec,
            remainingFormatted: formatRemainingSeconds(e - nowSec)
          };
        }
      }
      // إيجاد الوجبة القادمة أو آخر وجبة انتهت
      const upcoming = state.meals.find(m => m.enabled && timeToSeconds(m.startTime) > nowSec);
      return {
        active: false,
        meal: upcoming || state.meals[state.meals.length - 1],
        allMeals: state.meals
      };
    },

    // دالة مساعدة للتحقق من استحقاق مستفيد محدد لوجبة معينة
    checkBeneficiaryEligibility(ben, mealKey, state) {
      const meal = state.meals.find(m => m.key === mealKey);
      if (!meal) {
        return { ok: false, code: 'meal_unavailable', title: 'وجبة غير معروفة', message: 'يرجى تحديد الوجبة.' };
      }

      if (ben.accountStatus === 'suspended') {
        return {
          ok: false,
          code: 'account_suspended',
          title: 'الحساب متوقف',
          message: 'حساب هذا المستفيد متوقف من الإدارة، ولا يمكن سحب الوجبة.',
          beneficiary: ben,
          meal
        };
      }

      if (ben.cardStatus === 'blocked') {
        return {
          ok: false,
          code: 'card_blocked',
          title: 'البطاقة محجوبة',
          message: 'البطاقة محجوبة ولا يمكن للمستفيد سحب الوجبة بنفسه. يمكن للمدير فقط الصرف الاستثنائي.',
          beneficiary: ben,
          meal
        };
      }

      const today = global.AsasData.getTodayISO();
      const already = state.disbursements.find(
        d => d.date === today && d.mealKey === meal.key && d.beneficiaryId === ben.id && d.status === 'success'
      );
      if (already) {
        return {
          ok: false,
          code: 'already_disbursed',
          title: 'المستفيد سبق له استلام الوجبة',
          message: `تم سحب وجبة ${meal.name} لهذا المستفيد اليوم مسبقاً برقم عملية ${already.id} الساعة ${already.time}.`,
          beneficiary: ben,
          meal,
          existingDisbursement: already
        };
      }

      if (!meal.enabled) {
        return {
          ok: false,
          code: 'meal_ended',
          title: 'الوجبة موقوفة حالياً',
          message: `وجبة ${meal.name} غير مفعّلة حالياً من الإدارة.`,
          beneficiary: ben,
          meal
        };
      }

      const nowSec = nowTotalSeconds();
      const startSec = timeToSeconds(meal.startTime);
      const endSec = timeToSeconds(meal.endTime);

      if (nowSec < startSec || nowSec > endSec) {
        return {
          ok: false,
          code: 'meal_ended',
          title: 'انتهى وقت الوجبة',
          message: `الوقت المحدد لوجبة ${meal.name} هو (${meal.startTime} - ${meal.endTime}). لا يمكن السحب خارج الوقت المحدد إلا بتصريح المدير.`,
          beneficiary: ben,
          meal
        };
      }

      return { ok: true, code: 'eligible', beneficiary: ben, meal };
    },

    // تسجيل حدث في سجل إشعارات الطباخ (القاعدة 16: إشعار الطباخ دون إزعاج المدير)
    pushCookScanEvent(state, evt) {
      if (!state.recentScanEvents) state.recentScanEvents = [];
      state.recentScanEvents.unshift({
        id: `EVT-${Date.now().toString().slice(-5)}`,
        date: global.AsasData.getTodayISO(),
        time: nowHHMM(),
        ...evt
      });
      state.recentScanEvents = state.recentScanEvents.slice(0, 30);
    },

    // 1. السحب الفردي بواسطة الطالب عبر مسح QR المطبخ الثابت (POST /api/withdrawals/individual)
    executeStudentIndividualWithdrawal(kitchenQrToken, mealKey, studentBeneficiary) {
      const state = global.AsasData.loadState();
      const cleanKitchen = (kitchenQrToken || '').trim();

      if (cleanKitchen !== global.AsasData.KITCHEN_QR_CODE) {
        return {
          ok: false,
          code: 'invalid_qr',
          title: 'رمز QR غير صالح',
          message: 'الرمز الممسوح لا يطابق رمز QR الثابت الموجود في المطبخ.'
        };
      }

      // التعرف على الطالب من حسابه المسجل
      const ben = state.beneficiaries.find(b => b.id === studentBeneficiary.id);
      if (!ben) {
        return { ok: false, code: 'invalid_qr', title: 'حساب غير موجود', message: 'تعذر التحقق من حساب المستفيد.' };
      }

      const check = this.checkBeneficiaryEligibility(ben, mealKey, state);
      if (!check.ok) {
        this.pushCookScanEvent(state, {
          mode: 'individual',
          mealName: check.meal ? check.meal.name : '',
          beneficiaryName: ben.name,
          beneficiaryCode: ben.code,
          disbursementId: '-',
          ok: false,
          title: check.title,
          message: check.message
        });
        global.AsasData.saveState(state);
        return check;
      }

      const disp = {
        id: generateNextDisbursementId(state),
        date: global.AsasData.getTodayISO(),
        time: nowHHMM(),
        mealKey: check.meal.key,
        mealName: check.meal.name,
        beneficiaryId: ben.id,
        beneficiaryCode: ben.code,
        beneficiaryName: ben.name,
        method: 'individual',
        executorRole: 'student',
        executorName: `${ben.name} (سحب ذاتي)`,
        overrideAfterEnd: false,
        overrideBlockedCard: false,
        status: 'success'
      };
      state.disbursements.unshift(disp);
      this.pushCookScanEvent(state, {
        mode: 'individual',
        mealName: disp.mealName,
        beneficiaryName: ben.name,
        beneficiaryCode: ben.code,
        disbursementId: disp.id,
        ok: true,
        title: 'تم سحب الوجبة بنجاح',
        message: `قام الطالب ${ben.name} بمسح QR المطبخ وسحب وجبة ${disp.mealName}.`
      });
      global.AsasData.saveState(state);

      return {
        ok: true,
        code: 'success',
        title: 'تم تسجيل سحب الوجبة بنجاح',
        message: `تم التحقق من استحقاقك وتسجيل سحب وجبة ${disp.mealName} برقم عملية ${disp.id}.`,
        disbursement: disp,
        beneficiary: ben,
        meal: check.meal
      };
    },

    // التحقق من رمز QR الشخصي للزميل قبل إضافته لقائمة السحب الجماعي
    inspectPeerQrForGroup(qrToken) {
      const state = global.AsasData.loadState();
      const qrCheck = global.AsasQR.parseAndVerifyBeneficiaryToken(qrToken, state.beneficiaries);
      if (!qrCheck.valid) {
        return { ok: false, code: 'invalid_qr', title: 'رمز QR غير صالح', message: qrCheck.message };
      }
      if (qrCheck.isKitchen) {
        return {
          ok: false,
          code: 'invalid_qr',
          title: 'هذا رمز المطبخ الثابت',
          message: 'يُستخدم رمز المطبخ الثابت في الخطوة النهائية لإتمام السحب الجماعي، يرجى مسح رمز QR الشخصي للزميل هنا.'
        };
      }
      return { ok: true, beneficiary: qrCheck.beneficiary };
    },

    // 2. السحب الجماعي بواسطة الطالب (جمع رموز الزملاء + مسح QR المطبخ الثابت) (POST /api/withdrawals/group)
    executeStudentGroupWithdrawal({ initiatorBeneficiary, includeSelf, peerQrTokens, kitchenQrToken, mealKey }) {
      const state = global.AsasData.loadState();

      if ((kitchenQrToken || '').trim() !== global.AsasData.KITCHEN_QR_CODE) {
        return {
          ok: false,
          code: 'invalid_kitchen_qr',
          title: 'رمز QR المطبخ غير صحيح',
          message: 'لإتمام السحب الجماعي يجب مسح رمز QR الثابت الموجود في المطبخ.'
        };
      }

      const initiator = state.beneficiaries.find(b => b.id === initiatorBeneficiary.id);
      if (!initiator) {
        return { ok: false, code: 'invalid_qr', title: 'خطأ في الحساب', message: 'تعذر التحقق من حساب الطالب المنفذ.' };
      }

      const peerTokens = Array.isArray(peerQrTokens) ? peerQrTokens : [];
      if (!includeSelf && peerTokens.length === 0) {
        return {
          ok: false,
          code: 'empty_group',
          title: 'القائمة فارغة',
          message: 'يرجى تضمين وجبتك أو مسح رمز QR لزميل واحد على الأقل قبل مسح رمز المطبخ.'
        };
      }

      const results = [];
      let successCount = 0;
      let failedCount = 0;

      // دالة تنفيذ فردية داخل الدفعة الجماعية
      const processMember = (ben, labelHint) => {
        const freshState = global.AsasData.loadState();
        const check = this.checkBeneficiaryEligibility(ben, mealKey, freshState);
        if (check.ok) {
          const disp = {
            id: generateNextDisbursementId(freshState),
            date: global.AsasData.getTodayISO(),
            time: nowHHMM(),
            mealKey: check.meal.key,
            mealName: check.meal.name,
            beneficiaryId: ben.id,
            beneficiaryCode: ben.code,
            beneficiaryName: ben.name,
            method: 'group',
            executorRole: 'student',
            executorName: `${initiator.name} (سحب جماعي)`,
            groupInitiatorId: initiator.id,
            groupInitiatorName: initiator.name,
            groupInitiatorCode: initiator.code,
            overrideAfterEnd: false,
            overrideBlockedCard: false,
            status: 'success'
          };
          freshState.disbursements.unshift(disp);
          this.pushCookScanEvent(freshState, {
            mode: 'group',
            mealName: disp.mealName,
            beneficiaryName: ben.name,
            beneficiaryCode: ben.code,
            disbursementId: disp.id,
            ok: true,
            title: 'سحب جماعي ناجح',
            message: `سحب جماعي عبر ${initiator.name}`
          });
          global.AsasData.saveState(freshState);

          successCount++;
          results.push({
            ok: true,
            beneficiaryName: ben.name,
            beneficiaryCode: ben.code,
            roleNote: labelHint,
            disbursementId: disp.id,
            mealName: disp.mealName,
            statusLabel: 'تم السحب بنجاح'
          });
        } else {
          this.pushCookScanEvent(freshState, {
            mode: 'group',
            mealName: check.meal ? check.meal.name : '',
            beneficiaryName: ben.name,
            beneficiaryCode: ben.code,
            disbursementId: '-',
            ok: false,
            title: check.title,
            message: check.message
          });
          global.AsasData.saveState(freshState);

          failedCount++;
          results.push({
            ok: false,
            beneficiaryName: ben.name,
            beneficiaryCode: ben.code,
            roleNote: labelHint,
            disbursementId: '-',
            reasonCode: check.code,
            statusLabel: check.title,
            message: check.message
          });
        }
      };

      // أولاً: وجبة الطالب نفسه إذا اختار تضمينها
      if (includeSelf) {
        processMember(initiator, 'صاحب السحب');
      }

      // ثانياً: وجبات الزملاء عبر رموز QR الخاصة بهم (بلا حد أقصى)
      for (const token of peerTokens) {
        const curState = global.AsasData.loadState();
        const qrCheck = global.AsasQR.parseAndVerifyBeneficiaryToken(token, curState.beneficiaries);
        if (!qrCheck.valid || qrCheck.isKitchen) {
          failedCount++;
          results.push({
            ok: false,
            beneficiaryName: 'زميل (رمز غير صالح)',
            beneficiaryCode: '-',
            roleNote: 'زميل',
            disbursementId: '-',
            reasonCode: 'invalid_qr',
            statusLabel: 'رمز QR غير صالح',
            message: qrCheck.message || 'رمز QR غير صالح أو منتهي الصلاحية'
          });
          continue;
        }
        processMember(qrCheck.beneficiary, 'زميل');
      }

      return {
        ok: true,
        results,
        successCount,
        failedCount,
        total: results.length
      };
    },

    // ملخص وبيانات شاشة «عمليات استلام الوجبات» للطباخ
    getCookMealReceiptsSummary({ date = null, mealKey = 'all', method = 'all' } = {}) {
      const state = global.AsasData.loadState();
      const targetDate = date === 'all' ? null : (date || global.AsasData.getTodayISO());

      const rows = state.disbursements.filter(d => {
        if (d.status !== 'success') return false;
        if (targetDate && d.date !== targetDate) return false;
        if (mealKey !== 'all' && d.mealKey !== mealKey) return false;
        if (method !== 'all' && d.method !== method) return false;
        return true;
      }).map(d => ({
        ...d,
        groupInitiatorDisplay: d.method === 'group'
          ? (d.groupInitiatorName || (d.executorRole === 'student' ? d.executorName.replace(' (سحب جماعي)', '') : d.executorName))
          : '-'
      }));

      const individualCount = rows.filter(r => r.method === 'individual').length;
      const groupCount = rows.filter(r => r.method === 'group').length;
      const uniqueBeneficiariesCount = new Set(rows.map(r => r.beneficiaryId)).size;

      return {
        rows,
        individualCount,
        groupCount,
        uniqueBeneficiariesCount,
        totalDisbursementsCount: rows.length
      };
    },

    // ==================== خدمات المدير ====================

    // إضافة أو تعديل مستفيد
    saveBeneficiary(payload, adminUser) {
      const state = global.AsasData.loadState();
      if (payload.id) {
        const idx = state.beneficiaries.findIndex(b => b.id === payload.id);
        if (idx === -1) return { ok: false, message: 'المستفيد غير موجود.' };
        const existing = state.beneficiaries[idx];
        state.beneficiaries[idx] = {
          ...existing,
          name: payload.name,
          code: payload.code,
          nationalId: payload.nationalId,
          phone: payload.phone,
          room: payload.room,
          university: payload.university
        };
        addAuditLog(state, adminUser.name, 'تعديل بيانات مستفيد', `${payload.name} (${payload.code})`);
        global.AsasData.saveState(state);
        return { ok: true, beneficiary: state.beneficiaries[idx] };
      } else {
        const dup = state.beneficiaries.find(b => b.code === payload.code || b.nationalId === payload.nationalId);
        if (dup) {
          return { ok: false, message: 'يوجد مستفيد آخر مسجل بنفس الرقم التعريفي أو رقم الهوية.' };
        }
        const newBen = {
          id: `BEN-${Date.now().toString().slice(-5)}`,
          code: payload.code,
          nationalId: payload.nationalId,
          name: payload.name,
          phone: payload.phone,
          room: payload.room,
          university: payload.university,
          excelImported: true,
          registered: Boolean(payload.autoRegister),
          password: payload.autoRegister ? (payload.password || '123') : '',
          accountStatus: 'active',
          cardStatus: 'active',
          createdAt: global.AsasData.getTodayISO()
        };
        state.beneficiaries.unshift(newBen);
        addAuditLog(state, adminUser.name, 'إضافة مستفيد جديد', `${newBen.name} (${newBen.code})`);
        global.AsasData.saveState(state);
        return { ok: true, beneficiary: newBen };
      }
    },

    deleteBeneficiary(id, adminUser) {
      const state = global.AsasData.loadState();
      const target = state.beneficiaries.find(b => b.id === id);
      if (!target) return { ok: false, message: 'المستفيد غير موجود.' };
      state.beneficiaries = state.beneficiaries.filter(b => b.id !== id);
      addAuditLog(state, adminUser.name, 'حذف مستفيد', `${target.name} (${target.code})`);
      global.AsasData.saveState(state);
      return { ok: true };
    },

    // استيراد مستفيدين من ملف Excel / CSV
    importBeneficiariesBatch(rows, adminUser) {
      const state = global.AsasData.loadState();
      let added = 0;
      let matchedUpdated = 0;

      rows.forEach(row => {
        if (!row.code || !row.name) return;
        const existing = state.beneficiaries.find(b => b.code === row.code || (row.nationalId && b.nationalId === row.nationalId));
        if (existing) {
          existing.excelImported = true;
          if (row.room) existing.room = row.room;
          if (row.phone) existing.phone = row.phone;
          matchedUpdated++;
        } else {
          state.beneficiaries.unshift({
            id: `BEN-${Math.floor(10000 + Math.random() * 89999)}`,
            code: String(row.code).trim(),
            nationalId: String(row.nationalId || '').trim(),
            name: String(row.name).trim(),
            phone: String(row.phone || '').trim(),
            room: String(row.room || 'جناح جديد').trim(),
            university: String(row.university || 'غير محدد').trim(),
            excelImported: true,
            registered: false,
            password: '',
            accountStatus: 'active',
            cardStatus: 'active',
            createdAt: global.AsasData.getTodayISO()
          });
          added++;
        }
      });

      addAuditLog(state, adminUser.name, 'استيراد بيانات مستفيدين (Excel)', `إضافة ${added} وتحديث مطابقة ${matchedUpdated}`);
      global.AsasData.saveState(state);
      return { ok: true, added, matchedUpdated };
    },

    // إدارة الحساب (تفعيل / إيقاف) منفصلة عن البطاقة
    toggleAccountStatus(beneficiaryId, newStatus, adminUser) {
      const state = global.AsasData.loadState();
      const ben = state.beneficiaries.find(b => b.id === beneficiaryId);
      if (!ben) return { ok: false };
      ben.accountStatus = newStatus;
      const actionLabel = newStatus === 'active' ? 'تفعيل الحساب' : 'إيقاف الحساب';
      addAuditLog(state, adminUser.name, actionLabel, `${ben.name} (${ben.code})`);
      global.AsasData.saveState(state);
      return { ok: true, beneficiary: ben };
    },

    // إدارة البطاقة (حجب / رفع الحجب) منفصلة عن الحساب
    toggleCardStatus(beneficiaryId, newStatus, adminUser) {
      const state = global.AsasData.loadState();
      const ben = state.beneficiaries.find(b => b.id === beneficiaryId);
      if (!ben) return { ok: false };
      ben.cardStatus = newStatus;
      const actionLabel = newStatus === 'blocked' ? 'حجب البطاقة الإلكترونية' : 'رفع الحجب عن البطاقة';
      addAuditLog(state, adminUser.name, actionLabel, `${ben.name} (${ben.code})`);
      global.AsasData.saveState(state);
      return { ok: true, beneficiary: ben };
    },

    // حفظ إعدادات الوجبات
    updateMealsSchedule(mealsPayload, adminUser) {
      const state = global.AsasData.loadState();
      state.meals = mealsPayload;
      addAuditLog(state, adminUser.name, 'تعديل أوقات وحالة الوجبات', 'الوجبات اليومية الثلاث');
      global.AsasData.saveState(state);
      return { ok: true };
    },

    // الصرف اليدوي بواسطة المدير (مع السماح بعد انتهاء الوقت أو البطاقة المحجوبة، ومنع التكرار تماماً)
    adminManualDisburse({ beneficiaryId, mealKey, allowAfterEnd, allowBlockedCard }, adminUser) {
      const state = global.AsasData.loadState();
      const ben = state.beneficiaries.find(b => b.id === beneficiaryId);
      const meal = state.meals.find(m => m.key === mealKey);

      if (!ben || !meal) {
        return { ok: false, message: 'يرجى اختيار مستفيد ووجبة صحيحين.' };
      }

      if (ben.accountStatus === 'suspended') {
        return { ok: false, message: 'حساب المستفيد متوقف. يرجى تفعيل الحساب أولاً قبل الصرف.' };
      }

      // القاعدة 6: منع تكرار صرف الوجبة نفسها للمستفيد في اليوم نفسه حتى عند الصرف اليدوي بواسطة المدير
      const today = global.AsasData.getTodayISO();
      const duplicate = state.disbursements.find(
        d => d.date === today && d.mealKey === meal.key && d.beneficiaryId === ben.id && d.status === 'success'
      );
      if (duplicate) {
        return {
          ok: false,
          message: `مرفوض: سبق صرف وجبة ${meal.name} للمستفيد ${ben.name} اليوم (${duplicate.id}). لا يُسمح بتكرار الصرف في اليوم نفسه حتى يدوياً.`
        };
      }

      if (ben.cardStatus === 'blocked' && !allowBlockedCard) {
        return {
          ok: false,
          message: 'بطاقة المستفيد محجوبة حالياً. فعّل خيار "الصرف رغم حجب البطاقة" للمتابعة.'
        };
      }

      const nowSec = nowTotalSeconds();
      const startSec = timeToSeconds(meal.startTime);
      const endSec = timeToSeconds(meal.endTime);
      const isOutsideTime = !meal.enabled || nowSec < startSec || nowSec > endSec;

      if (isOutsideTime && !allowAfterEnd) {
        return {
          ok: false,
          message: 'الوجبة خارج الوقت المعتمد حالياً. فعّل خيار "السماح بالصرف بعد انتهاء/خارج وقت الوجبة" للمتابعة.'
        };
      }

      const disp = {
        id: generateNextDisbursementId(state),
        date: today,
        time: nowHHMM(),
        mealKey: meal.key,
        mealName: meal.name,
        beneficiaryId: ben.id,
        beneficiaryCode: ben.code,
        beneficiaryName: ben.name,
        method: 'admin_manual',
        executorRole: 'admin',
        executorName: adminUser.name,
        overrideAfterEnd: Boolean(allowAfterEnd && isOutsideTime),
        overrideBlockedCard: Boolean(allowBlockedCard && ben.cardStatus === 'blocked'),
        status: 'success'
      };
      state.disbursements.unshift(disp);
      addAuditLog(
        state,
        adminUser.name,
        `صرف وجبة يدوي نيابة عن المستفيد (${meal.name})`,
        `${ben.name} (${ben.code}) - ${disp.id}`
      );
      global.AsasData.saveState(state);
      return { ok: true, disbursement: disp };
    },

    // ==================== إدارة المستخدمين والصلاحيات (المديرون والطباخون) ====================

    getRolePermissions(role) {
      if (role === 'admin') {
        return {
          title: 'صلاحيات المدير الكاملة',
          allowed: [
            'الوصول إلى لوحة التحكم والإحصائيات',
            'إدارة المستفيدين واستيراد كشوف Excel',
            'إدارة الوجبات وأوقاتها وتفعيلها',
            'إدارة البطاقات والحسابات (حجب/إيقاف)',
            'إدارة عمليات الصرف والصرف اليدوي الاستثنائي',
            'عرض وتصدير التقارير (PDF و Excel)',
            'إضافة وإدارة حسابات المديرين والطباخين'
          ],
          restricted: []
        };
      }
      return {
        title: 'صلاحيات الطباخ (مسؤول الصرف)',
        allowed: [
          'تسجيل الدخول إلى واجهة الطباخ فقط',
          'الاطلاع على الوجبة الحالية وأوقاتها',
          'الاطلاع على عمليات الصرف المسموح بها',
          'متابعة نتائج وإشعارات عمليات الصرف'
        ],
        restricted: [
          'لا يستطيع الدخول إلى لوحة تحكم المدير',
          'لا يستطيع إدارة حسابات المستخدمين أو تعديل إعدادات النظام'
        ]
      };
    },

    getStaffUsers(role) {
      const state = global.AsasData.loadState();
      return state.staffUsers.filter(u => !role || u.role === role);
    },

    getStaffUserById(id) {
      const state = global.AsasData.loadState();
      return state.staffUsers.find(u => u.id === id) || null;
    },

    saveStaffUser(payload, currentAdmin) {
      const state = global.AsasData.loadState();
      const usernameTrim = (payload.username || '').trim();
      const nameTrim = (payload.name || '').trim();
      const phoneTrim = (payload.phone || '').trim();
      const role = payload.role === 'admin' ? 'admin' : 'cook';
      const status = payload.status === 'suspended' ? 'suspended' : 'active';

      if (!nameTrim || !usernameTrim) {
        return { ok: false, message: 'يرجى إدخال الاسم الكامل واسم المستخدم.' };
      }

      const duplicate = state.staffUsers.find(
        u => u.username.toLowerCase() === usernameTrim.toLowerCase() && u.id !== payload.id
      );
      if (duplicate) {
        return { ok: false, message: 'اسم المستخدم مستخدم مسبقاً لحساب آخر، يرجى اختيار اسم مختلف.' };
      }

      if (payload.id) {
        const idx = state.staffUsers.findIndex(u => u.id === payload.id);
        if (idx === -1) return { ok: false, message: 'الحساب المطلوب تعديله غير موجود.' };
        const existing = state.staffUsers[idx];

        if (currentAdmin && existing.id === currentAdmin.id && status === 'suspended') {
          return { ok: false, message: 'لا يمكنك إيقاف حسابك الشخصي أثناء تسجيل الدخول به.' };
        }

        const updatedPassword = payload.password ? payload.password : existing.password;
        state.staffUsers[idx] = {
          ...existing,
          name: nameTrim,
          role,
          username: usernameTrim,
          phone: phoneTrim,
          password: updatedPassword,
          status,
          title: role === 'admin' ? 'مدير سكن أساس' : 'مسؤول صرف الوجبات - المطبخ'
        };
        addAuditLog(
          state,
          currentAdmin.name,
          `تعديل بيانات ${role === 'admin' ? 'مدير' : 'طباخ'}`,
          `${nameTrim} (@${usernameTrim})`
        );
        global.AsasData.saveState(state);
        return { ok: true, user: state.staffUsers[idx] };
      } else {
        if (!payload.password || payload.password.length < 3) {
          return { ok: false, message: 'يرجى إدخال كلمة مرور لا تقل عن 3 أحرف أو أرقام.' };
        }
        const prefix = role === 'admin' ? 'ADM' : 'COOK';
        const newUser = {
          id: `${prefix}-${Date.now().toString().slice(-4)}`,
          name: nameTrim,
          role,
          username: usernameTrim,
          phone: phoneTrim,
          password: payload.password,
          status,
          title: role === 'admin' ? 'مدير سكن أساس' : 'مسؤول صرف الوجبات - المطبخ',
          createdAt: global.AsasData.getTodayISO()
        };
        state.staffUsers.unshift(newUser);
        addAuditLog(
          state,
          currentAdmin.name,
          `إضافة حساب ${role === 'admin' ? 'مدير جديد' : 'طباخ جديد'}`,
          `${nameTrim} (@${usernameTrim})`
        );
        global.AsasData.saveState(state);
        return { ok: true, user: newUser };
      }
    },

    toggleStaffStatus(userId, newStatus, currentAdmin) {
      const state = global.AsasData.loadState();
      const target = state.staffUsers.find(u => u.id === userId);
      if (!target) return { ok: false, message: 'المستخدم غير موجود.' };

      if (currentAdmin && target.id === currentAdmin.id && newStatus === 'suspended') {
        return { ok: false, message: 'لا يمكنك إيقاف حسابك الحالي أثناء استخدامه.' };
      }

      if (target.role === 'admin' && newStatus === 'suspended') {
        const activeAdmins = state.staffUsers.filter(u => u.role === 'admin' && u.status === 'active');
        if (activeAdmins.length <= 1) {
          return { ok: false, message: 'يجب الإبقاء على حساب مدير واحد نشط على الأقل في النظام.' };
        }
      }

      target.status = newStatus;
      const roleLabel = target.role === 'admin' ? 'مدير' : 'طباخ';
      addAuditLog(
        state,
        currentAdmin.name,
        newStatus === 'active' ? `تفعيل حساب ${roleLabel}` : `إيقاف حساب ${roleLabel}`,
        `${target.name} (@${target.username})`
      );
      global.AsasData.saveState(state);
      return { ok: true, user: target };
    },

    deleteStaffUser(userId, currentAdmin) {
      const state = global.AsasData.loadState();
      const target = state.staffUsers.find(u => u.id === userId);
      if (!target) return { ok: false, message: 'المستخدم غير موجود.' };

      if (currentAdmin && target.id === currentAdmin.id) {
        return { ok: false, message: 'لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول به.' };
      }

      if (target.role === 'admin') {
        const admins = state.staffUsers.filter(u => u.role === 'admin');
        if (admins.length <= 1) {
          return { ok: false, message: 'لا يمكن حذف آخر حساب مدير في النظام.' };
        }
      }

      state.staffUsers = state.staffUsers.filter(u => u.id !== userId);
      const roleLabel = target.role === 'admin' ? 'مدير' : 'طباخ';
      addAuditLog(state, currentAdmin.name, `حذف حساب ${roleLabel}`, `${target.name} (@${target.username})`);
      global.AsasData.saveState(state);
      return { ok: true };
    }
  };

  global.AsasService = Service;
})(window);

