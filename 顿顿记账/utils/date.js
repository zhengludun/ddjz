const pad = n => (n < 10 ? '0' + n : '' + n)

function fmt(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function today() {
  return fmt(new Date())
}

function parse(s) {
  const p = String(s).split('-')
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
}

function shift(s, n) {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return fmt(d)
}

function build(y, m, d) {
  return y + '-' + pad(m) + '-' + pad(d)
}

function monthOf(s) {
  return String(s).slice(0, 7)
}

function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate()
}

function weekdayMon(s) {
  const d = parse(s)
  return (d.getDay() + 6) % 7
}

function cn(s) {
  const d = parse(s)
  return '周' + '日一二三四五六'[d.getDay()]
}

function cnShort(s) {
  return '日一二三四五六'[parse(s).getDay()]
}

function label(s) {
  const d = parse(s)
  return d.getMonth() + 1 + '月' + d.getDate() + '日'
}

function shortLabel(s) {
  const d = parse(s)
  return d.getMonth() + 1 + '/' + d.getDate()
}

function weekStart(s) {
  return shift(s, -weekdayMon(s))
}

function weekDays(s) {
  const st = weekStart(s)
  const out = []
  for (let i = 0; i < 7; i++) out.push(shift(st, i))
  return out
}

function monthDays(y, m) {
  const total = daysInMonth(y, m)
  const out = []
  for (let d = 1; d <= total; d++) out.push(build(y, m, d))
  return out
}

function nowTime() {
  const d = new Date()
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function nowHour() {
  return new Date().getHours()
}

// 凌晨记账规则：当前时刻早于 cutoff 点时，记到昨天
function effDate(dateStr, cutoff) {
  const t = today()
  if (dateStr === t && nowHour() < (cutoff || 0)) return shift(t, -1)
  return dateStr
}

function diffDays(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000)
}

module.exports = {
  pad,
  fmt,
  today,
  parse,
  shift,
  build,
  monthOf,
  daysInMonth,
  weekdayMon,
  cn,
  cnShort,
  label,
  shortLabel,
  weekStart,
  weekDays,
  monthDays,
  nowTime,
  nowHour,
  effDate,
  diffDays
}
