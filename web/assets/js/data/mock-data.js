/* ==========================================================================
   نظام سكن أساس - البيانات التجريبية الواقعية وإدارة التخزين المحلي
   ========================================================================== */

(function (global) {
  const STORAGE_KEY = 'asas_sakan_nutrition_v1';
  const SESSION_KEY = 'asas_sakan_session_v1';
  const KITCHEN_QR_CODE = 'ASAS-KITCHEN-FIXED-01';

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getPastISO(daysAgo) {
    const dt = new Date();
    dt.setDate(dt.getDate() - daysAgo);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function buildInitialState() {
    const today = getTodayISO();

    return {
      schemaVersion: 1,
      kitchenQrCode: KITCHEN_QR_CODE,
      lastDisbursementSeq: 48,

      // بيانات المستخدمين الإداريين والطباخين
      staffUsers: [
        {
          id: 'ADM-01',
          name: 'أ. عبدالله بن محمد السبيعي',
          role: 'admin',
          username: 'admin',
          phone: '0550001001',
          password: '123',
          status: 'active',
          title: 'مدير سكن أساس',
          createdAt: getPastISO(60)
        },
        {
          id: 'ADM-02',
          name: 'أ. فهد بن عبدالعزيز العجمي',
          role: 'admin',
          username: 'fahad_admin',
          phone: '0550001002',
          password: '123',
          status: 'active',
          title: 'نائب مدير السكن',
          createdAt: getPastISO(25)
        },
        {
          id: 'COOK-01',
          name: 'سالم بن علي الحربي',
          role: 'cook',
          username: 'cook',
          phone: '0550002001',
          password: '123',
          status: 'active',
          title: 'مسؤول صرف الوجبات - المطبخ الرئيسي',
          createdAt: getPastISO(50)
        },
        {
          id: 'COOK-02',
          name: 'ماجد بن سعد الشمري',
          role: 'cook',
          username: 'majed_cook',
          phone: '0550002002',
          password: '123',
          status: 'suspended',
          title: 'مسؤول الفترة المسائية',
          createdAt: getPastISO(15)
        }
      ],

      // بيانات المستفيدين (شاملة الكشف المعتمد من Excel + حالات متنوعة لاختبار كافة القواعد)
      beneficiaries: [
        {
          id: 'BEN-1001',
          code: '20261001',
          nationalId: '1098234511',
          name: 'عبدالرحمن بن خالد القحطاني',
          phone: '0551234501',
          room: 'جناح أ - غرفة 104',
          university: 'جامعة الملك سعود - الهندسة',
          excelImported: true,
          registered: true,
          password: '123',
          accountStatus: 'active', // active | suspended
          cardStatus: 'active',    // active | blocked
          createdAt: getPastISO(45)
        },
        {
          id: 'BEN-1002',
          code: '20261002',
          nationalId: '1098234522',
          name: 'فيصل بن سعد العتيبي',
          phone: '0551234502',
          room: 'جناح أ - غرفة 108',
          university: 'جامعة الإمام - علوم الحاسب',
          excelImported: true,
          registered: true,
          password: '123',
          accountStatus: 'active',
          cardStatus: 'active',
          createdAt: getPastISO(40)
        },
        {
          id: 'BEN-1003',
          code: '20261003',
          nationalId: '1098234533',
          name: 'سلطان بن فهد الدوسري',
          phone: '0551234503',
          room: 'جناح ب - غرفة 201',
          university: 'جامعة الملك سعود - الطب',
          excelImported: true,
          registered: true,
          password: '123',
          accountStatus: 'active',
          cardStatus: 'blocked', // بطاقة محجوبة لاختبار القاعدة
          createdAt: getPastISO(35)
        },
        {
          id: 'BEN-1004',
          code: '20261004',
          nationalId: '1098234544',
          name: 'ياسر بن ناصر الغامدي',
          phone: '0551234504',
          room: 'جناح ب - غرفة 205',
          university: 'جامعة الملك سعود - الإدارة',
          excelImported: true,
          registered: true,
          password: '123',
          accountStatus: 'suspended', // حساب متوقف لاختبار منع الدخول والصرف
          cardStatus: 'active',
          createdAt: getPastISO(30)
        },
        {
          id: 'BEN-1005',
          code: '20261005',
          nationalId: '1098234555',
          name: 'طارق بن إبراهيم الزهراني',
          phone: '0551234505',
          room: 'جناح ج - غرفة 302',
          university: 'الكلية التقنية - شبكات',
          excelImported: true,
          registered: true,
          password: '123',
          accountStatus: 'active',
          cardStatus: 'active',
          createdAt: getPastISO(22)
        },
        {
          id: 'BEN-1006',
          code: '20261006',
          nationalId: '1098234566',
          name: 'محمد بن راشد الشهري',
          phone: '0551234506',
          room: 'جناح ج - غرفة 309',
          university: 'جامعة الإمام - الشريعة',
          excelImported: true,
          registered: false, // موجود في كشف Excel ولم يسجل بعد (لتجربة صفحة تسجيل المستفيد)
          password: '',
          accountStatus: 'active',
          cardStatus: 'active',
          createdAt: getPastISO(3)
        },
        {
          id: 'BEN-1007',
          code: '20261007',
          nationalId: '1098234577',
          name: 'أحمد بن صالح المطيري',
          phone: '0551234507',
          room: 'جناح أ - غرفة 112',
          university: 'جامعة الملك سعود - الصيدلة',
          excelImported: true,
          registered: false, // موجود في Excel ولم يسجل بعد
          password: '',
          accountStatus: 'active',
          cardStatus: 'active',
          createdAt: getPastISO(2)
        }
      ],

      // جدول الوجبات اليومية الثلاث
      meals: [
        {
          key: 'breakfast',
          name: 'الإفطار',
          startTime: '06:30',
          endTime: '09:30',
          enabled: true,
          description: 'وجبة الإفطار الصباحية للمقيمين'
        },
        {
          key: 'lunch',
          name: 'الغداء',
          startTime: '11:30',
          endTime: '15:30',
          enabled: true,
          description: 'وجبة الغداء الرئيسية'
        },
        {
          key: 'dinner',
          name: 'العشاء',
          startTime: '18:30',
          endTime: '22:30',
          enabled: true,
          description: 'وجبة العشاء المسائية'
        }
      ],

      // عمليات الصرف (كل عملية برقم فريد مرتبطة بتاريخ اليوم)
      disbursements: [
        {
          id: 'DSP-2026-0041',
          date: today,
          time: '07:42',
          mealKey: 'breakfast',
          mealName: 'الإفطار',
          beneficiaryId: 'BEN-1001',
          beneficiaryCode: '20261001',
          beneficiaryName: 'عبدالرحمن بن خالد القحطاني',
          method: 'individual', // individual | group | admin_manual
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0042',
          date: today,
          time: '08:05',
          mealKey: 'breakfast',
          mealName: 'الإفطار',
          beneficiaryId: 'BEN-1002',
          beneficiaryCode: '20261002',
          beneficiaryName: 'فيصل بن سعد العتيبي',
          method: 'group',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0043',
          date: today,
          time: '08:05',
          mealKey: 'breakfast',
          mealName: 'الإفطار',
          beneficiaryId: 'BEN-1005',
          beneficiaryCode: '20261005',
          beneficiaryName: 'طارق بن إبراهيم الزهراني',
          method: 'group',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0044',
          date: today,
          time: '10:02',
          mealKey: 'breakfast',
          mealName: 'الإفطار',
          beneficiaryId: 'BEN-1003',
          beneficiaryCode: '20261003',
          beneficiaryName: 'سلطان بن فهد الدوسري',
          method: 'admin_manual',
          executorRole: 'admin',
          executorName: 'أ. عبدالله بن محمد السبيعي',
          overrideAfterEnd: true,
          overrideBlockedCard: true,
          status: 'success'
        },
        // عمليات أيام سابقة للرسوم البيانية والتقارير
        {
          id: 'DSP-2026-0035',
          date: getPastISO(1),
          time: '08:15',
          mealKey: 'breakfast',
          mealName: 'الإفطار',
          beneficiaryId: 'BEN-1001',
          beneficiaryCode: '20261001',
          beneficiaryName: 'عبدالرحمن بن خالد القحطاني',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0036',
          date: getPastISO(1),
          time: '13:20',
          mealKey: 'lunch',
          mealName: 'الغداء',
          beneficiaryId: 'BEN-1001',
          beneficiaryCode: '20261001',
          beneficiaryName: 'عبدالرحمن بن خالد القحطاني',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0037',
          date: getPastISO(1),
          time: '13:25',
          mealKey: 'lunch',
          mealName: 'الغداء',
          beneficiaryId: 'BEN-1002',
          beneficiaryCode: '20261002',
          beneficiaryName: 'فيصل بن سعد العتيبي',
          method: 'group',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0038',
          date: getPastISO(1),
          time: '20:10',
          mealKey: 'dinner',
          mealName: 'العشاء',
          beneficiaryId: 'BEN-1005',
          beneficiaryCode: '20261005',
          beneficiaryName: 'طارق بن إبراهيم الزهراني',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0031',
          date: getPastISO(2),
          time: '13:10',
          mealKey: 'lunch',
          mealName: 'الغداء',
          beneficiaryId: 'BEN-1001',
          beneficiaryCode: '20261001',
          beneficiaryName: 'عبدالرحمن بن خالد القحطاني',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0032',
          date: getPastISO(2),
          time: '20:05',
          mealKey: 'dinner',
          mealName: 'العشاء',
          beneficiaryId: 'BEN-1002',
          beneficiaryCode: '20261002',
          beneficiaryName: 'فيصل بن سعد العتيبي',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        },
        {
          id: 'DSP-2026-0028',
          date: getPastISO(3),
          time: '13:45',
          mealKey: 'lunch',
          mealName: 'الغداء',
          beneficiaryId: 'BEN-1005',
          beneficiaryCode: '20261005',
          beneficiaryName: 'طارق بن إبراهيم الزهراني',
          method: 'individual',
          executorRole: 'cook',
          executorName: 'سالم بن علي الحربي',
          overrideAfterEnd: false,
          overrideBlockedCard: false,
          status: 'success'
        }
      ],

      // آخر نتائج السحب لإشعار الطباخ وعرض النتائج
      recentScanEvents: [
        {
          id: 'EVT-001',
          mode: 'individual',
          mealName: 'الإفطار',
          beneficiaryName: 'عبدالرحمن بن خالد القحطاني',
          beneficiaryCode: '20261001',
          disbursementId: 'DSP-2026-0041',
          ok: true,
          title: 'تم سحب الوجبة بنجاح',
          message: 'تم السحب عبر مسح QR المطبخ الثابت من حساب المستفيد',
          date: today,
          time: '07:42'
        }
      ],

      // سجل العمليات المهمة داخل النظام (بدون إزعاج المدير بإشعارات الصرف العادي)
      auditLogs: [
        {
          id: 'LOG-001',
          actorName: 'أ. عبدالله بن محمد السبيعي',
          actionType: 'استيراد كشف Excel',
          targetBeneficiary: 'كشف مستفيدي سكن أساس (7 مستفيدين)',
          date: getPastISO(3),
          time: '09:15'
        },
        {
          id: 'LOG-002',
          actorName: 'أ. عبدالله بن محمد السبيعي',
          actionType: 'حجب البطاقة الإلكترونية',
          targetBeneficiary: 'سلطان بن فهد الدوسري (20261003)',
          date: getPastISO(2),
          time: '11:40'
        },
        {
          id: 'LOG-003',
          actorName: 'أ. عبدالله بن محمد السبيعي',
          actionType: 'إيقاف حساب مستفيد',
          targetBeneficiary: 'ياسر بن ناصر الغامدي (20261004)',
          date: getPastISO(1),
          time: '14:20'
        },
        {
          id: 'LOG-004',
          actorName: 'أ. عبدالله بن محمد السبيعي',
          actionType: 'صرف وجبة استثنائي (بعد الوقت / بطاقة محجوبة)',
          targetBeneficiary: 'سلطان بن فهد الدوسري (20261003)',
          date: today,
          time: '10:02'
        }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = buildInitialState();
        saveState(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.staffUsers)) {
        parsed.staffUsers = parsed.staffUsers.map(u => ({
          status: 'active',
          phone: '',
          createdAt: getTodayISO(),
          ...u
        }));
      }
      return parsed;
    } catch (e) {
      const init = buildInitialState();
      saveState(init);
      return init;
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function resetState() {
    const init = buildInitialState();
    saveState(init);
    return init;
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  global.AsasData = {
    KITCHEN_QR_CODE,
    getTodayISO,
    getPastISO,
    loadState,
    saveState,
    resetState,
    getSession,
    setSession,
    clearSession
  };
})(window);

