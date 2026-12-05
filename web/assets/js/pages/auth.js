/* ==========================================================================
   نظام سكن أساس - منطق صفحات المصادقة (تسجيل الدخول وتسجيل المستفيد)
   ========================================================================== */

(function (global) {
  function initLoginPage() {
    const roleTabs = document.querySelectorAll('.role-tab');
    const roleInput = document.getElementById('loginRole');
    const identifierLabel = document.getElementById('identifierLabel');
    const identifierInput = document.getElementById('loginIdentifier');
    const passwordInput = document.getElementById('loginPassword');
    const loginForm = document.getElementById('loginForm');
    const alertBox = document.getElementById('loginAlert');
    const registerHint = document.getElementById('studentRegisterHint');

    function setRole(role) {
      roleInput.value = role;
      roleTabs.forEach(t => t.classList.toggle('active', t.dataset.role === role));
      if (role === 'student') {
        identifierLabel.textContent = 'الرقم التعريفي / رقم الهوية / الجوال';
        identifierInput.placeholder = 'مثال: 20261001';
        if (registerHint) registerHint.style.display = 'block';
      } else if (role === 'admin') {
        identifierLabel.textContent = 'اسم المستخدم (المدير)';
        identifierInput.placeholder = 'admin';
        if (registerHint) registerHint.style.display = 'none';
      } else {
        identifierLabel.textContent = 'اسم المستخدم (مسؤول الصرف)';
        identifierInput.placeholder = 'cook';
        if (registerHint) registerHint.style.display = 'none';
      }
      if (alertBox) alertBox.style.display = 'none';
    }

    roleTabs.forEach(tab => {
      tab.addEventListener('click', () => setRole(tab.dataset.role));
    });

    // أزرار الدخول التجريبي السريع
    document.querySelectorAll('[data-demo-role]').forEach(btn => {
      btn.addEventListener('click', () => {
        const role = btn.dataset.demoRole;
        const id = btn.dataset.demoId;
        const pass = btn.dataset.demoPass;
        setRole(role);
        identifierInput.value = id;
        passwordInput.value = pass;
        loginForm.dispatchEvent(new Event('submit', { cancelable: true }));
      });
    });

    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const role = roleInput.value;
      const res = global.AsasService.login(role, identifierInput.value, passwordInput.value);

      if (!res.ok) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = res.message;
        alertBox.style.display = 'flex';
        return;
      }

      if (role === 'student') {
        window.location.href = 'pages/student/dashboard.html';
      } else if (role === 'admin') {
        window.location.href = 'pages/admin/dashboard.html';
      } else {
        window.location.href = 'pages/cook/dashboard.html';
      }
    });
  }

  function initRegisterPage() {
    const verifyForm = document.getElementById('verifyExcelForm');
    const completeForm = document.getElementById('completeRegisterForm');
    const step1Card = document.getElementById('stepVerify');
    const step2Card = document.getElementById('stepComplete');
    const alertBox = document.getElementById('registerAlert');
    const matchedInfoBox = document.getElementById('matchedBeneficiaryInfo');
    let verifiedBeneficiary = null;

    // أزرار تعبئة تجريبية لغير المسجلين في Excel
    document.querySelectorAll('[data-fill-unreg]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('regIdentifier').value = btn.dataset.code;
        document.getElementById('regPhone').value = btn.dataset.phone;
      });
    });

    verifyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      alertBox.style.display = 'none';
      const idVal = document.getElementById('regIdentifier').value;
      const phoneVal = document.getElementById('regPhone').value;

      const res = global.AsasService.verifyExcelEligibility(idVal, phoneVal);
      if (!res.ok) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = res.message;
        alertBox.style.display = 'flex';
        return;
      }

      verifiedBeneficiary = res.beneficiary;
      matchedInfoBox.innerHTML = `
        <div style="font-weight:800;color:var(--color-navy);margin-bottom:6px;">✓ تمت مطابقة البيانات مع كشف Excel المعتمد</div>
        <div style="font-size:0.88rem;color:var(--color-text-secondary);display:grid;gap:4px;">
          <div><strong>الاسم:</strong> ${global.AsasUI.escapeHtml(verifiedBeneficiary.name)}</div>
          <div><strong>الرقم التعريفي:</strong> <span class="mono">${verifiedBeneficiary.code}</span></div>
          <div><strong>الغرفة / السكن:</strong> ${global.AsasUI.escapeHtml(verifiedBeneficiary.room)}</div>
        </div>
      `;
      step1Card.style.display = 'none';
      step2Card.style.display = 'block';
    });

    document.getElementById('backToVerifyBtn').addEventListener('click', () => {
      step2Card.style.display = 'none';
      step1Card.style.display = 'block';
      alertBox.style.display = 'none';
    });

    completeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const pass = document.getElementById('regPassword').value;
      const passConfirm = document.getElementById('regPasswordConfirm').value;

      if (pass.length < 3) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = 'يرجى إدخال كلمة مرور لا تقل عن 3 أحرف أو أرقام.';
        alertBox.style.display = 'flex';
        return;
      }
      if (pass !== passConfirm) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = 'كلمتا المرور غير متطابقتين.';
        alertBox.style.display = 'flex';
        return;
      }

      const res = global.AsasService.registerBeneficiary(verifiedBeneficiary.id, pass);
      if (!res.ok) {
        alertBox.className = 'alert alert-danger';
        alertBox.textContent = res.message;
        alertBox.style.display = 'flex';
        return;
      }

      global.AsasUI.showToast('تم تفعيل حسابك وبطاقتك الإلكترونية بنجاح!', 'success');
      setTimeout(() => {
        window.location.href = '../student/dashboard.html';
      }, 650);
    });
  }

  global.AsasAuthPages = { initLoginPage, initRegisterPage };
})(window);

