const calc = require('./calc.js')

const MEALS = [
  { key: 'breakfast', label: '早餐', emoji: '🥣' },
  { key: 'lunch', label: '午餐', emoji: '🍚' },
  { key: 'dinner', label: '晚餐', emoji: '🍜' },
  { key: 'snack', label: '加餐', emoji: '🍎' }
]

const MAP = {
  breakfast: { label: '早餐', emoji: '🥣' },
  lunch: { label: '午餐', emoji: '🍚' },
  dinner: { label: '晚餐', emoji: '🍜' },
  snack: { label: '加餐', emoji: '🍎' }
}

function decorate(r) {
  const m = MAP[r.meal] || MAP.snack
  return Object.assign({}, r, {
    emoji: r.isReward ? '🧋' : m.emoji,
    mealLabel: r.isReward ? '好料' : m.label,
    priceText: calc.money(r.price),
    kcalText: r.kcal ? String(Math.round(r.kcal)) : ''
  })
}

module.exports = { MEALS, MAP, decorate }
