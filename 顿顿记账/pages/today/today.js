const store = require('../../utils/store.js')
const calc = require('../../utils/calc.js')
const dt = require('../../utils/date.js')
const meta = require('../../utils/meta.js')

Page({
  data: {
    dateStr: '',
    dateLabel: '',
    amount: 0,
    budget: 50,
    kcal: 0,
    kcalTarget: 1500,
    leftText: '',
    over: false,
    records: [],
    favs: [],
    weekAmount: '0',
    weekReward: 0,
    todayReward: 0,
    presetReward: false,
    rewardQuota: 2,
    kcalAvg: 0,
    sheetVisible: false,
    editing: null,
    pendingDate: '',
    settings: {}
  },

  onShow() {
    this.load()
  },

  load() {
    const s = store.settings()
    const t = dt.today()
    const recs = store.byDate(t)
    const st = calc.dayStats(recs, s.budgetDay)

    const wk = dt.weekDays(t)
    const wrecs = store.range(wk[0], wk[6])
    const wst = calc.dayStats(wrecs, s.budgetDay)
    const passed = wk.filter(d => d <= t).length || 1

    const list = recs
      .slice()
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
      .map(r => meta.decorate(r))

    this.setData({
      dateStr: t,
      dateLabel: dt.label(t) + ' ' + dt.cn(t),
      amount: calc.money(st.amt) * 1,
      budget: s.budgetDay,
      kcal: Math.round(st.kcal),
      kcalTarget: s.kcalTarget,
      leftText: st.amt > s.budgetDay
        ? '超出 ¥' + calc.money(st.amt - s.budgetDay)
        : '还能花 ¥' + calc.money(s.budgetDay - st.amt),
      over: st.amt > s.budgetDay,
      records: list,
      favs: s.favs || [],
      weekAmount: calc.money(wst.amt),
      weekReward: wst.reward,
      todayReward: st.reward,
      rewardQuota: s.rewardQuota,
      kcalAvg: Math.round(calc.sum(wrecs, 'kcal') / passed),
      settings: s
    })
  },

  openSheet() {
    this.setData({ sheetVisible: true, editing: null, pendingDate: this.data.dateStr, presetReward: false })
  },

  addReward() {
    this.setData({ sheetVisible: true, editing: null, pendingDate: this.data.dateStr, presetReward: true })
  },

  editRecord(e) {
    const rec = this.data.records[e.currentTarget.dataset.index]
    this.setData({ sheetVisible: true, editing: rec, pendingDate: rec.date, presetReward: false })
  },

  quickAdd(e) {
    const f = this.data.favs[e.currentTarget.dataset.index]
    if (!f) return
    const s = this.data.settings
    store.addRecord({
      id: 'r' + Date.now() + Math.floor(Math.random() * 1000),
      date: dt.effDate(this.data.dateStr, s.cutoff || 4),
      time: dt.nowTime(),
      meal: f.meal || 'snack',
      name: f.name,
      price: Number(f.price) || 0,
      kcal: Number(f.kcal) || 0,
      isReward: false,
      mood: '',
      note: '',
      photos: [],
      createdAt: Date.now()
    })
    wx.showToast({ title: '记上了', icon: 'success' })
    this.load()
  },

  onSheetClose() {
    this.setData({ sheetVisible: false, editing: null, presetReward: false })
  },

  onSaved() {
    this.setData({ sheetVisible: false, editing: null, presetReward: false })
    this.load()
  },

  goCalendar() {
    wx.switchTab({ url: '/pages/calendar/calendar' })
  },

  onShareAppMessage() {
    return {
      title: '今天花销 ¥' + this.data.amount + '，热量 ' + this.data.kcal + ' kcal，顿顿记账第 ' + this.data.records.length + ' 笔',
      path: '/pages/today/today'
    }
  },

  onShareTimeline() {
    return {
      title: '好好吃饭，也好好记账'
    }
  }
})
