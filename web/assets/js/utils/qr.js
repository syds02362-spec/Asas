/* ==========================================================================
   نظام سكن أساس - مولد والتحقق من رموز QR المتجددة كل 30 ثانية
   ========================================================================== */

(function (global) {
  const REFRESH_SECONDS = 30;

  function getCurrentSlot() {
    return Math.floor(Date.now() / 1000 / REFRESH_SECONDS);
  }

  function getSecondsRemaining() {
    const nowSec = Math.floor(Date.now() / 1000);
    return REFRESH_SECONDS - (nowSec % REFRESH_SECONDS);
  }

  function simpleHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0xdeadbeef;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 2654435761);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toUpperCase();
  }

  function generateBeneficiaryQrToken(beneficiary, slotOffset = 0) {
    const slot = getCurrentSlot() + slotOffset;
    const raw = `${beneficiary.code}:${beneficiary.id}:${slot}:ASAS_SECRET_2026`;
    const sig = simpleHash(raw).slice(0, 8);
    return `ASAS-BEN|${beneficiary.code}|${slot}|${sig}`;
  }

  function parseAndVerifyBeneficiaryToken(token, beneficiaries) {
    if (!token || typeof token !== 'string') {
      return { valid: false, reason: 'invalid_qr', message: 'رمز QR غير صالح' };
    }
    const clean = token.trim();
    if (clean === global.AsasData.KITCHEN_QR_CODE) {
      return { valid: true, isKitchen: true };
    }

    const parts = clean.split('|');
    if (parts.length !== 4 || parts[0] !== 'ASAS-BEN') {
      return { valid: false, reason: 'invalid_qr', message: 'رمز QR غير صالح أو لا ينتمي لنظام سكن أساس' };
    }

    const [, code, slotStr, sig] = parts;
    const slot = parseInt(slotStr, 10);
    if (Number.isNaN(slot)) {
      return { valid: false, reason: 'invalid_qr', message: 'رمز QR غير صالح' };
    }

    const beneficiary = beneficiaries.find(b => b.code === code);
    if (!beneficiary) {
      return { valid: false, reason: 'invalid_qr', message: 'رمز QR غير مطابق لأي مستفيد مسجل' };
    }

    const expectedSig = simpleHash(`${beneficiary.code}:${beneficiary.id}:${slot}:ASAS_SECRET_2026`).slice(0, 8);
    if (sig !== expectedSig) {
      return { valid: false, reason: 'invalid_qr', message: 'توقيع رمز QR غير صحيح' };
    }

    const currentSlot = getCurrentSlot();
    // السماح بالنافذة الحالية (30 ثانية) أو النافذة السابقة مباشرة كهامش استجابة أثناء المسح
    if (slot < currentSlot - 1 || slot > currentSlot + 1) {
      return { valid: false, reason: 'invalid_qr', message: 'انتهت صلاحية رمز QR (يتجدد كل 30 ثانية)، يرجى إعادة المسح' };
    }

    return { valid: true, isKitchen: false, beneficiary, slot };
  }

  /**
   * رسم مصفوفة QR واضحة وعالية التباين بصيغة SVG تتغير ديناميكياً بتغير الرمز
   */
  function renderQrSvg(text, size = 190, darkColor = '#10132F') {
    const dim = 25;
    const matrix = Array.from({ length: dim }, () => Array(dim).fill(false));
    const reserved = Array.from({ length: dim }, () => Array(dim).fill(false));

    function placeFinder(r0, c0) {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          if (rr < 0 || rr >= dim || cc < 0 || cc >= dim) continue;
          reserved[rr][cc] = true;
          if (r === -1 || r === 7 || c === -1 || c === 7) {
            matrix[rr][cc] = false;
          } else if (r === 0 || r === 6 || c === 0 || c === 6) {
            matrix[rr][cc] = true;
          } else if (r >= 2 && r <= 4 && c >= 2 && c <= 4) {
            matrix[rr][cc] = true;
          } else {
            matrix[rr][cc] = false;
          }
        }
      }
    }

    function placeAlignment(r0, c0) {
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const rr = r0 + r;
          const cc = c0 + c;
          reserved[rr][cc] = true;
          const dist = Math.max(Math.abs(r), Math.abs(c));
          matrix[rr][cc] = dist === 2 || dist === 0;
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, dim - 7);
    placeFinder(dim - 7, 0);
    placeAlignment(dim - 7, dim - 7);

    // خطوط التوقيت
    for (let i = 8; i < dim - 8; i++) {
      reserved[6][i] = true;
      matrix[6][i] = i % 2 === 0;
      reserved[i][6] = true;
      matrix[i][6] = i % 2 === 0;
    }

    // توليد بتات حتمية من النص
    let seed = 2166136261;
    for (let i = 0; i < text.length; i++) {
      seed ^= text.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    function nextBit() {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) % 2 === 0;
    }

    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        if (!reserved[r][c]) {
          matrix[r][c] = nextBit();
        }
      }
    }

    const cell = size / dim;
    let rects = '';
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        if (matrix[r][c]) {
          rects += `<rect x="${(c * cell).toFixed(2)}" y="${(r * cell).toFixed(2)}" width="${(cell + 0.15).toFixed(2)}" height="${(cell + 0.15).toFixed(2)}" fill="${darkColor}"/>`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">
      <rect width="${size}" height="${size}" fill="#FFFFFF"/>
      ${rects}
    </svg>`;
  }

  global.AsasQR = {
    REFRESH_SECONDS,
    getCurrentSlot,
    getSecondsRemaining,
    generateBeneficiaryQrToken,
    parseAndVerifyBeneficiaryToken,
    renderQrSvg
  };
})(window);

