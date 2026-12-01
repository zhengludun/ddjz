const FOODS = require('../data/food-db.js')

const UNITS = ['份', '杯', '碗', '个', '克', 'g', '瓶', '袋', '串', '块', '根', '片', '只', '斤', '两', '盒', '罐', '笼', '顿', '包']

// 把一行文字拆成若干条候选
function parseText(text) {
  const raw = String(text || '')
    .replace(/[，、；;]/g, ' ')
    .replace(/\n/g, ' ')
  const tokens = raw.split(/\s+/).filter(function (t) { return t.length > 0 })

  return tokens.map(function (tok, idx) {
    let rest = tok
    let price = 0
    let qty = 1
    let unit = ''

    const pm = rest.match(/(\d+(?:\.\d+)?)\s*元/)
    if (pm) {
      price = Number(pm[1])
      rest = rest.replace(pm[0], '')
    } else {
      const pm2 = rest.match(/[¥￥]\s*(\d+(?:\.\d+)?)/)
      if (pm2) {
        price = Number(pm2[1])
        rest = rest.replace(pm2[0], '')
      }
    }

    const qm = rest.match(/(\d+(?:\.\d+)?)\s*(份|杯|碗|个|克|g|瓶|袋|串|块|根|片|只|斤|两|盒|罐|笼|顿|包)/)
    if (qm) {
      qty = Number(qm[1])
      unit = qm[2] === 'g' ? '克' : qm[2]
      rest = rest.replace(qm[0], '')
    }

    rest = rest.replace(/\s/g, '').trim()
    const matched = FOODS.findByName(rest) || FOODS.findByName(tok)
    const name = matched ? matched.name : (rest || '未命名')

    let kcal = 0
    const times = unit === '克' ? 1 : qty
    if (matched) kcal = Math.round(matched.kcal * times)
    if (matched && !price) price = Math.round(matched.price * times * 10) / 10
    if (matched && !unit) unit = matched.unit

    return {
      id: 'b' + idx + '_' + Math.random().toString(36).slice(2, 6),
      name: name,
      price: price,
      kcal: kcal,
      qty: qty,
      unit: unit
    }
  }).filter(function (r) { return r.name !== '未命名' })
}

module.exports = { parseText, UNITS }
