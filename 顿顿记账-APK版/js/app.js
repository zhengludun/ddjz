(function () {
  'use strict';

  if (!Element.prototype.closest) {
    Element.prototype.closest = function (sel) {
      let el = this;
      while (el && el.nodeType === 1) {
        if (el.matches ? el.matches(sel) : false) return el;
        el = el.parentElement;
      }
      return null;
    };
  }

  /* ---------------- 基础工具 ---------------- */
  const $ = function (id) { return document.getElementById(id); };
  const pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  const num = function (v) { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const money = function (n) { const v = Math.round(num(n) * 10) / 10; return v % 1 === 0 ? String(v) : v.toFixed(1); };
  const esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayStr() { return fmt(new Date()); }
  function pd(s) { const a = String(s).split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); }
  function shift(s, n) { const d = pd(s); d.setDate(d.getDate() + n); return fmt(d); }
  function monthOf(s) { return String(s).slice(0, 7); }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  function monthDays(y, m) { const out = []; for (let i = 1; i <= daysInMonth(y, m); i++) out.push(y + '-' + pad(m) + '-' + pad(i)); return out; }
  function weekdayMon(s) { return (pd(s).getDay() + 6) % 7; }
  function cn(s) { return '周' + '日一二三四五六'[pd(s).getDay()]; }
  function cnShort(s) { return '日一二三四五六'[pd(s).getDay()]; }
  function label(s) { const d = pd(s); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function shortLabel(s) { const d = pd(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function weekStart(s) { return shift(s, -weekdayMon(s)); }
  function weekDays(s) { const st = weekStart(s); const out = []; for (let i = 0; i < 7; i++) out.push(shift(st, i)); return out; }
  function nowTime() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function nowHour() { return new Date().getHours(); }
  function effDate(dateStr, cutoff) {
    const t = todayStr();
    if (dateStr === t && nowHour() < (cutoff || 0)) return shift(t, -1);
    return dateStr;
  }

  /* ---------------- 常量 ---------------- */
  const DEFAULTS = { budgetDay: 50, kcalTarget: 1500, rewardQuota: 2, cutoff: 4, height: 165, weight: 58, age: 28, gender: 'f', nickname: '', favs: [] };
  const MEALS = [
    { key: 'breakfast', label: '早餐', emoji: '🥣' },
    { key: 'lunch', label: '午餐', emoji: '🍚' },
    { key: 'dinner', label: '晚餐', emoji: '🍜' },
    { key: 'snack', label: '加餐', emoji: '🍎' }
  ];
  const MOODS = ['很满足', '刚刚好', '有点罪恶', '下次少一点'];

  /* ---------------- 状态 ---------------- */
  const App = {
    data: { records: [], settings: Object.assign({}, DEFAULTS), weights: [] },
    ui: { view: 'today', entryMode: 'single', editingId: null, entryDate: '', returnDay: '', dayDate: '' },
    cal: { y: 0, m: 0 },
    rep: { mode: 'week', weekOffset: 0, monthOffset: 0 },
    entry: { photos: [], batch: [], meal: 'lunch', isReward: false, mood: '' },
    foods: [],
    dataMode: 'export',
    weightPoints: []
  };

  const S = function () { return App.data.settings; };

  function byDate(d) { return App.data.records.filter(function (r) { return r.date === d; }); }
  function range(a, b) { return App.data.records.filter(function (r) { return r.date >= a && r.date <= b; }); }
  function sums(list, key) { return list.reduce(function (a, r) { return a + num(r[key]); }, 0); }
  function stats(list) {
    const s = S();
    const amt = sums(list, 'price');
    return {
      amt: amt,
      kcal: sums(list, 'kcal'),
      reward: list.filter(function (r) { return r.isReward; }).length,
      over: amt > s.budgetDay
    };
  }
  function dotClass(amt) {
    const s = S();
    if (!amt) return '';
    if (amt <= s.budgetDay) return 'ok';
    if (amt <= s.budgetDay * 1.2) return 'warn';
    return 'over';
  }
  function mealMeta(key) {
    return MEALS.filter(function (m) { return m.key === key; })[0] || { label: '加餐', emoji: '🍎' };
  }
  function guessMeal() {
    const h = nowHour();
    if (h < 10) return 'breakfast';
    if (h < 15) return 'lunch';
    if (h < 20) return 'dinner';
    return 'snack';
  }
  function favs() { return S().favs || []; }

  /* ---------------- 持久化 ---------------- */
  let saveTimer = null;
  function persist() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      DB.save({ records: App.data.records, settings: App.data.settings, weights: App.data.weights });
    }, 200);
  }

  /* ---------------- 通用组件 ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }

  function showSheet(id) {
    $('mask').classList.add('show');
    $(id).classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function hideSheet(id) {
    $(id).classList.remove('show');
    if (!document.querySelector('.sheet.show')) {
      $('mask').classList.remove('show');
      document.body.style.overflow = '';
    }
  }
  function hideAllSheets() {
    Array.prototype.forEach.call(document.querySelectorAll('.sheet.show'), function (el) { el.classList.remove('show'); });
    const modal = $('imgModal');
    if (modal) modal.classList.remove('show');
    $('mask').classList.remove('show');
    document.body.style.overflow = '';
  }

  /* ---------------- 视图：今日 ---------------- */
  function recRowHTML(r) {
    const m = mealMeta(r.meal);
    const emoji = r.isReward ? '🧋' : m.emoji;
    const tag = r.isReward ? '<span class="reward-flag">好料</span>' : '';
    const kcal = r.kcal ? ' · ' + Math.round(r.kcal) + ' kcal' : '';
    return '<button class="rec" data-action="edit" data-id="' + r.id + '">' +
      '<span class="rec-emoji">' + emoji + '</span>' +
      '<span class="rec-main"><span class="rec-name">' + esc(r.name) + tag + '</span>' +
      '<span class="rec-meta">' + (r.isReward ? '好料' : m.label) + ' · ' + (r.time || '') + kcal + '</span></span>' +
      '<span class="rec-amount">¥' + money(r.price) + '</span></button>';
  }

  function viewToday() {
    const t = todayStr();
    const recs = byDate(t);
    const st = stats(recs);
    const s = S();
    const wk = weekDays(t);
    const wst = stats(range(wk[0], wk[6]));
    const passed = wk.filter(function (d) { return d <= t; }).length || 1;
    const kcalWeekAvg = Math.round(sums(range(wk[0], wk[6]), 'kcal') / passed);
    const list = recs.slice().sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
    const q = favs();

    return '<div class="container">' +
      '<div class="page-head"><div><div class="hi">今天也要好好吃饭</div><div class="date">' + label(t) + ' ' + cn(t) + '</div></div>' +
      '<div class="bowl">🍚</div></div>' +

      '<div class="card ring-card">' +
      '<div class="ring-wrap"><canvas id="ringCanvas" data-value="' + st.amt + '" data-max="' + s.budgetDay + '"></canvas>' +
      '<div class="ring-center"><div class="ring-label">今日花销</div>' +
      '<div class="ring-value"><small>¥</small>' + money(st.amt) + '</div>' +
      '<div class="ring-sub">预算 ¥' + money(s.budgetDay) + '</div></div></div>' +
      '<div class="ring-foot"><div class="left-note ' + (st.over ? 'over' : '') + '">' +
      (st.over ? '超出 ¥' + money(st.amt - s.budgetDay) : '还能花 ¥' + money(s.budgetDay - st.amt)) + '</div>' +
      '<div class="kcal-chip"><i></i>今日热量 ' + Math.round(st.kcal) + ' / ' + s.kcalTarget + ' kcal</div></div></div>' +

      '<div class="reward-card"><div><div class="rc-title">今天吃好料了吗</div>' +
      '<div class="rc-sub">' + (st.reward ? '已经奖励自己 ' + st.reward + ' 次' : '还没有，想喝点什么？') + '</div></div>' +
      '<button class="rc-btn" data-action="addReward">🧋 记一杯</button></div>' +

      (q.length ? '<div class="quick"><div class="quick-head"><span class="quick-title">常吃的一键记</span><span class="quick-hint">在「我的」里可增删</span></div>' +
        '<div class="quick-scroll">' + q.map(function (f, i) {
          return '<button class="quick-chip" data-action="quick" data-index="' + i + '"><span class="qc-name">' + esc(f.name) + '</span><span class="qc-meta">¥' + money(f.price) + '</span></button>';
        }).join('') + '</div></div>' : '') +

      '<div class="card"><div class="list-head"><div class="list-title">今日流水</div><div class="list-total">共 ' + recs.length + ' 笔</div></div>' +
      (list.length ? list.map(recRowHTML).join('') : '<div class="empty"><div class="empty-emoji">🥣</div><div class="empty-text">今天还没记账，第一笔是什么？</div></div>') +
      '</div>' +

      '<div class="week-strip"><div class="ws-item"><div class="ws-num">¥' + money(wst.amt) + '</div><div class="ws-label">本周花销</div></div>' +
      '<div class="ws-sep"></div><div class="ws-item"><div class="ws-num">' + wst.reward + '<span class="ws-sub">/' + s.rewardQuota + '</span></div><div class="ws-label">本周好料</div></div>' +
      '<div class="ws-sep"></div><div class="ws-item"><div class="ws-num">' + kcalWeekAvg + '</div><div class="ws-label">日均热量</div></div></div>' +
      '</div>' +
      '<button class="fab" data-action="add">＋ 记一笔</button>';
  }

  /* ---------------- 视图：好料日历 ---------------- */
  function viewCalendar() {
    const y = App.cal.y;
    const m = App.cal.m;
    const days = monthDays(y, m);
    const st = stats(range(days[0], days[days.length - 1]));
    const lead = weekdayMon(days[0]);
    const t = todayStr();
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="cell"></div>';
    days.forEach(function (d) {
      const recs = byDate(d);
      const dot = dotClass(sums(recs, 'price'));
      const cup = recs.some(function (r) { return r.isReward; });
      cells += '<div class="cell"><button class="cell-inner ' + (d === t ? 'today' : '') + '" data-action="openDay" data-date="' + d + '">' +
        '<span class="cell-day">' + Number(d.slice(8)) + '</span>' +
        '<span class="cell-marks">' + (dot ? '<i class="dot ' + dot + '"></i>' : '') + (cup ? '<em>🧋</em>' : '') + '</span></button></div>';
    });

    return '<div class="container">' +
      '<div class="cal-head"><button class="cal-arrow" data-action="calPrev">‹</button>' +
      '<div class="cal-title" data-action="backToday">' + y + ' 年 ' + m + ' 月</div>' +
      '<button class="cal-arrow" data-action="calNext">›</button></div>' +

      '<div class="card sum-card"><div class="sum-item"><div class="sum-num">¥' + money(st.amt) + '</div><div class="sum-label">本月花销</div></div>' +
      '<div class="sum-item"><div class="sum-num">' + st.reward + ' 次</div><div class="sum-label">本月好料</div></div>' +
      '<div class="sum-item"><div class="sum-num">' + Math.round(st.kcal) + '</div><div class="sum-label">本月热量</div></div></div>' +

      '<div class="card"><div class="week-head">' + ['一', '二', '三', '四', '五', '六', '日'].map(function (w) { return '<div class="week-cell">' + w + '</div>'; }).join('') + '</div>' +
      '<div class="grid">' + cells + '</div>' +
      '<div class="legend"><div class="lg"><i class="dot ok"></i>达标</div><div class="lg"><i class="dot warn"></i>略超</div><div class="lg"><i class="dot over"></i>超标</div><div class="lg"><em style="font-style:normal">🧋</em>好料</div></div>' +
      '<div class="cal-tip">点任意一天，看那天吃了什么、奖励了什么</div></div>' +
      '</div>';
  }

  /* ---------------- 视图：报告 ---------------- */
  function weightPointsOf(a, b) {
    return App.data.weights.filter(function (w) { return w.date >= a && w.date <= b; })
      .sort(function (x, y) { return x.date < y.date ? -1 : 1; })
      .map(function (w) { return { label: String(Number(w.date.slice(8))), value: Number(w.kg) }; });
  }

  function weightBlock(points, delta) {
    return '<div class="card"><div class="card-head"><span class="card-title">体重趋势</span><span class="card-note">' + (delta || '') + '</span></div>' +
      '<div class="weight-canvas-wrap"><canvas id="lineCanvas"></canvas>' +
      (points.length < 2 ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:#B6A595">再记两天体重，就能看到趋势线了</div>' : '') +
      '</div>' +
      '<div class="w-input-row"><input class="w-input" id="wInput" type="number" inputmode="decimal" placeholder="今天的体重 kg" value="' + (points.length ? points[points.length - 1].value : '') + '">' +
      '<button class="w-btn" data-action="saveWeight">打卡</button></div></div>';
  }

  function viewReport() {
    const s = S();
    const isWeek = App.rep.mode === 'week';
    let body = '';

    if (isWeek) {
      const today = todayStr();
      const start = shift(weekStart(today), App.rep.weekOffset * 7);
      const days = weekDays(start);
      const vals = days.map(function (d) { return sums(byDate(d), 'price'); });
      const maxAmt = Math.max(s.budgetDay * 1.3, Math.max.apply(null, vals.concat([0])));
      const bars = days.map(function (d, i) {
        const h = vals[i] ? Math.max(8, Math.round((vals[i] / maxAmt) * 100)) : 3;
        return '<div class="col"><div class="bar ' + (vals[i] > s.budgetDay ? 'over' : '') + '" style="height:' + h + '%"></div></div>';
      }).join('');
      const labels = days.map(function (d) { return '<div class="col-label">' + cnShort(d) + '</div>'; }).join('');
      const recs = range(days[0], days[6]);
      const st = stats(recs);
      const recorded = days.filter(function (d) { return byDate(d).length; }).length;
      const okDays = days.filter(function (d) { const a = sums(byDate(d), 'price'); return a > 0 && a <= s.budgetDay; }).length;
      const overDays = days.filter(function (d) { return sums(byDate(d), 'price') > s.budgetDay; }).length;
      const points = weightPointsOf(days[0], days[6]);
      let delta = '';
      if (points.length > 1) {
        const d = points[points.length - 1].value - points[0].value;
        delta = (d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + ' kg';
      }
      App.weightPoints = points;

      let tip = '这周还没记账，记一笔就有报告了';
      if (recs.length) {
        tip = '这周共花 ¥' + money(st.amt) + '，日均 ¥' + money(recorded ? st.amt / recorded : 0) +
          '；达标 ' + okDays + ' 天，超标 ' + overDays + ' 天，好料 ' + st.reward + ' 次。';
        if (st.reward > s.rewardQuota) tip += ' 好料超额了，下周收一收。';
        else if (overDays === 0) tip += ' 这周一天没超，稳。';
      }

      body = '<div class="card"><div class="card-head"><span class="card-title">每日花销</span><span class="card-note">橙柱 = 超预算</span></div>' +
        '<div class="chart-area"><div class="target-line" style="bottom:' + Math.round((s.budgetDay / maxAmt) * 100) + '%"><span class="tl-text">预算 ¥' + money(s.budgetDay) + '</span></div>' +
        '<div class="bars">' + bars + '</div></div><div class="labels">' + labels + '</div></div>' +
        '<div class="stats">' +
        '<div class="stat"><div class="stat-num">¥' + money(st.amt) + '</div><div class="stat-label">总花销</div></div>' +
        '<div class="stat"><div class="stat-num">¥' + money(recorded ? st.amt / recorded : 0) + '</div><div class="stat-label">日均花销</div></div>' +
        '<div class="stat"><div class="stat-num">' + okDays + '</div><div class="stat-label">达标天数</div></div>' +
        '<div class="stat"><div class="stat-num">' + overDays + '</div><div class="stat-label">超标天数</div></div>' +
        '<div class="stat"><div class="stat-num">' + st.reward + '</div><div class="stat-label">好料次数</div></div>' +
        '<div class="stat"><div class="stat-num">' + Math.round(recorded ? sums(recs, 'kcal') / recorded : 0) + '</div><div class="stat-label">日均热量</div></div>' +
        '</div>' +
        '<div class="card tip-card"><div class="tip-icon">🍵</div><div class="tip-text">' + esc(tip) + '</div></div>' +
        weightBlock(points, delta);

      return '<div class="container">' + reportHead(App.rep.weekOffset === 0 ? '本周' : shortLabel(days[0]) + ' 那周', shortLabel(days[0]) + ' - ' + shortLabel(days[6])) + body + '<div class="foot-note">热量与金额均为估算，仅供参考，不构成营养或医疗建议。</div></div>';
    }

    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth() + App.rep.monthOffset, 1);
    const y = base.getFullYear();
    const m = base.getMonth() + 1;
    const days = monthDays(y, m);
    const st = stats(range(days[0], days[days.length - 1]));
    const recorded = days.filter(function (d) { return byDate(d).length; }).length;
    const okDays = days.filter(function (d) { const a = sums(byDate(d), 'price'); return a > 0 && a <= s.budgetDay; }).length;
    const overDays = days.filter(function (d) { return sums(byDate(d), 'price') > s.budgetDay; }).length;
    const heat = days.map(function (d) {
      const cls = dotClass(sums(byDate(d), 'price'));
      return '<div class="heat-cell ' + cls + '">' + Number(d.slice(8)) + '</div>';
    }).join('');

    const rows = [];
    let cursor = 0;
    while (cursor < days.length) {
      const ws = weekStart(days[cursor]);
      const we = shift(ws, 6);
      const segStart = days[cursor] > ws ? days[cursor] : ws;
      const segEnd = we > days[days.length - 1] ? days[days.length - 1] : we;
      const amt = sums(range(segStart, segEnd), 'price');
      rows.push('<div class="wrow"><div class="wr-label">' + shortLabel(segStart) + '-' + shortLabel(segEnd) + '</div>' +
        '<div class="wr-bar"><div class="wr-fill" style="width:' + Math.min(100, Math.round((amt / (s.budgetDay * 7 || 1)) * 100)) + '%"></div></div>' +
        '<div class="wr-amt">¥' + money(amt) + '</div></div>');
      const idx = days.indexOf(segEnd);
      cursor = idx + 1;
    }

    const points = weightPointsOf(days[0], days[days.length - 1]);
    App.weightPoints = points;
    let delta = '';
    if (points.length > 1) {
      const d = points[points.length - 1].value - points[0].value;
      delta = (d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + ' kg';
    }

    let tip = '这个月还没记账，记一笔就有报告了';
    if (st.amt) {
      tip = '本月共花 ¥' + money(st.amt) + '，日均 ¥' + money(recorded ? st.amt / recorded : 0) +
        '；达标 ' + okDays + ' 天，超标 ' + overDays + ' 天，好料 ' + st.reward + ' 次。';
      if (st.reward > s.rewardQuota * 4) tip += ' 这个月奖励有点多，下月换个奖励试试。';
    }

    body = '<div class="card"><div class="card-head"><span class="card-title">本月热力</span><span class="card-note">深色 = 花得多</span></div>' +
      '<div class="heat">' + heat + '</div>' +
      '<div class="legend"><div class="lg"><i class="dot ok"></i>达标</div><div class="lg"><i class="dot warn"></i>略超</div><div class="lg"><i class="dot over"></i>超标</div><div class="lg"><i class="dot none"></i>没记录</div></div></div>' +
      '<div class="card"><div class="card-head"><span class="card-title">每周花销</span></div>' + rows.join('') + '</div>' +
      '<div class="stats">' +
      '<div class="stat"><div class="stat-num">¥' + money(st.amt) + '</div><div class="stat-label">总花销</div></div>' +
      '<div class="stat"><div class="stat-num">¥' + money(recorded ? st.amt / recorded : 0) + '</div><div class="stat-label">日均花销</div></div>' +
      '<div class="stat"><div class="stat-num">' + okDays + '</div><div class="stat-label">达标天数</div></div>' +
      '<div class="stat"><div class="stat-num">' + overDays + '</div><div class="stat-label">超标天数</div></div>' +
      '<div class="stat"><div class="stat-num">' + st.reward + '</div><div class="stat-label">好料次数</div></div>' +
      '<div class="stat"><div class="stat-num">' + Math.round(recorded ? st.kcal / recorded : 0) + '</div><div class="stat-label">日均热量</div></div>' +
      '</div>' +
      '<div class="card tip-card"><div class="tip-icon">🍵</div><div class="tip-text">' + esc(tip) + '</div></div>' +
      weightBlock(points, delta);

    return '<div class="container">' + reportHead(y + ' 年 ' + m + ' 月', days.length + ' 天') + body + '<div class="foot-note">热量与金额均为估算，仅供参考，不构成营养或医疗建议。</div></div>';
  }

  function reportHead(title, range) {
    return '<div class="seg"><div class="seg-item ' + (App.rep.mode === 'week' ? 'on' : '') + '" data-action="repMode" data-mode="week">周报告</div>' +
      '<div class="seg-item ' + (App.rep.mode === 'month' ? 'on' : '') + '" data-action="repMode" data-mode="month">月报告</div></div>' +
      '<div class="period"><button class="period-arrow" data-action="repShift" data-dir="-1">‹</button>' +
      '<div class="period-mid" data-action="repBack"><div class="period-title">' + title + '</div><div class="period-range">' + range + '</div></div>' +
      '<button class="period-arrow" data-action="repShift" data-dir="1">›</button></div>';
  }

  /* ---------------- 视图：我的 ---------------- */
  function viewMine() {
    const s = S();
    const suggest = suggestKcal({ height: s.height, weight: s.weight, age: s.age, gender: s.gender });
    const f = favs();
    return '<div class="container">' +
      '<div class="card"><div class="card-title-lg">目标</div>' +
      '<div class="srow"><div class="slabel">每天预算</div><div class="sval"><input class="sinput" type="number" data-field="budgetDay" value="' + s.budgetDay + '"><span class="sunit">元</span></div></div>' +
      '<div class="srow"><div class="slabel">每天热量目标</div><div class="sval"><input class="sinput" type="number" data-field="kcalTarget" value="' + s.kcalTarget + '"><span class="sunit">kcal</span></div></div>' +
      '<div class="srow"><div class="slabel">每周好料额度</div><div class="sval"><input class="sinput" type="number" data-field="rewardQuota" value="' + s.rewardQuota + '"><span class="sunit">次</span></div></div>' +
      '<div class="srow"><div class="slabel">凌晨记账</div><div class="sval"><select class="sinput" data-field="cutoff">' +
      [0, 1, 2, 3, 4, 5, 6].map(function (h) { return '<option value="' + h + '" ' + (Number(s.cutoff) === h ? 'selected' : '') + '>' + h + ' 点前算前一天</option>'; }).join('') +
      '</select></div></div>' +
      '<div class="srow"><div class="slabel">昵称</div><div class="sval"><input class="sinput wide" data-field="nickname" placeholder="可不填" value="' + esc(s.nickname) + '"></div></div>' +
      '<div class="hint">熬夜党友好：凌晨记的账自动算到昨天，不会把账记错日子。</div></div>' +

      '<div class="card"><div class="card-title-lg">身体数据</div>' +
      '<div class="srow"><div class="slabel">身高</div><div class="sval"><input class="sinput" type="number" data-field="height" value="' + s.height + '"><span class="sunit">cm</span></div></div>' +
      '<div class="srow"><div class="slabel">体重</div><div class="sval"><input class="sinput" type="number" data-field="weight" value="' + s.weight + '"><span class="sunit">kg</span></div></div>' +
      '<div class="srow"><div class="slabel">年龄</div><div class="sval"><input class="sinput" type="number" data-field="age" value="' + s.age + '"><span class="sunit">岁</span></div></div>' +
      '<div class="srow"><div class="slabel">性别</div><div class="gender">' +
      '<button class="gchip ' + (s.gender === 'f' ? 'on' : '') + '" data-action="gender" data-g="f">女</button>' +
      '<button class="gchip ' + (s.gender === 'm' ? 'on' : '') + '" data-action="gender" data-g="m">男</button></div></div>' +
      '<div class="suggest"><div><div class="sg-label">减脂期每天约</div><div class="sg-num" id="suggestNum">' + suggest + ' kcal</div></div>' +
      '<button class="sg-btn" data-action="applySuggest">用它</button></div>' +
      '<div class="hint">算法：BMR（Mifflin-St Jeor）× 1.375 − 400，只是估算，可自己改。</div></div>' +

      '<button class="save-btn" data-action="saveSettings">保存设置</button>' +

      '<div class="card"><div class="card-title-lg">常吃的一键记</div>' +
      (f.length ? f.map(function (x, i) {
        return '<div class="fav"><span class="fav-name">' + esc(x.name) + '</span><span class="fav-meta">¥' + money(x.price) + ' · ' + (x.kcal || 0) + ' kcal</span>' +
          '<button class="fav-del" data-action="delFav" data-index="' + i + '">✕</button></div>';
      }).join('') : '<div class="hint">还没有常吃项，下面加一个，首页就能一键记。</div>') +
      '<div class="divider"></div>' +
      '<input class="ia" id="favName" placeholder="名称，比如 珍珠奶茶">' +
      '<div class="ia-row"><input class="ia" id="favPrice" type="number" placeholder="金额"><input class="ia" id="favKcal" type="number" placeholder="热量"></div>' +
      '<div class="chips" id="favMealChips" style="margin-top:8px">' +
      MEALS.map(function (m) { return '<button class="chip ' + (App.entry.meal === m.key ? 'on' : '') + '" data-action="pickFavMeal" data-meal="' + m.key + '">' + m.label + '</button>'; }).join('') +
      '</div>' +
      '<button class="add-btn" data-action="addFav">＋ 加到常吃</button></div>' +

      '<div class="card"><div class="card-title-lg">数据</div>' +
      '<button class="act" data-action="exportData"><span>导出备份</span><span class="act-arrow">›</span></button>' +
      '<button class="act" data-action="importData"><span>从备份恢复</span><span class="act-arrow">›</span></button>' +
      '<button class="act" data-action="demoData"><span>载入示例数据（体验用）</span><span class="act-arrow">›</span></button>' +
      '<button class="act danger" data-action="clearData"><span>清空所有记账</span><span class="act-arrow">›</span></button>' +
      '<div class="hint">数据只存在这台手机里，不联网、不上传。换手机前先导出。</div></div>' +

      '<div class="about"><div class="about-title">顿顿记账 · 减肥版</div><div class="about-sub">v1.0.0 · 本地存储</div>' +
      '<div class="about-text">一顿饭记两个账：金额是主账，热量是副账。好料日历，记下每一次奖励自己。</div>' +
      '<div class="about-text" style="color:#C0B1A2">热量与金额均为估算，仅供参考，不构成营养或医疗建议。</div></div>' +
      '</div>';
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    const view = App.ui.view;
    let html = '';
    if (view === 'today') html = viewToday();
    else if (view === 'calendar') html = viewCalendar();
    else if (view === 'report') html = viewReport();
    else html = viewMine();

    $('view').innerHTML = html;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('on', t.dataset.view === view);
    });
    if (view === 'today') drawRing();
    if (view === 'report') drawWeight();
  }

  /* ---------------- Canvas ---------------- */
  function setupCanvas(canvas, ratio) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return null;
    const dpr = window.devicePixelRatio || 2;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    return { ctx: ctx, w: rect.width, h: rect.height };
  }

  function drawRing() {
    const c = $('ringCanvas');
    if (!c) return;
    const env = setupCanvas(c);
    if (!env) return;
    const ctx = env.ctx;
    const w = env.w;
    const h = env.h;
    const v = num(c.dataset.value);
    const m = num(c.dataset.max) || 1;
    const lw = Math.max(9, w * 0.048);
    const r = Math.min(w, h) / 2 - lw / 2 - 2;
    const cx = w / 2;
    const cy = h / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#F6E6D8';
    ctx.lineWidth = lw;
    ctx.stroke();

    const p = Math.max(0, Math.min(1, v / m));
    if (p > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      ctx.strokeStyle = v > m ? '#E0574F' : '#E07A3F';
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function drawWeight() {
    const c = $('lineCanvas');
    if (!c) return;
    const pts = App.weightPoints || [];
    if (pts.length < 2) return;
    const env = setupCanvas(c);
    if (!env) return;
    const ctx = env.ctx;
    const w = env.w;
    const h = env.h;
    const padL = 14, padR = 14, padT = 16, padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    let min = pts[0].value, max = pts[0].value;
    pts.forEach(function (p) { if (p.value < min) min = p.value; if (p.value > max) max = p.value; });
    let span = max - min;
    if (span < 1) span = 1;
    const low = min - span * 0.18;
    const high = max + span * 0.18;

    const xAt = function (i) { return padL + (plotW * i) / (pts.length - 1); };
    const yAt = function (v) { return padT + (1 - (v - low) / (high - low)) * plotH; };

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#F1E4D8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(w - padR, padT + plotH);
    ctx.stroke();

    ctx.beginPath();
    pts.forEach(function (p, i) {
      const x = xAt(i), y = yAt(p.value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#7BA05B';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#A89787';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    pts.forEach(function (p, i) {
      if (pts.length > 8 && i !== 0 && i !== pts.length - 1) return;
      ctx.fillText(p.label, xAt(i), h - 6);
    });

    pts.forEach(function (p, i) {
      ctx.beginPath();
      ctx.arc(xAt(i), yAt(p.value), 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = '#7BA05B';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    const last = pts[pts.length - 1];
    ctx.fillStyle = '#3D3229';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(last.value + 'kg', w - padR, Math.max(12, yAt(last.value) - 7));
  }

  /* ---------------- 记一笔（弹层） ---------------- */
  function setEntryMode(mode) {
    App.ui.entryMode = mode;
    Array.prototype.forEach.call(document.querySelectorAll('#entrySeg .seg-item'), function (el) {
      el.classList.toggle('on', el.dataset.mode === mode);
    });
    $('singlePane').style.display = mode === 'single' ? 'block' : 'none';
    $('batchPane').style.display = mode === 'batch' ? 'block' : 'none';
    $('saveBtn').textContent = mode === 'batch' ? '全部入账' : (App.ui.editingId ? '保存' : '存进去');
  }

  function renderMealChips() {
    const html = MEALS.map(function (m) {
      return '<button class="chip ' + (App.entry.meal === m.key ? 'on' : '') + '" data-action="pickMeal" data-meal="' + m.key + '">' + m.emoji + ' ' + m.label + '</button>';
    }).join('');
    $('mealChips').innerHTML = html;
    $('batchMealChips').innerHTML = html;
  }

  function renderMoodChips() {
    $('moodChips').innerHTML = MOODS.map(function (m) {
      return '<button class="chip ' + (App.entry.mood === m ? 'on' : '') + '" data-action="pickMood" data-mood="' + m + '">' + m + '</button>';
    }).join('');
    $('moodField').style.display = App.entry.isReward ? 'block' : 'none';
  }

  function renderPhotos() {
    const row = $('photoRow');
    let html = App.entry.photos.map(function (src, i) {
      return '<div class="photo"><img src="' + src + '" data-action="preview" data-index="' + i + '">' +
        '<button class="photo-del" data-action="delPhoto" data-index="' + i + '">✕</button></div>';
    }).join('');
    if (App.entry.photos.length < 3) html += '<button class="photo-add" data-action="addPhoto">＋</button>';
    row.innerHTML = html;
  }

  function openEntry(opts) {
    opts = opts || {};
    App.ui.entryDate = opts.date || todayStr();
    App.ui.editingId = opts.id || null;
    App.ui.returnDay = opts.returnDay || '';
    const r = opts.id ? App.data.records.filter(function (x) { return x.id === opts.id; })[0] : null;

    App.entry.photos = r ? (r.photos || []).slice() : [];
    App.entry.batch = [];
    App.entry.meal = r ? r.meal : (opts.isReward ? 'snack' : guessMeal());
    App.entry.isReward = r ? !!r.isReward : !!opts.isReward;
    App.entry.mood = r ? (r.mood || '') : '';

    $('entryTitle').textContent = r ? '编辑这一笔' : '记一笔';
    $('fName').value = r ? r.name : '';
    $('fPrice').value = r && r.price ? r.price : '';
    $('fKcal').value = r && r.kcal ? r.kcal : '';
    $('fNote').value = r ? (r.note || '') : '';
    $('fTime').value = r ? (r.time || nowTime()) : nowTime();
    $('fReward').checked = App.entry.isReward;
    $('deleteBtn').style.display = r ? 'block' : 'none';
    $('saveBtn').textContent = r ? '保存' : '存进去';
    $('foodPop').classList.remove('show');
    $('batchText').value = '';
    $('batchRows').innerHTML = '';
    setEntryMode('single');
    renderMealChips();
    renderMoodChips();
    renderPhotos();
    showSheet('entrySheet');
  }

  function closeEntry(saved) {
    hideSheet('entrySheet');
    App.ui.editingId = null;
    const back = App.ui.returnDay;
    App.ui.returnDay = '';
    render();
    if (back) setTimeout(function () { openDay(back); }, 40);
  }

  function saveEntry() {
    if (App.ui.entryMode === 'batch') { saveBatch(); return; }
    const name = $('fName').value.trim();
    if (!name) { toast('先写吃了什么'); return; }
    const rec = {
      id: App.ui.editingId || ('r' + Date.now() + Math.floor(Math.random() * 1000)),
      date: effDate(App.ui.entryDate, S().cutoff),
      time: $('fTime').value || nowTime(),
      meal: App.entry.meal || 'snack',
      name: name,
      price: num($('fPrice').value),
      kcal: num($('fKcal').value),
      isReward: $('fReward').checked,
      mood: $('fReward').checked ? App.entry.mood : '',
      note: $('fNote').value.trim(),
      photos: App.entry.photos.slice(),
      createdAt: Date.now()
    };
    if (App.ui.editingId) {
      const idx = App.data.records.findIndex(function (r) { return r.id === App.ui.editingId; });
      if (idx > -1) App.data.records[idx] = rec;
    } else {
      App.data.records.push(rec);
    }
    persist();
    toast('记上了');
    closeEntry(true);
  }

  function deleteEntry() {
    if (!App.ui.editingId) return;
    if (!confirm('删掉这一笔？')) return;
    App.data.records = App.data.records.filter(function (r) { return r.id !== App.ui.editingId; });
    persist();
    toast('删了');
    closeEntry(true);
  }

  function parseBatchText(text) {
    const tokens = String(text || '').replace(/[，、；;]/g, ' ').replace(/\n/g, ' ').split(/\s+/).filter(Boolean);
    const rows = tokens.map(function (tok) {
      let rest = tok, price = 0, qty = 1, unit = '';
      const pm = rest.match(/(\d+(?:\.\d+)?)\s*元/);
      if (pm) { price = Number(pm[1]); rest = rest.replace(pm[0], ''); }
      else {
        const pm2 = rest.match(/[¥￥]\s*(\d+(?:\.\d+)?)/);
        if (pm2) { price = Number(pm2[1]); rest = rest.replace(pm2[0], ''); }
      }
      const qm = rest.match(/(\d+(?:\.\d+)?)\s*(份|杯|碗|个|克|g|瓶|袋|串|块|根|片|只|斤|两|盒|罐|笼|顿|包)/);
      if (qm) { qty = Number(qm[1]); unit = qm[2] === 'g' ? '克' : qm[2]; rest = rest.replace(qm[0], ''); }
      rest = rest.replace(/\s/g, '');
      const matched = findFoodByName(rest) || findFoodByName(tok);
      const name = matched ? matched.name : rest;
      const times = unit === '克' ? 1 : qty;
      return {
        name: name,
        price: price || (matched ? Math.round(matched.price * times * 10) / 10 : 0),
        kcal: matched ? Math.round(matched.kcal * times) : 0,
        _priceOnly: !name && price > 0 ? price : 0
      };
    }).filter(Boolean);

    const out = [];
    rows.forEach(function (r) {
      if (r._priceOnly) {
        if (out.length) out[out.length - 1].price = out[out.length - 1].price || r._priceOnly;
        return;
      }
      out.push(r);
    });
    return out;
  }

  function renderBatchRows() {
    if (!App.entry.batch.length) { $('batchRows').innerHTML = ''; return; }
    let html = '<div class="brow-head"><span>名称</span><span>金额</span><span>热量</span><span style="width:26px"></span></div>';
    App.entry.batch.forEach(function (r, i) {
      html += '<div class="brow">' +
        '<input class="binput" data-bi="' + i + '" data-bk="name" value="' + esc(r.name) + '">' +
        '<input class="binput num" type="number" data-bi="' + i + '" data-bk="price" value="' + (r.price || '') + '" placeholder="¥">' +
        '<input class="binput num" type="number" data-bi="' + i + '" data-bk="kcal" value="' + (r.kcal || '') + '" placeholder="kcal">' +
        '<button class="brow-del" data-action="delBatchRow" data-index="' + i + '">✕</button></div>';
    });
    html += '<div class="batch-tip">共 ' + App.entry.batch.length + ' 条，确认后一起入账</div>';
    $('batchRows').innerHTML = html;
  }

  function saveBatch() {
    if (!App.entry.batch.length) { toast('先解析成清单'); return; }
    const date = effDate(App.ui.entryDate, S().cutoff);
    const now = nowTime();
    App.entry.batch.forEach(function (r, i) {
      if (!r.name) return;
      App.data.records.push({
        id: 'r' + Date.now() + i + Math.floor(Math.random() * 1000),
        date: date, time: now, meal: App.entry.meal || 'snack',
        name: r.name, price: num(r.price), kcal: num(r.kcal),
        isReward: false, mood: '', note: '', photos: [], createdAt: Date.now()
      });
    });
    persist();
    toast('记了 ' + App.entry.batch.length + ' 笔');
    closeEntry(true);
  }

  function pickPhoto(file) {
    return new Promise(function (resolve) {
      const reader = new FileReader();
      reader.onload = function () {
        const img = new Image();
        img.onload = function () {
          const max = 720;
          let w = img.width, h = img.height;
          if (w > h && w > max) { h = h * max / w; w = max; }
          else if (h > max) { w = w * max / h; h = max; }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.62));
        };
        img.onerror = function () { resolve(null); };
        img.src = reader.result;
      };
      reader.onerror = function () { resolve(null); };
      reader.readAsDataURL(file);
    });
  }

  /* ---------------- 日期详情 ---------------- */
  function openDay(date) {
    App.ui.dayDate = date;
    const recs = byDate(date);
    const st = stats(recs);
    $('dayTitle').textContent = label(date) + ' ' + cn(date);
    $('daySub').textContent = '花销 ¥' + money(st.amt) + (st.kcal ? ' · ' + Math.round(st.kcal) + ' kcal' : '');
    let html = '';
    if (recs.length) {
      html = recs.map(function (r) {
        const m = mealMeta(r.meal);
        const emoji = r.isReward ? '🧋' : m.emoji;
        return '<button class="rec" data-action="editFromDay" data-id="' + r.id + '">' +
          '<span class="rec-emoji">' + emoji + '</span>' +
          '<span class="rec-main"><span class="rec-name">' + esc(r.name) + (r.isReward ? '<span class="reward-flag">好料</span>' : '') + '</span>' +
          '<span class="rec-meta">' + (r.isReward ? '好料' : m.label) + ' · ' + (r.time || '') + (r.kcal ? ' · ' + Math.round(r.kcal) + ' kcal' : '') + (r.mood ? ' · ' + esc(r.mood) : '') + '</span></span>' +
          '<span class="rec-amount">¥' + money(r.price) + '</span></button>';
      }).join('');
      html += '<div class="day-tip">' + (st.reward ? '这天奖励了自己 ' + st.reward + ' 次，挺好的' : '这天没吃好料，忍住了 👍') + '</div>';
    } else {
      html = '<div class="ds-empty"><div class="empty-emoji">🌿</div>这天没记账，也没有好料</div>';
    }
    $('dayBody').innerHTML = html;
    showSheet('daySheet');
  }

  /* ---------------- 设置 / 备份 ---------------- */
  function suggestKcal(s) {
    const w = num(s.weight), h = num(s.height), a = num(s.age);
    const base = 10 * w + 6.25 * h - 5 * a + (s.gender === 'm' ? 5 : -161);
    return Math.max(1000, Math.round((base * 1.375 - 400) / 10) * 10);
  }

  function refreshSuggest() {
    const el = $('suggestNum');
    if (el) el.textContent = suggestKcal(S()) + ' kcal';
  }

  function saveSettings() {
    persist();
    toast('存好了');
    render();
  }

  function openData(mode) {
    App.dataMode = mode;
    const sheet = $('dataSheet');
    $('dataTitle').textContent = mode === 'export' ? '导出备份' : '从备份恢复';
    const text = $('dataText');
    if (mode === 'export') {
      $('dataHint').textContent = '复制下面这段 JSON，粘到文件传输助手或备忘录，换手机时再粘回来。';
      text.value = JSON.stringify({ v: 1, exportedAt: new Date().toISOString(), records: App.data.records, settings: App.data.settings, weights: App.data.weights }, null, 2);
      text.readOnly = true;
      $('dataActions').innerHTML = '<button data-action="copyExport">全选并复制</button><button class="ghost" data-action="closeData">关闭</button>';
    } else {
      $('dataHint').textContent = '把之前导出的 JSON 粘进来，或选择 .json 文件。合并导入会保留现有记录，覆盖导入会清空后替换。';
      text.value = '';
      text.readOnly = false;
      $('dataActions').innerHTML = '<button class="ghost" data-action="pickImportFile">选择文件</button><button data-action="doImportMerge">合并导入</button><button data-action="doImportReplace">覆盖导入</button>';
    }
    showSheet('dataSheet');
  }

  function copyExport() {
    const t = $('dataText');
    t.readOnly = false;
    t.select();
    t.setSelectionRange(0, t.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    t.readOnly = true;
    if (ok) toast('已复制'); else toast('复制失败，请长按手动全选');
  }

  function applyImport(merge) {
    let data = null;
    try { data = JSON.parse($('dataText').value); } catch (e) { data = null; }
    if (!data || !Array.isArray(data.records)) { toast('不是有效的备份数据'); return; }
    if (merge) {
      const map = {};
      App.data.records.concat(data.records).forEach(function (r) { map[r.id || ('x' + Math.random())] = r; });
      App.data.records = Object.keys(map).map(function (k) { return map[k]; });
      if (data.settings) App.data.settings = Object.assign({}, App.data.settings, data.settings);
      if (Array.isArray(data.weights)) {
        const wm = {};
        App.data.weights.concat(data.weights).forEach(function (w) { wm[w.date] = w; });
        App.data.weights = Object.keys(wm).map(function (k) { return wm[k]; });
      }
    } else {
      App.data.records = data.records.slice();
      if (data.settings) App.data.settings = Object.assign({}, DEFAULTS, data.settings);
      App.data.weights = Array.isArray(data.weights) ? data.weights.slice() : [];
    }
    persist();
    hideSheet('dataSheet');
    render();
    toast('导入完成');
  }

  function loadDemo() {
    if (App.data.records.length && !confirm('会追加一批示例记录，确定吗？')) return;
    const menu = [
      ['燕麦牛奶', 8, 320, 'breakfast', '08:10'],
      ['番茄牛腩饭', 26, 680, 'lunch', '12:30'],
      ['无糖酸奶', 6, 90, 'snack', '15:40'],
      ['清炒时蔬', 12, 150, 'dinner', '18:40'],
      ['珍珠奶茶', 18, 420, 'snack', '15:10', true],
      ['鸡蛋灌饼', 8, 350, 'breakfast', '07:50'],
      ['轻食沙拉', 25, 300, 'lunch', '12:10'],
      ['火锅', 88, 800, 'dinner', '19:30', true],
      ['小碗米饭', 2, 150, 'lunch', '12:20'],
      ['鸡胸肉', 8, 130, 'lunch', '12:20']
    ];
    for (let i = 6; i >= 0; i--) {
      const d = shift(todayStr(), -i);
      const start = i % 3;
      for (let j = 0; j < 3; j++) {
        const it = menu[(start + j + i) % menu.length];
        App.data.records.push({
          id: 'demo' + d.replace(/-/g, '') + j,
          date: d, time: it[4], meal: it[3], name: it[0], price: it[1], kcal: it[2],
          isReward: !!it[5], mood: it[5] ? '很满足' : '', note: '', photos: [], createdAt: Date.now()
        });
      }
      App.data.weights.push({ date: d, kg: Math.round((58.6 - (6 - i) * 0.1) * 10) / 10 });
    }
    persist();
    render();
    toast('示例数据已载入');
  }

  /* ---------------- 事件 ---------------- */
  document.addEventListener('click', function (e) {
    const closeEl = e.target.closest('[data-close]');
    if (closeEl) {
      const id = closeEl.dataset.close;
      if (id === 'imgModal') $('imgModal').classList.remove('show');
      else if (id === 'entrySheet') closeEntry();
      else hideSheet(id);
      return;
    }
    if (e.target.id === 'mask') { hideAllSheets(); return; }

    const seg = e.target.closest('#entrySeg .seg-item');
    if (seg) { setEntryMode(seg.dataset.mode); return; }

    const btn = e.target.closest('[data-action]');
    if (!btn) {
      if (!e.target.closest('#foodPop') && !e.target.closest('#fName')) $('foodPop').classList.remove('show');
      return;
    }
    const a = btn.dataset.action;

    switch (a) {
      case 'tab':
        App.ui.view = btn.dataset.view;
        render();
        break;
      case 'add':
        openEntry({ date: todayStr() });
        break;
      case 'addReward':
        openEntry({ date: todayStr(), isReward: true });
        break;
      case 'edit':
        openEntry({ id: btn.dataset.id, date: App.ui.view === 'calendar' ? btn.dataset.date : todayStr() });
        break;
      case 'quick': {
        const f = favs()[Number(btn.dataset.index)];
        if (!f) break;
        App.data.records.push({
          id: 'r' + Date.now(), date: effDate(todayStr(), S().cutoff), time: nowTime(),
          meal: f.meal || 'snack', name: f.name, price: num(f.price), kcal: num(f.kcal),
          isReward: false, mood: '', note: '', photos: [], createdAt: Date.now()
        });
        persist();
        toast('记上了');
        render();
        break;
      }
      case 'openDay':
        openDay(btn.dataset.date);
        break;
      case 'calPrev':
        App.cal.m--;
        if (App.cal.m < 1) { App.cal.m = 12; App.cal.y--; }
        render();
        break;
      case 'calNext':
        App.cal.m++;
        if (App.cal.m > 12) { App.cal.m = 1; App.cal.y++; }
        render();
        break;
      case 'backToday': {
        const d = new Date();
        App.cal.y = d.getFullYear();
        App.cal.m = d.getMonth() + 1;
        render();
        break;
      }
      case 'repMode':
        App.rep.mode = btn.dataset.mode;
        render();
        break;
      case 'repShift':
        if (App.rep.mode === 'week') App.rep.weekOffset += Number(btn.dataset.dir);
        else App.rep.monthOffset += Number(btn.dataset.dir);
        render();
        break;
      case 'repBack':
        App.rep.weekOffset = 0;
        App.rep.monthOffset = 0;
        render();
        break;
      case 'saveWeight': {
        const v = num($('wInput').value);
        if (!v || v < 25 || v > 200) { toast('填 25-200 之间的体重'); break; }
        const t = todayStr();
        App.data.weights = App.data.weights.filter(function (w) { return w.date !== t; });
        App.data.weights.push({ date: t, kg: Math.round(v * 10) / 10 });
        persist();
        toast('记上了');
        render();
        break;
      }
      case 'gender':
        S().gender = btn.dataset.g;
        refreshSuggest();
        Array.prototype.forEach.call(document.querySelectorAll('.gchip'), function (el) {
          el.classList.toggle('on', el.dataset.g === S().gender);
        });
        break;
      case 'applySuggest': {
        const v = suggestKcal(S());
        S().kcalTarget = v;
        const input = document.querySelector('[data-field="kcalTarget"]');
        if (input) input.value = v;
        toast('已设为 ' + v + ' kcal');
        break;
      }
      case 'saveSettings':
        saveSettings();
        break;
      case 'addFav': {
        const name = $('favName').value.trim();
        if (!name) { toast('先写名称'); break; }
        S().favs = (S().favs || []).concat([{ name: name, price: num($('favPrice').value), kcal: num($('favKcal').value), meal: App.entry.meal || 'snack' }]);
        persist();
        toast('加好了');
        render();
        break;
      }
      case 'delFav': {
        const i = Number(btn.dataset.index);
        const list = (S().favs || []).slice();
        list.splice(i, 1);
        S().favs = list;
        persist();
        render();
        break;
      }
      case 'pickFavMeal':
        App.entry.meal = btn.dataset.meal;
        Array.prototype.forEach.call(document.querySelectorAll('#favMealChips .chip'), function (el) {
          el.classList.toggle('on', el.dataset.meal === App.entry.meal);
        });
        break;
      case 'exportData':
        openData('export');
        break;
      case 'importData':
        openData('import');
        break;
      case 'pickImportFile':
        $('importFile').click();
        break;
      case 'copyExport':
        copyExport();
        break;
      case 'doImportMerge':
        applyImport(true);
        break;
      case 'doImportReplace':
        applyImport(false);
        break;
      case 'closeData':
        hideSheet('dataSheet');
        break;
      case 'demoData':
        loadDemo();
        break;
      case 'clearData':
        if (confirm('清空所有记账？设置会保留，无法恢复。')) {
          App.data.records = [];
          App.data.weights = [];
          persist();
          render();
          toast('清空了');
        }
        break;
      case 'editFromDay':
        openEntry({ id: btn.dataset.id, date: App.ui.dayDate, returnDay: App.ui.dayDate });
        break;
      case 'pickMeal':
        App.entry.meal = btn.dataset.meal;
        renderMealChips();
        break;
      case 'pickMood':
        App.entry.mood = btn.dataset.mood;
        renderMoodChips();
        break;
      case 'pickFood': {
        const f = App.foods[Number(btn.dataset.index)];
        if (!f) break;
        $('fName').value = f.name;
        $('fKcal').value = f.kcal || '';
        if (!$('fPrice').value) $('fPrice').value = f.price || '';
        if (f.cat === '好料') {
          $('fReward').checked = true;
          App.entry.isReward = true;
          renderMoodChips();
        }
        $('foodPop').classList.remove('show');
        break;
      }
      case 'addPhoto':
        $('photoInput').click();
        break;
      case 'delPhoto': {
        const i = Number(btn.dataset.index);
        App.entry.photos.splice(i, 1);
        renderPhotos();
        break;
      }
      case 'preview': {
        const src = App.entry.photos[Number(btn.dataset.index)];
        if (!src) break;
        $('imgBig').src = src;
        $('imgModal').classList.add('show');
        break;
      }
      case 'delBatchRow':
        App.entry.batch.splice(Number(btn.dataset.index), 1);
        renderBatchRows();
        break;
      default:
        break;
    }
  });

  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.id === 'fName') {
      App.foods = searchFoods(t.value);
      const pop = $('foodPop');
      if (App.foods.length) {
        pop.innerHTML = App.foods.map(function (f, i) {
          return '<button class="food-item" data-action="pickFood" data-index="' + i + '"><span class="food-name">' + f.name + '</span><span class="food-meta">' + f.unit + ' · ' + f.kcal + ' kcal · ¥' + f.price + '</span></button>';
        }).join('');
        pop.classList.add('show');
      } else {
        pop.classList.remove('show');
      }
      return;
    }
    if (t.hasAttribute('data-bi')) {
      const i = Number(t.dataset.bi);
      const k = t.dataset.bk;
      if (App.entry.batch[i]) {
        App.entry.batch[i][k] = k === 'name' ? t.value : num(t.value);
      }
      return;
    }
    if (t.dataset.field) {
      const k = t.dataset.field;
      const val = (t.type === 'number' || t.tagName === 'SELECT') ? num(t.value) : t.value;
      S()[k] = val;
      if (k === 'height' || k === 'weight' || k === 'age') refreshSuggest();
      persist();
    }
  });

  document.addEventListener('change', function (e) {
    const t = e.target;
    if (t.id === 'fReward') {
      App.entry.isReward = t.checked;
      renderMoodChips();
    }
    if (t.id === 'photoInput' && t.files && t.files.length) {
      const files = Array.prototype.slice.call(t.files).slice(0, 3 - App.entry.photos.length);
      Promise.all(files.map(pickPhoto)).then(function (list) {
        list.forEach(function (src) { if (src) App.entry.photos.push(src); });
        renderPhotos();
        t.value = '';
      });
    }
    if (t.id === 'importFile' && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = function () { $('dataText').value = reader.result; };
      reader.readAsText(t.files[0]);
      t.value = '';
    }
    if (t.tagName === 'SELECT' && t.dataset.field === 'cutoff') {
      S().cutoff = num(t.value);
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (App.ui.view === 'today') drawRing();
      if (App.ui.view === 'report') drawWeight();
    }, 150);
  });

  /* ---------------- 启动 ---------------- */
  let booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    const d = new Date();
    App.cal.y = d.getFullYear();
    App.cal.m = d.getMonth() + 1;

    DB.load().then(function (saved) {
      if (saved) {
        App.data.records = Array.isArray(saved.records) ? saved.records : [];
        App.data.settings = Object.assign({}, DEFAULTS, saved.settings || {});
        App.data.weights = Array.isArray(saved.weights) ? saved.weights : [];
      }
      App.entry.meal = guessMeal();
      render();
    }).catch(function () {
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();

  $('saveBtn').addEventListener('click', saveEntry);
  $('deleteBtn').addEventListener('click', deleteEntry);
  $('parseBtn').addEventListener('click', function () {
    const text = $('batchText').value;
    if (!text.trim()) { toast('先粘贴点内容'); return; }
    App.entry.batch = parseBatchText(text);
    if (!App.entry.batch.length) { toast('没拆出来，换个写法试试'); return; }
    renderBatchRows();
  });
  $('dayAddBtn').addEventListener('click', function () {
    const d = App.ui.dayDate;
    hideSheet('daySheet');
    openEntry({ date: d, returnDay: d });
  });

  window.DunDun = App;
})();
