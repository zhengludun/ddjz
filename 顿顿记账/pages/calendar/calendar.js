const store = require('../../utils/store.js')
const calc = require('../../utils/calc.js')
const dt = require('../../utils/date.js')
const meta = require('../../utils/meta.js')

Page({
  data: {
    y: 0,
    m: 0,
    monthLabel: '',
    monthAmount: '0',
    monthReward: 0,
    monthKcal: 0,
    cells: [],
    weekHead: ['一', '二', '三', '四', '五', '六', '日'],
    dayPopup: false,
    dayDate: '',
    dayLabel: '',
    dayRecords: [],
    dayAmount: '0',
    dayKcal: 0,
    dayReward: 0,
    dayTip: '',
    sheetVisible: false,
    editing: null,
    pendingDate: '',
    settings: {},
    budget: 50,
    todayStr: ''
  },

  onLoad() {
    const d = new Date()
    this.setData({ y: d.getFullYear(), m: d.getMonth() + 1 })
  },

  onShow() {
    this.build()
  },

  build() {
    if (!this.data.y) return
    const s = store.settings()
    const y = this.data.y
    const m = this.data.m
    const days = dt.monthDays(y, m)
    const firstWeekday = dt.weekdayMon(days[0])
    const cells = []

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ key: 'b' + i, blank: true })
    }
    days.forEach(ds => {
      const recs = store.byDate(ds)
      const amt = calc.sum(recs, 'price')
      cells.push({
        key: ds,
        day: Number(ds.slice(8)),
        date: ds,
        dot: calc.dotClass(amt, s.budgetDay),
        reward: recs.some(r => r.isReward),
        today: ds === dt.today()
      })
    })

    const st = calc.dayStats(store.range(days[0], days[days.length - 1]), s.budgetDay)

    this.setData({
      monthLabel: y + ' 年 ' + m + ' 月',
      monthAmount: calc.money(st.amt),
      monthReward: st.reward,
      monthKcal: Math.round(st.kcal),
      cells: cells,
      settings: s,
      budget: s.budgetDay,
      todayStr: dt.today()
    })

    if (this.data.dayPopup) this.refreshDay(this.data.dayDate)
  },

  refreshDay(dateStr) {
    const recs = store.byDate(dateStr).map(r => meta.decorate(r))
    const st = calc.dayStats(recs, this.data.budget)
    let tip = ''
    if (st.reward > 0) tip = '这天奖励了自己 ' + st.reward + ' 次，挺好的'
    else if (recs.length) tip = '这天没吃好料，忍住了 👍'
    this.setData({
      dayRecords: recs,
      dayAmount: calc.money(st.amt),
      dayKcal: Math.round(st.kcal),
      dayReward: st.reward,
      dayTip: tip
    })
  },

  prev() {
    let y = this.data.y
    let m = this.data.m - 1
    if (m < 1) {
      m = 12
      y = y - 1
    }
    this.setData({ y: y, m: m, dayPopup: false }, () => this.build())
  },

  next() {
    let y = this.data.y
    let m = this.data.m + 1
    if (m > 12) {
      m = 1
      y = y + 1
    }
    this.setData({ y: y, m: m, dayPopup: false }, () => this.build())
  },

  backToday() {
    const d = new Date()
    this.setData({ y: d.getFullYear(), m: d.getMonth() + 1, dayPopup: false }, () => this.build())
  },

  openDay(e) {
    const c = this.data.cells[e.currentTarget.dataset.index]
    if (!c || c.blank) return
    this.setData({ dayPopup: true, dayDate: c.date, dayLabel: dt.label(c.date) + ' ' + dt.cn(c.date) })
    this.refreshDay(c.date)
  },

  closeDay() {
    this.setData({ dayPopup: false })
  },

  addForDay() {
    this.setData({ sheetVisible: true, editing: null, pendingDate: this.data.dayDate })
  },

  editFromDay(e) {
    const rec = this.data.dayRecords[e.currentTarget.dataset.index]
    this.setData({ sheetVisible: true, editing: rec, pendingDate: rec.date })
  },

  onSheetClose() {
    this.setData({ sheetVisible: false, editing: null })
  },

  onSaved() {
    this.setData({ sheetVisible: false, editing: null })
    this.build()
  }
})
