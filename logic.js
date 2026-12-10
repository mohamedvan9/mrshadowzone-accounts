/* حساب المشاريع — منطق البيانات.
   نفس قواعد نسخة الكمبيوتر (logic.py + server.py) بالحرف، لكن شغّالة على الموبايل نفسه:
   البيانات متخزنة جوه المتصفح، ومفيش سيرفر ولا واي فاي مطلوب. */
(function (root) {
  'use strict';

  var STAGES = [['s2d', '2D'], ['s3d', '3D'], ['sclose', 'تقفيل / حصر وحروف'], ['sfacade', 'واجهة']];
  var STAGE_KEYS = STAGES.map(function (s) { return s[0]; });
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
                'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DATA_KEY = 'mrs_acc_v1';

  function defaultSettings() {
    return {
      client_name: 'د. محمود بدر',
      owner_name: 'م. محمد أحمد',
      brand: 'تصميم جرافيك في الصميم',
      phones: ['01111849297', '01557770099'],
      capacity: 12,
      presets: { s2d: [250], s3d: [1000, 1500], sclose: [250, 500], sfacade: [500, 750, 1000] },
      payment_types: ['إنستا باي', 'تحويل بنكي', 'كاش'],
    };
  }

  var PRINT_CSS = "body{font-family:'Segoe UI',Tahoma,system-ui,sans-serif;color:#24285B;margin:0;padding:18px;background:#fff}" +
    ".hd{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #F5BF5E;padding-bottom:10px;margin-bottom:14px}" +
    ".hd h1{margin:0;font-size:26px}.hd p{margin:2px 0;color:#4C6674}.hd img{height:90px}" +
    "h2{font-size:18px;margin:18px 0 8px}" +
    "table{width:100%;border-collapse:collapse;font-size:14px;margin-bottom:8px}" +
    "th{background:#24285B;color:#fff;padding:7px;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
    "td{border:1px solid #C9D1D8;padding:6px;text-align:center}" +
    "tr:nth-child(even) td{background:#F2F4F6;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
    "tr.t td{background:#F5BF5E!important;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
    ".sum{max-width:360px}.ft{text-align:center;color:#4C6674;font-size:12px;margin-top:16px}" +
    ".bar{position:sticky;top:0;background:#fff;padding:8px 0;display:flex;gap:8px}" +
    "button{background:#24285B;color:#fff;border:0;border-radius:9px;padding:10px 18px;font:inherit;cursor:pointer}" +
    "@media print{.bar{display:none}body{padding:0}}";

  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var r2 = function (x) { return Math.round(x * 100) / 100; };

  function uid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    var s = '';
    while (s.length < 8) s += Math.random().toString(16).slice(2);
    return s.slice(0, 8);
  }

  function todayIso(d) {
    d = d || new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function monthName(d) {
    d = d || new Date();
    return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var p = String(iso).split('-');
    if (p.length !== 3) return String(iso);
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------------------------------------------------- الحسابات */
  function projectTotal(p) {
    return STAGE_KEYS.reduce(function (a, k) { return a + (isNum(p.stages[k]) ? p.stages[k] : 0); }, 0);
  }

  function sheetTotal(sh) {
    return sh.projects.reduce(function (a, p) { return a + projectTotal(p); }, 0);
  }

  function sheetPaid(sh) {
    return sh.payments.reduce(function (a, x) { return a + Number(x.amount || 0); }, 0);
  }

  function sheetRemaining(sh) {
    return (sh.carry_in || 0) + sheetTotal(sh) - sheetPaid(sh);
  }

  function balanceLabel(rem) {
    if (rem > 0) return 'المتبقي على الدكتور';
    if (rem < 0) return 'رصيد زائد للدكتور';
    return 'الحساب صافي ✔';
  }

  /* توزيع دفعات الدكتور على مراحل الشيت بالترتيب (الأقدم أولاً).
     بيرجّع الباقي لكل مشروع {stage: المبلغ الباقي} + أي زيادة في الدفعات (بتتصفّر). */
  function outstanding(sh) {
    var pool = sheetPaid(sh);
    var res = {};
    sh.projects.forEach(function (p) {
      var rem = {};
      STAGE_KEYS.forEach(function (k) {
        var v = p.stages[k];
        if (isNum(v) && v > 0) {
          var pay = Math.min(pool, v);
          pool -= pay;
          if (v - pay > 0.0001) rem[k] = r2(v - pay);
        }
      });
      res[p.id] = rem;
    });
    return { res: res, pool: pool };
  }

  /* ---------------------------------------------------------- التخزين */
  function Store(storage, key) {
    this.storage = storage;
    this.key = key || DATA_KEY;
    this.broken = false;
    this.data = null;
    this.load();
  }

  Store.prototype.makeSheet = function (name, carryIn) {
    return { id: uid(), name: name, status: 'open', created: todayIso(), closed_at: null,
             carry_in: carryIn || 0, projects: [], payments: [] };
  };

  Store.prototype.load = function () {
    var raw = null;
    try { raw = this.storage.getItem(this.key); } catch (e) { raw = null; }
    var d = null;
    if (raw) {
      try { d = JSON.parse(raw); } catch (e) {
        // ما بنمسحش أي حاجة: الخربان بيتحفظ جنب الأصلي
        try { this.storage.setItem(this.key + '_broken', raw); } catch (e2) { /* ignore */ }
        this.broken = true;
        d = null;
      }
    }
    if (!d || typeof d !== 'object') d = { settings: {}, sheets: [] };
    if (!Array.isArray(d.sheets)) d.sheets = [];
    var defs = defaultSettings();
    var s = Object.assign({}, defs, d.settings || {});
    s.presets = Object.assign({}, defs.presets, s.presets || {});
    delete s.pin;
    d.settings = s;
    this.data = d;
    if (!d.sheets.length) {
      d.sheets.push(this.makeSheet(monthName()));
      try { this.save(); } catch (e) { /* التخزين مش متاح: البيانات في الذاكرة لحد ما الصفحة تتقفل */ }
    }
  };

  Store.prototype.save = function () {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.data));
    } catch (e) {
      throw new Error('مساحة التخزين في المتصفح مليانة أو مقفولة');
    }
  };

  /* قفل الشيت وفتح شيت جديد. المراحل المكتوب عليها «مدفوع» أو اللي اتغطت بالدفعات بتتشال،
     والمبالغ اللي لسه باقية بتترحّل مع صيدلياتها، ورصيد الدكتور بيبدأ من صفر. */
  Store.prototype.closeAndNew = function (cur, newName, carryIds) {
    var out = outstanding(cur).res;
    cur.status = 'closed';
    cur.closed_at = todayIso();
    var nw = this.makeSheet(newName, 0);
    var self = this;
    cur.projects.forEach(function (p) {
      var rem = out[p.id] || {};
      if (Object.keys(rem).length && (carryIds == null || carryIds.indexOf(p.id) !== -1)) {
        var stages = {};
        STAGE_KEYS.forEach(function (k) { stages[k] = rem[k] == null ? null : rem[k]; });
        nw.projects.push({ id: uid(), name: p.name, date: p.date, stages: stages });
      }
    });
    this.data.sheets.push(nw);
    return nw;
  };

  /* ---------------------------------------------------------- العمليات */
  function sheetById(store, sid) {
    var s = store.data.sheets.find(function (x) { return x.id === sid; });
    if (!s) throw new Error('الشيت مش موجود');
    return s;
  }

  function projectIn(sh, pid) {
    var p = sh.projects.find(function (x) { return x.id === pid; });
    if (!p) throw new Error('المشروع مش موجود');
    return p;
  }

  function toNum(v) {
    if (v === '' || v == null) throw new Error('رقم غلط');
    var n = typeof v === 'number' ? v : Number(String(v).trim());
    if (!isFinite(n)) throw new Error('رقم غلط');
    if (n < 0) throw new Error('المبلغ لازم يبقى موجب');
    return n;
  }

  function listOf(v) {
    return (v || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
  }

  function applyOp(store, op, a) {
    a = a || {};
    var S = store;
    var extra = {};
    switch (op) {
      case 'add_project': {
        var sh = sheetById(S, a.sheet);
        if (sh.status !== 'open') throw new Error('الشيت مغلق');
        var st = {};
        STAGE_KEYS.forEach(function (k) { st[k] = null; });
        sh.projects.push({ id: uid(), name: String(a.name == null ? '' : a.name).trim(), date: todayIso(), stages: st });
        break;
      }
      case 'update_project': {
        var p = projectIn(sheetById(S, a.sheet), a.id);
        if ('name' in a) p.name = String(a.name).trim();
        if ('date' in a) p.date = a.date || null;
        break;
      }
      case 'set_stage': {
        var shs = sheetById(S, a.sheet);
        var ps = projectIn(shs, a.id);
        if (shs.status !== 'open' || STAGE_KEYS.indexOf(a.stage) === -1) throw new Error('مينفعش');
        var v = a.value;
        if (v === null || v === undefined || v === '' || v === 0) ps.stages[a.stage] = null;
        else if (v === 'paid') ps.stages[a.stage] = 'paid';
        else ps.stages[a.stage] = toNum(v);
        break;
      }
      case 'del_project': {
        var shd = sheetById(S, a.sheet);
        shd.projects = shd.projects.filter(function (p2) { return p2.id !== a.id; });
        break;
      }
      case 'add_payment':
      case 'update_payment': {
        var shp = sheetById(S, a.sheet);
        var x = { amount: toNum(a.amount), date: a.date || null,
                  type: String(a.type == null ? '' : a.type).trim(), note: String(a.note == null ? '' : a.note).trim() };
        if (op === 'add_payment') {
          if (x.amount <= 0) throw new Error('اكتب مبلغ');
          x.id = uid();
          shp.payments.push(x);
        } else {
          var y = shp.payments.find(function (q) { return q.id === a.id; });
          if (y) { y.amount = x.amount; y.date = x.date; y.type = x.type; y.note = x.note; }
        }
        break;
      }
      case 'del_payment': {
        var shy = sheetById(S, a.sheet);
        shy.payments = shy.payments.filter(function (y2) { return y2.id !== a.id; });
        break;
      }
      case 'rename_sheet': {
        sheetById(S, a.sheet).name = String(a.name == null ? '' : a.name).trim() || 'شيت';
        break;
      }
      case 'reopen': {
        var sho = sheetById(S, a.sheet);
        sho.status = 'open';
        sho.closed_at = null;
        break;
      }
      case 'close_and_new': {
        var cur = sheetById(S, a.sheet);
        var nm = String(a.name == null ? '' : a.name).trim() || monthName();
        var nw = S.closeAndNew(cur, nm, Array.isArray(a.carry) ? a.carry : []);
        extra.new_sheet = nw.id;
        break;
      }
      case 'settings': {
        var c = S.data.settings;
        ['client_name', 'owner_name', 'brand'].forEach(function (k) {
          if (k in a) c[k] = String(a[k]).trim() || c[k];
        });
        if ('phones' in a) c.phones = listOf(a.phones);
        if ('capacity' in a) {
          var cap = parseInt(a.capacity, 10);
          if (!isFinite(cap)) throw new Error('عدد غلط');
          c.capacity = Math.max(1, cap);
        }
        if ('payment_types' in a) c.payment_types = listOf(a.payment_types);
        if ('presets' in a) {
          STAGE_KEYS.forEach(function (k) {
            if (a.presets && k in a.presets) c.presets[k] = a.presets[k].map(toNum);
          });
        }
        break;
      }
      default:
        throw new Error('عملية مش معروفة');
    }
    S.save();
    return extra;
  }

  function preview(store, sid) {
    var sh = sheetById(store, sid);
    var o = outstanding(sh);
    var items = [];
    sh.projects.forEach(function (p) {
      var rem = o.res[p.id] || {};
      var keys = Object.keys(rem);
      if (keys.length) {
        items.push({ id: p.id, name: p.name, rem: rem,
                     sum: keys.reduce(function (a, k) { return a + rem[k]; }, 0) });
      }
    });
    return { items: items, settled: sh.projects.length - items.length, overpay: o.pool,
             total: sheetTotal(sh), paid: sheetPaid(sh) };
  }

  /* ---------------------------------------------------------- نسخ احتياطي / تصدير */
  function validateBackup(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.sheets) || !d.sheets.length || !d.settings || typeof d.settings !== 'object') {
      throw new Error('الملف ده مش نسخة صحيحة من البرنامج');
    }
    d.sheets.forEach(function (sh) {
      if (!sh || !Array.isArray(sh.projects) || !Array.isArray(sh.payments)) {
        throw new Error('الملف ناقص بيانات');
      }
    });
    return d;
  }

  function sheetsToXls(sheets) {
    var h = ['<html dir="rtl"><head><meta charset="utf-8"></head><body>'];
    sheets.forEach(function (sh) {
      h.push('<h2 style="color:#24285B">' + esc(sh.name) + '</h2><table border="1" cellspacing="0" cellpadding="4">');
      h.push('<tr style="background:#24285B;color:#fff"><th>م</th><th>الصيدلية</th><th>التاريخ</th>' +
             STAGES.map(function (s) { return '<th>' + s[1] + '</th>'; }).join('') + '<th>المجموع</th></tr>');
      sh.projects.forEach(function (p, i) {
        var cells = STAGE_KEYS.map(function (k) {
          var v = p.stages[k];
          return '<td>' + (v === 'paid' ? 'مدفوع' : (v || '')) + '</td>';
        }).join('');
        h.push('<tr><td>' + (i + 1) + '</td><td>' + esc(p.name) + '</td><td>' + fmtDate(p.date) + '</td>' +
               cells + '<td><b>' + projectTotal(p) + '</b></td></tr>');
      });
      h.push('<tr style="background:#F5BF5E"><td colspan="7"><b>إجمالي الأعمال</b></td><td><b>' + sheetTotal(sh) + '</b></td></tr></table>');
      h.push('<br><table border="1" cellspacing="0" cellpadding="4"><tr style="background:#4C6674;color:#fff"><th>المبلغ</th><th>التاريخ</th><th>النوع</th><th>ملاحظة</th></tr>');
      sh.payments.forEach(function (x) {
        h.push('<tr><td>' + x.amount + '</td><td>' + fmtDate(x.date) + '</td><td>' + esc(x.type) + '</td><td>' + esc(x.note) + '</td></tr>');
      });
      h.push('</table><p><b>المدفوع: ' + sheetPaid(sh) + ' — المتبقي: ' + sheetRemaining(sh) + '</b></p><br>');
    });
    h.push('</body></html>');
    return h.join('');
  }

  function statementHtml(data, sid, all, base) {
    var c = data.settings;
    var sheets = data.sheets;
    var m = function (v) { return Math.round(v || 0).toLocaleString('en-US'); };
    var fd = fmtDate;
    var h = '<div class="hd"><div><h1>' + esc(c.brand) + '</h1><p>' + esc(c.owner_name) +
            ' — <span dir="ltr">' + c.phones.map(function (x) { return esc(x); }).join(' | ') +
            '</span></p></div><img src="assets/logo_user.png" alt=""></div>';
    if (all) {
      var tt = sheets.reduce(function (a, s) { return a + sheetTotal(s); }, 0);
      var tp = sheets.reduce(function (a, s) { return a + sheetPaid(s); }, 0);
      h += '<h2>الإجمالي العام — حساب ' + esc(c.client_name) + '</h2><table><tr><th>م</th><th>الشيت</th><th>المشاريع</th><th>إجمالي الأعمال</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th></tr>' +
           sheets.map(function (s, i) {
             return '<tr><td>' + (i + 1) + '</td><td>' + esc(s.name) + '</td><td>' + s.projects.length + '</td><td>' +
                    m(sheetTotal(s)) + '</td><td>' + m(sheetPaid(s)) + '</td><td>' + m(sheetTotal(s) - sheetPaid(s)) +
                    '</td><td>' + (s.status === 'open' ? 'مفتوح' : 'مغلق') + '</td></tr>';
           }).join('') +
           '<tr class="t"><td colspan="2">الإجمالي العام</td><td>' + sheets.reduce(function (a, s) { return a + s.projects.length; }, 0) +
           '</td><td>' + m(tt) + '</td><td>' + m(tp) + '</td><td>' + m(tt - tp) + '</td><td></td></tr></table>';
    } else {
      var s = sheets.find(function (x) { return x.id === sid; }) || sheets[sheets.length - 1];
      var t = sheetTotal(s), p = sheetPaid(s), r = (s.carry_in || 0) + t - p;
      h += '<h2>كشف حساب ' + esc(c.client_name) + ' — ' + esc(s.name) + '</h2><table><tr><th>م</th><th>اسم الصيدلية</th><th>التاريخ</th>' +
           STAGES.map(function (a) { return '<th>' + a[1] + '</th>'; }).join('') + '<th>المجموع</th></tr>' +
           s.projects.map(function (x, i) {
             return '<tr><td>' + (i + 1) + '</td><td>' + esc(x.name) + '</td><td>' + fd(x.date) + '</td>' +
                    STAGE_KEYS.map(function (k) {
                      var v = x.stages[k];
                      return '<td>' + (v === 'paid' ? 'مدفوع ✔' : isNum(v) ? m(v) : '—') + '</td>';
                    }).join('') + '<td><b>' + m(projectTotal(x)) + '</b></td></tr>';
           }).join('') +
           '<tr class="t"><td colspan="3">الإجمالي</td>' + STAGE_KEYS.map(function (k) {
             return '<td>' + m(s.projects.reduce(function (a, x) { return a + (isNum(x.stages[k]) ? x.stages[k] : 0); }, 0)) + '</td>';
           }).join('') + '<td>' + m(t) + '</td></tr></table>' +
           '<h2>الدفعات المستلمة</h2><table><tr><th>م</th><th>المبلغ</th><th>التاريخ</th><th>النوع</th><th>ملاحظة</th></tr>' +
           (s.payments.map(function (x, i) {
             return '<tr><td>' + (i + 1) + '</td><td>' + m(x.amount) + '</td><td>' + fd(x.date) + '</td><td>' +
                    esc(x.type) + '</td><td>' + esc(x.note) + '</td></tr>';
           }).join('') || '<tr><td colspan="5">—</td></tr>') +
           '<tr class="t"><td></td><td>' + m(p) + '</td><td colspan="3">إجمالي المدفوع</td></tr></table>' +
           '<table class="sum">' + (s.carry_in ? '<tr><td>رصيد مرحّل</td><td>' + m(s.carry_in) + '</td></tr>' : '') +
           '<tr><td>إجمالي أعمال الشيت</td><td>' + m(t) + '</td></tr><tr><td>إجمالي المدفوع</td><td>' + m(p) +
           '</td></tr><tr class="t"><td>' + balanceLabel(r) + '</td><td>' + m(Math.abs(r)) + '</td></tr></table>';
    }
    h += '<div class="ft">تاريخ الإصدار: ' + fd(todayIso()) + ' — ' + esc(c.brand) + '</div>';
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
           '<meta name="viewport" content="width=device-width,initial-scale=1">' +
           (base ? '<base href="' + esc(base) + '">' : '') +
           '<title>كشف حساب</title><style>' + PRINT_CSS + '</style></head><body>' +
           '<div class="bar"><button onclick="print()">🖨 طباعة / حفظ PDF</button></div>' + h + '</body></html>';
  }

  var Logic = {
    STAGES: STAGES, STAGE_KEYS: STAGE_KEYS, MONTHS: MONTHS, DATA_KEY: DATA_KEY,
    defaultSettings: defaultSettings, uid: uid, todayIso: todayIso, monthName: monthName, fmtDate: fmtDate,
    esc: esc, projectTotal: projectTotal, sheetTotal: sheetTotal, sheetPaid: sheetPaid,
    sheetRemaining: sheetRemaining, balanceLabel: balanceLabel, outstanding: outstanding,
    Store: Store, applyOp: applyOp, preview: preview, validateBackup: validateBackup,
    sheetsToXls: sheetsToXls, statementHtml: statementHtml
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  root.Logic = Logic;
})(typeof window !== 'undefined' ? window : globalThis);
