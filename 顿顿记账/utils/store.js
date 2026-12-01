const dt = require('./date.js')

const SET_KEY = 'dd_settings'
const DEFAULT = {
  budgetDay: 50,
  kcalTarget: 1500,
  rewardQuota: 2,
  cutoff: 4,
  height: 165,
  weight: 58,
  age: 28,
  gender: 'f',
  nickname: '',
  favs: []
}

function raw(k, d) {
  const v = wx.getStorageSync(k)
  return v === '' || v === null || v === undefined ? d : v
}

function settings() {
  return Object.assign({}, DEFAULT, raw(SET_KEY, {}))
}

function saveSettings(patch) {
  const next = Object.assign(settings(), patch)
  wx.setStorageSync(SET_KEY, next)
  return next
}

function init() {
  if (!wx.getStorageSync(SET_KEY)) wx.setStorageSync(SET_KEY, DEFAULT)
}

function recKey(ym) {
  return 'rec_' + ym
}

function monthRecords(ym) {
  return raw(recKey(ym), [])
}

function saveMonth(ym, list) {
  wx.setStorageSync(recKey(ym), list)
}

function byDate(dateStr) {
  return monthRecords(dt.monthOf(dateStr)).filter(r => r.date === dateStr)
}

function range(start, end) {
  const out = []
  let ym = dt.monthOf(start)
  const lastYm = dt.monthOf(end)
  while (ym <= lastYm) {
    monthRecords(ym).forEach(r => {
      if (r.date >= start && r.date <= end) out.push(r)
    })
    const d = dt.parse(ym + '-01')
    d.setMonth(d.getMonth() + 1)
    ym = d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1)
  }
  return out
}

function addRecord(rec) {
  const ym = dt.monthOf(rec.date)
  const list = monthRecords(ym)
  list.push(rec)
  saveMonth(ym, list)
}

function updateRecord(rec) {
  const ym = dt.monthOf(rec.date)
  const list = monthRecords(ym)
  const i = list.findIndex(r => r.id === rec.id)
  if (i > -1) list[i] = rec
  else list.push(rec)
  saveMonth(ym, list)
}

function deleteRecord(id, dateStr) {
  const ym = dt.monthOf(dateStr)
  const list = monthRecords(ym).filter(r => r.id !== id)
  saveMonth(ym, list)
}

// ---------- 体重 ----------
function weightKey(ym) {
  return 'w_' + ym
}

function weights(ym) {
  return raw(weightKey(ym), [])
}

function weightsRange(start, end) {
  const out = []
  let ym = dt.monthOf(start)
  const lastYm = dt.monthOf(end)
  while (ym <= lastYm) {
    weights(ym).forEach(w => {
      if (w.date >= start && w.date <= end) out.push(w)
    })
    const d = dt.parse(ym + '-01')
    d.setMonth(d.getMonth() + 1)
    ym = d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1)
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

function saveWeight(dateStr, kg) {
  const ym = dt.monthOf(dateStr)
  const list = weights(ym).filter(w => w.date !== dateStr)
  list.push({ date: dateStr, kg: Number(kg) })
  list.sort((a, b) => (a.date < b.date ? -1 : 1))
  wx.setStorageSync(weightKey(ym), list)
}

// ---------- 导入导出 ----------
function exportAll() {
  const data = { v: 1, exportedAt: new Date().toISOString(), settings: settings(), records: {}, weights: {} }
  const keys = wx.getStorageInfoSync().keys
  keys.forEach(k => {
    if (k.indexOf('rec_') === 0) data.records[k] = wx.getStorageSync(k)
    if (k.indexOf('w_') === 0) data.weights[k] = wx.getStorageSync(k)
  })
  return data
}

function importAll(data, merge) {
  if (!data || typeof data !== 'object') throw new Error('格式不对')
  if (data.settings) wx.setStorageSync(SET_KEY, Object.assign(settings(), data.settings))
  const records = data.records || {}
  Object.keys(records).forEach(k => {
    if (merge) {
      const cur = wx.getStorageSync(k) || []
      const map = {}
      cur.concat(records[k] || []).forEach(r => { map[r.id] = r })
      wx.setStorageSync(k, Object.keys(map).map(id => map[id]))
    } else {
      wx.setStorageSync(k, records[k] || [])
    }
  })
  const weights = data.weights || {}
  Object.keys(weights).forEach(k => {
    if (merge) {
      const cur = wx.getStorageSync(k) || []
      const map = {}
      cur.concat(weights[k] || []).forEach(w => { map[w.date] = w })
      wx.setStorageSync(k, Object.keys(map).map(d => map[d]))
    } else {
      wx.setStorageSync(k, weights[k] || [])
    }
  })
}

module.exports = {
  DEFAULT,
  settings,
  saveSettings,
  init,
  byDate,
  range,
  addRecord,
  updateRecord,
  deleteRecord,
  monthRecords,
  weights,
  weightsRange,
  saveWeight,
  exportAll,
  importAll
}
