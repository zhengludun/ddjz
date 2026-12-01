const store = require('../../utils/store.js')
const dt = require('../../utils/date.js')
const FOODS = require('../../data/food-db.js')
const parse = require('../../utils/parse.js')

const MEALS = [
  { key: 'breakfast', label: '早餐', emoji: '🥣' },
  { key: 'lunch', label: '午餐', emoji: '🍚' },
  { key: 'dinner', label: '晚餐', emoji: '🍜' },
  { key: 'snack', label: '加餐', emoji: '🍎' }
]
const MOODS = ['很满足', '刚刚好', '有点罪恶', '下次少一点']

Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    visible: { type: Boolean, value: false },
    date: { type: String, value: '' },
    record: { type: Object, value: null },
    preset: { type: String, value: '' },
    settings: { type: Object, value: {} }
  },
  data: {
    mode: 'single',
    recordId: '',
    form: {},
    photos: [],
    meals: MEALS,
    moods: MOODS,
    foods: [],
    showFood: false,
    batchText: '',
    batchRows: []
  },
  observers: {
    visible: function (v) {
      if (v) this.init()
    }
  },
  methods: {
    init() {
      const rec = this.properties.record
      if (rec) {
        this.setData({
          recordId: rec.id,
          mode: 'single',
          form: {
            name: rec.name || '',
            price: rec.price ? String(rec.price) : '',
            kcal: rec.kcal ? String(rec.kcal) : '',
            meal: rec.meal || 'lunch',
            isReward: !!rec.isReward,
            mood: rec.mood || '',
            note: rec.note || '',
            time: rec.time || dt.nowTime()
          },
          photos: rec.photos || [],
          foods: [],
          showFood: false,
          batchText: '',
          batchRows: []
        })
      } else {
        const reward = this.properties.preset === 'reward'
        this.setData({
          recordId: '',
          mode: 'single',
          form: {
            name: '',
            price: '',
            kcal: '',
            meal: reward ? 'snack' : this.guessMeal(),
            isReward: reward,
            mood: '',
            note: '',
            time: dt.nowTime()
          },
          photos: [],
          foods: [],
          showFood: false,
          batchText: '',
          batchRows: []
        })
      }
    },
    guessMeal() {
      const h = dt.nowHour()
      if (h < 10) return 'breakfast'
      if (h < 15) return 'lunch'
      if (h < 20) return 'dinner'
      return 'snack'
    },
    close() {
      this.triggerEvent('close')
    },
    noop() {},
    switchMode(e) {
      const mode = e.currentTarget.dataset.mode
      this.setData({ mode: mode, showFood: false })
    },
    onInput(e) {
      const k = e.currentTarget.dataset.k
      const v = e.detail.value
      const patch = {}
      patch['form.' + k] = v
      if (k === 'name') {
        patch.foods = FOODS.search(v)
        patch.showFood = true
      }
      this.setData(patch)
    },
    onFocus() {
      this.setData({ foods: FOODS.search(this.data.form.name || ''), showFood: true })
    },
    pickFood(e) {
      const food = this.data.foods[e.currentTarget.dataset.index]
      if (!food) return
      const next = {
        name: food.name,
        kcal: food.kcal ? String(food.kcal) : '',
        price: this.data.form.price || String(food.price),
        isReward: food.cat === '好料' ? true : this.data.form.isReward
      }
      this.setData({
        'form.name': next.name,
        'form.kcal': next.kcal,
        'form.price': next.price,
        'form.isReward': next.isReward,
        showFood: false
      })
    },
    onTime(e) {
      this.setData({ 'form.time': e.detail.value })
    },
    setMeal(e) {
      this.setData({ 'form.meal': e.currentTarget.dataset.k })
    },
    toggleReward(e) {
      this.setData({ 'form.isReward': e.detail.value })
    },
    setMood(e) {
      this.setData({ 'form.mood': e.currentTarget.dataset.m })
    },
    addPhoto() {
      const left = 3 - this.data.photos.length
      if (left <= 0) return
      wx.chooseMedia({
        count: left,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        sizeType: ['compressed'],
        success: res => {
          const fs = wx.getFileSystemManager()
          const saved = this.data.photos.slice()
          res.tempFiles.forEach(f => {
            try {
              saved.push(fs.saveFileSync(f.tempFilePath))
            } catch (err) {
              saved.push(f.tempFilePath)
            }
          })
          this.setData({ photos: saved })
        },
        fail: () => {}
      })
    },
    delPhoto(e) {
      const i = e.currentTarget.dataset.index
      const list = this.data.photos.slice()
      list.splice(i, 1)
      this.setData({ photos: list })
    },
    preview(e) {
      wx.previewImage({ current: e.currentTarget.dataset.src, urls: this.data.photos })
    },
    buildRecord() {
      const f = this.data.form
      const s = this.properties.settings || {}
      const base = this.properties.date || dt.today()
      return {
        id: this.data.recordId || ('r' + Date.now() + Math.floor(Math.random() * 1000)),
        date: dt.effDate(base, s.cutoff || 4),
        time: f.time || dt.nowTime(),
        meal: f.meal || 'snack',
        name: (f.name || '').trim(),
        price: Number(f.price) || 0,
        kcal: Number(f.kcal) || 0,
        isReward: !!f.isReward,
        mood: f.isReward ? (f.mood || '') : '',
        note: f.note || '',
        photos: this.data.photos || [],
        createdAt: Date.now()
      }
    },
    save() {
      const rec = this.buildRecord()
      if (!rec.name) {
        wx.showToast({ title: '先写吃了什么', icon: 'none' })
        return
      }
      if (this.data.recordId) store.updateRecord(rec)
      else store.addRecord(rec)
      wx.showToast({ title: '记上了', icon: 'success' })
      this.triggerEvent('saved')
      this.close()
    },
    removeRecord() {
      const rec = this.properties.record
      if (!rec) return
      wx.showModal({
        title: '删掉这一笔？',
        content: rec.name + ' · ¥' + rec.price,
        confirmColor: '#E0574F',
        success: res => {
          if (res.confirm) {
            store.deleteRecord(rec.id, rec.date)
            this.triggerEvent('saved')
            this.close()
          }
        }
      })
    },
    onBatchInput(e) {
      this.setData({ batchText: e.detail.value })
    },
    parseBatch() {
      if (!this.data.batchText.trim()) {
        wx.showToast({ title: '先粘贴点内容', icon: 'none' })
        return
      }
      const rows = parse.parseText(this.data.batchText)
      if (!rows.length) {
        wx.showToast({ title: '没拆出来，换个写法试试', icon: 'none' })
        return
      }
      rows.forEach(r => {
        r.price = r.price ? String(r.price) : ''
        r.kcal = r.kcal ? String(r.kcal) : ''
      })
      this.setData({ batchRows: rows })
    },
    onRowInput(e) {
      const i = e.currentTarget.dataset.i
      const k = e.currentTarget.dataset.k
      const patch = {}
      patch['batchRows[' + i + '].' + k] = e.detail.value
      this.setData(patch)
    },
    delRow(e) {
      const i = e.currentTarget.dataset.i
      const rows = this.data.batchRows.slice()
      rows.splice(i, 1)
      this.setData({ batchRows: rows })
    },
    saveBatch() {
      const rows = this.data.batchRows
      if (!rows.length) {
        wx.showToast({ title: '先解析成清单', icon: 'none' })
        return
      }
      const s = this.properties.settings || {}
      const base = dt.effDate(this.properties.date || dt.today(), s.cutoff || 4)
      let n = 0
      rows.forEach((r, i) => {
        if (!r.name) return
        store.addRecord({
          id: 'r' + Date.now() + i + Math.floor(Math.random() * 1000),
          date: base,
          time: dt.nowTime(),
          meal: this.data.form.meal || 'snack',
          name: r.name,
          price: Number(r.price) || 0,
          kcal: Number(r.kcal) || 0,
          isReward: false,
          mood: '',
          note: r.qty && r.unit && r.qty !== 1 ? r.qty + r.unit : '',
          photos: [],
          createdAt: Date.now()
        })
        n++
      })
      wx.showToast({ title: '记了 ' + n + ' 笔', icon: 'success' })
      this.triggerEvent('saved')
      this.close()
    }
  }
})
