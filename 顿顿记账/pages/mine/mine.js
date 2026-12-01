const store = require('../../utils/store.js')
const calc = require('../../utils/calc.js')
const dt = require('../../utils/date.js')

Page({
  data: {
    form: {},
    suggest: 0,
    favs: [],
    newFav: { name: '', price: '', kcal: '', meal: 'snack' },
    mealOpts: [
      { key: 'breakfast', label: '早餐' },
      { key: 'lunch', label: '午餐' },
      { key: 'dinner', label: '晚餐' },
      { key: 'snack', label: '加餐' }
    ],
    cutoffLabels: ['0 点', '1 点', '2 点', '3 点', '4 点', '5 点', '6 点'],
    version: '1.0.0'
  },

  onShow() {
    this.load()
  },

  load() {
    const s = store.settings()
    this.setData({
      form: {
        nickname: s.nickname || '',
        budgetDay: String(s.budgetDay),
        kcalTarget: String(s.kcalTarget),
        rewardQuota: String(s.rewardQuota),
        cutoff: s.cutoff || 0,
        height: String(s.height),
        weight: String(s.weight),
        age: String(s.age),
        gender: s.gender || 'f'
      },
      favs: s.favs || [],
      suggest: calc.suggestKcal(s)
    })
  },

  onField(e) {
    const k = e.currentTarget.dataset.k
    const patch = {}
    patch['form.' + k] = e.detail.value
    this.setData(patch, () => {
      if (k === 'height' || k === 'weight' || k === 'age') {
        this.setData({ suggest: calc.suggestKcal(this.data.form) })
      }
    })
  },

  setGender(e) {
    this.setData({ 'form.gender': e.currentTarget.dataset.g }, () => {
      this.setData({ suggest: calc.suggestKcal(this.data.form) })
    })
  },

  onCutoff(e) {
    this.setData({ 'form.cutoff': Number(e.detail.value) })
  },

  saveSettings() {
    const f = this.data.form
    const s = Object.assign({}, store.settings(), {
      nickname: f.nickname || '',
      budgetDay: calc.num(f.budgetDay) || 50,
      kcalTarget: calc.num(f.kcalTarget) || 1500,
      rewardQuota: calc.num(f.rewardQuota),
      cutoff: Number(f.cutoff) || 0,
      height: calc.num(f.height) || 165,
      weight: calc.num(f.weight) || 58,
      age: calc.num(f.age) || 28,
      gender: f.gender || 'f'
    })
    store.saveSettings(s)
    wx.showToast({ title: '存好了', icon: 'success' })
    this.load()
  },

  applySuggest() {
    const v = String(this.data.suggest)
    this.setData({ 'form.kcalTarget': v })
    store.saveSettings({ kcalTarget: this.data.suggest })
    wx.showToast({ title: '已设为 ' + v + ' kcal', icon: 'success' })
  },

  onNewFav(e) {
    const k = e.currentTarget.dataset.k
    const patch = {}
    patch['newFav.' + k] = e.detail.value
    this.setData(patch)
  },

  setFavMeal(e) {
    this.setData({ 'newFav.meal': e.currentTarget.dataset.k })
  },

  addFav() {
    const n = this.data.newFav
    const name = (n.name || '').trim()
    if (!name) {
      wx.showToast({ title: '先写名称', icon: 'none' })
      return
    }
    const list = this.data.favs.concat([{
      name: name,
      price: calc.num(n.price),
      kcal: calc.num(n.kcal),
      meal: n.meal || 'snack'
    }])
    store.saveSettings({ favs: list })
    this.setData({ favs: list, newFav: { name: '', price: '', kcal: '', meal: n.meal } })
    wx.showToast({ title: '加好了', icon: 'success' })
  },

  delFav(e) {
    const i = e.currentTarget.dataset.index
    const list = this.data.favs.slice()
    list.splice(i, 1)
    store.saveSettings({ favs: list })
    this.setData({ favs: list })
  },

  exportData() {
    const data = store.exportAll()
    let text = ''
    try {
      text = JSON.stringify(data)
    } catch (e) {
      wx.showToast({ title: '导出失败', icon: 'none' })
      return
    }
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制到剪贴板', icon: 'success' }),
      fail: () => wx.showModal({ title: '数据太大了', content: '可以先删掉一些旧图片再导出。' })
    })
  },

  importData() {
    wx.getClipboardData({
      success: res => {
        let data = null
        try {
          data = JSON.parse(res.data)
        } catch (e) {
          data = null
        }
        if (!data || !data.records) {
          wx.showToast({ title: '剪贴板里不是备份数据', icon: 'none' })
          return
        }
        wx.showActionSheet({
          itemList: ['合并导入（保留现有）', '覆盖导入（清空现有）'],
          success: r => {
            try {
              store.importAll(data, r.tapIndex === 0)
              this.load()
              wx.showToast({ title: '导入好了', icon: 'success' })
            } catch (err) {
              wx.showToast({ title: '导入失败', icon: 'none' })
            }
          }
        })
      }
    })
  },

  clearData() {
    wx.showModal({
      title: '清空所有记账？',
      content: '设置会保留，记账、体重会被删除，无法恢复。建议先导出一份备份。',
      confirmColor: '#E0574F',
      success: res => {
        if (!res.confirm) return
        const keys = wx.getStorageInfoSync().keys
        keys.forEach(k => {
          if (k.indexOf('rec_') === 0 || k.indexOf('w_') === 0) wx.removeStorageSync(k)
        })
        this.load()
        wx.showToast({ title: '清空了', icon: 'success' })
      }
    })
  }
})
