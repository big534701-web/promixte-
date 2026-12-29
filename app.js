/* ProMixte — interactions : navigation, publications, commandes, messages, appels. */
(function () {
  "use strict";

  var PM = window.PM;
  var db = PM.db;
  var ui = PM.ui;
  var esc = PM.esc, fmt = PM.fmt, fc = PM.fc, ico = PM.ico, art = PM.art, avatar = PM.avatar;
  var L = PM.L;
  var person = PM.person;

  /* ---------------- calques ---------------- */
  function layers() { return PM.$("#layers"); }

  function clearDom() {
    var box = layers();
    if (box) box.innerHTML = "";
  }

  function closeLayers() {
    clearDom();
    if (ui.story && ui.story.timer) clearInterval(ui.story.timer);
    ui.story = null;
    if (ui.call && ui.call.timer) clearInterval(ui.call.timer);
    ui.call = null;
  }

  function openLayer(html, center) {
    clearDom();
    var el = document.createElement("div");
    el.className = "layer" + (center ? " center" : "");
    el.innerHTML = html;
    layers().appendChild(el);
    PM.applyLanguage(el);
    return el;
  }

  function sheet(title, body, noHead) {
    var el = openLayer('<div class="sheet"><div class="grab"></div>' +
      (noHead ? "" : '<div class="sheet-head"><h3>' + esc(L(title)) + '</h3><button class="icon-btn" data-action="closeLayer">' + ico("x") + "</button></div>") +
      body + "</div>");
    return el;
  }

  function modal(title, text, actionsHtml) {
    var el = openLayer('<div class="modal"><h3>' + esc(L(title)) + "</h3>" + (text ? "<p>" + esc(L(text)) + "</p>" : "") +
      '<div class="actions">' + actionsHtml + "</div></div>", true);
    return el;
  }

  function toast(msg) {
    var wrap = PM.$("#toastWrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "toastWrap";
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = L(msg);
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  function applyFont() {
    document.documentElement.style.setProperty("--font-scale", db.settings.font || 1);
  }
  var shopPhotoUrl = null;
  var dishPhotoUrl = null;
  var productPhotoUrl = null;
  var recState = { on: false, rec: null, stream: null, chunks: [], started: 0 };
  function resetRec() {
    recState.on = false;
    recState.rec = null;
    recState.chunks = [];
    if (recState.stream) { recState.stream.getTracks().forEach(function (t) { t.stop(); }); recState.stream = null; }
    var btn = PM.$("#micBtn");
    if (btn) btn.classList.remove("recording");
  }
  function stopAudio() {
    if (recState.rec && recState.rec.state !== "inactive") {
      try { recState.rec.stop(); } catch (e) { resetRec(); }
    } else { resetRec(); }
  }
  function sendAudioTo(id, file, secs) {
    if (!PM.cloud || !PM.cloud.sendAudio) { toast("Audio indisponible hors serveur"); return; }
    toast("Envoi du vocal…");
    PM.cloud.sendAudio(id, file, secs).then(function () { toast("Vocal envoyé"); })
      .catch(function (err) { toast(err.message || "Envoi impossible"); });
  }

  function refresh() { PM.render(); }

  function addOrder(o) {
    db.orders.unshift(Object.assign({
      id: PM.uid("o"), t: PM.nowTime(), status: "En préparation"
    }, o));
    PM.save();
  }

  /* ---------------- tiroir de navigation ---------------- */
  function openDrawer() {
    var groups = [
      { title: "", items: [["Appels", "phone", "calls"], ["Vidéos", "video", "reels"], ["Photos", "image", "photos"], ["Story", "clock", "story"], ["Notifications", "bell", "notifications"], ["Groupes", "users", "groups"], ["Recherche", "search", "search"], ["Live", "live", "live"]] },
      { title: "Services", items: [["Défi", "trophy", "defis"], ["Nourriture", "food", "food"], ["Moto", "moto", "moto"], ["Localisation", "pin", "localisation"], ["Marché", "store", "market"], ["Vendre", "tag", "sell"], ["Commander", "cart", "orders"], ["Commandes", "bag", "orders"], ["Portefeuille", "wallet", "wallet"], ["Paiements", "tag", "payments"], ["Comptes et pages", "users", "spaces"]] },
      { title: "Compte", items: [["Administration", "shield", "admin"], ["Tableau", "chart", "dashboard"], ["Pages pro", "badge", "pro"], ["Publicité", "megaphone", "ads"], ["Patron", "wallet", "patron"], ["Paramètres", "gear", "settings"], ["Politique", "shield", "policy"], ["Aide", "help", "help"], ["À propos", "info", "about"]] }
    ];
    if (!(db.me && db.me.role === "admin")) {
      groups.forEach(function (g) { g.items = g.items.filter(function (it) { return it[2] !== "admin"; }); });
    }
    var el = openLayer('<div class="drawer"><div class="drawer-head"><b>ProMixte</b>' +
      '<button class="icon-btn" data-action="closeLayer">' + ico("x") + "</button></div>" +
      groups.map(function (g) {
        return (g.title ? '<div class="drawer-title">' + L(g.title) + "</div>" : "") +
          '<div class="drawer-grid">' + g.items.map(function (it) {
            return '<button class="drawer-item" data-action="drawerGo" data-route="' + it[2] + '"><span class="circle">' + ico(it[1]) + "</span><span>" + L(it[0]) + "</span></button>";
          }).join("") + "</div>";
      }).join("") +
      '<div class="drawer-account">' +
        '<button class="rowlink" data-action="editProfile">' + ico("userplus") + '<span class="lbl">' + L("Modifier mon profil") + "</span>" + ico("chevR") + "</button>" +
        '<button class="rowlink" data-action="logout">' + ico("logout") + '<span class="lbl">' + L("Se déconnecter") + "</span>" + ico("chevR") + "</button>" +
        (db.me && db.me.role === "admin" ? "" : '<button class="rowlink" data-action="deleteAccount" style="color:#d42a1e">' + ico("trash") + '<span class="lbl">' + L("Supprimer le compte") + "</span></button>") +
      "</div></div>");
    el.classList.add("left");
    return el;
  }

  /* ---------------- story ---------------- */
  function openStory(id) {
    var idx = 0;
    db.stories.forEach(function (s, i) { if (s.id === id) idx = i; });
    ui.story = { idx: idx, timer: null };
    drawStory();
  }
  function drawStory() {
    if (!ui.story) return;
    var list = db.stories;
    var s = list[ui.story.idx];
    if (!s) return closeLayers();
    var p = person(s.by);
    if (ui.story.timer) clearInterval(ui.story.timer);
    var el = openLayer('<div class="story-view">' +
      '<div class="progress">' + list.map(function (x, i) {
        return "<i><b style=\"width:" + (i < ui.story.idx ? "100%" : i > ui.story.idx ? "0%" : "0%") + '"></b></i>';
      }).join("") + "</div>" +
      '<div class="sv-head"><span class="avatar-wrap">' + avatar(p, 38) + "</span><div><b>" + esc(p.name) + '</b><div class="time">' + L("il y a") + " 2 h</div></div>" +
      '<span class="spacer"></span><button class="icon-btn" style="color:#fff" data-action="closeLayer">' + ico("x") + "</button></div>" +
      '<div class="sv-art">' + (s.media
        ? (s.media.type === "video"
          ? '<video src="' + esc(PM.mediaSrc(s.media.url)) + '" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain;border-radius:18px"></video>'
          : '<img src="' + esc(PM.mediaSrc(s.media.url)) + '" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:18px;' + (s.media.filter && s.media.filter !== "none" ? PM.FILTERS[s.media.filter] + ";" : "") + (s.media.rotate ? "transform:rotate(" + s.media.rotate + "deg);" : "") + '">')
        : art(s.art, s.seed, 400, 700)) + "</div>" +
      '<div class="sv-cap">' + esc(s.caption) + "</div>" +
      '<div class="nav-zone prev" data-action="storyPrev"></div>' +
      '<div class="nav-zone next" data-action="storyNext"></div></div>');
    var bar = el.querySelector(".progress i b");
    if (bar) {
      bar.style.transition = "width 5s linear";
      setTimeout(function () { bar.style.width = "100%"; }, 30);
    }
    ui.story.timer = setTimeout(function () { storyNext(); }, 5200);
  }
  function storyNext() {
    if (!ui.story) return;
    if (ui.story.idx + 1 >= db.stories.length) return closeLayers();
    ui.story.idx++;
    drawStory();
  }
  function storyPrev() {
    if (!ui.story) return;
    if (ui.story.idx === 0) return drawStory();
    ui.story.idx--;
    drawStory();
  }

  /* ---------------- appels ---------------- */
  function openCall(id, mode, incoming) {
    var p = person(id);
    ui.call = { id: id, mode: mode || "audio", incoming: !!incoming, seconds: 0, timer: null };
    drawCall();
  }
  function drawCall() {
    var c = ui.call;
    if (!c) return;
    var p = person(c.id);
    if (c.timer) clearInterval(c.timer);
    var controls = c.incoming
      ? '<div class="controls"><button class="call-ctl end" data-action="declineCall">' + ico("phone") + "</button>" +
        '<button class="call-ctl accept" data-action="acceptCall">' + ico("phone") + "</button></div>"
      : '<div class="controls"><button class="call-ctl" data-action="callMute">' + ico("mute") + "</button>" +
        '<button class="call-ctl end" data-action="endCall">' + ico("phone") + "</button>" +
        '<button class="call-ctl" data-action="callSpeaker">' + ico("volume") + "</button></div>";
    openLayer('<div class="call-screen">' +
      '<div class="who"><div class="big-ava">' + avatar(p, 132) + "</div><b>" + esc(p.name) + "</b><span>" +
      (c.incoming ? L("Appel entrant") + " · " + (c.mode === "video" ? L("vidéo") : L("audio")) : '<span id="callTimer">00:00</span> · ' + (c.mode === "video" ? L("vidéo") : L("audio"))) +
      "</span></div>" + controls + "</div>");
    if (!c.incoming) {
      c.timer = setInterval(function () {
        if (!ui.call) return;
        ui.call.seconds++;
        var el = PM.$("#callTimer");
        if (el) el.textContent = String(Math.floor(ui.call.seconds / 60)).padStart(2, "0") + ":" + String(ui.call.seconds % 60).padStart(2, "0");
      }, 1000);
    }
  }
  function endCall(missed) {
    if (!ui.call) return closeLayers();
    db.calls.push({
      id: PM.uid("ca"), by: ui.call.id, mode: ui.call.mode,
      dir: missed ? "missed" : "out", t: PM.nowTime()
    });
    PM.save();
    closeLayers();
    if (ui.screen === "calls") refresh();
    toast(missed ? "Appel manqué" : "Appel terminé");
  }

  /* ---------------- panier ---------------- */
  function drawCart() {
    var lines = db.cart;
    var body = lines.length
      ? '<div style="padding:0 16px">' + lines.map(function (l) {
          return '<div class="order-item" style="margin:10px 0"><span class="thumb">' + art(l.art, l.seed, 100, 100) + "</span>" +
            '<div class="body"><b>' + esc(l.name) + '</b><span>' + fc(l.price) + '</span><div class="row" style="margin-top:6px;gap:8px">' +
            '<button class="chip" data-action="cartQty" data-id="' + l.id + '" data-delta="-1">−</button><b class="small">' + l.qty + "</b>" +
            '<button class="chip" data-action="cartQty" data-id="' + l.id + '" data-delta="1">+</button></div></div>' +
            '<button class="icon-btn" data-action="cartRemove" data-id="' + l.id + '">' + ico("trash") + "</button></div>";
        }).join("") + "</div>" +
        '<div class="pad"><div class="price-line"><span>' + L("Total") + "</span><b>" + fc(PM.cartTotal()) + "</b></div>" +
        '<div class="chips" style="padding:10px 0">' +
          '<button class="chip ' + (ui.payMethod === "cash" ? "active" : "") + '" data-action="payMethod" data-id="cash">' + L("Paiement à la livraison") + "</button>" +
          '<button class="chip ' + (ui.payMethod === "wallet" ? "active" : "") + '" data-action="payMethod" data-id="wallet">' + L("Portefeuille") + " · " + fc(db.me.wallet || 0) + "</button>" +
        "</div>" +
        '<button class="btn primary block" style="margin-top:4px" data-action="checkout">' + L("Valider la commande") + "</button>" +
        '<div class="note center">' + (ui.payMethod === "wallet" ? L("Le montant est débité du portefeuille et versé au vendeur.") : L("Tu paies à la livraison.")) + "</div></div>"
      : '<div class="empty"><b>' + L("Panier vide") + "</b><p>" + L("Ajoute un article depuis le Marché.") + "</p></div>";
    sheet("Panier", body);
  }

  function checkout() {
    if (!db.cart.length) return;
    var lines = db.cart.slice();
    lines.forEach(function (l) {
      addOrder({
        kind: "product", title: l.name, detail: l.qty + " × " + l.seller,
        amount: l.price * l.qty, seller: l.seller, art: l.art, seed: l.seed, status: "À livrer"
      });
    });
    db.cart = [];
    PM.save();
    closeLayers();
    ui.ordersTab = "orders";
    PM.go("orders");
    toast(lines.length > 1 ? "Commande envoyée" : "Commande envoyée au vendeur");
  }

  /* ---------------- composer / publier ---------------- */
  function mediaStyle(m) {
    if (!m) return "";
    var parts = [];
    if (m.filter && m.filter !== "none" && PM.FILTERS[m.filter]) parts.push("filter:" + PM.FILTERS[m.filter]);
    if (m.rotate) parts.push("transform:rotate(" + m.rotate + "deg)");
    return parts.length ? ' style="' + parts.join(";") + '"' : "";
  }

  function pickHtml() {
    var pick = ui.pick;
    if (!pick || !pick.url) return '<div class="media-empty">' + L("Aucune photo ou vidéo choisie") + "</div>";
    var m = { filter: pick.filter, rotate: pick.rotate };
    if (pick.type === "video") {
      var seg = "";
      if (pick.end) seg = ' data-start="' + (pick.start || 0) + '" data-end="' + pick.end + '"';
      return '<video src="' + esc(pick.url) + '" controls playsinline' + seg + mediaStyle(m) + "></video>";
    }
    return '<img src="' + esc(pick.url) + '" alt=""' + mediaStyle(m) + ">";
  }

  function filterChips() {
    if (false) return "";
    return Object.keys(PM.FILTERS).map(function (key) {
      var label = { none: "Original", clair: "Clair", chaud: "Chaud", froid: "Froid", nb: "N&B", vif: "Vif" }[key];
      var active = ui.pick && ui.pick.filter === key;
      return '<button class="chip ' + (active ? "active" : "") + '" data-action="filterMedia" data-id="' + key + '">' + L(label) + "</button>";
    }).join("");
  }

  function trimHtml() {
    var p = ui.pick;
    if (!p || p.type !== "video" || !p.duration) return "";
    var d = p.duration;
    var start = p.start || 0;
    var end = p.end || d;
    return '<div class="trim">' +
      '<div class="trim-row"><span>' + L("Début") + '</span><b id="trimStartLabel">' + start.toFixed(1) + 's</b></div>' +
      '<input type="range" id="trimStart" min="0" max="' + d.toFixed(1) + '" step="0.1" value="' + start + '">' +
      '<div class="trim-row"><span>' + L("Fin") + '</span><b id="trimEndLabel">' + end.toFixed(1) + 's</b></div>' +
      '<input type="range" id="trimEnd" min="0" max="' + d.toFixed(1) + '" step="0.1" value="' + end + '">' +
      '<div class="hint">' + L("Coupe appliquée à la lecture dans l'application. Le fichier envoyé reste complet.") + "</div>" +
      "</div>";
  }

  function refreshPick() {
    var box = PM.$("#pickPreview");
    if (box) box.innerHTML = pickHtml();
    var chips = PM.$("#pickFilters");
    if (chips) chips.innerHTML = filterChips();
    var trim = PM.$("#pickTrim");
    if (trim) {
      trim.innerHTML = trimHtml();
      bindTrim();
    }
  }

  function bindTrim() {
    var a = PM.$("#trimStart"), b = PM.$("#trimEnd");
    if (!a || !b || !ui.pick) return;
    function sync() {
      var start = Number(a.value), end = Number(b.value);
      if (end <= start + 0.3) {
        if (this === a) { end = start + 0.3; b.value = end; }
        else { start = end - 0.3; a.value = start; }
      }
      ui.pick.start = Math.max(0, start);
      ui.pick.end = Math.min(ui.pick.duration, end);
      var la = PM.$("#trimStartLabel"), lb = PM.$("#trimEndLabel");
      if (la) la.textContent = ui.pick.start.toFixed(1) + "s";
      if (lb) lb.textContent = ui.pick.end.toFixed(1) + "s";
      var v = PM.$("#pickPreview video");
      if (v) { try { v.currentTime = ui.pick.start; } catch (e) {} }
    }
    a.oninput = sync;
    b.oninput = sync;
  }

  /* Lecture limitée au segment choisi, partout dans l'application. */
  document.addEventListener("play", function (e) {
    var v = e.target;
    if (!v || v.tagName !== "VIDEO") return;
    var start = parseFloat(v.dataset.start || "0");
    if (start > 0 && Math.abs(v.currentTime - start) > 0.4) {
      try { v.currentTime = start; } catch (err) {}
    }
  }, true);

  document.addEventListener("timeupdate", function (e) {
    var v = e.target;
    if (!v || v.tagName !== "VIDEO") return;
    var end = parseFloat(v.dataset.end || "0");
    if (end > 0 && v.currentTime >= end) {
      try { v.pause(); v.currentTime = parseFloat(v.dataset.start || "0"); } catch (err) {}
    }
  }, true);

  function readImage(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("Lecture impossible")); };
      reader.onload = function () {
        var src = reader.result;
        var img = new Image();
        img.onerror = function () { resolve(src); };
        img.onload = function () {
          try {
            var max = 1280;
            var scale = Math.min(1, max / Math.max(img.width, img.height));
            var canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            var ctx = canvas.getContext("2d");
            if (!ctx) return resolve(src);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
          } catch (e) { resolve(src); }
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    });
  }


  /* Réduction d'une vidéo trop lourde, directement sur le téléphone.
     Objectif : rester sous la limite du stockage (50 Mo par fichier). */
  function humanMo(b) { return (b / (1024 * 1024)).toFixed(1).replace(".0", "") + " Mo"; }


  function wrapLines(ctx, txt, maxW) {
    var words = String(txt).split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = t;
    });
    if (cur) lines.push(cur);
    return lines.slice(0, 4);
  }

  /* Texte : fixe, défilant (marquee) ou montant (générique). */
  function drawCaption(ctx, txt, cw, ch, mode, p) {
    if (!txt) return;
    var fs = Math.max(14, Math.round(cw / 18));
    ctx.font = "700 " + fs + "px system-ui, sans-serif";
    ctx.lineWidth = Math.max(3, Math.round(fs / 6));
    ctx.strokeStyle = "rgba(0,0,0,.6)";
    ctx.fillStyle = "#fff";
    p = Math.max(0, Math.min(1, p || 0));
    if (mode === "defile") {
      ctx.textAlign = "left";
      var wm = ctx.measureText(txt).width;
      var x = cw - (cw + wm) * p;
      var y = ch - Math.round(ch * 0.12);
      ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
      ctx.textAlign = "center";
      return;
    }
    if (mode === "monte") {
      ctx.textAlign = "center";
      var lines = wrapLines(ctx, txt, cw * 0.88);
      var lh = Math.round(fs * 1.3);
      var block = lines.length * lh;
      var travel = ch + block;
      var top = ch - travel * p + lh;
      lines.forEach(function (ln, i) {
        var yy = top + i * lh;
        if (yy < -lh || yy > ch + lh) return;
        ctx.strokeText(ln, cw / 2, yy, cw * 0.9);
        ctx.fillText(ln, cw / 2, yy, cw * 0.9);
      });
      return;
    }
    ctx.textAlign = "center";
    var yy2 = ch - Math.round(ch * 0.12);
    ctx.strokeText(txt, cw / 2, yy2, cw * 0.9);
    ctx.fillText(txt, cw / 2, yy2, cw * 0.9);
  }

  function styleFilter(name) {
    return name === "clair" ? "brightness(1.10) saturate(1.05)"
      : name === "chaud" ? "sepia(0.28) saturate(1.25) brightness(1.04)"
      : name === "froid" ? "hue-rotate(-12deg) saturate(1.15) brightness(1.02)"
      : (name === "noir" || name === "nb") ? "grayscale(1) contrast(1.05)"
      : name === "vif" ? "contrast(1.18) saturate(1.4)"
      : "none";
  }


  /* ---------- multi-scènes + transitions ---------- */
  function drawCover(ctx, v, cw, ch) {
    var w = v.videoWidth || cw, h = v.videoHeight || ch;
    var sc = Math.max(cw / w, ch / h);
    var dw = w * sc, dh = h * sc;
    ctx.drawImage(v, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  }

  function renderScenes(files, opts, onProgress) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var els = [], urls = [], ac = null, rec = null, chunks = [], done = false;
      function fail(e) { if (done) return; done = true; cleanup(); reject(e); }
      function cleanup() {
        try { els.forEach(function (v) { v.pause(); }); } catch (e) {}
        try { urls.forEach(function (u) { URL.revokeObjectURL(u); }); } catch (e) {}
        try { if (ac) ac.close(); } catch (e) {}
      }
      var loaded = 0;
      files.forEach(function (f) {
        var v = document.createElement("video");
        v.playsInline = true; v.preload = "auto"; v.muted = false;
        var u = URL.createObjectURL(f); urls.push(u); v.src = u;
        v.onloadedmetadata = function () { loaded++; if (loaded === files.length) start(); };
        v.onerror = function () { fail(new Error("Une scène est illisible")); };
        els.push(v);
      });
      if (!files.length) return fail(new Error("Aucune scène"));

      function start() {
        var w = els[0].videoWidth, h = els[0].videoHeight;
        if (!w || !h) return fail(new Error("Scènes illisibles"));
        var maxSide = Number(opts.maxSide) || 1280;
        var sc = Math.min(1, maxSide / Math.min(w, h));
        var cw = Math.round(w * sc / 2) * 2, ch = Math.round(h * sc / 2) * 2;
        var canvas = document.createElement("canvas");
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext("2d");
        if (!ctx) return fail(new Error("Montage impossible sur ce téléphone"));
        var stream = canvas.captureStream(30);
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            ac = new AC();
            var dest = ac.createMediaStreamDestination();
            var vol = opts.volume == null ? 1 : Math.max(0, Math.min(1, Number(opts.volume)));
            els.forEach(function (v) {
              try {
                var srcNode = ac.createMediaElementSource(v);
                var g = ac.createGain();
                g.gain.value = vol;
                srcNode.connect(g); g.connect(dest);
              } catch (e) {}
            });
            if (opts.music) {
              try {
                var m = document.createElement("audio");
                var mu = URL.createObjectURL(opts.music); urls.push(mu);
                m.src = mu; m.loop = true;
                var mn = ac.createMediaElementSource(m);
                var mg = ac.createGain();
                mg.gain.value = opts.musicVol == null ? 0.7 : Math.max(0, Math.min(1, Number(opts.musicVol)));
                mn.connect(mg); mg.connect(dest);
                m.play().catch(function () {});
              } catch (e) {}
            }
            dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
          }
        } catch (e) { ac = null; }

        var mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
          .filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); })[0];
        if (!mime) return fail(new Error("Ce navigateur ne sait pas monter la vidéo"));
        var total = els.reduce(function (n, v) { return n + (isFinite(v.duration) ? v.duration : 0); }, 0);
        var bits = Math.round(((opts.targetBytes || PM.MAX_UPLOAD * 0.8) * 8 / Math.max(1, total)) * 0.8);
        bits = Math.max(500000, Math.min(6000000, bits));
        try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bits, audioBitsPerSecond: 128000 }); }
        catch (e) { try { rec = new MediaRecorder(stream, { mimeType: mime }); } catch (e2) { return fail(e2); } }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var blob = new Blob(chunks, { type: mime.split(";")[0] });
          if (!blob.size) return fail(new Error("Montage échoué (vidéo vide)"));
          var ext = mime.indexOf("mp4") === 0 ? ".mp4" : ".webm";
          var out = new File([blob], "montage-" + Date.now() + ext, { type: blob.type });
          done = true; cleanup(); resolve(out);
        };
        try { rec.start(1000); } catch (e) { return fail(e); }

        var tr = opts.transition || "cut";
        var overlap = tr === "cut" ? 0 : 0.7;
        var cssFilter = opts.filter ? styleFilter(opts.filter) : "none";
        var txt = (opts.text || "").slice(0, 90);
        var elapsed = 0, raf = null;

        function overlayText() {
          if (!txt) return;
          drawCaption(ctx, txt, cw, ch, opts.textMode, total ? Math.min(1, elapsed / total) : 0);
        }

        function run(i) {
          if (i >= els.length) { try { rec.stop(); } catch (e) {} return; }
          var v = els[i];
          var next = els[i + 1] || null;
          var dur = isFinite(v.duration) ? v.duration : 0;
          var ov = next ? overlap : 0;
          if (next && ov) { try { next.currentTime = 0; next.play(); } catch (e) {} }
          try { v.currentTime = 0; } catch (e) {}
          var pr = v.play();
          if (pr && pr.catch) pr.catch(function () {});
          function tick() {
            if (done) return;
            try {
              ctx.filter = cssFilter || "none";
              ctx.globalAlpha = 1;
              drawCover(ctx, v, cw, ch);
              ctx.filter = "none";
              var inOv = next && ov && v.currentTime >= dur - ov;
              if (inOv) {
                var k = Math.max(0, Math.min(1, (v.currentTime - (dur - ov)) / ov));
                ctx.globalAlpha = k;
                if (tr === "slide") {
                  var off = Math.round(cw * (1 - k));
                  ctx.drawImage(next, off, 0, cw, ch);
                } else {
                  drawCover(ctx, next, cw, ch);
                }
                ctx.globalAlpha = 1;
              }
              overlayText();
            } catch (e) {}
            if (onProgress && total) onProgress(Math.min(99, Math.round(((elapsed + Math.min(v.currentTime, dur)) / total) * 100)));
            if (v.ended || (dur && v.currentTime >= dur - 0.03)) {
              elapsed += dur - ov;
              try { v.pause(); } catch (e) {}
              run(i + 1);
              return;
            }
            raf = requestAnimationFrame(tick);
          }
          raf = requestAnimationFrame(tick);
        }
        run(0);
        setTimeout(function () { if (rec && rec.state === "recording") { try { rec.stop(); } catch (e) {} } }, (total + 15) * 1000);
      }
    });
  }

  /* ---------- extraire le son d'une vidéo (WAV) ---------- */
  function encodeWav(audio) {
    var ch = audio.numberOfChannels, len = audio.length, sr = audio.sampleRate;
    var buf = new ArrayBuffer(44 + len * ch * 2);
    var dv = new DataView(buf);
    function str(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
    str(0, "RIFF"); dv.setUint32(4, 36 + len * ch * 2, true); str(8, "WAVE");
    str(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true);
    str(36, "data"); dv.setUint32(40, len * ch * 2, true);
    var chans = [];
    for (var c = 0; c < ch; c++) chans.push(audio.getChannelData(c));
    var o = 44;
    for (var i = 0; i < len; i++) {
      for (var c2 = 0; c2 < ch; c2++) {
        var smp = Math.max(-1, Math.min(1, chans[c2][i]));
        dv.setInt16(o, smp < 0 ? smp * 0x8000 : smp * 0x7fff, true);
        o += 2;
      }
    }
    return buf;
  }

  function extractAudio(file) {
    return new Promise(function (resolve, reject) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return reject(new Error("Extraction impossible sur ce navigateur"));
      file.arrayBuffer().then(function (buf) {
        var ac = new AC();
        ac.decodeAudioData(buf, function (audio) {
          try {
            var wav = encodeWav(audio);
            var nm = String(file.name || "son").replace(/\.[^.]+$/, "") + ".wav";
            try { ac.close(); } catch (e) {}
            resolve(new File([wav], nm, { type: "audio/wav" }));
          } catch (e) { reject(e); }
        }, function () { reject(new Error("Ce fichier n'a pas de piste audio lisible")); });
      }).catch(reject);
    });
  }

  function speakText(t) {
    if (!window.speechSynthesis) return toast("La voix n'est pas disponible sur ce téléphone");
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(t).slice(0, 400));
      u.lang = "fr-FR";
      u.rate = 1;
      window.speechSynthesis.speak(u);
      toast("Le téléphone lit le texte");
    } catch (e) { toast("Voix indisponible"); }
  }

  /* Rendu vidéo : filtre, format, vitesse, texte, volume, musique — sur le téléphone. */
  function renderVideo(file, opts, onProgress) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var v = document.createElement("video");
      v.playsInline = true;
      v.preload = "auto";
      v.crossOrigin = "anonymous";
      var src = URL.createObjectURL(file);
      v.src = src;
      var ac = null, finished = false, musicEl = null, musicUrl = null;
      function done(res, val) {
        if (finished) return; finished = true;
        try { v.pause(); } catch (e) {}
        try { URL.revokeObjectURL(src); } catch (e) {}
        try { if (musicEl) musicEl.pause(); } catch (e) {}
        try { if (musicUrl) URL.revokeObjectURL(musicUrl); } catch (e) {}
        try { if (ac) ac.close(); } catch (e) {}
        res(val);
      }
      v.onerror = function () { done(reject, new Error("Format non lisible par ce navigateur")); };
      v.onloadedmetadata = function () {
        var w = v.videoWidth, h = v.videoHeight, dur = isFinite(v.duration) ? v.duration : 0;
        if (!w || !h) return done(reject, new Error("Vidéo illisible"));
        var speed = Math.max(0.25, Math.min(3, Number(opts.speed) || 1));
        var maxSide = Number(opts.maxSide) || 720;
        /* cadrage selon le format demandé */
        var ratio = opts.ratio || "";
        var sw = w, sh = h, sx = 0, sy = 0;
        if (ratio === "9:16" || ratio === "1:1" || ratio === "16:9") {
          var tr = ratio === "9:16" ? 9 / 16 : ratio === "1:1" ? 1 : 16 / 9;
          if (w / h > tr) { sw = Math.round(h * tr); sx = Math.round((w - sw) / 2); }
          else { sh = Math.round(w / tr); sy = Math.round((h - sh) / 2); }
        }
        var scale = Math.min(1, maxSide / Math.min(sw, sh));
        var cw = Math.max(2, Math.round(sw * scale / 2) * 2);
        var ch = Math.max(2, Math.round(sh * scale / 2) * 2);
        var canvas = document.createElement("canvas");
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext("2d");
        if (!ctx) return done(reject, new Error("Montage impossible sur ce téléphone"));
        var stream = canvas.captureStream(30);
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            ac = new AC();
            var dest = ac.createMediaStreamDestination();
            var vol = opts.volume === 0 ? 0 : (opts.volume == null ? 1 : Number(opts.volume));
            if (vol > 0) {
              try {
                var node = ac.createMediaElementSource(v);
                var g = ac.createGain();
                g.gain.value = vol;
                node.connect(g); g.connect(dest);
              } catch (e) {}
            }
            if (opts.music) {
              try {
                musicEl = document.createElement("audio");
                musicUrl = URL.createObjectURL(opts.music);
                musicEl.src = musicUrl;
                musicEl.loop = true;
                var mnode = ac.createMediaElementSource(musicEl);
                var mg = ac.createGain();
                mg.gain.value = opts.musicVol == null ? 0.7 : Math.max(0, Math.min(1, Number(opts.musicVol)));
                mnode.connect(mg); mg.connect(dest);
                musicEl.play().catch(function () {});
              } catch (e) { musicEl = null; }
            }
            if (dest.stream.getAudioTracks().length) dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
          }
        } catch (e) { ac = null; }
        var realDur = dur / speed;
        var bits = Number(opts.videoBits) || Math.max(400000, Math.min(6000000, Math.round(((opts.targetBytes || PM.MAX_UPLOAD * 0.8) * 8 / Math.max(1, realDur)) * 0.8)));
        var mime = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
          .filter(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); })[0];
        if (!mime) return done(reject, new Error("Ce navigateur ne sait pas monter la vidéo"));
        var rec;
        try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bits, audioBitsPerSecond: 128000 }); }
        catch (e) { try { rec = new MediaRecorder(stream, { mimeType: mime }); } catch (e2) { return done(reject, e2); } }
        var chunks = [];
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var blob = new Blob(chunks, { type: mime.split(";")[0] });
          if (!blob.size) return done(reject, new Error("Montage échoué (vidéo vide)"));
          var ext = mime.indexOf("mp4") === 0 ? ".mp4" : ".webm";
          var nm = String(file.name || "video").replace(/\.[^.]+$/, "") + ext;
          done(resolve, new File([blob], nm, { type: blob.type }));
        };
        var cssFilter = opts.filter ? styleFilter(opts.filter) : "none";
        var txt = (opts.text || "").slice(0, 90);
        var running = true;
        (function draw() {
          if (!running) return;
          if (!v.paused && !v.ended) {
            try {
              ctx.filter = cssFilter || "none";
              ctx.drawImage(v, sx, sy, sw, sh, 0, 0, cw, ch);
              ctx.filter = "none";
              if (txt) drawCaption(ctx, txt, cw, ch, opts.textMode, dur ? v.currentTime / dur : 0);
            } catch (e) {}
          }
          if (onProgress && dur) onProgress(Math.min(99, Math.round((v.currentTime / dur) * 100)));
          requestAnimationFrame(draw);
        })();
        v.onended = function () { running = false; try { rec.stop(); } catch (e) {} };
        try { v.playbackRate = speed; } catch (e) {}
        try { rec.start(1000); } catch (e) { running = false; return done(reject, e); }
        v.currentTime = 0;
        var playing = v.play();
        if (playing && playing.catch) playing.catch(function () {
          running = false; try { rec.stop(); } catch (e) {}
          done(reject, new Error("Lecture bloquée : touchez l'écran puis réessayez"));
        });
        setTimeout(function () { if (rec.state === "recording") { running = false; try { rec.stop(); } catch (e) {} } }, (realDur + 10) * 1000);
      };
    });
  }

  function compressVideo(file, targetBytes, onProgress, musicFile) {
    return renderVideo(file, { targetBytes: targetBytes, music: musicFile, maxSide: 720 }, onProgress);
  }

  function proposeShrink(file) {
    var box = window.PM.overlay ? window.PM.overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Vidéo trop lourde</h3>' +
      '<p class="pm-text">Cette vidéo fait <b>' + humanMo(file.size) + '</b>. Le stockage permanent accepte <b>50 Mo</b> par fichier. Je peux la réduire sur ton téléphone, sans la publier ailleurs.</p>' +
      '<div id="shrinkBar" class="pm-text" style="font-weight:600"></div>' +
      '<button class="pm-row" data-shrink="go">Réduire et continuer</button>' +
      '<button class="pm-row pm-cancel" data-shrink="close">Annuler</button>'
    ) : null;
    if (!box) return;
    box.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-shrink]") : null;
      if (!b) return;
      if (b.getAttribute("data-shrink") === "close") { if (window.PM.closeOverlay) window.PM.closeOverlay(); return; }
      b.disabled = true;
      b.textContent = "Réduction en cours…";
      var label = document.getElementById("shrinkBar");
      if (label) label.textContent = "Préparation… (cela peut prendre quelques minutes)";
      compressVideo(file, 40 * 1024 * 1024, function (p) {
        if (label) label.textContent = "Réduction : " + p + " %";
      }).then(function (small) {
        if (label) label.textContent = "Réduite à " + humanMo(small.size) + " ✓";
        if (window.PM.closeOverlay) window.PM.closeOverlay();
        toast("Vidéo réduite à " + humanMo(small.size));
        openPick(small);
      }).catch(function (err) {
        b.disabled = false;
        b.textContent = "Réessayer";
        if (label) label.textContent = "Échec : " + (err && err.message ? err.message : "réduction impossible") + " — essaie une vidéo plus courte.";
      });
    });
  }

  function openPick(file) {
    window.PM = window.PM || {};
    if (typeof handlePick === "function") return handlePick(file, true);
  }

  function mixIfNeeded() {
    if (!ui.pick || !ui.music || ui.pick.type !== "video" || ui.pick.mixed) return Promise.resolve(ui.pick);
    var p = ui.pick;
    return compressVideo(p.file, PM.MAX_UPLOAD * 0.85, function (pct) { toast("Ajout du son… " + pct + "%"); }, ui.music)
      .then(function (out) {
        var nf = new File([out.blob], out.name, { type: out.blob.type });
        ui.pick = { url: URL.createObjectURL(nf), type: "video", file: nf, filter: p.filter, rotate: p.rotate, start: 0, end: 0, duration: 0, mixed: true };
        refreshPick();
        toast("Son ajouté à la vidéo");
        return ui.pick;
      });
  }

  function handlePick(file, forced) {
    if (!file) return;
    if (file.size > PM.MAX_UPLOAD && !forced) {
      if ((file.type || "").indexOf("video") === 0) return proposeShrink(file);
      return toast("Fichier trop lourd (" + Math.round(PM.MAX_UPLOAD / (1024 * 1024)) + " Mo maximum)");
    }
    if ((file.type || "").indexOf("video") === 0) {
      ui.pick = { url: URL.createObjectURL(file), type: "video", file: file, filter: "none", rotate: 0, start: 0, end: 0, duration: 0 };
      refreshPick();
      var probe = document.createElement("video");
      probe.preload = "metadata";
      probe.onloadedmetadata = function () {
        if (!ui.pick || ui.pick.file !== file) return;
        ui.pick.duration = isFinite(probe.duration) ? probe.duration : 0;
        ui.pick.end = ui.pick.duration;
        refreshPick();
      };
      probe.src = ui.pick.url;
      if (ui.music) mixIfNeeded().catch(function () { toast("Ajout du son impossible"); });
      return;
    }
    readImage(file).then(function (url) {
      ui.pick = { url: url, type: "image", file: file, filter: "none", rotate: 0 };
      refreshPick();
    }).catch(function () { toast("Image illisible"); });
  }

  function composeFields(type) {
    var f = "";
    if (type === "story") {
      f = '<div class="field"><label>' + L("Texte de la story") + '</label><textarea id="pubText" placeholder="' + L("Ce que tu veux montrer…") + '"></textarea></div>';
    } else if (type === "text") {
      f = '<div class="field"><label>' + L("Ton message") + '</label><textarea id="pubText" placeholder="' + L("Quoi de neuf à Kin ?") + '"></textarea></div>';
    } else if (type === "product") {
      f = '<div class="field"><label>' + L("Nom") + '</label><input id="pubName" placeholder="' + L("Ex. Pagne wax 6 yards") + '"></div>' +
        '<div class="field"><label>' + L("Prix (FC)") + '</label><input id="pubPrice" type="number" inputmode="numeric" placeholder="18000"></div>' +
        '<div class="field"><label>' + L("Description") + '</label><textarea id="pubText" placeholder="' + L("Détails, livraison…") + '"></textarea></div>';
    } else if (type === "dish") {
      f = '<div class="field"><label>' + L("Nom du plat") + '</label><input id="pubName" placeholder="' + L("Ex. Liboke de poisson") + '"></div>' +
        '<div class="field"><label>' + L("Prix (FC)") + '</label><input id="pubPrice" type="number" inputmode="numeric" placeholder="12000"></div>' +
        '<div class="field"><label>' + L("Détails") + '</label><textarea id="pubText" placeholder="' + L("Ingrédients, délai, zone de livraison…") + '"></textarea></div>';
    } else if (type === "group") {
      f = '<div class="field"><label>' + L("Nom du groupe") + '</label><input id="pubName" placeholder="' + L("Ex. Cuisine de Kin") + '"></div>' +
        '<div class="field"><label>' + L("Description") + '</label><textarea id="pubText"></textarea></div>';
    } else if (type === "challenge") {
      f = '<div class="field"><label>' + L("Nom du défi") + '</label><input id="pubName" placeholder="' + L("Ex. Meilleur liboke") + '"></div>' +
        '<div class="field"><label>' + L("Lot (FC)") + '</label><input id="pubPrice" type="number" inputmode="numeric" placeholder="30000"></div>' +
        '<div class="field"><label>' + L("Règles") + '</label><textarea id="pubText"></textarea></div>';
    } else {
      f = '<div class="field"><label>' + L("Titre du live") + '</label><input id="pubName" placeholder="' + L("Ex. Liboke en direct") + '"></div>' +
        '<div class="field"><label>' + L("Description") + '</label><textarea id="pubText"></textarea></div>';
    }
    f += '<div class="field"><label>' + L("Photo ou vidéo") + (type === "story" ? "" : " (" + L("optionnel") + ")") + "</label>" +
      '<div class="media-pick" id="pickPreview">' + pickHtml() + "</div>" +
      '<div class="chips" id="pickFilters" style="padding:8px 0;flex-wrap:wrap">' + filterChips() + "</div>" +
      '<div id="pickTrim"></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
        '<button class="btn ghost sm" data-action="pickMedia" data-id="photo">' + ico("image") + " " + L("Photos") + "</button>" +
        '<button class="btn ghost sm" data-action="pickMedia" data-id="video">' + ico("video") + " " + L("Vidéos") + "</button>" +
        '<button class="btn ghost sm" data-action="pickMedia" data-id="camera">' + ico("camera") + " " + L("Caméra") + "</button>" +
        '<button class="btn ghost sm" data-action="rotateMedia">' + ico("refresh") + " " + L("Pivoter") + "</button>" +
        '<button class="btn ghost sm" data-action="openEditor">' + ico("video") + " " + L("Monter") + "</button>" +
        '<button class="btn ghost sm" data-action="pickMusic">' + ico("mic") + " " + L("Son / musique") + "</button>" +
        '<button class="btn ghost sm" data-action="clearMedia">' + ico("x") + " " + L("Retirer") + "</button>" +
      "</div>" +
      '<input id="pubFile" type="file" accept="image/*" hidden>' +
      '<input id="pubVideo" type="file" accept="video/*" hidden>' +
      '<input id="pubCamera" type="file" accept="image/*" capture="environment" hidden>' +
      '<input id="pubCameraVideo" type="file" accept="video/*" capture="environment" hidden>' +
      '<input id="pubMusic" type="file" accept="audio/*" hidden>' +
      '<input id="pubScenes" type="file" accept="video/*" multiple hidden>' +
      '<div class="hint">' + L("Galerie : photos et vidéos. Caméra : filme directement (2 minutes max). Vidéo jusqu’à 48 Mo, et un son du téléphone peut être ajouté.") + "</div></div>";
    return f;
  }

  function openCompose(type) {
    ui.pick = null;
    ui.music = null;
    ui.scenes = null;
    ui.edit = null;
    var labels = { story: "Story (24 h)", live: "Live", text: "Texte", product: "Produit", group: "Groupe", challenge: "Défi", dish: "Plat" };
    sheet(labels[type] || "Publier",
      '<div class="pad" style="padding-top:0">' + composeFields(type) +
      '<button class="btn primary block" data-action="doPublish" data-id="' + type + '">' + L("Publier maintenant") + "</button></div>");
  }

  function doPublish(type) {
    var text = (PM.$("#pubText") || {}).value || "";
    var name = (PM.$("#pubName") || {}).value || "";
    var price = parseInt((PM.$("#pubPrice") || {}).value, 10) || 0;
    var seed = PM.hash(name + text + Date.now());
    var media = ui.pick && ui.pick.url ? { url: ui.pick.url, type: ui.pick.type, filter: ui.pick.filter, rotate: ui.pick.rotate, start: ui.pick.start || 0, end: ui.pick.end || 0 } : null;
    if ((type === "text" || type === "story") && !text.trim() && !media) return toast("Ajoute un texte ou une photo");
    if (["product", "dish", "group", "challenge", "live"].indexOf(type) > -1 && !name.trim()) return toast("Ajoute un nom");

    if (type === "story") {
      db.stories.unshift({ id: PM.uid("s"), by: "me", caption: text, art: "dance", seed: seed, media: media });
      closeLayers(); PM.go("home"); toast("Story publiée");
    } else if (type === "text") {
      db.posts.unshift({ id: PM.uid("p"), by: "me", kind: "photo", text: text, likes: 0, comments: 0, shares: 0, art: "city", seed: seed, when: "À l'instant", media: media });
      closeLayers(); PM.go("home"); toast("Publication ajoutée");
    } else if (type === "product") {
      var prod = { id: PM.uid("pr"), name: name, price: price, seller: db.me.name, commune: db.me.city, art: "market", seed: seed, cat: "Autre", media: media };
      db.products.unshift(prod);
      db.posts.unshift({ id: PM.uid("p"), by: "me", kind: "product", title: name, text: text || name, price: price, likes: 0, comments: 0, shares: 0, art: "market", seed: seed, when: "À l'instant", media: media });
      closeLayers(); PM.go("market"); toast("Produit en vente");
    } else if (type === "dish") {
      db.dishes.unshift({ id: PM.uid("d"), name: name, price: price, seller: db.me.name, commune: db.me.city, prep: "30 min", art: "food", seed: seed, media: media });
      db.posts.unshift({ id: PM.uid("p"), by: "me", kind: "dish", title: name, text: text || name, price: price, likes: 0, comments: 0, shares: 0, art: "food", seed: seed, when: "À l'instant", media: media });
      closeLayers(); PM.go("food"); toast("Plat publié");
    } else if (type === "group") {
      db.groups.unshift({ id: PM.uid("g"), name: name, members: 1, art: "dance", seed: seed, joined: true });
      closeLayers(); PM.go("groups"); toast("Groupe créé");
    } else if (type === "challenge") {
      db.challenges.unshift({ id: PM.uid("c"), name: name, prize: fc(price), ends: "7 jours", joined: 1, art: "trophy", seed: seed });
      closeLayers(); PM.go("defis"); toast("Défi créé");
    } else if (type === "live") {
      db.lives.unshift({ id: PM.uid("l"), by: "me", title: name, viewers: 1, art: "dance", seed: seed });
      closeLayers(); PM.go("live"); toast("Live lancé");
    }
    ui.pick = null;
    PM.save();
  }

  /* ---------------- fiches ---------------- */
  function openPerson(id) {
    var p = person(id);
    var following = PM.isFollowing(id);
    var body = '<div class="pad center" style="padding-top:0">' +
      '<div style="width:84px;height:84px;margin:0 auto 8px">' + avatar(p, 84) + "</div>" +
      "<b style=\"font-size:1.05rem\">" + esc(p.name) + "</b>" +
      '<div class="small muted">@' + esc(p.handle) + (p.commune ? " · " + esc(p.commune) : "") + "</div>" +
      '<div class="small" style="margin:10px 0 14px">' + (p.online ? L("En ligne") : L("Hors ligne")) + "</div>" +
      '<div class="row" style="gap:8px">' +
        '<button class="btn primary" style="flex:1" data-action="openChat" data-id="' + id + '">' + ico("chat") + " " + L("Message") + "</button>" +
        '<button class="icon-btn solid" data-action="startCall" data-id="' + id + '" data-mode="audio">' + ico("phone") + "</button>" +
        '<button class="icon-btn solid" data-action="startCall" data-id="' + id + '" data-mode="video">' + ico("video") + "</button>" +
      "</div>" +
      '<button class="btn ghost block" style="margin-top:8px" data-action="follow" data-id="' + id + '">' + (following ? L("Ne plus suivre") : L("Suivre")) + "</button>" +
      "</div>";
    sheet(p.name, body);
  }

  function openProduct(id) {
    var p = null;
    db.products.forEach(function (x) { if (x.id === id) p = x; });
    if (!p) return;
    var body = '<div style="padding:0 16px">' +
      '<div class="art-fill" style="border-radius:18px;overflow:hidden;height:220px">' + (p.media ? '<img src="' + esc(PM.mediaSrc(p.media.url)) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : art(p.art, p.seed, 400, 400)) + "</div>" +
      '<h3 style="margin:12px 0 2px">' + esc(p.name) + "</h3>" +
      '<div class="bold" style="color:var(--blue);font-size:1.1rem">' + fc(p.price) + "</div>" +
      '<div class="small muted">' + esc(p.seller) + " · " + esc(p.commune) + " · " + esc(p.cat) + "</div>" +
      '<div class="row" style="gap:8px;margin-top:14px">' +
        '<button class="btn ghost" style="flex:1" data-action="addToCart" data-id="' + p.id + '">' + L("Ajouter au panier") + "</button>" +
        '<button class="btn primary" style="flex:1" data-action="buyProduct" data-id="' + p.id + '">' + L("Commander") + "</button>" +
      "</div></div>";
    sheet("Produit", body);
  }

  function openComments(id) {
    var p = PM.postById(id);
    if (!p) return;
    var list = p.commentsList || [];
    var body = '<div style="padding:0 16px 8px;max-height:46vh;overflow:auto">' +
      (list.length ? list.map(function (c) {
        return '<div class="row" style="align-items:flex-start;padding:8px 0"><span style="flex:0 0 34px">' + avatar(person(c.by), 34) + "</span>" +
          '<div><b class="small">' + esc(person(c.by).name) + '</b><div class="small">' + esc(c.text) + '</div><div class="tiny muted">' + esc(c.t) + "</div></div></div>";
      }).join("") : '<div class="note" style="padding:10px 0">' + L("Sois le premier à commenter.") + "</div>") + "</div>" +
      '<div class="chat-input" style="position:static;transform:none;max-width:none;border-top:1px solid var(--line)">' +
      '<input id="newComment" placeholder="' + L("Ajouter un commentaire") + '" autocomplete="off">' +
      '<button data-action="addComment" data-id="' + id + '">' + ico("send") + "</button></div>";
    sheet("Commentaires (" + p.comments + ")", body);
  }

  function openPostMenu(id) {
    var p = PM.postById(id);
    if (!p) return;
    var following = PM.isFollowing(p.by);
    var body = '<div style="padding:0 8px 10px">' +
      '<button class="rowlink" data-action="follow" data-id="' + p.by + '">' + ico("userplus") + '<span class="lbl">' + (following ? L("Ne plus suivre") : L("Suivre")) + " " + esc(person(p.by).name) + "</span></button>" +
      '<button class="rowlink" data-action="save" data-id="' + p.id + '">' + ico("bookmark") + '<span class="lbl">' + (PM.isSaved(p.id) ? L("Retirer des enregistrements") : L("Enregistrer")) + "</span></button>" +
      '<button class="rowlink" data-action="copyLink" data-id="' + p.id + '">' + ico("share") + '<span class="lbl">' + L("Copier le lien") + "</span></button>" +
      '<button class="rowlink" data-action="reportPost" data-id="' + p.id + '">' + ico("flag") + '<span class="lbl">' + L("Signaler") + "</span></button>" +
      "</div>";
    sheet("Publication", body);
  }

  function openEditProfile() {
    ui.pick = null;
    var me = db.me;
    var body = '<div class="pad" style="padding-top:0">' +
      '<div class="field"><label>' + L("Prénom") + '</label><input id="meFirst" value="' + esc(me.firstName || "") + '"></div>' +
      '<div class="field"><label>' + L("Nom") + '</label><input id="meLast" value="' + esc(me.lastName || "") + '"></div>' +
      '<div class="field"><label>' + L("Nom d\'utilisateur") + '</label><input id="meHandle" value="' + esc(me.handle) + '"></div>' +
      '<div class="field"><label>' + L("Bio") + '</label><textarea id="meBio">' + esc(me.bio) + "</textarea></div>" +
      '<div class="field"><label>' + L("Téléphone") + '</label><input id="mePhone" value="' + esc(me.phone) + '"></div>' +
      '<div class="field"><label>' + L("E-mail") + '</label><input id="meEmail" type="email" value="' + esc(me.email || "") + '"></div>' +
      '<div class="field"><label>' + L("Ville") + '</label><input id="meCity" value="' + esc(me.city) + '"></div>' +
      '<div class="field"><label>' + L("Commune") + '</label><input id="meCommune" value="' + esc(me.commune || "") + '"></div>' +
      '<div class="field"><label>' + L("Adresse") + '</label><input id="meAddress" value="' + esc(me.address || "") + '"></div>' +
      '<div class="field"><label>' + L("Naissance") + '</label><input id="meBirth" value="' + esc(me.birth) + '"></div>' +
      '<div class="field"><label>' + L("Photo de profil") + '</label>' +
        '<div class="media-pick" id="pickPreview" style="min-height:96px">' + pickHtml() + "</div>" +
        '<div class="row" style="gap:6px;margin-top:8px">' +
          '<button class="btn ghost sm" data-action="pickMedia" data-id="file">' + ico("image") + " " + L("Galerie") + "</button>" +
          '<button class="btn ghost sm" data-action="pickMedia" data-id="camera">' + ico("camera") + " " + L("Caméra") + "</button>" +
          '<button class="btn ghost sm" data-action="clearMedia">' + ico("x") + " " + L("Retirer") + "</button>" +
        "</div>" +
        '<input id="pubFile" type="file" accept="image/*" hidden>' +
        '<input id="pubVideo" type="file" accept="video/*" hidden>' +
        '<input id="pubCamera" type="file" accept="image/*" capture="environment" hidden>' +
      '<button class="btn primary block" data-action="saveProfile">' + L("Enregistrer") + "</button></div>";
    sheet("Modifier mon profil", body);
  }

  function openPaymentSheet(id) {
    var o = null;
    db.orders.forEach(function (x) { if (x.id === id) o = x; });
    if (!o) return;
    var card = PM.payments && PM.payments.card;
    var cardEnabled = !!(card && card.enabled);
    var usd = card && card.rate ? (o.amount / card.rate).toFixed(2) : null;
    var walletOk = (db.me.wallet || 0) >= o.amount;
    var body = '<div class="pad" style="padding-top:0">' +
      '<div class="price-line"><span>' + esc(o.title) + "</span><b>" + fc(o.amount) + "</b></div>" +
      (usd ? '<div class="tiny muted" style="margin-top:4px">≈ $' + usd + " USD</div>" : "") +
      (cardEnabled ? '<button class="btn primary block" style="margin-top:16px" data-action="payCard" data-id="' + o.id + '">' + ico("wallet") + " " + L(card.demo ? "Payer par carte (test)" : "Payer par carte") + " · $" + usd + "</button>" : "") +
      '<button class="btn ghost block" style="margin-top:8px" data-action="go" data-route="payments">' + ico("phone") + " " + L("Mobile Money") + " · " + L("contrat en attente") + "</button>" +
      (walletOk ? '<button class="btn ghost block" style="margin-top:8px" data-action="payWallet" data-id="' + o.id + '">' + L("Portefeuille") + " · " + fc(db.me.wallet || 0) + "</button>" : "") +
      '<div class="note center" style="margin-top:12px">' + (card && card.demo ? L("Mode test : aucun débit réel, aucune carte demandée.") : L("Paiement sécurisé via Stripe. Aucun numéro de carte n'est stocké dans l'application.")) + "</div>" +
      (!cardEnabled ? '<div class="note center">' + L("Carte bancaire non configurée sur le serveur (clé Stripe + taux USD).") + "</div>" : "") +
      "</div>";
    sheet("Paiement", body);
  }

  function openNewMessage() {
    var body = '<div style="padding:0 12px 8px"><input id="msgSearch" placeholder="Chercher un nom" autocomplete="off" ' +
      'style="width:100%;height:46px;border-radius:12px;border:1px solid #dbe1ef;padding:0 12px;font-size:.95rem"></div>' +
      '<div id="msgList" style="padding:0 8px 10px">' + db.people.map(function (p) {
      return '<button class="rowlink" data-action="openChat" data-id="' + p.id + '">' + avatar(p, 38) + '<span class="lbl">' + esc(p.name) + "</span>" + ico("chevR") + "</button>";
    }).join("") + "</div>";
    sheet("Nouveau message", body);
    var input = PM.$("#msgSearch"), list = PM.$("#msgList");
    if (input && list) {
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        [].forEach.call(list.querySelectorAll("[data-id]"), function (row) {
          var txt = (row.textContent || "").toLowerCase();
          row.style.display = !q || txt.indexOf(q) > -1 ? "" : "none";
        });
      });
    }
  }

  /* ---------------- visite guidée ---------------- */
  var TOUR = [
    { t: "Bienvenue sur ProMixte", d: "Le fil, les vidéos, le marché, la cuisine et les motos de Kin — dans une seule application qui fonctionne vraiment." },
    { t: "Publie en un geste", d: "Le bouton bleu au centre publie une story, un plat, un produit, un défi ou un live. Tout apparaît immédiatement dans le fil." },
    { t: "Commande et vends", d: "Ajoute au panier depuis le Marché, ou commande un plat. La commande s'enregistre dans Commandes et ventes, avec le montant." },
    { t: "Parle et appelle", d: "Ouvre Messages pour écrire, ou Appels pour lancer un appel audio/vidéo (démo locale) et simuler un appel entrant." },
    { t: "Ton espace patron", d: "Passe en compte pro : tu débloques le tableau de bord, les publicités et l'Espace patron avec les revenus." }
  ];
  function openTour(i) {
    i = i || 0;
    ui.tourIndex = i;
    var step = TOUR[i];
    openLayer('<div class="tour-card">' +
      '<div class="tour-dots">' + TOUR.map(function (x, j) { return "<i class=\"" + (j === i ? "on" : "") + '"></i>'; }).join("") + "</div>" +
      "<h3>" + esc(step.t) + "</h3><p>" + esc(step.d) + "</p>" +
      '<div class="row"><button class="btn ghost" data-action="tourClose">' + L("Passer") + "</button><span class=\"spacer\"></span>" +
      '<button class="btn primary" data-action="tourNext" data-id="' + i + '">' + (i === TOUR.length - 1 ? L("Terminer") : L("Suivant")) + "</button></div></div>", true);
  }

  /* ---------------- connexion locale ---------------- */
  function openLogin() {
    openLayer('<div class="tour-card" style="max-width:400px">' +
      '<div class="center" style="margin-bottom:10px"><div class="art-fill" style="width:64px;height:64px;margin:0 auto;border-radius:20px;overflow:hidden">' + art("dance", 1, 100, 100) + "</div></div>" +
      '<h3 class="center">ProMixte</h3><p class="center">' + L("Compte local : cette version fonctionne sans serveur, tes données restent sur ce téléphone.") + "</p>" +
      '<div class="field"><label>' + L("Numéro de téléphone") + '</label><input id="loginPhone" inputmode="tel" placeholder="081 000 00 00"></div>' +
      '<button class="btn primary block" data-action="login">' + L("Se reconnecter") + "</button>" +
      '<div class="note center" style="margin-top:10px">' + L("Numéro du compte de démonstration : ") + esc(db.me.phone) + "</div></div>", true);
  }

  /* ---------------- actions ---------------- */
  function syncLike(id) {
    var p = PM.postById(id);
    if (!p) return;
    PM.$$('[data-action="like"][data-id="' + id + '"]').forEach(function (btn) {
      btn.classList.toggle("liked", PM.isLiked(id));
      var sp = btn.querySelector("span");
      if (sp) sp.textContent = fmt(PM.likeCount(p));
    });
  }
  function syncSave(id) {
    PM.$$('[data-action="save"][data-id="' + id + '"]').forEach(function (btn) {
      btn.classList.toggle("saved", PM.isSaved(id));
    });
  }

  var ACTIONS = {
    tab: function (el) { PM.go(el.dataset.id); },
    go: function (el) { PM.go(el.dataset.route, el.dataset.id ? { id: el.dataset.id } : {}); },
    back: function () { closeLayers(); PM.back(); },
    closeLayer: function () { closeLayers(); },
    menu: function () { openDrawer(); },
    drawerGo: function (el, e) {
      var r = el.dataset.route;
      closeLayers();
      if (r === "photos" || r === "story") { ui.profileTab = r; PM.go("profile"); }
      else PM.go(r);
    },

    like: function (el) {
      var id = el.dataset.id;
      var i = db.likes.indexOf(id);
      if (i > -1) db.likes.splice(i, 1); else db.likes.push(id);
      PM.save();
      syncLike(id);
      if (ui.screen === "active") refresh();
    },
    save: function (el) {
      var id = el.dataset.id;
      var i = db.saves.indexOf(id);
      if (i > -1) db.saves.splice(i, 1); else db.saves.push(id);
      PM.save(); syncSave(id); refresh(); toast(i > -1 ? "Retiré des enregistrements" : "Enregistré");
    },
    share: function (el) {
      var p = PM.postById(el.dataset.id);
      if (!p) return;
      p.shares = (p.shares || 0) + 1;
      PM.save();
      PM.$$('[data-action="share"][data-id="' + p.id + '"] span').forEach(function (s) { s.textContent = p.shares; });
      var link = location.origin + location.pathname + "#" + p.id;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { toast("Lien copié"); }, function () { toast("Partage enregistré"); });
      } else { toast("Partage enregistré"); }
    },
    comments: function (el) { openComments(el.dataset.id); },
    addComment: function (el) {
      var p = PM.postById(el.dataset.id);
      var input = PM.$("#newComment");
      if (!p || !input) return;
      var text = input.value.trim();
      if (!text) return toast("Écris un commentaire");
      p.commentsList = p.commentsList || [];
      p.commentsList.push({ by: "me", text: text, t: PM.nowTime() });
      p.comments++;
      PM.save();
      openComments(p.id);
      toast("Commentaire publié");
    },
    copyLink: function (el) {
      var link = location.origin + location.pathname + "#" + el.dataset.id;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { toast("Lien copié"); }, function () { toast("Copie impossible sur ce navigateur"); });
      } else { toast("Copie impossible sur ce navigateur"); }
    },
    reportPost: function () { closeLayers(); toast("Signalement envoyé"); },
    postMenu: function (el) { openPostMenu(el.dataset.id); },

    story: function (el) { openStory(el.dataset.id); },
    storyNext: function () { storyNext(); },
    storyPrev: function () { storyPrev(); },

    personSheet: function (el) { openPerson(el.dataset.id); },
    follow: function (el) {
      var id = el.dataset.id;
      var i = db.follows.indexOf(id);
      if (i > -1) db.follows.splice(i, 1); else db.follows.push(id);
      PM.save();
      closeLayers();
      refresh();
      toast(i > -1 ? "Tu ne suis plus ce compte" : "Tu suis ce compte");
    },
    openChat: function (el) {
      var id = el.dataset.id;
      if (db.threads[id]) db.threads[id].unread = 0;
      else db.threads[id] = { unread: 0, messages: [] };
      PM.save(); closeLayers(); PM.go("chat", { id: id });
    },
    recordAudio: function (el) {
      var id = el.dataset.id;
      if (recState.on) {
        stopAudio();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return toast("Micro non disponible : utilise le clavier");
      }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
        var mime = "";
        for (var i = 0; i < types.length; i++) {
          try { if (MediaRecorder.isTypeSupported(types[i])) { mime = types[i]; break; } } catch (e) {}
        }
        var rec;
        try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
        catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); return toast("Enregistrement audio impossible"); }
        recState.on = true;
        recState.stream = stream;
        recState.rec = rec;
        recState.chunks = [];
        recState.started = Date.now();
        var btn = PM.$("#micBtn");
        if (btn) btn.classList.add("recording");
        toast("Enregistrement… appuie sur le micro pour arrêter");
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) recState.chunks.push(ev.data); };
        rec.onstop = function () {
          var type = rec.mimeType || mime || "audio/webm";
          var ext = type.indexOf("mp4") > -1 ? ".m4a" : (type.indexOf("ogg") > -1 ? ".ogg" : ".weba");
          var blob = new Blob(recState.chunks, { type: type });
          var file = new File([blob], "vocal" + Date.now() + ext, { type: type });
          var secs = Math.max(1, Math.round((Date.now() - recState.started) / 1000));
          resetRec();
          sendAudioTo(id, file, secs);
        };
        rec.start();
      }).catch(function () {
        resetRec();
        toast("Autorise le micro pour enregistrer un vocal");
      });
    },
    createResto: function () {
      var name = ((PM.$("#restoName") || {}).value || "").trim();
      var phone = ((PM.$("#restoPhone") || {}).value || "").trim();
      var about = ((PM.$("#restoAbout") || {}).value || "").trim();
      if (name.length < 3) return toast("Nom du restaurant : 3 caractères minimum");
      if (!PM.cloud || !PM.cloud.createShop) return toast("Serveur requis");
      toast("Création du compte restaurant…");
      PM.cloud.createShop(name, about, null, { type: "restaurant", phone: phone })
        .then(function () { toast("Compte restaurant créé"); })
        .catch(function (e) { toast(e.message); });
    },
    createDriver: function () {
      var name = ((PM.$("#drvName") || {}).value || "").trim();
      var phone = ((PM.$("#drvPhone") || {}).value || "").trim();
      var zone = ((PM.$("#drvZone") || {}).value || "").trim();
      if (name.length < 2) return toast("Entre ton nom");
      if (!PM.cloud || !PM.cloud.createShop) return toast("Serveur requis");
      toast("Création du compte chauffeur…");
      PM.cloud.createShop(name, zone, null, { type: "chauffeur", phone: phone })
        .then(function () { db.ui.driverForm = false; toast("Compte chauffeur créé"); })
        .catch(function (e) { toast(e.message); });
    },
    becomeDriver: function () {
      db.ui.driverForm = true;
      PM.render();
    },
    dishPhoto: function () { var i = PM.$("#dishPhoto"); if (i) i.click(); },
    addDish: function () {
      var name = ((PM.$("#dishName") || {}).value || "").trim();
      var price = Number(((PM.$("#dishPrice") || {}).value || "0").replace(/\s/g, ""));
      var prep = ((PM.$("#dishPrep") || {}).value || "").trim();
      if (name.length < 3) return toast("Nom du plat : 3 caractères minimum");
      if (!(price > 0)) return toast("Entre un prix");
      if (!PM.cloud || !PM.cloud.addDish) return toast("Serveur requis");
      toast("Publication du plat…");
      PM.cloud.addDish({ name: name, price: price, prep: prep, photo: dishPhotoUrl })
        .then(function () { toast("Plat publié"); dishPhotoUrl = null; })
        .catch(function (e) { toast(e.message); });
    },
    storageSettings: function () {
      if (PM.cloud && PM.cloud.openStorage) PM.cloud.openStorage();
    },
    shopPhoto: function () { var i = PM.$("#shopPhoto"); if (i) i.click(); },
    productPhoto: function () { var i = PM.$("#prPhoto"); if (i) i.click(); },
    createShop: function () {
      var name = ((PM.$("#shopName") || {}).value || "").trim();
      var about = ((PM.$("#shopAbout") || {}).value || "").trim();
      if (name.length < 3) return toast("Nom de la boutique : 3 caractères minimum");
      if (!PM.cloud || !PM.cloud.createShop) return toast("Serveur requis");
      toast("Création de la boutique…");
      PM.cloud.createShop(name, about, shopPhotoUrl)
        .then(function () { toast("Boutique créée"); shopPhotoUrl = null; })
        .catch(function (e) { toast(e.message); });
    },
    addProduct: function () {
      var name = ((PM.$("#prName") || {}).value || "").trim();
      var price = Number(((PM.$("#prPrice") || {}).value || "0").replace(/\s/g, ""));
      var cat = ((PM.$("#prCat") || {}).value || "").trim();
      var about = ((PM.$("#prAbout") || {}).value || "").trim();
      var stock = Number(((PM.$("#prStock") || {}).value || "0").replace(/\s/g, ""));
      if (name.length < 3) return toast("Nom de l’article : 3 caractères minimum");
      if (!(price > 0)) return toast("Entre un prix");
      if (!PM.cloud || !PM.cloud.addProduct) return toast("Serveur requis");
      toast("Publication de l’article…");
      PM.cloud.addProduct({ name: name, price: price, cat: cat, about: about, stock: stock, photo: productPhotoUrl })
        .then(function () { toast("Article publié sur le Marché"); productPhotoUrl = null; })
        .catch(function (e) { toast(e.message); });
    },
    delProduct: function (el) {
      if (!PM.cloud || !PM.cloud.deleteProduct) return;
      PM.cloud.deleteProduct(el.dataset.id).then(function () { toast("Article retiré"); })
        .catch(function (e) { toast(e.message); });
    },
    sendMessage: function (el) {
      var id = el.dataset.id;
      var input = PM.$("#chatText");
      if (!input) return;
      var text = input.value.trim();
      if (!text) return;
      if (!db.threads[id]) db.threads[id] = { unread: 0, messages: [] };
      db.threads[id].messages.push({ by: "me", text: text, t: PM.nowTime() });
      PM.save();
      refresh();
      var box = PM.$("#chatBody");
      if (box) window.scrollTo(0, document.body.scrollHeight);
    },
    newMessage: function () { openNewMessage(); },

    mute: function () { ui.muted = !ui.muted; refresh(); },

    reelTab: function (el) { ui.reelTab = el.dataset.id; refresh(); },
    profileTab: function (el) { ui.profileTab = el.dataset.id; refresh(); },
    ordersTab: function (el) { ui.ordersTab = el.dataset.id; refresh(); },
    patronTab: function (el) { ui.patronTab = el.dataset.id; refresh(); },
    patronSeg: function (el) { ui.patronSeg = el.dataset.id; refresh(); },
    marketCat: function (el) { ui.marketCat = el.dataset.id; refresh(); },
    payMethod: function (el) { ui.payMethod = el.dataset.id; drawCart(); },
    topupPreset: function (el) { var f = PM.$("#topupAmount"); if (f) f.value = el.dataset.id; },
    topup: function () {
      var input = PM.$("#topupAmount");
      var amount = parseInt(input ? input.value : 0, 10) || 0;
      if (!(PM.cloud && PM.cloud.on)) return toast("Rechargement disponible avec la version serveur");
      if (amount < 500) return toast("Montant minimum : 500 FC");
      PM.cloud.topup(amount).then(function () { toast("Portefeuille rechargé (démo)"); }).catch(function (e) { toast(e.message); });
    },
    payMenu: function (el) { openPaymentSheet(el.dataset.id); },
    payWallet: function (el) {
      if (!(PM.cloud && PM.cloud.on)) return toast("Paiement disponible avec la version serveur");
      PM.cloud.payOrder(el.dataset.id, "wallet")
        .then(function () { toast("Commande payée"); })
        .catch(function (e) { toast(e.message); });
    },
    payCard: function (el) {
      if (!(PM.cloud && PM.cloud.on)) return toast("Paiement carte disponible avec la version serveur");
      PM.cloud.cardCheckout(el.dataset.id).then(function (data) {
        if (data && data.url) window.location.href = data.url;
        else toast("Lien de paiement indisponible");
      }).catch(function (e) { toast(e.message); });
    },
    enableNotifications: function () {
      if (!("Notification" in window)) return toast("Notifications non supportées par ce navigateur");
      Notification.requestPermission().then(function (p) {
        toast(p === "granted" ? "Alertes activées" : "Alertes refusées");
      });
    },
    callMode: function (el) { ui.callMode = el.dataset.id; refresh(); },

    publishType: function (el) { openCompose(el.dataset.id); },
    pickMedia: function (el) {
      var kind = el.dataset.id;
      if (kind === "camera") { openRecorder(); return; }
      var input = PM.$(kind === "video" ? "#pubVideo" : "#pubFile");
      if (input) input.click();
    },
    clearMedia: function () {
      ui.pick = null;
      ["pubFile", "pubVideo", "pubCamera", "pubCameraVideo"].forEach(function (id) {
        var el = PM.$(id);
        if (el) el.value = "";
      });
      refreshPick();
    },
    rotateMedia: function () {
      if (!ui.pick || !ui.pick.url) return toast("Choisis d'abord une photo");
      ui.pick.rotate = (ui.pick.rotate + 90) % 360;
      refreshPick();
    },
    filterMedia: function (el) {
      if (!ui.pick) return;
      ui.pick.filter = el.dataset.id;
      refreshPick();
    },
    doPublish: function (el) { doPublish(el.dataset.id); },

    startCall: function (el) { closeLayers(); openCall(el.dataset.id, el.dataset.mode || ui.callMode); },
    incoming: function () { openCall("grace", "video", true); },
    acceptCall: function () { if (!ui.call) return; ui.call.incoming = false; drawCall(); toast("Appel accepté"); },
    declineCall: function () { endCall(true); },
    endCall: function () { endCall(false); },
    callMute: function (el) { el.classList.toggle("on"); },
    callSpeaker: function (el) { el.classList.toggle("on"); },

    addToCart: function (el) {
      var id = el.dataset.id;
      var found = null;
      db.products.forEach(function (p) { if (p.id === id) found = p; });
      if (!found) return;
      var line = null;
      db.cart.forEach(function (l) { if (l.id === id) line = l; });
      if (line) line.qty++;
      else db.cart.push({ id: found.id, name: found.name, price: found.price, qty: 1, seller: found.seller, art: found.art, seed: found.seed });
      PM.save(); refresh(); toast("Ajouté au panier");
    },
    openCart: function () { drawCart(); },
    cartQty: function (el) {
      var id = el.dataset.id, delta = parseInt(el.dataset.delta, 10);
      db.cart.forEach(function (l) { if (l.id === id) l.qty = Math.max(1, l.qty + delta); });
      PM.save(); drawCart(); refresh();
    },
    cartRemove: function (el) {
      db.cart = db.cart.filter(function (l) { return l.id !== el.dataset.id; });
      PM.save(); drawCart(); refresh();
    },
    checkout: function () { checkout(); },
    productSheet: function (el) { openProduct(el.dataset.id); },
    buyProduct: function (el) {
      var id = el.dataset.id;
      var p = null;
      db.products.forEach(function (x) { if (x.id === id) p = x; });
      if (!p) return;
      addOrder({ kind: "product", title: p.name, detail: p.seller + " · " + p.commune, amount: p.price, seller: p.seller, art: p.art, seed: p.seed, status: "À livrer" });
      closeLayers(); ui.ordersTab = "orders"; PM.go("orders"); toast("Commande envoyée");
    },
    orderNow: function (el) {
      var p = PM.postById(el.dataset.id);
      if (!p) return;
      addOrder({
        kind: p.kind === "dish" ? "dish" : "product", title: p.title || p.text.slice(0, 30),
        detail: person(p.by).name, amount: p.price, seller: p.by,
        art: p.art, seed: p.seed, status: p.kind === "dish" ? "En préparation" : "À livrer"
      });
      ui.ordersTab = "orders"; PM.go("orders"); toast("Commande envoyée");
    },
    orderDish: function (el) {
      var d = null;
      db.dishes.forEach(function (x) { if (x.id === el.dataset.id) d = x; });
      if (!d) return;
      addOrder({ kind: "dish", title: d.name, detail: d.seller + " · " + d.commune, amount: d.price, seller: d.seller, art: d.art, seed: d.seed, status: "En préparation" });
      ui.ordersTab = "orders"; PM.go("orders"); toast("Commande envoyée");
    },

    joinChallenge: function (el) {
      if (!PM.cloud || !PM.cloud.joinChallenge) return toast("Serveur requis");
      PM.cloud.joinChallenge(el.dataset.id).then(function () { toast("Tu es candidat : le public peut voter"); })
        .catch(function (e) { toast(e.message); });
    },
    voteChallenge: function (el) {
      if (!PM.cloud || !PM.cloud.voteChallenge) return toast("Serveur requis");
      PM.cloud.voteChallenge(el.dataset.cid, el.dataset.id)
        .then(function () { toast("Vote enregistré"); })
        .catch(function (e) { toast(e.message); });
    },
    closeChallenge: function (el) {
      if (!PM.cloud || !PM.cloud.closeChallenge) return toast("Serveur requis");
      PM.cloud.closeChallenge(el.dataset.id)
        .then(function () { toast("Défi clôturé : le gagnant est désigné"); })
        .catch(function (e) { toast(e.message); });
    },
    createChallenge: function () {
      var name = ((PM.$("#chName") || {}).value || "").trim();
      var kind = ((PM.$("#chKind") || {}).value || "musique").trim();
      var prize = Number(((PM.$("#chPrize") || {}).value || "0").replace(/\s/g, "")) || 0;
      var days = Number(((PM.$("#chDays") || {}).value || "7").replace(/\s/g, "")) || 7;
      if (name.length < 3) return toast("Nom du défi : 3 caractères minimum");
      if (!PM.cloud || !PM.cloud.createChallenge) return toast("Serveur requis");
      PM.cloud.createChallenge({ name: name, kind: kind, prize: prize, days: days })
        .then(function () { toast("Défi lancé"); })
        .catch(function (e) { toast(e.message); });
    },
    joinGroup: function (el) {
      var id = el.dataset.id;
      db.groups.forEach(function (g) { if (g.id === id) g.joined = !g.joined; });
      PM.save(); refresh();
    },
    joinLive: function (el) {
      var t = el.dataset.id;
      toast("Tu as rejoint le live");
      closeLayers();
      openLayer('<div class="story-view"><div class="sv-head"><b>' + L("En direct") + '</b><span class="spacer"></span><button class="icon-btn" style="color:#fff" data-action="closeLayer">' + ico("x") + "</button></div>" +
        '<div class="sv-art">' + art("dance", 2, 400, 700) + "</div>" +
        '<div class="sv-cap">' + L("Live de démonstration — la diffusion vidéo réelle nécessite un serveur.") + "</div></div>");
    },

    chooseRide: function (el) {
      var r = null;
      db.rides.forEach(function (x) { if (x.id === el.dataset.id) r = x; });
      if (!r) return;
      addOrder({ kind: "ride", title: r.from + " → " + r.to, detail: r.min + " min · prix à confirmer", amount: r.price, seller: "Moto Kin", art: "ride", seed: 2, status: "Recherche d'un moto" });
      ui.ordersTab = "orders"; PM.go("orders"); toast("Course demandée");
    },
    openEditor: function () {
      if (!ui.pick || ui.pick.type !== "video") return toast("Choisis d'abord une vidéo");
      var e0 = ui.edit || {};
      var speed = e0.speed || 1, ratio = e0.ratio || "", filter = e0.filter || (ui.pick.filter || "none");
      var scenes = (ui.scenes && ui.scenes.length ? ui.scenes.slice() : [ui.pick.file]);
      var transition = e0.transition || "cut";
      var textMode = e0.textMode || "fixe";
      var vol = e0.volume == null ? 100 : e0.volume, mvol = e0.musicVol == null ? 70 : e0.musicVol;
      function chips(name, list, cur) {
        return list.map(function (x) {
          return '<button type="button" class="chip ' + (String(cur) === String(x[0]) ? "active" : "") + '" data-ed="' + name + '" data-v="' + x[0] + '">' + x[1] + "</button>";
        }).join("");
      }
      var box = PM.overlay(
        '<div class="pm-grab"></div>' +
        '<h3 class="pm-title">Monter la vidéo</h3>' +
        '<p class="pm-text">Tout se fait sur ton téléphone. Rien ne part sur un autre serveur.</p>' +
        '<label class="pm-text" style="font-weight:600">Scènes (' + scenes.length + ')</label>' +
        '<div id="edScenes" class="pm-text"></div>' +
        '<button class="pm-row" id="edAddScene">+ Ajouter une scène</button>' +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Transition entre scènes</label>' +
        '<div class="chips" id="edTrans">' + chips("transition", [["cut", "Coupe"], ["fade", "Fondu"], ["slide", "Glissement"]], transition) + "</div>" +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Texte sur la vidéo</label>' +
        '<input class="pm-input" id="edText" maxlength="90" placeholder="Ex. Mon nouveau plat" value="' + esc(e0.text || "") + '">' +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Texte</label>' +
        '<div class="chips" id="edTextMode">' + chips("textMode", [["fixe", "Fixe"], ["defile", "Défilant"], ["monte", "Montant"]], textMode) + "</div>" +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Vitesse</label>' +
        '<div class="chips" id="edSpeed">' + chips("speed", [[0.5, "0,5×"], [1, "1×"], [1.5, "1,5×"], [2, "2×"]], speed) + "</div>" +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Format</label>' +
        '<div class="chips" id="edRatio">' + chips("ratio", [["", "Original"], ["9:16", "9:16"], ["1:1", "1:1"], ["16:9", "16:9"]], ratio) + "</div>" +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Filtre</label>' +
        '<div class="chips" id="edFilter">' + chips("filter", [["none", "Original"], ["clair", "Clair"], ["chaud", "Chaud"], ["froid", "Froid"], ["noir", "N&B"], ["vif", "Vif"]], filter) + "</div>" +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Son original : <span id="edVolLbl">' + vol + '%</span></label>' +
        '<input type="range" id="edVol" min="0" max="100" value="' + vol + '" style="width:100%">' +
        '<label class="pm-text" style="font-weight:600;margin-top:10px">Musique : <span id="edMusicName">' + (ui.music ? esc(ui.music.name || "son choisi") : "aucune") + "</span></label>" +
        '<input type="range" id="edMusicVol" min="0" max="100" value="' + mvol + '" style="width:100%">' +
        '<button class="pm-row" id="edPickMusic">Choisir un son du téléphone</button>' +
        '<button class="pm-row" id="edLibrary">Sons de l\'application (déjà utilisés)</button>' +
        '<div id="edBar" class="pm-text" style="font-weight:600"></div>' +
        '<button class="pm-row" id="edExtract">Extraire le son de la vidéo</button>' +
        '<button class="pm-row" id="edPublishSound">Publier ce son dans la bibliothèque</button>' +
        '<button class="pm-row" id="edSpeak">Écouter le texte (voix du téléphone)</button>' +
        '<button class="pm-row" id="edVoice">Ajouter la voix dans la vidéo (synthèse)</button>' +
        '<button class="pm-row pm-ok" id="edApply">Appliquer le montage</button>' +
        '<button class="pm-row pm-cancel" data-x="1">Annuler</button>'
      );
      function paintScenes() {
        var box2 = PM.$("#edScenes");
        if (!box2) return;
        box2.innerHTML = scenes.map(function (f, i) {
          return '<div class="row" style="justify-content:space-between;align-items:center;padding:4px 0">' +
            "<span>" + (i + 1) + ". " + esc((f.name || "scène").slice(0, 28)) + "</span>" +
            (scenes.length > 1 ? '<button type="button" class="btn sm ghost" data-scene="' + i + '">retirer</button>' : "") +
          "</div>";
        }).join("");
      }
      paintScenes();

      function mark(group, btn) {
        Array.prototype.forEach.call(box.querySelectorAll("#" + group + " .chip"), function (x) { x.classList.remove("active"); });
        if (btn) btn.classList.add("active");
      }
      box.addEventListener("click", function (e) {
        var t = e.target;
        if (t.closest && t.closest("[data-x]")) return PM.closeOverlay();
        var rm = t.closest ? t.closest("[data-scene]") : null;
        if (rm) {
          var idx = Number(rm.getAttribute("data-scene"));
          scenes.splice(idx, 1);
          if (!scenes.length) scenes.push(ui.pick.file);
          paintScenes();
          return;
        }
        if (t.id === "edAddScene") {
          var inpS = PM.$("#pubScenes");
          if (!inpS) return;
          inpS.value = "";
          inpS.onchange = function () {
            var fl = inpS.files ? Array.prototype.slice.call(inpS.files) : [];
            fl.forEach(function (f) { if (scenes.length < 8) scenes.push(f); });
            paintScenes();
            toast(fl.length + " scène(s) ajoutée(s)");
          };
          inpS.click();
          return;
        }
        if (t.id === "edPublishSound") {
          var fS = ui.music || ui.voice;
          if (!fS) return toast("Extrais d'abord un son ou choisis une voix");
          var barP = PM.$("#edBar");
          if (barP) barP.textContent = "Envoi du son…";
          PM.cloud.uploadFile(fS).then(function (d) {
            return PM.cloud.addSound((fS.name || "Son").replace(/\.[^.]+$/, ""), d.url);
          }).then(function () {
            if (barP) barP.textContent = "Son publié dans la bibliothèque";
            toast("Son ajouté à la bibliothèque");
          }).catch(function (e) { if (barP) barP.textContent = ""; toast(e.message || "Envoi impossible"); });
          return;
        }
        if (t.id === "edExtract") {
          var bar0 = PM.$("#edBar");
          if (bar0) bar0.textContent = "Extraction du son…";
          extractAudio(ui.pick.file).then(function (f) {
            ui.music = f;
            if (bar0) bar0.textContent = "Son extrait : " + f.name;
            var nm = PM.$("#edMusicName"); if (nm) nm.textContent = f.name;
            toast("Son extrait de la vidéo");
          }).catch(function (e) { if (bar0) bar0.textContent = ""; toast(e.message); });
          return;
        }
        if (t.id === "edLibrary") {
          var lib = (PM.db && PM.db.sounds) || [];
          if (!lib.length) return toast("La bibliothèque est encore vide");
          var lbox = PM.overlay(
            '<div class="pm-grab"></div><h3 class="pm-title">Sons de l\'application</h3>' +
            '<div class="pm-text" style="max-height:52vh;overflow:auto">' +
            lib.map(function (sd) {
              return '<button class="pm-row" data-snd="' + sd.id + '">' + esc(sd.name) + " · " + (sd.uses || 0) + " utilisation(s)</button>";
            }).join("") + "</div>" +
            '<button class="pm-row pm-cancel" data-x="1">Fermer</button>'
          );
          lbox.addEventListener("click", function (e2) {
            if (e2.target.closest("[data-x]")) return PM.closeOverlay();
            var b = e2.target.closest("[data-snd]");
            if (!b) return;
            var id = b.getAttribute("data-snd");
            var sd = lib.filter(function (x) { return x.id === id; })[0];
            if (!sd) return;
            PM.closeOverlay();
            toast("Chargement du son…");
            fetch(sd.url).then(function (r) { return r.blob(); }).then(function (bl) {
              var f = new File([bl], (sd.name || "son") + ".mp3", { type: bl.type || "audio/mpeg" });
              ui.music = f;
              var nm = PM.$("#edMusicName"); if (nm) nm.textContent = sd.name;
              PM.cloud.useSound(sd.id);
              toast("Son de l'application ajouté");
            }).catch(function () { toast("Son indisponible"); });
          });
          return;
        }
        if (t.id === "edVoice") {
          var txtV = ((PM.$("#edText") || {}).value || "").trim();
          if (txtV.length < 2) return toast("Écris d'abord le texte");
          var barV = PM.$("#edBar");
          if (barV) barV.textContent = "Synthèse de la voix…";
          fetch("/api/tts?lang=fr&text=" + encodeURIComponent(txtV.slice(0, 190)))
            .then(function (r) { if (!r.ok) throw new Error("Synthèse indisponible"); return r.blob(); })
            .then(function (b) {
              var f = new File([b], "voix.mp3", { type: "audio/mpeg" });
              ui.voice = f; ui.music = f;
              var nm = PM.$("#edMusicName"); if (nm) nm.textContent = "voix de synthèse";
              var mv = PM.$("#edMusicVol"); if (mv) { mv.value = 100; mvol = 100; }
              if (barV) barV.textContent = "Voix prête (" + Math.round(b.size / 1024) + " Ko)";
              toast("Voix ajoutée au montage");
            })
            .catch(function (e) { if (barV) barV.textContent = ""; toast(e.message); });
          return;
        }
        if (t.id === "edSpeak") {
          speakText(((PM.$("#edText") || {}).value || ""));
          return;
        }
        if (t.id === "edPickMusic") {
          var inp = PM.$("#pubMusic");
          if (!inp) return;
          inp.value = "";
          inp.onchange = function () {
            var f = inp.files && inp.files[0];
            if (!f) return;
            ui.music = f;
            var nm = PM.$("#edMusicName");
            if (nm) nm.textContent = f.name || "son choisi";
            toast("Son choisi");
          };
          inp.click();
          return;
        }
        var chip = t.closest ? t.closest("[data-ed]") : null;
        if (chip) {
          var k = chip.getAttribute("data-ed"), val = chip.getAttribute("data-v");
          if (k === "speed") { speed = Number(val); mark("edSpeed", chip); }
          if (k === "ratio") { ratio = val; mark("edRatio", chip); }
          if (k === "filter") { filter = val; mark("edFilter", chip); }
          if (k === "transition") { transition = val; mark("edTrans", chip); }
          if (k === "textMode") { textMode = val; mark("edTextMode", chip); }
          return;
        }
        if (t.id === "edApply") {
          var bar = PM.$("#edBar");
          var src = ui.pick;
          var opts = {
            text: ((PM.$("#edText") || {}).value || "").trim(),
            speed: speed, ratio: ratio, filter: filter, transition: transition, textMode: textMode,
            volume: vol / 100, music: ui.music, musicVol: mvol / 100,
            maxSide: 1280
          };
          if (bar) bar.textContent = "Montage… 0%";
          ui.scenes = scenes.slice();
          var job = scenes.length > 1
            ? renderScenes(scenes, opts, function (pct) { if (bar) bar.textContent = "Montage " + scenes.length + " scènes… " + pct + "%"; })
            : renderVideo(scenes[0] || src.file, opts, function (pct) { if (bar) bar.textContent = "Montage… " + pct + "%"; });
          job
            .then(function (out) {
              ui.pick = { url: URL.createObjectURL(out), type: "video", file: out, filter: filter, rotate: 0, start: 0, end: 0, duration: 0, mixed: true };
              ui.edit = opts;
              PM.closeOverlay();
              refreshPick();
              toast("Montage appliqué");
            })
            .catch(function (err) { if (bar) bar.textContent = ""; toast(err.message); });
        }
      });
      var volEl = box.querySelector("#edVol");
      if (volEl) volEl.oninput = function () { vol = Number(volEl.value); var l = box.querySelector("#edVolLbl"); if (l) l.textContent = vol + "%"; };
      var mvEl = box.querySelector("#edMusicVol");
      if (mvEl) mvEl.oninput = function () { mvol = Number(mvEl.value); };
    },
    pickMusic: function () {
      var inp = PM.$("#pubMusic");
      if (!inp) return toast("Ouvre une publication avec vidéo");
      inp.value = "";
      inp.onchange = function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        ui.music = f;
        toast("Son choisi : " + (f.name || "audio"));
        if (ui.pick && ui.pick.type === "video") mixIfNeeded().catch(function () { toast("Ajout du son impossible"); });
        else toast("Choisis maintenant la vidéo : le son sera ajouté");
      };
      inp.click();
    },
    createSpace: function (el) {
      var type = el.dataset.type || "page";
      var t = (PM.spaceType ? PM.spaceType(type) : { label: type, hint: "" });
      var box = PM.overlay(
        '<div class="pm-grab"></div>' +
        '<h3 class="pm-title">' + t.label + "</h3>" +
        '<p class="pm-text">' + (t.hint || "") + "</p>" +
        '<input class="pm-input" id="spName" maxlength="60" placeholder="Nom du compte">' +
        '<input class="pm-input" id="spPhone" inputmode="tel" placeholder="Téléphone (facultatif)">' +
        '<textarea class="pm-input" id="spAbout" maxlength="160" placeholder="Présentation (facultatif)"></textarea>' +
        '<button class="pm-row pm-ok" id="spSave">Créer ce compte</button>' +
        '<button class="pm-row pm-cancel" data-x="1">Annuler</button>'
      );
      box.addEventListener("click", function (e) {
        if (e.target.closest && e.target.closest("[data-x]")) return PM.closeOverlay();
        if (!e.target.id || e.target.id !== "spSave") return;
        var name = ((PM.$("#spName") || {}).value || "").trim();
        if (name.length < 2) return toast("Nom : 2 caractères minimum");
        if (!PM.cloud || !PM.cloud.createSpace) return toast("Serveur requis");
        PM.cloud.createSpace({
          type: type, name: name,
          phone: ((PM.$("#spPhone") || {}).value || "").trim(),
          about: ((PM.$("#spAbout") || {}).value || "").trim()
        }).then(function () { PM.closeOverlay(); toast(t.label + " créé"); PM.go("spaces"); })
          .catch(function (err) { toast(err.message); });
      });
    },
    openSpace: function (el) {
      var id = el.dataset.id;
      try { window.localStorage.setItem("promixte.space", id); } catch (e) {}
      toast("Compte ouvert");
      PM.render();
    },
    deleteSpace: function (el) {
      var id = el.dataset.id;
      var sp = null;
      (PM.db.spaces || []).forEach(function (x) { if (x.id === id) sp = x; });
      if (!sp) return;
      if (window.confirm("Supprimer « " + sp.name + " » ? Cette action est définitive.")) {
        if (!PM.cloud || !PM.cloud.deleteSpace) return toast("Serveur requis");
        PM.cloud.deleteSpace(id)
          .then(function () {
            try { if (window.localStorage.getItem("promixte.space") === id) window.localStorage.removeItem("promixte.space"); } catch (e) {}
            toast("Compte supprimé");
          })
          .catch(function (err) { toast(err.message); });
      }
    },
    activeSpaceId: function () {
      try { return window.localStorage.getItem("promixte.space") || ""; } catch (e) { return ""; }
    },
    locateMe: function () { PM.actions.myLocation(); },
    myLocation: function () {
      if (!navigator.geolocation) return toast("Localisation non disponible");
      toast("Recherche de ta position…");
      var done = function (d) {
        window.__pmGeo = { lat: d.geo ? d.geo.lat : (PM.db.me.geo && PM.db.me.geo.lat), lng: d.geo ? d.geo.lon : null };
        var note = PM.$("#rideNote");
        if (note && !note.value && d.place) note.value = "Position : " + d.place;
        toast(d.place ? "📍 " + d.place : "Position enregistrée");
      };
      if (PM.cloud && PM.cloud.locate) {
        PM.cloud.locate().then(done).catch(function (e) { toast(e.message); });
        return;
      }
      navigator.geolocation.getCurrentPosition(function (pos) {
        window.__pmGeo = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        toast("Position enregistrée");
      }, function () { toast("Autorise la localisation dans Chrome"); }, { enableHighAccuracy: true, timeout: 10000 });
    },
    requestRide: function () {
      var from = ((PM.$("#rideFrom") || {}).value || "").trim();
      var to = ((PM.$("#rideTo") || {}).value || "").trim();
      var note = ((PM.$("#rideNote") || {}).value || "").trim();
      var phone = ((PM.$("#ridePhone") || {}).value || "").trim();
      var price = Number(((PM.$("#ridePrice") || {}).value || "0").replace(/\s/g, "")) || 0;
      if (!from || !to) return toast("Indique le départ et l'arrivée");
      if (!PM.cloud || !PM.cloud.requestRide) return toast("Serveur requis");
      toast("Envoi de la demande…");
      var geo = window.__pmGeo || {};
      PM.cloud.requestRide({ from: from, to: to, note: note, phone: phone, price: price, lat: geo.lat, lng: geo.lng })
        .then(function () { toast("Demande envoyée aux chauffeurs"); })
        .catch(function (e) { toast(e.message); });
    },
    acceptRide: function (el) {
      if (!PM.cloud || !PM.cloud.acceptRide) return;
      PM.cloud.acceptRide(el.dataset.id).then(function () { toast("Course acceptée"); })
        .catch(function (e) { toast(e.message); });
    },
    chooseRide: function (el) {
      var r = null;
      db.rides.forEach(function (x) { if (x.id === el.dataset.id) r = x; });
      if (!r) return;
      addOrder({ kind: "ride", title: r.from + " → " + r.to, detail: r.min + " min · prix à confirmer", amount: r.price, seller: "Moto Kin", art: "ride", seed: 2, status: "Recherche d'un moto" });
      ui.ordersTab = "orders"; PM.go("orders"); toast("Course demandée");
    },
    requestRide: function () {
      var from = ((PM.$("#rideFrom") || {}).value || "").trim();
      var to = ((PM.$("#rideTo") || {}).value || "").trim();
      if (!from || !to) return toast("Indique le départ et l'arrivée");
      var price = 5000;
      db.rides.forEach(function (r) {
        if (r.from.toLowerCase() === from.toLowerCase() && r.to.toLowerCase() === to.toLowerCase()) price = r.price;
      });
      addOrder({ kind: "ride", title: from + " → " + to, detail: "Prix à confirmer avec le chauffeur", amount: price, seller: "Moto Kin", art: "ride", seed: 2, status: "Recherche d'un moto" });
      ui.ordersTab = "orders"; PM.go("orders"); toast("Course demandée");
    },

    editProfile: function () { closeLayers(); openEditProfile(); },
    saveProfile: function () {
      var first = (PM.$("#meFirst") || {}).value || "";
      var last = (PM.$("#meLast") || {}).value || "";
      var handle = (PM.$("#meHandle") || {}).value || "";
      if (!first.trim() || !last.trim() || !handle.trim()) return toast("Prénom, nom et identifiant obligatoires");
      db.me.firstName = first.trim();
      db.me.lastName = last.trim();
      db.me.name = (first.trim() + " " + last.trim()).trim();
      db.me.handle = handle.replace(/^@/, "").trim();
      db.me.bio = (PM.$("#meBio") || {}).value || "";
      db.me.phone = (PM.$("#mePhone") || {}).value || "";
      db.me.email = (PM.$("#meEmail") || {}).value || "";
      db.me.city = (PM.$("#meCity") || {}).value || "";
      db.me.commune = (PM.$("#meCommune") || {}).value || "";
      db.me.address = (PM.$("#meAddress") || {}).value || "";
      db.me.birth = (PM.$("#meBirth") || {}).value || "";
      if (ui.pick && ui.pick.url && ui.pick.type === "image") db.me.photo = ui.pick.url;
      PM.save(); closeLayers(); refresh(); toast("Profil mis à jour");
    },
    changePassword: function () {
      sheet("Changer le mot de passe",
        '<div class="pad" style="padding-top:0">' +
          '<div class="field"><label>' + L("Mot de passe actuel") + '</label><input id="oldPass" type="password" autocomplete="current-password"></div>' +
          '<div class="field"><label>' + L("Nouveau mot de passe (8 caractères minimum)") + '</label><input id="newPass" type="password" autocomplete="new-password"></div>' +
          '<button class="btn primary block" data-action="savePassword">' + L("Enregistrer") + "</button>" +
        "</div>");
    },
    savePassword: function () {
      var current = (PM.$("#oldPass") || {}).value || "";
      var next = (PM.$("#newPass") || {}).value || "";
      if (next.length < 8) return toast("8 caractères minimum");
      if (!(PM.cloud && PM.cloud.on)) return toast("Disponible avec la version serveur");
      fetch("/api/password", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + PM.cloud.token },
        body: JSON.stringify({ current: current, password: next })
      }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Erreur"); return d; }); })
        .then(function () { closeLayers(); toast("Mot de passe mis à jour"); })
        .catch(function (err) { toast(err.message); });
    },
    font: function (el) {
      db.settings.font = parseFloat(el.dataset.id);
      PM.save(); applyFont(); refresh();
    },
    lang: function (el) {
      db.settings.lang = el.dataset.id;
      PM.save(); refresh();
      toast(el.dataset.id === "fr" ? "Langue : français" : "Langue mise à jour");
    },
    toggleNotif: function (el) {
      var key = el.dataset.id;
      db.settings.notif[key] = !db.settings.notif[key];
      PM.save(); refresh();
    },
    logout: function () {
      closeLayers();
      modal("Se déconnecter", "Tu pourras te reconnecter avec ton numéro sur cet appareil. Les données publiées restent enregistrées.",
        '<button class="btn ghost" data-action="closeLayer">' + L("Annuler") + "</button>" +
        '<button class="btn danger" data-action="confirmLogout">' + L("Se déconnecter") + "</button>");
    },
    confirmLogout: function () { closeLayers(); openLogin(); },
    login: function () {
      var val = ((PM.$("#loginPhone") || {}).value || "").replace(/\D/g, "");
      var ref = String(db.me.phone).replace(/\D/g, "");
      if (!val) return toast("Entre ton numéro");
      if (val !== ref) return toast("Numéro inconnu sur cet appareil");
      closeLayers(); PM.go("home"); toast("Bon retour sur ProMixte");
    },
    deleteAccount: function () {
      modal("Supprimer le compte", "Toutes les publications, commandes et messages enregistrés sur cet appareil seront effacés. Cette action est définitive.",
        '<button class="btn ghost" data-action="closeLayer">' + L("Annuler") + "</button>" +
        '<button class="btn danger" data-action="confirmDelete">' + L("Supprimer") + "</button>");
    },
    confirmDelete: function () {
      try { window.localStorage.removeItem("promixte.v1"); } catch (e) {}
      window.location.reload();
    },
    addAccount: function () {
      modal("Ajouter un autre compte", "Le multi-comptes nécessite un serveur. Sur cette version locale, un seul compte est enregistré par téléphone.",
        '<button class="btn primary" data-action="closeLayer">' + L("Compris") + "</button>");
    },
    restore: function () {
      if (!PM.cloud) return;
      var input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.onchange = function () {
        var f = input.files && input.files[0];
        if (!f) return;
        toast("Restauration…");
        PM.cloud.restore(f).then(function (r) {
          toast("Sauvegarde restaurée : " + r.users + " comptes, " + r.posts + " publications");
          setTimeout(function () { location.reload(); }, 1200);
        }).catch(function (err) { toast(err.message); });
      };
      input.click();
    },
    backup: function () {
      if (!PM.cloud) return;
      PM.cloud.backup().catch(function (err) { toast(err.message); });
    },
    adminPassword: function (el) {
      var id = el.dataset.id;
      if (!PM.cloud) return;
      var name = el.dataset.name || "cet utilisateur";
      var next = window.prompt("Nouveau mot de passe pour " + name + " :\n(la personne pourra se connecter avec ce mot de passe)");
      if (next === null) return;
      next = String(next).trim();
      if (!next) return toast("Mot de passe vide : rien n'a été changé");
      PM.cloud.setUserPassword(id, next)
        .then(function () { toast("Mot de passe changé. " + name + " peut se connecter."); })
        .catch(function (err) { toast(err.message); });
    },
    adminStatus: function (el) {
      var id = el.dataset.id;
      var list = (PM.cloud && PM.cloud.adminUsers) || [];
      var u = list.filter(function (x) { return x.id === id; })[0];
      if (!u || !PM.cloud) return;
      PM.cloud.setUserStatus(id, u.status === "suspended" ? "active" : "suspended").catch(function (err) { toast(err.message); });
    },
    adminDelete: function (el) {
      var id = el.dataset.id;
      modal("Supprimer ce compte", "Ses publications, produits et messages seront supprimés. Cette action est définitive.",
        '<button class="btn ghost" data-action="closeLayer">' + L("Annuler") + "</button>" +
        '<button class="btn danger" data-action="adminDeleteConfirm" data-id="' + id + '">' + L("Supprimer") + "</button>");
    },
    adminDeleteConfirm: function (el) {
      if (!PM.cloud) return;
      PM.cloud.deleteUser(el.dataset.id).then(function () {
        if (PM.closeLayers) PM.closeLayers();
      }).catch(function (err) { toast(err.message); });
    },
    markAllRead: function () { db.notifications = []; PM.save(); refresh(); toast("Notifications effacées"); },
    savePage: function () {
      var name = ((PM.$("#proName") || {}).value || "").trim();
      var phone = ((PM.$("#proPhone") || {}).value || "").trim();
      if (!name) return toast("Donne un nom à ta page");
      db.profile.pro = true;
      db.profile.pageName = name;
      db.profile.pagePhone = phone;
      PM.save(); refresh(); toast("Compte professionnel activé");
    },
    createAd: function () {
      var title = ((PM.$("#adTitle") || {}).value || "").trim();
      var budget = parseInt((PM.$("#adBudget") || {}).value, 10) || 0;
      var audience = ((PM.$("#adAudience") || {}).value || "").trim();
      if (!title) return toast("Ajoute un titre");
      if (budget < 1000) return toast("Budget minimum : 1 000 FC");
      db.campaigns.unshift({ id: PM.uid("ad"), title: title, budget: budget, audience: audience, t: PM.nowTime(), status: "En validation" });
      PM.save(); refresh(); toast("Campagne enregistrée");
    },
    publishProduct: function () {
      var name = ((PM.$("#sellName") || {}).value || "").trim();
      var price = parseInt((PM.$("#sellPrice") || {}).value, 10) || 0;
      var cat = ((PM.$("#sellCat") || {}).value || "Autre");
      var desc = ((PM.$("#sellDesc") || {}).value || "").trim();
      if (!name) return toast("Nom du produit obligatoire");
      if (!price) return toast("Indique un prix");
      var seed = PM.hash(name + Date.now());
      var media = ui.pick && ui.pick.url ? { url: ui.pick.url, type: ui.pick.type, filter: ui.pick.filter, rotate: ui.pick.rotate, start: ui.pick.start || 0, end: ui.pick.end || 0 } : null;
      db.products.unshift({ id: PM.uid("pr"), name: name, price: price, seller: db.me.name, commune: db.me.city, art: "market", seed: seed, cat: cat, media: media });
      db.posts.unshift({ id: PM.uid("p"), by: "me", kind: "product", title: name, text: desc || name, price: price, likes: 0, comments: 0, shares: 0, art: "market", seed: seed, when: "À l'instant", media: media });
      PM.save(); PM.go("market"); toast("Produit en vente");
    },
    desktopMode: function () { toast("La version ordinateur arrive bientôt"); },
    openVideo: function (el) {
      var v = null;
      db.videos.forEach(function (x) { if (x.id === el.dataset.id) v = x; });
      if (!v) return;
      sheet(v.title, '<div style="padding:0 16px 12px"><div class="art-fill" style="border-radius:18px;overflow:hidden;height:220px">' + art(v.art, v.seed, 400, 400) + "</div>" +
        '<div class="small muted" style="margin-top:8px">' + fmt(v.views) + " vues</div></div>");
    },
    openPhoto: function (el) {
      var p = null;
      db.photos.forEach(function (x) { if (x.id === el.dataset.id) p = x; });
      if (!p) return;
      sheet(p.title, '<div style="padding:0 16px 12px"><div class="art-fill" style="border-radius:18px;overflow:hidden">' + art(p.art, p.seed, 400, 500) + "</div></div>");
    },
    openPost: function (el) {
      var p = PM.postById(el.dataset.id);
      if (!p) return;
      closeLayers();
      PM.go("home");
      setTimeout(function () {
        var nodes = PM.$$(".post");
        var idx = db.posts.indexOf(p);
        if (nodes[idx]) nodes[idx].scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    },
    tour: function () { openTour(0); },
    tourNext: function (el) {
      var i = parseInt(el.dataset.id, 10) + 1;
      if (i >= TOUR.length) return closeLayers();
      openTour(i);
    },
    tourClose: function () { closeLayers(); }
  };

  PM.pickHtml = pickHtml;
  PM.filterChips = filterChips;
  PM._actions = ACTIONS;
  PM.toast = toast;
  PM.closeLayers = closeLayers;
  PM.openComments = openComments;
  PM.openLayer = openLayer;

  /* ---------------- événements ---------------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!el) return;
    var fn = ACTIONS[el.dataset.action];
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  });

  document.addEventListener("loadedmetadata", function (e) {
    var el = e.target;
    if (!el || el.tagName !== "VIDEO") return;
    if (el.videoWidth > 0 && isFinite(el.duration)) return;
    var host = el.parentNode;
    if (!host || host.querySelector(".vid-fail")) return;
    var box = document.createElement("div");
    box.className = "vid-fail";
    box.innerHTML = "Vidéo illisible dans ce navigateur (format non pris en charge ou fichier absent). " +
      '<a href="' + (el.getAttribute("src") || "#") + '" target="_blank" rel="noopener">Ouvrir la vidéo</a>';
    host.appendChild(box);
  }, true);

  document.addEventListener("error", function (e) {
    var el = e.target;
    if (el && el.tagName === "IMG" && el.getAttribute("src")) {
      var hostI = el.parentNode;
      if (!hostI || hostI.querySelector(".img-fail")) return;
      var bi = document.createElement("div");
      bi.className = "img-fail";
      bi.textContent = "Image indisponible (elle a peut-être été effacée au redémarrage du serveur).";
      hostI.appendChild(bi);
      return;
    }
    if (!el || el.tagName !== "VIDEO" || !el.getAttribute("src")) return;
    var host = el.parentNode;
    if (!host || host.querySelector(".vid-fail")) return;
    var box = document.createElement("div");
    box.className = "vid-fail";
    box.innerHTML = "Cette vidéo ne peut pas être lue par ce navigateur (format HEVC/H.265 ou fichier abîmé). " +
      '<a href="' + el.getAttribute("src") + '" target="_blank" rel="noopener">Ouvrir la vidéo</a>';
    host.appendChild(box);
  }, true);

  document.addEventListener("click", function (e) {
    var v = e.target;
    if (!v || v.tagName !== "VIDEO") return;
    if (v.dataset.pmFull) return;
    v.dataset.pmFull = "1";
    try {
      if (v.requestFullscreen) v.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
      else if (v.play) v.play();
    } catch (err) {}
    setTimeout(function () { delete v.dataset.pmFull; }, 800);
  }, true);

  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "searchInput") {
      ui.query = e.target.value;
      var pos = e.target.selectionStart;
      PM.render();
      var inp = PM.$("#searchInput");
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    }
  });

  document.addEventListener("input", function (e) {
    if (!e.target || e.target.id !== "chatText") return;
    if (!PM.cloud || !PM.cloud.typing) return;
    var params = (PM.db && PM.db.ui && PM.db.ui.params) || {};
    if (params.id) PM.cloud.typing(params.id, "text");
  });

  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "dishPhoto") {
      var dimg = e.target.files && e.target.files[0];
      if (!dimg || !PM.cloud || !PM.cloud.uploadFile) return;
      toast("Envoi de la photo…");
      PM.cloud.uploadFile(dimg).then(function (info) {
        dishPhotoUrl = info.url;
        var pv = PM.$("#dishPhotoPrev");
        if (pv) pv.innerHTML = '<img src="' + info.url + '" style="width:100%;border-radius:14px">';
        toast("Photo prête");
      }).catch(function (err) { toast(err.message || "Envoi impossible"); });
      return;
    }
    if (e.target && (e.target.id === "shopPhoto" || e.target.id === "prPhoto")) {
      var img = e.target.files && e.target.files[0];
      if (!img || !PM.cloud || !PM.cloud.uploadFile) return;
      toast("Envoi de la photo…");
      PM.cloud.uploadFile(img).then(function (info) {
        var isShop = e.target.id === "shopPhoto";
        if (isShop) shopPhotoUrl = info.url; else productPhotoUrl = info.url;
        var prev = PM.$(isShop ? "#shopPhotoPrev" : "#prPhotoPrev");
        if (prev) prev.innerHTML = '<img src="' + info.url + '" style="width:100%;border-radius:14px">';
        toast("Photo prête");
      }).catch(function (err) { toast(err.message || "Envoi impossible"); });
      return;
    }
    if (e.target && ["pubFile", "pubVideo", "pubCamera", "pubCameraVideo"].indexOf(e.target.id) > -1) {
      handlePick(e.target.files && e.target.files[0]);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeLayers();
    if (e.key === "Enter" && e.target && e.target.id === "chatText") {
      e.preventDefault();
      var btn = document.querySelector('[data-action="sendMessage"]');
      if (btn) ACTIONS.sendMessage(btn);
    }
    if (e.key === "Enter" && e.target && e.target.id === "newComment") {
      e.preventDefault();
      var b = document.querySelector('[data-action="addComment"]');
      if (b) ACTIONS.addComment(b);
    }
  });

  /* ---------------- démarrage ---------------- */
  function maybeTour() {
    if (!db.settings.tourSeen) {
      setTimeout(function () { openTour(0); }, 700);
      db.settings.tourSeen = true;
      PM.save();
    }
  }

  function serverRequired() {
    var screen = PM.$("#screen");
    var tabbar = PM.$("#tabbar");
    if (tabbar) tabbar.innerHTML = "";
    if (!screen) return;
    screen.innerHTML = '<div class="pad" style="padding-top:44px;text-align:center">' +
      '<div style="width:64px;height:64px;border-radius:20px;overflow:hidden;margin:0 auto 16px">' + art("dance", 1, 120, 120) + "</div>" +
      "<h2 style=\"margin:0 0 8px\">ProMixte</h2>" +
      '<p class="muted">Cette application a besoin de son serveur pour fonctionner (comptes, messages, commandes).</p>' +
      '<div class="note">Ouvre l’adresse fournie par Render, par exemple <b>https://promixte.onrender.com</b>. Le fichier HTML seul n’ouvre plus de démonstration.</div>' +
      "</div>";
  }

  function boot() {
    applyFont();
    if (PM.hideSplash) setTimeout(PM.hideSplash, 450);
    if (PM.cloud && PM.cloud.start) {
      PM.cloud.start().then(function (server) {
        if (!server) serverRequired();
      }).catch(function () { serverRequired(); });
      return;
    }
    serverRequired();
  }


  /* ---------------- caméra intégrée (photo + vidéo) ---------------- */
  function recFmt(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  function openRecorder() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      var alt = PM.$("#pubCameraVideo") || PM.$("#pubCamera");
      toast("Ce navigateur bloque la caméra : ouverture de l’appareil photo du téléphone");
      if (alt) alt.click();
      return;
    }
    var layer = document.createElement("div");
    layer.className = "rec-layer";
    layer.innerHTML =
      '<div class="rec-top">' +
        '<button type="button" class="rec-round" id="recClose">✕</button>' +
        '<span class="rec-time" id="recTime">00:00</span>' +
        '<button type="button" class="rec-round" id="recFlip">⟲</button>' +
      "</div>" +
      '<video id="recPreview" autoplay playsinline muted></video>' +
      '<div class="rec-quality" id="recQuality">' +
        '<button type="button" class="rec-q" data-q="480">480p</button>' +
        '<button type="button" class="rec-q on" data-q="720">720p HD</button>' +
        '<button type="button" class="rec-q" data-q="1080">1080p</button>' +
        '<button type="button" class="rec-q" data-q="2160">4K</button>' +
      '</div>' +
      '<div class="rec-filters" id="recFilters">' +
        '<button type="button" class="rec-f on" data-f="none">Original</button>' +
        '<button type="button" class="rec-f" data-f="clair">Clair</button>' +
        '<button type="button" class="rec-f" data-f="chaud">Chaud</button>' +
        '<button type="button" class="rec-f" data-f="froid">Froid</button>' +
        '<button type="button" class="rec-f" data-f="noir">N&amp;B</button>' +
        '<button type="button" class="rec-f" data-f="vif">Vif</button>' +
      '</div>' +
      '<div class="rec-bottom">' +
        '<button type="button" class="rec-side" id="recPhoto">Photo</button>' +
        '<button type="button" class="rec-shoot" id="recShoot"><span></span></button>' +
        '<span class="rec-hint" id="recHint">Appuie pour filmer</span>' +
      "</div>";
    document.body.appendChild(layer);

    var video = layer.querySelector("#recPreview");
    var shoot = layer.querySelector("#recShoot");
    var hint = layer.querySelector("#recHint");
    var timeEl = layer.querySelector("#recTime");
    var stream = null, rec = null, chunks = [], timer = null, seconds = 0;
    var facing = "environment", recording = false;
    var QUAL = { "480": [854, 480, 1200000], "720": [1280, 720, 2500000], "1080": [1920, 1080, 5000000], "2160": [3840, 2160, 12000000] };
    var quality = "720", realSize = "";
    var qBar = layer.querySelector("#recQuality");
    qBar.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-q]") : null;
      if (!b || recording) return;
      quality = b.getAttribute("data-q");
      Array.prototype.forEach.call(qBar.querySelectorAll(".rec-q"), function (x) { x.classList.toggle("on", x === b); });
      openCam(facing);
    });

    function stopStream() {
      if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    }
    function close() {
      stopStream();
      if (timer) { clearInterval(timer); timer = null; }
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }
    function nativeFallback() {
      close();
      var alt = PM.$("#pubCameraVideo") || PM.$("#pubCamera");
      if (alt) {
        alt.click();
        toast("Utilise la caméra du téléphone");
        return true;
      }
      return false;
    }
    function fail(err) {
      var name = (err && err.name) || "";
      if (name === "NotAllowedError" || name === "NotReadableError" || name === "NotSupportedError" || name === "NotFoundError" || !name) {
        if (nativeFallback()) return;
      }
      var msg = name === "NotAllowedError" ? "Autorise la caméra pour ProMixte dans Chrome"
        : name === "NotFoundError" ? "Aucune caméra détectée"
        : name === "NotReadableError" ? "Caméra déjà utilisée par une autre application"
        : "Caméra indisponible" + (name ? " (" + name + ")" : "");
      toast(msg);
      close();
    }
    function openCam(mode) {
      stopStream();
      var q = QUAL[quality] || QUAL["720"];
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: q[0] }, height: { ideal: q[1] }, frameRate: { ideal: 30 } },
        audio: true
      }).then(function (st) {
        stream = st;
        video.srcObject = st;
        try {
          var tr = st.getVideoTracks()[0];
          var st2 = tr.getSettings ? tr.getSettings() : {};
          realSize = (st2.width && st2.height) ? (st2.width + "×" + st2.height) : "";
          if (realSize && hint) hint.textContent = "Appuie pour filmer · " + realSize;
        } catch (e) {}
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      }).catch(function (err) {
        var name = (err && err.name) || "";
        if (name !== "NotAllowedError" && name !== "NotFoundError") return fail(err);
        navigator.mediaDevices.getUserMedia({ video: { facingMode: mode }, audio: false })
          .then(function (st) {
            stream = st;
            video.srcObject = st;
            var p = video.play();
            if (p && p.catch) p.catch(function () {});
            toast("Vidéo sans son : micro non autorisé");
          })
          .catch(function () { fail(err); });
      });
    }
    var activeFilter = "none";
    var canvas = null, ctx2d = null, loopId = null, canvasStream = null;
    function filterCss(name) {
      return name === "clair" ? "brightness(1.10) saturate(1.05)"
        : name === "chaud" ? "sepia(0.28) saturate(1.25) brightness(1.04)"
        : name === "froid" ? "hue-rotate(-12deg) saturate(1.15) brightness(1.02)"
        : name === "noir" ? "grayscale(1) contrast(1.05)"
        : name === "vif" ? "contrast(1.18) saturate(1.4)"
        : "none";
    }
    function startCanvas() {
      if (!video.videoWidth) return;
      if (!canvas) canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx2d = canvas.getContext("2d");
      if (!ctx2d) return;
      canvasStream = canvas.captureStream ? canvas.captureStream(30) : null;
      if (loopId) cancelAnimationFrame(loopId);
      function loop() {
        if (!ctx2d) return;
        try { ctx2d.filter = filterCss(activeFilter); } catch (e) {}
        ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
        loopId = requestAnimationFrame(loop);
      }
      loopId = requestAnimationFrame(loop);
    }
    video.addEventListener("loadedmetadata", startCanvas);
    video.addEventListener("playing", function () { if (!ctx2d) startCanvas(); });
    layer.querySelector("#recFilters").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-f]") : null;
      if (!b) return;
      activeFilter = b.getAttribute("data-f");
      [].forEach.call(layer.querySelectorAll(".rec-f"), function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      video.style.filter = filterCss(activeFilter);
    });

    function bestMime() {
      if (!window.MediaRecorder) return "";
      var list = ["video/mp4;codecs=h264", "video/mp4", "video/webm;codecs=vp9,opus",
                  "video/webm;codecs=vp8,opus", "video/webm"];
      for (var i = 0; i < list.length; i++) {
        try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
      }
      return "";
    }

    shoot.onclick = function () {
      if (!stream) return;
      if (!recording) {
        if (!window.MediaRecorder) return toast("Enregistrement non pris en charge : filme avec l'appareil photo puis « Choisir »");
        var mime = bestMime();
        var target = stream;
        try {
          if (canvasStream && canvasStream.getVideoTracks().length) {
            var tracks = canvasStream.getVideoTracks().slice();
            stream.getAudioTracks().forEach(function (t) { tracks.push(t); });
            target = new MediaStream(tracks);
          }
        } catch (e) { target = stream; }
        try {
          var qq = QUAL[quality] || QUAL["720"];
          rec = mime ? new MediaRecorder(target, { mimeType: mime, videoBitsPerSecond: qq[2], audioBitsPerSecond: 128000 }) : new MediaRecorder(target);
        } catch (e) { return toast("Enregistrement impossible sur ce téléphone"); }
        chunks = [];
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        rec.onstop = function () {
          if (!chunks.length) { close(); return toast("Enregistrement vide : réessaie quelques secondes"); }
          var type = (rec && rec.mimeType) || mime || "video/webm";
          var ext = type.indexOf("mp4") > -1 ? ".mp4" : ".webm";
          var blob = new Blob(chunks, { type: type });
          var file;
          try { file = new File([blob], "video-" + Date.now() + ext, { type: type }); }
          catch (e) { blob.name = "video-" + Date.now() + ext; file = blob; }
          close();
          handlePick(file);
        };
        rec.start();
        recording = true;
        shoot.classList.add("on");
        hint.textContent = "Appuie pour arrêter";
        seconds = 0;
        timeEl.textContent = "00:00";
        timer = setInterval(function () {
          seconds++;
          timeEl.textContent = recFmt(seconds);
          if (seconds >= 120) shoot.click();
        }, 1000);
      } else {
        recording = false;
        shoot.classList.remove("on");
        hint.textContent = "Enregistrement…";
        try { if (rec && rec.state === "recording") rec.requestData(); } catch (e) {}
        try { rec.stop(); } catch (e) { close(); }
      }
    };

    layer.querySelector("#recPhoto").onclick = function () {
      if (!stream) return;
      try {
        var vt = stream.getVideoTracks()[0];
        if (window.ImageCapture && vt) {
          new window.ImageCapture(vt).takePhoto().then(function (blob) {
            var file;
            try { file = new File([blob], "photo-" + Date.now() + ".jpg", { type: blob.type || "image/jpeg" }); }
            catch (e) { blob.name = "photo-" + Date.now() + ".jpg"; file = blob; }
            close(); handlePick(file);
          }).catch(function () { shootPhoto(); });
          return;
        }
      } catch (e) {}
      shootPhoto();
    };

    function shootPhoto() {
      var w = video.videoWidth || 720, h = video.videoHeight || 1280;
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext("2d");
      if (!ctx) return toast("Photo impossible");
      try { ctx.filter = filterCss(activeFilter); } catch (e) {}
      ctx.drawImage(video, 0, 0, w, h);
      canvas.toBlob(function (blob) {
        if (!blob) return toast("Photo impossible");
        var file;
        try { file = new File([blob], "photo-" + Date.now() + ".jpg", { type: "image/jpeg" }); }
        catch (e) { blob.name = "photo-" + Date.now() + ".jpg"; file = blob; }
        close();
        handlePick(file);
      }, "image/jpeg", 0.95);
    }

    layer.querySelector("#recFlip").onclick = function () {
      facing = facing === "environment" ? "user" : "environment";
      openCam(facing);
    };
    layer.querySelector("#recClose").onclick = close;

    openCam(facing);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
