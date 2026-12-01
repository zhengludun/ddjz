Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    points: { type: Array, value: [] },
    height: { type: Number, value: 300 },
    color: { type: String, value: '#7BA05B' }
  },
  observers: {
    points: function () {
      this.draw()
    }
  },
  lifetimes: {
    ready() {
      this.draw()
    }
  },
  pageLifetimes: {
    show() {
      this.draw()
    }
  },
  methods: {
    draw() {
      const q = this.createSelectorQuery()
      q.select('#lc').fields({ node: true, size: true }).exec(res => {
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

        const pts = this.properties.points || []
        if (pts.length < 2) return

        const padL = 14
        const padR = 14
        const padT = 18
        const padB = 26
        const plotW = w - padL - padR
        const plotH = h - padT - padB

        let min = pts[0].value
        let max = pts[0].value
        pts.forEach(p => {
          if (p.value < min) min = p.value
          if (p.value > max) max = p.value
        })
        let span = max - min
        if (span < 1) span = 1
        const low = min - span * 0.18
        const high = max + span * 0.18

        const xAt = i => padL + (pts.length === 1 ? plotW / 2 : (plotW * i) / (pts.length - 1))
        const yAt = v => padT + (1 - (v - low) / (high - low)) * plotH

        // 基线
        ctx.strokeStyle = '#F1E4D8'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(padL, padT + plotH)
        ctx.lineTo(w - padR, padT + plotH)
        ctx.stroke()

        // 折线
        ctx.beginPath()
        pts.forEach((p, i) => {
          const x = xAt(i)
          const y = yAt(p.value)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.strokeStyle = this.properties.color
        ctx.lineWidth = 2
        ctx.lineJoin = 'round'
        ctx.stroke()

        // 点
        pts.forEach((p, i) => {
          ctx.beginPath()
          ctx.arc(xAt(i), yAt(p.value), 3, 0, Math.PI * 2)
          ctx.fillStyle = '#FFFFFF'
          ctx.fill()
          ctx.beginPath()
          ctx.arc(xAt(i), yAt(p.value), 3, 0, Math.PI * 2)
          ctx.strokeStyle = this.properties.color
          ctx.lineWidth = 2
          ctx.stroke()
        })

        // 标签
        ctx.fillStyle = '#A89787'
        ctx.font = '10px sans-serif'
        ctx.textAlign = 'center'
        const showAll = pts.length <= 8
        pts.forEach((p, i) => {
          if (!showAll && i !== 0 && i !== pts.length - 1) return
          ctx.fillText(p.label, xAt(i), h - 8)
        })

        // 最新值
        const last = pts[pts.length - 1]
        ctx.fillStyle = '#3D3229'
        ctx.font = 'bold 11px sans-serif'
        ctx.textAlign = 'right'
        ctx.fillText(last.value + 'kg', w - padR, Math.max(12, yAt(last.value) - 8))
      })
    }
  }
})
