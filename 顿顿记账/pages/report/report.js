const store = require('../../utils/store.js')
const calc = require('../../utils/calc.js')
const dt = require('../../utils/date.js')

Page({
  data: {
    mode: 'week',
    weekOffset: 0,
    monthOffset: 0,
    title: '',
    rangeText: '',
    bars: [],
    barTarget: 0,
    budget: 50,
    stats: {},
    tip: '',
    heat: [],
    weekRows: [],
    weightPoints: [],
    weightInput: '',
    weightDelta: '',
    settings: {}
  },

  onShow() {
    this.build()
  },

  switchMode(e) {
    const m = e.currentTarget.dataset.mode
    if (m === this.data.mode) return
    this.setData({ mode: m }, () => this.build())
  },

  shift(e) {
    const dir = Number(e.currentTarget.dataset.dir)
    if (this.data.mode === 'week') {
      this.setData({ weekOffset: this.data.weekOffset + dir }, () => this.build())
    } else {
      this.setData({ monthOffset: this.data.monthOffset + dir }, () => this.build())
    }
  },

  backToday() {
    this.setData({ weekOffset: 0, monthOffset: 0 }, () => this.build())
  },

  build() {
    const s = store.settings()
    this.setData({ settings: s, budget: s.budgetDay })
    if (this.data.mode === 'week') this.buildWeek(s)
    else this.buildMonth(s)
  },

  buildWeek(s) {
    const today = dt.today()
    const start = dt.shift(dt.weekStart(today), this.data.weekOffset * 7)
    const days = dt.weekDays(start)
    const budget = s.budgetDay

    const vals = days.map(d => calc.sum(store.byDate(d), 'price'))
    let maxAmt = budget * 1.3
    vals.forEach(v => { if (v > maxAmt) maxAmt = v })

    const bars = days.map((d, i) => ({
      label: dt.cnShort(d),
      value: vals[i],
      h: vals[i] ? Math.max(8, Math.round((vals[i] / maxAmt) * 100)) : 3,
      over: vals[i] > budget
    }))

    const recs = store.range(days[0], days[6])
    const st = calc.dayStats(recs, budget)
    const recorded = days.filter(d => store.byDate(d).length > 0).length
    const okDays = days.filter(d => {
      const a = calc.sum(store.byDate(d), 'price')
      return a > 0 && a <= budget
    }).length
    const overDays = days.filter(d => calc.sum(store.byDate(d), 'price') > budget).length

    let tip = '这周还没记账，记一笔就有报告了'
    if (recs.length) {
      tip = '这周共花 ¥' + calc.money(st.amt) + '，日均 ¥' + calc.money(recorded ? st.amt / recorded : 0) +
        '；达标 ' + okDays + ' 天，超标 ' + overDays + ' 天，好料 ' + st.reward + ' 次。'
      if (st.reward > s.rewardQuota) tip += ' 好料超额了，下周收一收。'
      else if (overDays === 0) tip += ' 这周一天没超，稳。'
    }

    const weights = store.weightsRange(days[0], days[6])
    const weightPoints = weights.map(w => ({ label: String(Number(w.date.slice(8))), value: Number(w.kg) }))
    let weightDelta = ''
    if (weights.length >= 2) {
      const d = Number(weights[weights.length - 1].kg) - Number(weights[0].kg)
      weightDelta = (d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + ' kg'
    }

    this.setData({
      title: '本周',
      rangeText: dt.shortLabel(days[0]) + ' - ' + dt.shortLabel(days[6]),
      bars: bars,
      barTarget: Math.round((budget / maxAmt) * 100),
      stats: {
        total: calc.money(st.amt),
        avg: calc.money(recorded ? st.amt / recorded : 0),
        ok: okDays,
        over: overDays,
        reward: st.reward,
        kcal: Math.round(calc.sum(recs, 'kcal')),
        kcalAvg: Math.round(recorded ? calc.sum(recs, 'kcal') / recorded : 0)
      },
      tip: tip,
      weekRows: [],
      heat: [],
      weightPoints: weightPoints,
      weightDelta: weightDelta,
      weightInput: this.data.weightInput || (weights.length ? String(weights[weights.length - 1].kg) : '')
    })
  },

  buildMonth(s) {
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth() + this.data.monthOffset, 1)
    const y = base.getFullYear()
    const m = base.getMonth() + 1
    const days = dt.monthDays(y, m)
    const budget = s.budgetDay

    const heat = days.map(d => {
      const a = calc.sum(store.byDate(d), 'price')
      return { key: d, day: Number(d.slice(8)), cls: calc.dotClass(a, budget) }
    })

    const recs = store.range(days[0], days[days.length - 1])
    const st = calc.dayStats(recs, budget)
    const recorded = days.filter(d => store.byDate(d).length > 0).length
    const okDays = days.filter(d => {
      const a = calc.sum(store.byDate(d), 'price')
      return a > 0 && a <= budget
    }).length
    const overDays = days.filter(d => calc.sum(store.byDate(d), 'price') > budget).length

    // 按周汇总
    const rows = []
    let cursor = 0
    while (cursor < days.length) {
      const ws = dt.weekStart(days[cursor])
      const we = dt.shift(ws, 6)
      const segStart = days[cursor] > ws ? days[cursor] : ws
      const segEnd = we > days[days.length - 1] ? days[days.length - 1] : we
      const amt = calc.sum(store.range(segStart, segEnd), 'price')
      rows.push({ label: dt.shortLabel(segStart) + '-' + dt.shortLabel(segEnd), amt: calc.money(amt), h: Math.min(100, Math.round((amt / (budget * 7 || 1)) * 100)) })
      const idx = days.findIndex(d => d === segEnd)
      cursor = idx + 1
    }

    let tip = '这个月还没记账，记一笔就有报告了'
    if (recs.length) {
      tip = '本月共花 ¥' + calc.money(st.amt) + '，日均 ¥' + calc.money(recorded ? st.amt / recorded : 0) +
        '；达标 ' + okDays + ' 天，超标 ' + overDays + ' 天，好料 ' + st.reward + ' 次。'
      if (st.reward > s.rewardQuota * 4) tip += ' 这个月奖励有点多，下月换成别的奖励试试。'
    }

    const weights = store.weightsRange(days[0], days[days.length - 1])
    const weightPoints = weights.map(w => ({ label: String(Number(w.date.slice(8))), value: Number(w.kg) }))
    let weightDelta = ''
    if (weights.length >= 2) {
      const d = Number(weights[weights.length - 1].kg) - Number(weights[0].kg)
      weightDelta = (d > 0 ? '+' : '') + (Math.round(d * 10) / 10) + ' kg'
    }

    this.setData({
      title: y + ' 年 ' + m + ' 月',
      rangeText: days.length + ' 天',
      bars: [],
      heat: heat,
      weekRows: rows,
      stats: {
        total: calc.money(st.amt),
        avg: calc.money(recorded ? st.amt / recorded : 0),
        ok: okDays,
        over: overDays,
        reward: st.reward,
        kcal: Math.round(calc.sum(recs, 'kcal')),
        kcalAvg: Math.round(recorded ? calc.sum(recs, 'kcal') / recorded : 0)
      },
      tip: tip,
      weightPoints: weightPoints,
      weightDelta: weightDelta,
      weightInput: this.data.weightInput || (weights.length ? String(weights[weights.length - 1].kg) : '')
    })
  },

  onWeightInput(e) {
    this.setData({ weightInput: e.detail.value })
  },

  saveWeight() {
    const v = parseFloat(this.data.weightInput)
    if (!v || v < 25 || v > 200) {
      wx.showToast({ title: '填个体重 25-200 之间', icon: 'none' })
      return
    }
    store.saveWeight(dt.today(), Math.round(v * 10) / 10)
    wx.showToast({ title: '记上了', icon: 'success' })
    this.build()
  },

  onShareAppMessage() {
    return {
      title: this.data.title + '花销 ¥' + (this.data.stats.total || 0) + '，好料 ' + (this.data.stats.reward || 0) + ' 次'
    }
  }
})
