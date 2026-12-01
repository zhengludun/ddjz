Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    value: { type: Number, value: 0 },
    max: { type: Number, value: 100 },
    label: { type: String, value: '今日花销' },
    unit: { type: String, value: '¥' },
    sub: { type: String, value: '' },
    color: { type: String, value: '#E07A3F' }
  },
  data: {
    display: '0',
    percent: 0,
    over: false,
    maxText: ''
  },
  observers: {
    'value, max': function () {
      this.refresh()
    }
  },
  lifetimes: {
    ready() {
      this.refresh()
    }
  },
  pageLifetimes: {
    show() {
      this.refresh()
    }
  },
  methods: {
    refresh() {
      const v = Number(this.properties.value) || 0
      const m = Number(this.properties.max) || 1
      const percent = Math.min(100, Math.round((v / m) * 100))
      const display = (Math.round(v * 10) / 10).toString()
      const maxText = (Math.round(m * 10) / 10).toString()
      this.setData({ display: display, percent: percent, over: v > m, maxText: maxText })
      this.draw(percent, v > m)
    },
    draw(percent, over) {
      const q = this.createSelectorQuery()
      q.select('#ring').fields({ node: true, size: true }).exec(res => {
        const item = res && res[0]
        if (!item || !item.node) return
        const canvas = item.node
        const ctx = canvas.getContext('2d')
        let dpr = 2
        try {
          dpr = wx.getWindowInfo().pixelRatio
        } catch (e) {
          dpr = wx.getSystemInfoSync().pixelRatio
        }
        const w = item.width
        const h = item.height
        canvas.width = w * dpr
        canvas.height = h * dpr
        ctx.scale(dpr, dpr)
        ctx.clearRect(0, 0, w, h)

        const cx = w / 2
        const cy = h / 2
        const lw = Math.max(8, w * 0.045)
        const r = Math.min(w, h) / 2 - lw / 2 - 2

        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.strokeStyle = '#F6E6D8'
        ctx.lineWidth = lw
        ctx.stroke()

        const p = Math.max(0, Math.min(1, percent / 100))
        if (p > 0) {
          ctx.beginPath()
          ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p)
          ctx.strokeStyle = over ? '#E0574F' : this.properties.color
          ctx.lineWidth = lw
          ctx.lineCap = 'round'
          ctx.stroke()
        }
      })
    }
  }
})
