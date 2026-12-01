function num(v) {
  const n = parseFloat(v)
  return isNaN(n) ? 0 : n
}

function sum(list, field) {
  return (list || []).reduce((a, r) => a + num(r[field]), 0)
}

function money(n) {
  const v = Math.round(num(n) * 10) / 10
  if (v % 1 === 0) return String(v)
  return v.toFixed(1)
}

function bmr(s) {
  const w = num(s.weight)
  const h = num(s.height)
  const a = num(s.age)
  const base = 10 * w + 6.25 * h - 5 * a
  return s.gender === 'm' ? base + 5 : base - 161
}

function suggestKcal(s) {
  const t = bmr(s) * 1.375 - 400
  return Math.max(1000, Math.round(t / 10) * 10)
}

function dayStats(list, budget) {
  const amt = sum(list, 'price')
  const kcal = sum(list, 'kcal')
  const reward = (list || []).filter(r => r.isReward).length
  return {
    amt,
    kcal,
    reward,
    count: (list || []).length,
    over: amt > budget,
    rate: budget ? amt / budget : 0
  }
}

function dotClass(amt, budget) {
  if (!amt) return ''
  if (amt <= budget) return 'ok'
  if (amt <= budget * 1.2) return 'warn'
  return 'over'
}

function avg(list, field, days) {
  if (!days) return 0
  return sum(list, field) / days
}

function pct(part, total) {
  if (!total) return 0
  const v = (part / total) * 100
  return Math.max(0, Math.min(100, Math.round(v)))
}

module.exports = { num, sum, money, bmr, suggestKcal, dayStats, dotClass, avg, pct }
