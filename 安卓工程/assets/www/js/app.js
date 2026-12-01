(function () {
  'use strict'

  /* ============ 小工具 ============ */
  const $ = id => document.getElementById(id)
  const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n }
  const money = n => { const v = Math.round(num(n) * 10) / 10; return v % 1 === 0 ? String(v) : v.toFixed(1) }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const sum = (list, f) => list.reduce((a, r) => a + num(r[f]), 0)

  const MEAL = {
    breakfast: { label: '早餐', emoji: '🥣' },
    lunch: { label: '午餐', emoji: '🍚' },
    dinner: { label: '晚餐', emoji: '🍜' },
    snack: { label: '加餐', emoji: '🍎' }
  }

  const state = {
    tab: 'today',
    calY: 0, calM: 0,
    mode: 'week', weekOffset: 0, monthOffset: 0,
    editing: null, preset: '', pendingDate: '',
    entryMode: 'single',
    formMeal: 'lunch', formReward: false, formMood: '',
    batchMeal: 'lunch', batchRows: [],
    photos: [],
    dayDate: ''
  }

  let toastTimer = null
  function toast(msg) {
    const el = $('toast')
    el.textContent = msg
    el.hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { el.hidden = true }, 1700)
  }
  window.App = { toast }

  function dayStats(list, budget) {
    const amt = sum(list, 'price'), kcal = sum(list, 'kcal')
    const reward = list.filter(r => r.isReward).length
    return { amt, kcal, reward, count: list.length, over: amt > budget }
  }
  function dotClass(amt, budget) {
    if (!amt) return ''
    if (amt <= budget) return 'ok'
    if (amt <= budget * 1.2) return 'warn'
    return 'over'
  }
  function suggestKcal(s) {
    const base = 10 * num(s.weight) + 6.25 * num(s.height) - 5 * num(s.age) + (s.gender === 'm' ? 5 : -161)
    const t = base * 1.375 - 400
    return Math.max(1000, Math.round(t / 10) * 10)
  }

  /* ============ Canvas ============ */
  function fitCanvas(cv) {
    const w = cv.clientWidth, h = cv.clientHeight
    if (!w || !h) return null
    const dpr = window.devicePixelRatio || 1
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(h * dpr)
    const ctx = cv.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    return { ctx, w, h }
  }

  function drawRing(amount, budget) {
    const cv = $('ringCanvas')
    if (!cv) return
    const c = fitCanvas(cv)
    if (!c) return
    const { ctx, w, h } = c
    const lw = Math.max(8, w * 0.045)
    const r = Math.min(w, h) / 2 - lw / 2 - 1
    const cx = w / 2, cy = h / 2

    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.strokeStyle = '#F6E6D8'; ctx.lineWidth = lw; ctx.stroke()

    const p = budget > 0 ? Math.min(1, amount / budget) : 0
    if (p > 0) {
      ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p)
      ctx.strokeStyle = amount > budget ? '#E0574F' : '#E07A3F'
      ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke()
    }
  }

  function drawWeight(points) {
    const cv = $('weightCanvas')
    const empty = $('weightEmpty')
    if (!cv) return
    if (!points || points.length < 2) {
      empty.hidden = false
      cv.style.visibility = 'hidden'
      return
    }
    empty.hidden = true
    cv.style.visibility = 'visible'
    const c = fitCanvas(cv)
    if (!c) return
    const { ctx, w, h } = c
    const padL = 8, padR = 8, padT = 14, padB = 18
    const plotW = w - padL - padR, plotH = h - padT - padB

    let min = points[0].value, max = points[0].value
    points.forEach(p => { if (p.value < min) min = p.value; if (p.value > max) max = p.value })
    let span = max - min
    if (span < 1) span = 1
    const low = min - span * 0.18, high = max + span * 0.18
    const xAt = i => padL + (plotW * i) / (points.length - 1)
    const yAt = v => padT + (1 - (v - low) / (high - low)) * plotH

    ctx.beginPath(); ctx.moveTo(padL, padT + plotH); ctx.lineTo(w - padR, padT + plotH)
    ctx.strokeStyle = '#F1E4D8'; ctx.lineWidth = 1; ctx.stroke()

    ctx.beginPath()
    points.forEach((p, i) => {
      const x = xAt(i), y = yAt(p.value)
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    })
    ctx.strokeStyle = '#7BA05B'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke()

    points.forEach((p, i) => {
      ctx.beginPath(); ctx.arc(xAt(i), yAt(p.value), 3, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'; ctx.fill()
      ctx.strokeStyle = '#7BA05B'; ctx.lineWidth = 2; ctx.stroke()
    })

    ctx.fillStyle = '#A89787'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center'
    const showAll = points.length <= 8
    points.forEach((p, i) => {
      if (!showAll && i !== 0 && i !== points.length - 1) return
      ctx.fillText(p.label, xAt(i), h - 4)
    })

    const last = points[points.length - 1]
    ctx.fillStyle = '#3D3229'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'right'
    ctx.fillText(last.value + 'kg', w - padR, Math.max(10, yAt(last.value) - 6))
  }

  /* ============ 今日 ============ */
  function renderToday() {
    const s = Store.settings()
    const t = DateU.today()
    const recs = Store.byDate(t)
    const st = dayStats(recs, s.budgetDay)

    $('todayDate').textContent = DateU.label(t) + ' ' + DateU.cn(t)
    $('ringValue').textContent = money(st.amt)
    $('ringSub').textContent = '预算 ¥' + money(s.budgetDay)
    $('leftNote').textContent = st.amt > s.budgetDay
      ? '超出 ¥' + money(st.amt - s.budgetDay)
      : '还能花 ¥' + money(s.budgetDay - st.amt)
    $('leftNote').classList.toggle('over', st.amt > s.budgetDay)
    $('kcalText').textContent = Math.round(st.kcal) + ' / ' + s.kcalTarget
    drawRing(st.amt, s.budgetDay)

    $('rewardSub').textContent = st.reward > 0
      ? '已经奖励自己 ' + st.reward + ' 次'
      : '还没有，想喝点什么？'

    // 常吃
    const favs = s.favs || []
    $('quickBox').hidden = favs.length === 0
    $('quickList').innerHTML = favs.map((f, i) =>
      `<button class="quick-chip" data-act="quickAdd" data-i="${i}"><span class="qc-name">${esc(f.name)}</span><span class="qc-meta">¥${money(f.price)}</span></button>`
    ).join('')

    // 流水
    const list = recs.slice().sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    $('todayCount').textContent = '共 ' + list.length + ' 笔'
    $('todayList').innerHTML = list.length
      ? list.map(r => recRowHTML(r)).join('')
      : `<div class="empty"><div class="empty-emoji">🥣</div><div class="empty-text">今天还没记账，第一笔是什么？</div></div>`

    // 本周
    const wk = DateU.weekDays(t)
    const wrecs = Store.range(wk[0], wk[6])
    const wst = dayStats(wrecs, s.budgetDay)
    const passed = wk.filter(d => d <= t).length || 1
    $('weekStrip').innerHTML =
      `<div class="ws-item"><div class="ws-num">¥${money(wst.amt)}</div><div class="ws-label">本周花销</div></div>` +
      `<div class="ws-sep"></div>` +
      `<div class="ws-item"><div class="ws-num">${wst.reward}<span class="ws-sub">/${s.rewardQuota}</span></div><div class="ws-label">本周好料</div></div>` +
      `<div class="ws-sep"></div>` +
      `<div class="ws-item"><div class="ws-num">${Math.round(sum(wrecs, 'kcal') / passed)}</div><div class="ws-label">日均热量</div></div>`
  }

  function recRowHTML(r) {
    const m = MEAL[r.meal] || MEAL.snack
    const emoji = r.isReward ? '🧋' : m.emoji
    const meta = m.label + (r.time ? ' · ' + r.time : '') + (r.kcal ? ' · ' + Math.round(r.kcal) + ' kcal' : '')
    const flag = r.isReward ? '<span class="reward-flag">好料</span>' : ''
    const attach = (r.photos && r.photos.length) ? ' 📎' : ''
    return `<button class="rec" data-act="edit" data-id="${r.id}" data-date="${r.date}">
      <span class="rec-emoji">${emoji}</span>
      <span class="rec-main"><span class="rec-name">${esc(r.name)}${flag}</span><span class="rec-meta">${meta}${attach}</span></span>
      <span class="rec-right"><span class="rec-amount">¥${money(r.price)}</span><span class="rec-arrow">›</span></span>
    </button>`
  }

  /* ============ 日历 ============ */
  function renderCalendar() {
    const s = Store.settings()
    if (!state.calY) {
      const d = new Date()
      state.calY = d.getFullYear(); state.calM = d.getMonth() + 1
    }
    const y = state.calY, m = state.calM
    const days = DateU.monthDays(y, m)
    const lead = DateU.weekdayMon(days[0])
    $('calTitle').textContent = y + ' 年 ' + m + ' 月'

    let html = ''
    for (let i = 0; i < lead; i++) html += '<div class="cell"></div>'
    const todayStr = DateU.today()
    days.forEach(d => {
      const recs = Store.byDate(d)
      const amt = sum(recs, 'price')
      const dot = dotClass(amt, s.budgetDay)
      const reward = recs.some(r => r.isReward)
      html += `<button class="cell" data-act="openDay" data-date="${d}">
        <span class="cell-inner ${d === todayStr ? 'today' : ''}">
          <span class="cell-day">${Number(d.slice(8))}</span>
          <span class="cell-marks">${dot ? '<i class="dot ' + dot + '"></i>' : ''}${reward ? '<b class="cup">🧋</b>' : ''}</span>
        </span></button>`
    })
    $('calGrid').innerHTML = html

    const st = dayStats(Store.range(days[0], days[days.length - 1]), s.budgetDay)
    $('calSum').innerHTML =
      `<div class="sum-item"><div class="sum-num">¥${money(st.amt)}</div><div class="sum-label">本月花销</div></div>` +
      `<div class="sum-item"><div class="sum-num">${st.reward} 次</div><div class="sum-label">本月好料</div></div>` +
      `<div class="sum-item"><div class="sum-num">${Math.round(st.kcal)}</div><div class="sum-label">本月热量</div></div>`
  }

  function openDay(dateStr) {
    const s = Store.settings()
    const recs = Store.byDate(dateStr)
    const st = dayStats(recs, s.budgetDay)
    state.dayDate = dateStr
    $('dayTitle').textContent = DateU.label(dateStr) + ' ' + DateU.cn(dateStr)
    $('daySub').textContent = '花销 ¥' + money(st.amt) + (st.kcal ? ' · ' + Math.round(st.kcal) + ' kcal' : '')

    let html = ''
    if (!recs.length) {
      html = '<div class="empty"><div class="empty-emoji">🌿</div><div class="empty-text">这天没记账，也没有好料</div></div>'
    } else {
      html = recs.slice().sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(r => recRowHTML(r)).join('')
      html += '<div class="ds-tip">' + (st.reward > 0
        ? '这天奖励了自己 ' + st.reward + ' 次，挺好的'
        : '这天没吃好料，忍住了 👍') + '</div>'
    }
    $('dayList').innerHTML = html
    showSheet('daySheet', 'dayMask')
  }

  /* ============ 报告 ============ */
  function renderReport() {
    const s = Store.settings()
    const isWeek = state.mode === 'week'
    $('weekChartCard').hidden = !isWeek
    $('monthHeatCard').hidden = isWeek
    $('weekRowsCard').hidden = isWeek
    document.querySelectorAll('.seg-item[data-act="mode"]').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode))

    if (isWeek) renderWeek(s)
    else renderMonth(s)

    const range = currentRange()
    const recs = Store.range(range.start, range.end)
    const st = dayStats(recs, s.budgetDay)
    const rangeDays = state.mode === 'week'
      ? range.days
      : DateU.monthDays(range.y, range.m)
    const inRangeDays = rangeDays
    const recorded = inRangeDays.filter(d => Store.byDate(d).length > 0).length
    const okDays = inRangeDays.filter(d => { const a = sum(Store.byDate(d), 'price'); return a > 0 && a <= s.budgetDay }).length
    const overDays = inRangeDays.filter(d => sum(Store.byDate(d), 'price') > s.budgetDay).length

    $('statsGrid').innerHTML = [
      ['¥' + money(st.amt), '总花销'],
      ['¥' + money(recorded ? st.amt / recorded : 0), '日均花销'],
      [okDays, '达标天数'],
      [overDays, '超标天数'],
      [st.reward, '好料次数'],
      [Math.round(recorded ? st.kcal / recorded : 0), '日均热量']
    ].map(x => `<div class="stat"><div class="stat-num">${x[0]}</div><div class="stat-label">${x[1]}</div></div>`).join('')

    let tip = '这段时间还没记账，记一笔就有报告了'
    if (recs.length) {
      tip = '共花 ¥' + money(st.amt) + '，日均 ¥' + money(recorded ? st.amt / recorded : 0) +
        '；达标 ' + okDays + ' 天，超标 ' + overDays + ' 天，好料 ' + st.reward + ' 次。'
      if (st.reward > s.rewardQuota * (isWeek ? 1 : 4)) tip += ' 好料有点多，下周收一收。'
      else if (overDays === 0) tip += ' 一天没超，稳。'
    }
    $('tipText').textContent = tip

    const ws = Store.weightsRange(range.start, range.end)
    const points = ws.map(w => ({ label: String(Number(w.date.slice(8))), value: Number(w.kg) }))
    let delta = ''
    if (ws.length >= 2) {
      const d = Number(ws[ws.length - 1].kg) - Number(ws[0].kg)
      delta = (d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + ' kg'
    }
    $('weightDelta').textContent = delta
    if (ws.length) $('weightInput').value = String(ws[ws.length - 1].kg)
    drawWeight(points)
  }

  function currentRange() {
    if (state.mode === 'week') {
      const start = DateU.shift(DateU.weekStart(DateU.today()), state.weekOffset * 7)
      return { start, end: DateU.shift(start, 6), days: DateU.weekDays(start) }
    }
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth() + state.monthOffset, 1)
    const y = base.getFullYear(), m = base.getMonth() + 1
    const days = DateU.monthDays(y, m)
    return { start: days[0], end: days[days.length - 1], days, y, m }
  }

  function renderWeek(s) {
    const range = currentRange()
    const days = range.days
    $('periodTitle').textContent = '本周'
    $('periodRange').textContent = DateU.shortLabel(days[0]) + ' - ' + DateU.shortLabel(days[6])

    const vals = days.map(d => sum(Store.byDate(d), 'price'))
    let maxAmt = s.budgetDay * 1.3
    vals.forEach(v => { if (v > maxAmt) maxAmt = v })
    const targetPct = Math.max(0, Math.min(100, (s.budgetDay / maxAmt) * 100))

    $('targetLine').style.bottom = targetPct + '%'
    $('targetLine').querySelector('span').textContent = '预算 ¥' + money(s.budgetDay)

    $('bars').innerHTML = vals.map(v =>
      `<div class="col"><div class="bar ${v > s.budgetDay ? 'over' : ''}" style="height:${v ? Math.max(2, Math.round(v / maxAmt * 100)) : 1}%"></div></div>`
    ).join('')
    $('barLabels').innerHTML = days.map(d => `<div class="col-label">${DateU.cnShort(d)}</div>`).join('')
  }

  function renderMonth(s) {
    const range = currentRange()
    const days = range.days
    const segs = []
    let cursor = 0
    while (cursor < days.length) {
      const ws = DateU.weekStart(days[cursor])
      const we = DateU.shift(ws, 6)
      const segStart = days[cursor] > ws ? days[cursor] : ws
      const segEnd = we > days[days.length - 1] ? days[days.length - 1] : we
      segs.push({ start: segStart, end: segEnd })
      cursor = days.indexOf(segEnd) + 1
    }
    const spanOf = seg => days.indexOf(seg.end) - days.indexOf(seg.start) + 1
    if (segs.length > 1 && spanOf(segs[0]) < 3) {
      segs[1].start = segs[0].start
      segs.shift()
    }
    if (segs.length > 1 && spanOf(segs[segs.length - 1]) < 3) {
      segs[segs.length - 2].end = segs[segs.length - 1].end
      segs.pop()
    }
    const rows = segs.map(seg => {
      const amt = sum(Store.range(seg.start, seg.end), 'price')
      return {
        label: DateU.shortLabel(seg.start) + '-' + DateU.shortLabel(seg.end),
        amt: money(amt),
        h: Math.min(100, Math.round(amt / (s.budgetDay * 7 || 1) * 100))
      }
    })

    $('periodTitle').textContent = range.y + ' 年 ' + range.m + ' 月'
    $('periodRange').textContent = days.length + ' 天'

    $('heatGrid').innerHTML = days.map(d => {
      const cls = dotClass(sum(Store.byDate(d), 'price'), s.budgetDay)
      return `<div class="heat-cell ${cls}">${Number(d.slice(8))}</div>`
    }).join('')

    $('weekRows').innerHTML = rows.map(r =>
      `<div class="wrow"><div class="wr-label">${r.label}</div><div class="wr-bar"><div class="wr-fill" style="width:${r.h}%"></div></div><div class="wr-amt">¥${r.amt}</div></div>`
    ).join('')
  }

  /* ============ 我的 ============ */
  function renderMine() {
    const s = Store.settings()
    $('mBudget').value = s.budgetDay
    $('mKcal').value = s.kcalTarget
    $('mQuota').value = s.rewardQuota
    $('mCutoff').value = String(s.cutoff)
    $('mName').value = s.nickname || ''
    $('mHeight').value = s.height
    $('mWeight').value = s.weight
    $('mAge').value = s.age
    document.querySelectorAll('.gchip').forEach(b => b.classList.toggle('on', b.dataset.g === s.gender))
    $('suggestKcal').textContent = suggestKcal(s)

    const favs = s.favs || []
    $('favEmpty').hidden = favs.length > 0
    $('favList').innerHTML = favs.map((f, i) =>
      `<div class="fav"><span class="fav-name">${esc(f.name)}</span><span class="fav-meta">¥${money(f.price)} · ${Math.round(num(f.kcal))} kcal</span><button class="fav-del" data-act="delFav" data-i="${i}">✕</button></div>`
    ).join('')
  }

  /* ============ tab ============ */
  function switchTab(name) {
    state.tab = name
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + name))
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name))
    $('fab').hidden = name !== 'today'
    renderTab(name)
    window.scrollTo(0, 0)
  }
  function renderTab(name) {
    if (name === 'today') renderToday()
    if (name === 'calendar') renderCalendar()
    if (name === 'report') renderReport()
    if (name === 'mine') renderMine()
  }
  function refresh() { renderTab(state.tab) }

  /* ============ 选项卡 ============ */
  function showSheet(sheetId, maskId) {
    $('entryMask').hidden = true
    $('dayMask').hidden = true
    $('entrySheet').classList.remove('show')
    $('daySheet').classList.remove('show')
    $(maskId).hidden = false
    $(sheetId).classList.add('show')
  }
  function hideSheets() {
    $('entryMask').hidden = true
    $('dayMask').hidden = true
    $('entrySheet').classList.remove('show')
    $('daySheet').classList.remove('show')
  }

  /* ============ 记一笔 ============ */
  function openEntry(opts) {
    const s = Store.settings()
    opts = opts || {}
    state.editing = opts.record || null
    state.preset = opts.preset || ''
    state.pendingDate = opts.date || DateU.today()
    state.entryMode = 'single'
    state.photos = []

    $('entryTitle').textContent = state.editing ? '编辑这一笔' : '记一笔'
    $('entryDelete').hidden = !state.editing
    $('entrySave').textContent = state.editing ? '保存' : '存进去'
    setEntryMode('single')

    if (state.editing) {
      $('fName').value = state.editing.name || ''
      $('fPrice').value = state.editing.price || ''
      $('fKcal').value = state.editing.kcal || ''
      $('fNote').value = state.editing.note || ''
      $('fTime').value = state.editing.time || DateU.nowTime()
      $('fReward').checked = !!state.editing.isReward
      state.formMeal = state.editing.meal || 'lunch'
      state.formReward = !!state.editing.isReward
      state.formMood = state.editing.mood || ''
      const ids = state.editing.photos || []
      Promise.all(ids.map(id => Store.getPhoto(id))).then(datas => {
        state.photos = ids.map((id, i) => ({ id, data: datas[i] || '' })).filter(p => p.data)
        renderPhotos()
      })
    } else {
      $('fName').value = ''
      $('fPrice').value = ''
      $('fKcal').value = ''
      $('fNote').value = ''
      $('fTime').value = DateU.nowTime()
      $('fReward').checked = state.preset === 'reward'
      state.formReward = state.preset === 'reward'
      state.formMood = ''
      state.formMeal = state.preset === 'reward' ? 'snack' : guessMeal()
      renderPhotos()
    }

    updateMealChips('fMeals', state.formMeal)
    updateMoodChips()
    $('moodField').hidden = !state.formReward
    $('foodPop').hidden = true
    $('batchText').value = ''
    state.batchRows = []
    state.batchMeal = 'lunch'
    updateMealChips('bMeals', 'lunch')
    $('batchRows').innerHTML = ''
    $('entrySheet').querySelector('.seg').style.display = state.editing ? 'none' : ''

    showSheet('entrySheet', 'entryMask')
  }

  function guessMeal() {
    const h = DateU.nowHour()
    if (h < 10) return 'breakfast'
    if (h < 15) return 'lunch'
    if (h < 20) return 'dinner'
    return 'snack'
  }

  function setEntryMode(mode) {
    state.entryMode = mode
    $('singlePane').hidden = mode !== 'single'
    $('batchPane').hidden = mode === 'single'
    document.querySelectorAll('.seg-item[data-act="entryMode"]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode))
    $('entrySave').textContent = state.editing ? '保存' : (mode === 'single' ? '存进去' : '全部入账')
  }

  function updateMealChips(containerId, key) {
    document.querySelectorAll('#' + containerId + ' .chip').forEach(c => c.classList.toggle('on', c.dataset.k === key))
  }
  function updateMoodChips() {
    document.querySelectorAll('#fMoods .chip').forEach(c => c.classList.toggle('on', c.dataset.m === state.formMood))
  }

  function renderPhotos() {
    const box = $('fPhotos')
    box.innerHTML = state.photos.map((p, i) =>
      `<span class="photo"><img src="${p.data}" data-act="viewPhoto" data-i="${i}" alt=""><button class="photo-del" data-act="delPhoto" data-i="${i}">✕</button></span>`
    ).join('') + (state.photos.length < 3 ? '<button class="photo-add" data-act="addPhoto">＋</button>' : '')
  }

  function saveEntry() {
    if (state.entryMode === 'batch') return saveBatch()
    const name = $('fName').value.trim()
    if (!name) return toast('先写吃了什么')
    const s = Store.settings()
    const rec = {
      id: state.editing ? state.editing.id : 'r' + Date.now() + Math.floor(Math.random() * 1000),
      date: DateU.effDate(state.pendingDate, s.cutoff || 4),
      time: $('fTime').value || DateU.nowTime(),
      meal: state.formMeal,
      name: name,
      price: num($('fPrice').value),
      kcal: num($('fKcal').value),
      isReward: $('fReward').checked,
      mood: $('fReward').checked ? state.formMood : '',
      note: $('fNote').value.trim(),
      photos: state.photos.map(p => p.id),
      createdAt: Date.now()
    }
    const writes = state.photos.map(p => Store.putPhoto(p.id, p.data))
    Promise.all(writes).then(() => {
      if (state.editing) Store.updateRecord(rec)
      else Store.addRecord(rec)
      hideSheets()
      toast('记上了')
      refresh()
    })
  }

  function saveBatch() {
    if (!state.batchRows.length) return toast('先解析成清单')
    const s = Store.settings()
    const date = DateU.effDate(state.pendingDate, s.cutoff || 4)
    state.batchRows.forEach((r, i) => {
      if (!r.name) return
      Store.addRecord({
        id: 'r' + Date.now() + i + Math.floor(Math.random() * 1000),
        date: date,
        time: DateU.nowTime(),
        meal: state.batchMeal,
        name: r.name,
        price: num(r.price),
        kcal: num(r.kcal),
        isReward: false,
        mood: '',
        note: r.qty && r.unit && Number(r.qty) !== 1 ? r.qty + r.unit : '',
        photos: [],
        createdAt: Date.now()
      })
    })
    hideSheets()
    toast('记了 ' + state.batchRows.length + ' 笔')
    refresh()
  }

  function renderBatchRows() {
    const rows = state.batchRows
    if (!rows.length) { $('batchRows').innerHTML = ''; return }
    $('batchRows').innerHTML =
      '<div class="brow-head"><span>名称</span><span>金额</span><span>热量</span><span></span></div>' +
      rows.map((r, i) =>
        `<div class="brow">
          <input class="bname" value="${esc(r.name)}" data-i="${i}" data-k="name">
          <input class="bnum" type="number" inputmode="decimal" value="${r.price || ''}" placeholder="¥" data-i="${i}" data-k="price">
          <input class="bnum" type="number" inputmode="decimal" value="${r.kcal || ''}" placeholder="kcal" data-i="${i}" data-k="kcal">
          <button class="bdel" data-act="delRow" data-i="${i}">✕</button>
        </div>`).join('') +
      `<div class="batch-tip">共 ${rows.length} 条，确认后一起入账</div>`
  }

  /* ============ 图片 ============ */
  let photoInput = null
  function pickPhoto() {
    if (state.photos.length >= 3) return toast('最多 3 张')
    if (!photoInput) {
      photoInput = document.createElement('input')
      photoInput.type = 'file'
      photoInput.accept = 'image/*'
      photoInput.multiple = true
      photoInput.style.display = 'none'
      document.body.appendChild(photoInput)
      photoInput.addEventListener('change', onPhotoChange)
    }
    photoInput.value = ''
    photoInput.click()
  }

  function onPhotoChange() {
    const files = Array.from(photoInput.files || []).slice(0, 3 - state.photos.length)
    files.forEach(file => {
      compress(file).then(data => {
        if (!data) return
        const id = 'p' + Date.now() + Math.floor(Math.random() * 1000)
        state.photos.push({ id, data })
        Store.putPhoto(id, data)
        renderPhotos()
      })
    })
  }

  function compress(file) {
    return new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = e => {
        const img = new Image()
        img.onload = () => {
          const maxSide = 900
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
          const w = Math.round(img.width * scale), h = Math.round(img.height * scale)
          const cv = document.createElement('canvas')
          cv.width = w; cv.height = h
          cv.getContext('2d').drawImage(img, 0, 0, w, h)
          resolve(cv.toDataURL('image/jpeg', 0.62))
        }
        img.onerror = () => resolve(null)
        img.src = e.target.result
      }
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(file)
    })
  }

  function viewPhoto(i) {
    const p = state.photos[i]
    if (!p) return
    $('viewerImg').src = p.data
    $('viewer').hidden = false
  }

  function openSavedPhoto(date, id) {
    const recs = Store.byDate(date)
    const r = recs.find(x => x.id === id)
    if (!r || !r.photos || !r.photos.length) return
    Store.getPhoto(r.photos[0]).then(d => {
      if (!d) return toast('图片找不到了')
      $('viewerImg').src = d
      $('viewer').hidden = false
    })
  }

  /* ============ 设置 ============ */
  function saveSettings() {
    const patch = {
      budgetDay: num($('mBudget').value) || 50,
      kcalTarget: num($('mKcal').value) || 1500,
      rewardQuota: num($('mQuota').value),
      cutoff: Number($('mCutoff').value) || 0,
      nickname: $('mName').value.trim(),
      height: num($('mHeight').value) || 165,
      weight: num($('mWeight').value) || 58,
      age: num($('mAge').value) || 28
    }
    Store.saveSettings(patch)
    toast('存好了')
    renderMine()
  }

  /* ============ 数据 ============ */
  function exportData() {
    const data = Store.exportAll()
    const text = JSON.stringify(data, null, 2)
    showTextModal('备份数据', text, '复制', () => {
      copyText(text)
      toast('已复制，粘到备忘录里存好')
    })
  }

  function importData() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json,text/plain'
    input.style.display = 'none'
    document.body.appendChild(input)
    input.addEventListener('change', () => {
      const f = input.files && input.files[0]
      if (!f) return
      const reader = new FileReader()
      reader.onload = e => {
        doImport(String(e.target.result))
      }
      reader.readAsText(f)
      setTimeout(() => input.remove(), 100)
    })
    input.click()
  }

  function doImport(text) {
    let data
    try { data = JSON.parse(text) } catch (e) { return toast('这不是备份文件') }
    if (!data || !data.records) return toast('这不是备份文件')
    const overwrite = confirm('点“确定”覆盖现有数据，点“取消”合并导入')
    try {
      Store.importAll(data, !overwrite)
      toast('导入好了')
      renderMine(); renderToday()
    } catch (e) {
      toast('导入失败')
    }
  }

  function clearData() {
    if (!confirm('清空所有记账？设置会保留，记账和体重会删除，无法恢复。\n建议先导出备份。')) return
    Store.clearAll()
    toast('清空了')
    renderMine()
  }

  function copyText(text) {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try { document.execCommand('copy') } catch (e) {}
    ta.remove()
  }

  function showTextModal(title, text, btnText, onBtn) {
    const wrap = document.createElement('div')
    wrap.style.cssText = 'position:fixed;inset:0;z-index:1400;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px'
    wrap.innerHTML = `<div style="background:#fff;border-radius:16px;padding:14px;width:100%;max-width:520px">
        <div style="font-size:15px;font-weight:700;margin-bottom:8px">${esc(title)}</div>
        <textarea style="width:100%;height:240px;border:1px solid #eee;border-radius:10px;padding:8px;font-size:12px;line-height:1.5;box-sizing:border-box"></textarea>
        <div style="display:flex;gap:8px;margin-top:10px">
          <button class="btn-ghost" style="flex:1">关闭</button>
          <button class="btn-primary" style="flex:1;height:42px">${esc(btnText)}</button>
        </div>
      </div>`
    wrap.querySelector('textarea').value = text
    wrap.querySelector('.btn-ghost').addEventListener('click', () => wrap.remove())
    wrap.querySelector('.btn-primary').addEventListener('click', () => { onBtn(); wrap.remove() })
    document.body.appendChild(wrap)
    wrap.querySelector('textarea').focus()
  }

  /* ============ 点击总入口 ============ */
  document.addEventListener('click', function (e) {
    const t = e.target.closest('[data-act]')
    const tabBtn = e.target.closest('.tab')
    if (tabBtn) return switchTab(tabBtn.dataset.tab)
    if (!t) {
      if (e.target.id === 'entryMask' || e.target.id === 'dayMask') hideSheets()
      return
    }
    const act = t.dataset.act

    switch (act) {
      case 'openEntry': openEntry({ date: DateU.today() }); break
      case 'reward': openEntry({ date: DateU.today(), preset: 'reward' }); break
      case 'closeEntry': hideSheets(); break
      case 'closeDay': hideSheets(); break
      case 'edit': {
        const date = t.dataset.date, id = t.dataset.id
        const rec = Store.byDate(date).find(r => r.id === id)
        if (rec) openEntry({ record: rec, date: rec.date })
        break
      }
      case 'quickAdd': {
        const s = Store.settings()
        const f = (s.favs || [])[Number(t.dataset.i)]
        if (!f) break
        Store.addRecord({
          id: 'r' + Date.now(), date: DateU.effDate(DateU.today(), s.cutoff || 4), time: DateU.nowTime(),
          meal: f.meal || 'snack', name: f.name, price: num(f.price), kcal: num(f.kcal),
          isReward: false, mood: '', note: '', photos: [], createdAt: Date.now()
        })
        toast('记上了'); refresh()
        break
      }
      case 'meal': state.formMeal = t.dataset.k; updateMealChips('fMeals', state.formMeal); break
      case 'bmeal': state.batchMeal = t.dataset.k; updateMealChips('bMeals', state.batchMeal); break
      case 'mood': state.formMood = t.dataset.m; updateMoodChips(); break
      case 'entryMode': setEntryMode(t.dataset.mode); break
      case 'saveEntry': saveEntry(); break
      case 'deleteRecord': {
        const rec = state.editing
        if (!rec) break
        if (!confirm('删掉这一笔？')) break
        Store.deleteRecord(rec.id, rec.date)
        if (rec.photos) rec.photos.forEach(id => Store.delPhoto(id))
        hideSheets(); toast('删掉了'); refresh()
        break
      }
      case 'parseBatch': {
        const text = $('batchText').value
        if (!text.trim()) { toast('先粘贴点内容'); break }
        const rows = Food.parseText(text)
        if (!rows.length) { toast('没拆出来，换个写法试试'); break }
        state.batchRows = rows
        renderBatchRows()
        break
      }
      case 'delRow':
        state.batchRows.splice(Number(t.dataset.i), 1)
        renderBatchRows()
        break
      case 'prevMonth': {
        let m = state.calM - 1, y = state.calY
        if (m < 1) { m = 12; y-- }
        state.calY = y; state.calM = m
        renderCalendar(); break
      }
      case 'nextMonth': {
        let m = state.calM + 1, y = state.calY
        if (m > 12) { m = 1; y++ }
        state.calY = y; state.calM = m
        renderCalendar(); break
      }
      case 'backMonth': {
        const d = new Date()
        state.calY = d.getFullYear(); state.calM = d.getMonth() + 1
        renderCalendar(); break
      }
      case 'openDay': openDay(t.dataset.date); break
      case 'addForDay': openEntry({ date: state.dayDate }); break
      case 'mode': state.mode = t.dataset.mode; renderReport(); break
      case 'shift':
        if (state.mode === 'week') state.weekOffset += Number(t.dataset.dir)
        else state.monthOffset += Number(t.dataset.dir)
        renderReport(); break
      case 'backPeriod': state.weekOffset = 0; state.monthOffset = 0; renderReport(); break
      case 'saveWeight': {
        const v = num($('weightInput').value)
        if (!v || v < 25 || v > 200) { toast('填 25-200 之间的数'); break }
        Store.saveWeight(DateU.today(), Math.round(v * 10) / 10)
        toast('记上了'); renderReport()
        break
      }
      case 'gender':
        document.querySelectorAll('.gchip').forEach(b => b.classList.toggle('on', b === t))
        $('suggestKcal').textContent = suggestKcal({
          weight: $('mWeight').value, height: $('mHeight').value,
          age: $('mAge').value, gender: t.dataset.g
        })
        break
      case 'applySuggest': {
        const g = document.querySelector('.gchip.on')
        const v = suggestKcal({
          weight: $('mWeight').value, height: $('mHeight').value,
          age: $('mAge').value, gender: g ? g.dataset.g : 'f'
        })
        $('mKcal').value = v
        Store.saveSettings({ kcalTarget: v })
        toast('已设为 ' + v + ' kcal')
        break
      }
      case 'saveSettings': saveSettings(); break
      case 'favMeal':
        document.querySelectorAll('#newFavMeals .chip').forEach(c => c.classList.toggle('on', c === t))
        break
      case 'addFav': {
        const name = $('newFavName').value.trim()
        if (!name) { toast('先写名称'); break }
        const s = Store.settings()
        const mealBtn = document.querySelector('#newFavMeals .chip.on')
        const list = (s.favs || []).concat([{
          name, price: num($('newFavPrice').value), kcal: num($('newFavKcal').value),
          meal: mealBtn ? mealBtn.dataset.k : 'snack'
        }])
        Store.saveSettings({ favs: list })
        $('newFavName').value = ''; $('newFavPrice').value = ''; $('newFavKcal').value = ''
        toast('加好了'); renderMine()
        break
      }
      case 'delFav': {
        const s = Store.settings()
        const list = (s.favs || []).slice()
        list.splice(Number(t.dataset.i), 1)
        Store.saveSettings({ favs: list })
        renderMine(); break
      }
      case 'exportData': exportData(); break
      case 'importData': importData(); break
      case 'clearData': clearData(); break
      case 'addPhoto': pickPhoto(); break
      case 'delPhoto': {
        const i = Number(t.dataset.i)
        const p = state.photos[i]
        if (p) { Store.delPhoto(p.id); state.photos.splice(i, 1); renderPhotos() }
        break
      }
      case 'viewPhoto': viewPhoto(Number(t.dataset.i)); break
      case 'closeViewer': $('viewer').hidden = true; break
      default: break
    }
  })

  /* ============ 输入联动 ============ */
  $('fName').addEventListener('input', function () {
    const q = this.value.trim()
    const pop = $('foodPop')
    if (!q) { pop.hidden = true; return }
    const list = Food.search(q)
    if (!list.length) { pop.hidden = true; return }
    pop.innerHTML = list.map((f, i) =>
      `<button class="food-item" data-food="${i}"><span class="food-name">${esc(f.name)}</span><span class="food-meta">${f.unit} · ${f.kcal} kcal · ¥${f.price}</span></button>`
    ).join('')
    pop.hidden = false
    pop.dataset.list = JSON.stringify(list)
  })

  $('foodPop').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-food]')
    if (!btn) return
    const list = JSON.parse(this.dataset.list || '[]')
    const f = list[Number(btn.dataset.food)]
    if (f) {
      $('fName').value = f.name
      $('fKcal').value = f.kcal || ''
      if (!$('fPrice').value) $('fPrice').value = f.price || ''
      if (f.cat === '好料') { $('fReward').checked = true; state.formReward = true; $('moodField').hidden = false }
    }
    this.hidden = true
  })

  $('fReward').addEventListener('change', function () {
    state.formReward = this.checked
    $('moodField').hidden = !this.checked
    if (!this.checked) { state.formMood = ''; updateMoodChips() }
  })

  $('batchRows').addEventListener('input', function (e) {
    const inp = e.target
    if (!inp.dataset || inp.dataset.i === undefined) return
    const row = state.batchRows[Number(inp.dataset.i)]
    if (row) row[inp.dataset.k] = inp.value
  })

  $('fName').addEventListener('blur', function () {
    setTimeout(() => { $('foodPop').hidden = true }, 150)
  })

  window.addEventListener('resize', function () {
    if (state.tab === 'today') {
      const s = Store.settings()
      drawRing(dayStats(Store.byDate(DateU.today()), s.budgetDay).amt, s.budgetDay)
    }
    if (state.tab === 'report' && state.mode === 'week') renderReport()
  })

  /* ============ 安卓返回键 ============ */
  function onBack() {
    if (!$('viewer').hidden) { $('viewer').hidden = true; return }
    if ($('entrySheet').classList.contains('show') || $('daySheet').classList.contains('show')) { hideSheets(); return }
    if (window.plus) plus.runtime.quit()
  }
  function bindBack() {
    if (bindBack.done || !window.plus) return
    bindBack.done = true
    plus.key.addEventListener('backbutton', onBack)
  }
  document.addEventListener('plusready', bindBack)
  bindBack()

  /* ============ 安卓返回键（原生壳调用） ============ */
  window.__onAndroidBack = function () {
    if (!$('viewer').hidden) { $('viewer').hidden = true; return 'closed' }
    if ($('entrySheet').classList.contains('show') || $('daySheet').classList.contains('show')) { hideSheets(); return 'closed' }
    return 'exit'
  }

  /* ============ 启动 ============ */
  switchTab('today')
  renderMine()
  if (window.plus) {
    try {
      plus.navigator.setStatusBarStyle('dark')
      plus.navigator.setStatusBarBackground('#FFF8F2')
    } catch (e) {}
  }
})()
