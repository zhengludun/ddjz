const Store = (function () {
  var SET_KEY = 'dd_settings'
  var DEF = {
    budgetDay: 50, kcalTarget: 1500, rewardQuota: 2, cutoff: 4,
    height: 165, weight: 58, age: 28, gender: 'f', nickname: '', favs: []
  }
  var mem = {}

  function read(k, d) {
    try {
      var v = localStorage.getItem(k)
      return v === null ? d : JSON.parse(v)
    } catch (e) {
      return mem[k] !== undefined ? mem[k] : d
    }
  }

  function write(k, v) {
    mem[k] = v
    try {
      localStorage.setItem(k, JSON.stringify(v))
      return true
    } catch (e) {
      if (window.App && App.toast) App.toast('本地空间满了，先导出备份再清理一些截图')
      return false
    }
  }

  function settings() {
    var s = read(SET_KEY, null)
    if (!s) return Object.assign({}, DEF)
    return Object.assign({}, DEF, s)
  }

  function saveSettings(patch) {
    var next = Object.assign({}, settings(), patch)
    // 只保留需要的字段，避免无限膨胀
    var clean = {}
    Object.keys(DEF).forEach(function (k) { clean[k] = next[k] })
    write(SET_KEY, clean)
    return clean
  }

  /* ---------- 记账 ---------- */
  function recKey(ym) { return 'rec_' + ym }
  function monthRecords(ym) { return read(recKey(ym), []) }
  function saveMonth(ym, list) { write(recKey(ym), list) }

  function byDate(dateStr) {
    return monthRecords(DateU.monthOf(dateStr)).filter(function (r) { return r.date === dateStr })
  }

  function range(start, end) {
    var out = []
    var d = DateU.parse(DateU.monthOf(start) + '-01')
    var last = DateU.monthOf(end)
    while (true) {
      var ym = d.getFullYear() + '-' + DateU.pad(d.getMonth() + 1)
      monthRecords(ym).forEach(function (r) {
        if (r.date >= start && r.date <= end) out.push(r)
      })
      if (ym >= last) break
      d.setMonth(d.getMonth() + 1)
    }
    return out
  }

  function addRecord(rec) { saveMonth(DateU.monthOf(rec.date), monthRecords(DateU.monthOf(rec.date)).concat([rec])) }

  function updateRecord(rec) {
    var ym = DateU.monthOf(rec.date)
    var list = monthRecords(ym)
    var hit = false
    for (var i = 0; i < list.length; i++) if (list[i].id === rec.id) { list[i] = rec; hit = true }
    if (!hit) list.push(rec)
    saveMonth(ym, list)
  }

  function deleteRecord(id, dateStr) {
    var ym = DateU.monthOf(dateStr)
    saveMonth(ym, monthRecords(ym).filter(function (r) { return r.id !== id }))
  }

  function allRecordKeys() {
    var keys = []
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i)
      if (k && k.indexOf('rec_') === 0) keys.push(k)
    }
    return keys
  }

  /* ---------- 体重 ---------- */
  function wKey(ym) { return 'w_' + ym }
  function weights(ym) { return read(wKey(ym), []) }
  function weightsRange(start, end) {
    var out = []
    var d = DateU.parse(DateU.monthOf(start) + '-01')
    var last = DateU.monthOf(end)
    while (true) {
      var ym = d.getFullYear() + '-' + DateU.pad(d.getMonth() + 1)
      weights(ym).forEach(function (w) { if (w.date >= start && w.date <= end) out.push(w) })
      if (ym >= last) break
      d.setMonth(d.getMonth() + 1)
    }
    return out.sort(function (a, b) { return a.date < b.date ? -1 : 1 })
  }
  function saveWeight(dateStr, kg) {
    var ym = DateU.monthOf(dateStr)
    var list = weights(ym).filter(function (w) { return w.date !== dateStr })
    list.push({ date: dateStr, kg: Number(kg) })
    list.sort(function (a, b) { return a.date < b.date ? -1 : 1 })
    wxlessWrite(wKey(ym), list)
  }
  function wxlessWrite(k, v) { write(k, v) }

  /* ---------- 导入导出 ---------- */
  function exportAll() {
    var data = { v: 1, app: 'dun-dun', exportedAt: new Date().toISOString(), settings: settings(), records: {}, weights: {} }
    allRecordKeys().forEach(function (k) { data.records[k] = read(k, []) })
    for (var i = 0; i < localStorage.length; i++) {
      var k2 = localStorage.key(i)
      if (k2 && k2.indexOf('w_') === 0) data.weights[k2] = read(k2, [])
    }
    return data
  }

  function importAll(data, merge) {
    if (!data || !data.records) throw new Error('bad data')
    if (data.settings) write(SET_KEY, Object.assign({}, settings(), data.settings))
    Object.keys(data.records).forEach(function (k) {
      var incoming = data.records[k] || []
      if (merge) {
        var cur = read(k, [])
        var map = {}
        cur.concat(incoming).forEach(function (r) { map[r.id] = r })
        write(k, Object.keys(map).map(function (id) { return map[id] }))
      } else {
        write(k, incoming)
      }
    })
    var ws = data.weights || {}
    Object.keys(ws).forEach(function (k) { write(k, ws[k] || []) })
  }

  /* ---------- 截图（IndexedDB，失败退回 localStorage） ---------- */
  var dbPromise = null
  function openDB() {
    if (dbPromise) return dbPromise
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('no idb'))
      var req = indexedDB.open('dd_photo', 1)
      req.onupgradeneeded = function (e) {
        var db = e.target.result
        if (!db.objectStoreNames.contains('p')) db.createObjectStore('p', { keyPath: 'id' })
      }
      req.onsuccess = function (e) { resolve(e.target.result) }
      req.onerror = function () { reject(new Error('idb error')) }
    })
    return dbPromise
  }

  function putPhoto(id, data) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('p', 'readwrite')
        tx.objectStore('p').put({ id: id, data: data })
        tx.oncomplete = function () { resolve(id) }
        tx.onerror = function () { reject(tx.error) }
      })
    }).catch(function () {
      try { localStorage.setItem('ph_' + id, data); return id } catch (e) { return null }
    })
  }

  function getPhoto(id) {
    if (!id) return Promise.resolve(null)
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction('p', 'readonly')
        var req = tx.objectStore('p').get(id)
        req.onsuccess = function () { resolve(req.result ? req.result.data : null) }
        req.onerror = function () { resolve(null) }
      })
    }).catch(function () {
      return localStorage.getItem('ph_' + id)
    })
  }

  function delPhoto(id) {
    openDB().then(function (db) {
      var tx = db.transaction('p', 'readwrite')
      tx.objectStore('p').delete(id)
    }).catch(function () { try { localStorage.removeItem('ph_' + id) } catch (e) {} })
  }

  function clearAll() {
    allRecordKeys().forEach(function (k) { localStorage.removeItem(k); delete mem[k] })
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var k = localStorage.key(i)
      if (k && (k.indexOf('w_') === 0 || k.indexOf('ph_') === 0)) { localStorage.removeItem(k); delete mem[k] }
    }
    openDB().then(function (db) {
      var tx = db.transaction('p', 'readwrite')
      tx.objectStore('p').clear()
    }).catch(function () {})
  }

  return {
    DEF: DEF,
    settings: settings, saveSettings: saveSettings,
    byDate: byDate, range: range, addRecord: addRecord, updateRecord: updateRecord, deleteRecord: deleteRecord,
    weightsRange: weightsRange, saveWeight: saveWeight,
    exportAll: exportAll, importAll: importAll,
    putPhoto: putPhoto, getPhoto: getPhoto, delPhoto: delPhoto, clearAll: clearAll
  }
})()
