'use strict';
/* ProMixte — copie locale des médias.
   Le disque du serveur Render (plan gratuit) est vidé à chaque redémarrage :
   sans copie locale, les photos et vidéos déjà envoyées disparaissent et le
   lecteur reste noir. Chaque fichier envoyé est donc gardé dans le téléphone
   (IndexedDB) et rejoué depuis cette copie quand l'adresse serveur ne répond plus. */
(function () {
  var PM = (window.PM = window.PM || {});
  var DB = 'promixte-media', STORE = 'files';
  var mem = {};
  var dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('indexeddb indisponible'));
      var rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'url' });
      };
      rq.onsuccess = function () { resolve(rq.result); };
      rq.onerror = function () { reject(rq.error || new Error('indexeddb')); };
    });
    return dbp;
  }

  function load() {
    return open().then(function (db) {
      return new Promise(function (resolve) {
        var rq = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
        rq.onsuccess = function () {
          (rq.result || []).forEach(function (row) {
            if (row && row.url && row.blob) {
              try { mem[row.url] = URL.createObjectURL(row.blob); } catch (e) {}
            }
          });
          resolve(Object.keys(mem).length);
        };
        rq.onerror = function () { resolve(0); };
      });
    }).catch(function () { return 0; });
  }

  function put(url, blob) {
    if (!url || !blob) return Promise.resolve(false);
    try { if (!mem[url]) mem[url] = URL.createObjectURL(blob); } catch (e) {}
    return open().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put({ url: url, blob: blob, at: Date.now() });
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      });
    }).catch(function () { return false; });
  }

  function src(url) { return (url && mem[url]) || url || ''; }
  function has(url) { return !!(url && mem[url]); }

  PM.mediaSrc = src;
  PM.localMedia = { put: put, src: src, has: has, load: load };

  // Un média qui ne répond plus : message clair + nouvelle tentative,
  // plutôt qu'un rectangle noir.
  document.addEventListener('error', function (e) {
    var el = e.target;
    if (!el || (el.tagName !== 'VIDEO' && el.tagName !== 'IMG')) return;
    var s = el.getAttribute('src') || '';
    if (!/\/uploads\/|supabase/.test(s)) return;
    if (el.dataset && el.dataset.broken) return;
    if (el.dataset) el.dataset.broken = '1';
    var box = el.parentElement;
    if (!box) return;
    box.classList.add('media-broken');
    if (!box.querySelector('.media-broken-note')) {
      var n = document.createElement('span');
      n.className = 'media-broken-note';
      n.textContent = 'Média indisponible — toucher pour réessayer';
      box.appendChild(n);
    }
    box.addEventListener('click', function retry(ev) {
      if (ev.target !== el && !(ev.target.className || '').match(/media-broken-note/)) return;
      ev.preventDefault();
      var note = box.querySelector('.media-broken-note');
      if (note) note.remove();
      box.classList.remove('media-broken');
      if (el.dataset) delete el.dataset.broken;
      var base = (el.getAttribute('src') || '').split('?')[0];
      el.src = base + '?r=' + Date.now();
    });
  }, true);

  load().then(function () {
    if (PM.render && PM.db) { try { PM.render(); } catch (e) {} }
  });
})();
