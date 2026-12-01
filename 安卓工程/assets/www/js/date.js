const DateU = (function () {
  function pad(n) { return n < 10 ? '0' + n : '' + n }
  function fmt(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function today() { return fmt(new Date()) }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]) }
  function shift(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return fmt(d) }
  function build(y, m, d) { return y + '-' + pad(m) + '-' + pad(d) }
  function monthOf(s) { return String(s).slice(0, 7) }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate() }
  function weekdayMon(s) { return (parse(s).getDay() + 6) % 7 }
  function cn(s) { return '周' + '日一二三四五六'[parse(s).getDay()] }
  function cnShort(s) { return '日一二三四五六'[parse(s).getDay()] }
  function label(s) { var d = parse(s); return (d.getMonth() + 1) + '月' + d.getDate() + '日' }
  function shortLabel(s) { var d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate() }
  function weekStart(s) { return shift(s, -weekdayMon(s)) }
  function weekDays(s) {
    var st = weekStart(s), out = []
    for (var i = 0; i < 7; i++) out.push(shift(st, i))
    return out
  }
  function monthDays(y, m) {
    var total = daysInMonth(y, m), out = []
    for (var d = 1; d <= total; d++) out.push(build(y, m, d))
    return out
  }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) }
  function nowHour() { return new Date().getHours() }
  function effDate(dateStr, cutoff) {
    var t = today()
    if (dateStr === t && nowHour() < (cutoff || 0)) return shift(t, -1)
    return dateStr
  }
  return {
    pad: pad, fmt: fmt, today: today, parse: parse, shift: shift, build: build,
    monthOf: monthOf, daysInMonth: daysInMonth, weekdayMon: weekdayMon,
    cn: cn, cnShort: cnShort, label: label, shortLabel: shortLabel,
    weekStart: weekStart, weekDays: weekDays, monthDays: monthDays,
    nowTime: nowTime, nowHour: nowHour, effDate: effDate
  }
})()
