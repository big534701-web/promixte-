/* ProMixte Cloud — comptes, état partagé, temps réel.
   Activé uniquement quand l'application est servie par server.js.
   Sur un simple fichier HTML, l'application reste en mode local. */
(function () {
  "use strict";

  var PM = window.PM;
  if (!PM) return;

  var TOKEN_KEY = "promixte.token";
  var token = null;
  try { token = window.localStorage.getItem(TOKEN_KEY); } catch (e) { token = null; }

  var es = null;
  var syncTimer = null;

  var cloud = PM.cloud = { on: false, user: null, token: token };

  function $(s, r) { return (r || document).querySelector(s); }
  function setToken(t) {
    token = t;
    cloud.token = t;
    try {
      if (t) window.localStorage.setItem(TOKEN_KEY, t);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  var SB_KEY_LOCAL = "promixte.sb";
  /* projet Supabase officiel de ProMixte — la clé "publishable" est publique par nature,
     elle est donc sans danger dans le code du site. */
  var DEFAULT_SB = {
    url: "https://viktdgiummoiwrkrhjbj.supabase.co",
    key: "sb_publishable_IwtForx2zueEWQlQEEuHSg_SjOrmlve",
    bucket: "promixte"
  };
  var BROKEN_SB = /uiantfzcsofduwbgvpwd/i;
  function sbStored() {
    try { return JSON.parse(window.localStorage.getItem(SB_KEY_LOCAL) || "null"); } catch (e) { return null; }
  }
  function sbConfig() {
    var c = sbStored();
    if (c && c.url && c.key && !BROKEN_SB.test(c.url)) return c;
    return DEFAULT_SB;
  }
  function sbSave(cfg) {
    try {
      if (cfg) window.localStorage.setItem(SB_KEY_LOCAL, JSON.stringify(cfg));
      else window.localStorage.removeItem(SB_KEY_LOCAL);
    } catch (e) {}
  }
  function sbHeaders() {
    var c = sbConfig();
    if (!c || !c.url || !c.key) return {};
    return { "x-sb-url": c.url, "x-sb-key": c.key, "x-sb-bucket": c.bucket || "promixte" };
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ "content-type": "application/json" }, sbHeaders());
    if (token) headers.authorization = "Bearer " + token;
    return fetch("/api" + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || "Erreur " + res.status);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function upload(file) {
    if (file && file.size > 4 * 1024 * 1024) {
      toast("Envoi en cours… " + Math.round(file.size / (1024 * 1024)) + " Mo, ne ferme pas l'application");
    }
    var headers = sbHeaders();
    if (token) headers.authorization = "Bearer " + token;
    headers["content-type"] = file.type || "application/octet-stream";
    return fetch("/api/upload", { method: "POST", headers: headers, body: file }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) throw new Error(data.error || "Envoi impossible");
        if (data && data.url && window.PMLocalMedia) {
          try { PMLocalMedia.put(data.url, file); } catch (e) {}
        }
        return data;
      });
    });
  }

  var toast = function (msg) {
    if (PM.toast) return PM.toast(msg);
    var wrap = document.getElementById("toastWrap");
    if (!wrap) return;
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  };

  function applyState(state) {
    var db = PM.db;
    db.me = state.me;
    db.people = state.people;
    db.posts = state.posts;
    db.reels = state.reels || db.reels;
    db.stories = state.stories || db.stories;
    db.products = state.products;
    db.dishes = state.dishes;
    db.threads = state.threads || {};
    db.orders = state.orders || [];
    db.transactions = state.transactions || [];
    db.sales = state.sales || [];
    db.follows = state.follows || [];
    db.notifications = state.notifications || [];
    db.notifUnread = state.notifUnread || 0;
    db.rideRequests = state.rideRequests || [];
    db.shops = state.shops || [];
    db.myShop = state.myShop || null;
    db.msgUnread = state.msgUnread || 0;
    db.likes = []
      .concat((state.posts || []).filter(function (p) { return p.liked; }).map(function (p) { return p.id; }))
      .concat((state.reels || []).filter(function (r) { return r.liked; }).map(function (r) { return r.id; }));
    db.saves = (state.posts || []).filter(function (p) { return p.saved; }).map(function (p) { return p.id; });
    cloud.user = state.me;
  }

  function loadProviders() {
    return api("/payments/providers").then(function (data) {
      PM.payments = data;
    }).catch(function () { PM.payments = null; });
  }

  function handlePaymentReturn() {
    var q = new URLSearchParams(location.search);
    var state = q.get("payment");
    if (!state) return;
    if (state === "success") toast("Paiement confirmé");
    else if (state === "cancel") toast("Paiement annulé");
    else if (state === "pending") toast("Paiement en cours de confirmation");
    else toast("Paiement impossible");
    try { history.replaceState({}, "", location.pathname); } catch (e) {}
  }

  function refresh(render, attempt) {
    attempt = attempt || 0;
    return api("/state").catch(function (err) {
      if (err && err.status === 503 && attempt < 3) {
        return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return refresh(render, attempt + 1); });
      }
      throw err;
    }).then(function (state) {
      applyState(state);
      if (render !== false) PM.render();
      return state;
    }).catch(function (err) {
      if (err.status === 401) {
        setToken(null);
        openEntry();
      }
      throw err;
    });
  }

  function scheduleSync() {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      syncTimer = null;
      if (!token) return;
      var overlay = document.querySelector(".layer");
      refresh(!overlay).catch(function () {});
    }, 500);
  }

  function connect() {
    if (typeof EventSource === "undefined" || !token) return;
    if (es) { try { es.close(); } catch (e) {} }
    es = new EventSource("/api/events?token=" + encodeURIComponent(token));
    es.addEventListener("update", function () { notify(); scheduleSync(); });
    es.addEventListener("typing", function (ev) {
      var data = {};
      try { data = JSON.parse(ev.data || "{}"); } catch (e) { return; }
      var line = document.getElementById("typingLine");
      if (!line) return;
      var open = PM.db && PM.db.ui && PM.db.ui.params ? PM.db.ui.params.id : null;
      if (open !== data.from) return;
      line.textContent = data.kind === "audio" ? "enregistre un vocal…" : "est en train d'écrire…";
      clearTimeout(line._t);
      line._t = setTimeout(function () { line.textContent = ""; }, 3000);
    });
    es.onmessage = scheduleSync;
    es.onerror = function () { /* reconnexion automatique du navigateur */ };
  }

  /* ---------------- écran de connexion ---------------- */
  var LOGO_SVG = '<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="9.5" fill="currentColor"/>' +
    '<circle cx="41" cy="24" r="9.5" fill="currentColor" opacity=".45"/>' +
    '<circle cx="24" cy="41" r="9.5" fill="currentColor" opacity=".45"/>' +
    '<circle cx="41" cy="41" r="9.5" fill="currentColor"/></svg>';

  function field(id, label, type, extra) {
    return '<div class="field"><label for="' + id + '">' + label + '</label>' +
      '<input id="' + id + '" type="' + (type || "text") + '" ' + (extra || "") + "></div>";
  }

  function showPassToggle(ids) {
    var box = document.createElement("label");
    box.className = "auth-show";
    var cb = document.createElement("input");
    cb.type = "checkbox";
    var span = document.createElement("span");
    span.textContent = "Afficher les mots de passe";
    box.appendChild(cb);
    box.appendChild(span);
    cb.onchange = function () {
      ids.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.type = cb.checked ? "text" : "password";
      });
    };
    return box;
  }

  /* Écran plein, une seule colonne : lisible sur tous les téléphones. */
  function authBox(inner) {
    var old = document.getElementById("authLayer");
    if (old) old.remove();
    var box = document.createElement("div");
    box.className = "auth-page";
    box.id = "authLayer";
    box.innerHTML = '<div class="auth-card">' + inner + "</div>";
    document.body.appendChild(box);
    return box;
  }

  function authHead(sub) {
    return '<div class="auth-logo">' + LOGO_SVG + "</div>" +
      "<h1>ProMixte</h1>" +
      '<p class="auth-sub">' + sub + "</p>";
  }

  function finishAuth(data, message) {
    setToken(data.token);
    cloud.user = data.state ? data.state.me : null;
    if (data.state) applyState(data.state);
    var layer = $("#authLayer");
    if (layer) layer.remove();
    rememberAccount(cloud.user, data.token);
    setTimeout(openSharedPost, 600);
    loadProviders().then(function () {
      PM.render();
      handlePaymentReturn();
      if (PM.cloud.user && PM.cloud.user.role === "admin") loadAdmin();
    });
    connect();
    toast(message);
  }

  function openSetup() {
    var box = authBox(
      authHead("Première installation : crée le compte administrateur. Il ne peut pas être supprimé depuis l’application.") +
      '<div id="authFields">' +
        field("stFirst", "Prénom", "text", 'autocomplete="given-name"') +
        field("stLast", "Nom", "text", 'autocomplete="family-name"') +
        field("stPhone", "Téléphone", "tel", 'inputmode="tel" autocomplete="tel"') +
        field("stEmail", "E-mail (facultatif)", "email", 'autocomplete="email"') +
        field("stPass", "Mot de passe (ce que tu veux)", "password", 'autocomplete="new-password"') +
        field("stPass2", "Confirme le mot de passe", "password", 'autocomplete="new-password"') +
      "</div>" +
      '<div id="authError" class="auth-error"></div>' +
      '<button type="button" class="btn primary block" id="authSubmit">Créer mon compte administrateur</button>' +
      '<button type="button" class="btn ghost block" id="setupRestore" style="margin-top:10px">Restaurer une sauvegarde</button>'
    );

    var fields = $("#authFields");
    fields.appendChild(showPassToggle(["stPass", "stPass2"]));

    var submit = $("#authSubmit"), errBox = $("#authError");
    var storageBtn = $("#setupStorage");
    if (storageBtn) storageBtn.onclick = function () { cloud.openStorage(); };
    var restoreBtn = $("#setupRestore");
    if (restoreBtn) restoreBtn.onclick = function () {
      var input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.onchange = function () {
        var f = input.files && input.files[0];
        if (!f) return;
        restoreBtn.disabled = true;
        restoreBtn.textContent = "Restauration…";
        cloud.restore(f).then(function (r) {
          toast("Sauvegarde restaurée : " + r.users + " comptes");
          setTimeout(function () { location.reload(); }, 1000);
        }).catch(function (err) {
          restoreBtn.disabled = false;
          restoreBtn.textContent = "Restaurer une sauvegarde";
          errBox.textContent = err.message;
        });
      };
      input.click();
    };

    function run() {
      var payload = {
        firstName: ($("#stFirst") || {}).value || "",
        lastName: ($("#stLast") || {}).value || "",
        phone: ($("#stPhone") || {}).value || "",
        email: ($("#stEmail") || {}).value || "",
        password: ($("#stPass") || {}).value || "",
        passwordConfirm: ($("#stPass2") || {}).value || ""
      };
      errBox.textContent = "";
      if (!payload.password) { errBox.textContent = "Choisis un mot de passe"; return; }
      if (payload.password !== payload.passwordConfirm) { errBox.textContent = "Les deux mots de passe ne correspondent pas"; return; }
      submit.disabled = true;
      submit.textContent = "Création…";
      api("/setup", { method: "POST", body: payload }).then(function (data) {
        finishAuth(data, "Compte administrateur créé");
      }).catch(function (err) {
        errBox.textContent = err.message;
        submit.disabled = false;
        submit.textContent = "Créer mon compte administrateur";
      });
    }

    submit.onclick = run;
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    setTimeout(function () { var el = $("#stFirst"); if (el) el.focus(); }, 60);
  }

  function openAuth(mode) {
    var box = authBox(
      authHead("Connecte-toi, ou crée ton compte en 20 secondes.") +
      '<div class="auth-tabs">' +
        '<button type="button" class="auth-tab active" id="tabLogin">Connexion</button>' +
        '<button type="button" class="auth-tab" id="tabRegister">Créer un compte</button>' +
      "</div>" +
      '<div id="authFields"></div>' +
      '<div id="authError" class="auth-error"></div>' +
      '<button type="button" class="btn primary block" id="authSubmit">Entrer</button>' +
      '<button type="button" class="auth-link" id="authForgot">Mot de passe oublié ?</button>'
    );

    var current = mode || "login";
    var forgot = $("#authForgot");
    if (forgot) forgot.onclick = function () { cloud.forgotPassword(); };
    var tabLogin = $("#tabLogin"), tabRegister = $("#tabRegister");
    var fields = $("#authFields"), errBox = $("#authError"), submit = $("#authSubmit");

    function draw() {
      errBox.textContent = "";
      fields.innerHTML = "";
      if (current === "login") {
        tabLogin.classList.add("active"); tabRegister.classList.remove("active");
        submit.textContent = "Entrer";
        fields.innerHTML =
          field("authLogin", "Téléphone ou e-mail", "text", 'autocomplete="username"') +
          field("authPass", "Mot de passe", "password", 'autocomplete="current-password"');
        fields.appendChild(showPassToggle(["authPass"]));
        var saved = "";
        try { saved = window.localStorage.getItem("promixte.lastLogin") || ""; } catch (e) {}
        if (saved) $("#authLogin").value = saved;
        setTimeout(function () { var el = $("#authLogin"); if (el) el.focus(); }, 40);
      } else {
        tabRegister.classList.add("active"); tabLogin.classList.remove("active");
        submit.textContent = "Créer mon compte";
        fields.innerHTML =
          field("authFirst", "Prénom", "text", 'autocomplete="given-name"') +
          field("authLast", "Nom", "text", 'autocomplete="family-name"') +
          field("authPhone", "Téléphone", "tel", 'inputmode="tel" autocomplete="tel"') +
          field("authEmail", "E-mail (facultatif)", "email", 'autocomplete="email"') +
          field("authPass", "Mot de passe (6 caractères minimum)", "password", 'autocomplete="new-password"') +
          field("authPass2", "Confirme le mot de passe", "password", 'autocomplete="new-password"') +
          '<p class="auth-hint">Tu pourras ajouter ta ville, ta commune et ta photo après l’inscription.</p>';
        fields.appendChild(showPassToggle(["authPass", "authPass2"]));
      }
    }

    function busy(on) {
      submit.disabled = on;
      submit.style.opacity = on ? ".6" : "1";
      submit.textContent = on ? "Patientez…" : (current === "login" ? "Entrer" : "Créer mon compte");
    }

    function submitForm() {
      var pass = ($("#authPass") || {}).value || "";
      var pass2 = ($("#authPass2") || {}).value || "";
      var payload = { password: pass };
      var path = "/login";
      var login = "";
      if (current === "login") {
        login = ($("#authLogin") || {}).value || "";
        if (!login) { errBox.textContent = "Entre ton téléphone ou ton e-mail"; return; }
        payload.login = login;
      } else {
        payload.firstName = ($("#authFirst") || {}).value || "";
        payload.lastName = ($("#authLast") || {}).value || "";
        payload.phone = ($("#authPhone") || {}).value || "";
        payload.email = ($("#authEmail") || {}).value || "";
        payload.passwordConfirm = pass2;
        path = "/register";
        login = payload.phone;
      }
      errBox.textContent = "";
      if (current === "register") {
        if (pass.length < 6) { errBox.textContent = "Mot de passe : 6 caractères minimum"; return; }
        if (pass !== pass2) { errBox.textContent = "Les deux mots de passe ne correspondent pas"; return; }
      }
      busy(true);
      api(path, { method: "POST", body: payload }).then(function (data) {
        try { window.localStorage.setItem("promixte.lastLogin", String(login)); } catch (e) {}
        finishAuth(data, current === "register" ? "Compte créé, bienvenue !" : "Content de te revoir");
      }).catch(function (err) {
        errBox.textContent = err.message;
        busy(false);
      });
    }

    tabLogin.onclick = function () { current = "login"; draw(); };
    tabRegister.onclick = function () { current = "register"; draw(); };
    submit.onclick = submitForm;
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitForm(); } });
    draw();
  }

  /* ---------------- synchronisation des actions ---------------- */
  function patch(name, handler) {
    var original = PM._actions[name];
    if (!original) return;
    PM._actions[name] = function (el, e) {
      if (!cloud.on) return original.call(this, el, e);
      return handler(original, el, e);
    };
  }

  function afterState(promise) {
    return promise.then(function (data) {
      if (data && data.state) { applyState(data.state); PM.render(); }
    }).catch(function (err) { toast(err.message || "Action impossible"); });
  }

  function lastLocalOrder() {
    return PM.db.orders && PM.db.orders[0];
  }


  /* ---------------- partage ---------------- */
  function shareLink(id) {
    var base = location.origin + "/";
    return id ? base + "#p-" + id : base;
  }

  function overlay(inner, cls) {
    var old = document.getElementById("pmOverlay");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "pmOverlay";
    box.className = "pm-overlay" + (cls ? " " + cls : "");
    box.innerHTML = '<div class="pm-sheet">' + inner + "</div>";
    box.addEventListener("click", function (e) { if (e.target === box) box.remove(); });
    document.body.appendChild(box);
    return box;
  }

  function closeOverlay() {
    var el = document.getElementById("pmOverlay");
    if (el) el.remove();
  }

  PM.overlay = overlay;
  PM.closeOverlay = closeOverlay;
  cloud.overlay = overlay;
  cloud.closeOverlay = closeOverlay;

  /* Localisation : coordonnées → ville + pays, enregistrés sur le compte. */
  var placeListeners = [];
  cloud.onPlace = function (fn) { if (typeof fn === "function") placeListeners.push(fn); };

  cloud.locate = function (silent) {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) return reject(new Error("Localisation non disponible sur ce téléphone"));
      navigator.geolocation.getCurrentPosition(function (pos) {
        api("/location", { method: "POST", body: { lat: pos.coords.latitude, lng: pos.coords.longitude } })
          .then(function (d) {
            if (d.state) { applyState(d.state); }
            placeListeners.forEach(function (fn) { try { fn(d); } catch (e) {} });
            if (!silent) PM.render();
            resolve(d);
          })
          .catch(function (err) {
            /* session en cours de synchronisation ou expirée : on affiche quand même la ville */
            var lat = pos.coords.latitude, lng = pos.coords.longitude;
            return fetch("/api/geo/reverse?lat=" + lat + "&lon=" + lng, { headers: sbHeaders(), cache: "no-store" })
              .then(function (r) { return r.json(); })
              .then(function (g) {
                var out = { place: g.label || "", geo: { lat: lat, lon: lng }, offline: true };
                placeListeners.forEach(function (fn) { try { fn(out); } catch (e) {} });
                resolve(out);
              })
              .catch(function () { reject(err); });
          });
      }, function (err) {
        reject(new Error(err && err.code === 1
          ? "Autorise la localisation dans Chrome"
          : "Position introuvable, réessaie dehors"));
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  };

  cloud.autoLocate = function () {
    try {
      if (!navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return;
      navigator.permissions.query({ name: "geolocation" }).then(function (st) {
        if (st.state !== "granted") return;
        cloud.locate(true).then(function (d) {
          if (d && d.place && PM.toast) PM.toast("📍 " + d.place);
        }).catch(function () {});
      }).catch(function () {});
    } catch (e) {}
  };

  cloud.uploadFile = upload;
  cloud.sbConfig = sbConfig;
  cloud.sbSave = sbSave;
  cloud.saveStorage = function (url, key, bucket) {
    sbSave({ url: String(url || "").replace(/\/+$/, ""), key: String(key || "").trim(), bucket: bucket || "promixte" });
    return Promise.resolve(true);
  };
  cloud.testStorage = function () {
    return fetch("/api/diag", { headers: sbHeaders(), cache: "no-store" }).then(function (r) { return r.json(); });
  };

  cloud.createChallenge = function (data) {
    return api("/challenges", { method: "POST", body: data }).then(function () { return refresh(); });
  };
  cloud.joinChallenge = function (id, media) {
    return api("/challenges/" + id + "/join", { method: "POST", body: { media: media || null } }).then(function () { return refresh(); });
  };
  cloud.voteChallenge = function (id, entry) {
    return api("/challenges/" + id + "/vote", { method: "POST", body: { entry: entry } }).then(function () { return refresh(); });
  };
  cloud.closeChallenge = function (id) {
    return api("/challenges/" + id + "/close", { method: "POST" }).then(function () { return refresh(); });
  };

  cloud.requestRide = function (data) {
    return api("/rides", { method: "POST", body: data }).then(function () { return refresh(); });
  };

  cloud.acceptRide = function (id) {
    return api("/rides/" + id + "/accept", { method: "POST" }).then(function () { return refresh(); });
  };

  cloud.createShop = function (name, about, photo, extra) {
    var body = { name: name, about: about, photo: photo };
    if (extra) { body.type = extra.type; body.phone = extra.phone; if (extra.replace) body.replace = true; }
    return api("/shop", { method: "POST", body: body }).then(function () { return refresh(); });
  };

  cloud.addDish = function (data) {
    return api("/dishes", { method: "POST", body: data }).then(function () { return refresh(); });
  };

  cloud.addProduct = function (data) {
    return api("/products", { method: "POST", body: data }).then(function () { return refresh(); });
  };

  cloud.deleteProduct = function (id) {
    return api("/products/" + id, { method: "DELETE" }).then(function () { return refresh(); });
  };

  cloud.sendAudio = function (to, file, seconds) {
    return upload(file).then(function (info) {
      return api("/messages", { method: "POST", body: { to: to, audio: info.url, duration: seconds } });
    }).then(function () { return refresh(); });
  };

  var typingAt = 0;
  cloud.typing = function (to, kind) {
    var t = Date.now();
    if (t - typingAt < 1500) return;
    typingAt = t;
    api("/typing", { method: "POST", body: { to: to, kind: kind } }).catch(function () {});
  };

  cloud.markNotifsRead = function () {
    api("/notifications/read", { method: "POST" }).then(function () {
      if (PM.db) PM.db.notifUnread = 0;
      PM.render();
    }).catch(function () {});
  };

  cloud.openStorage = function () {
    var c = sbConfig() || {};
    var box = overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Stockage permanent</h3>' +
      '<p class="pm-text">Sans ce réglage, Render efface les comptes, photos et vidéos à chaque redémarrage. ' +
      'Colle ici l’adresse de ton projet Supabase et sa clé <b>service_role</b>. Elles restent sur ton téléphone et ne sont envoyées qu’à ton serveur.</p>' +
      '<div class="auth-card" style="max-width:none">' +
      '<div class="field"><label>Adresse du projet</label><input id="sbUrl" placeholder="https://xxxx.supabase.co" value="' + esc(c.url || "") + '"></div>' +
      '<div class="field"><label>Clé service_role</label><input id="sbKey" placeholder="eyJhbGciOi…" value="' + esc(c.key || "") + '"></div>' +
      '<div class="field"><label>Bucket</label><input id="sbBucket" placeholder="promixte" value="' + esc(c.bucket || "promixte") + '"></div>' +
      '</div>' +
      '<div id="sbResult" class="pm-text"></div>' +
      '<button class="pm-row" data-sb="save">Enregistrer et tester</button>' +
      '<button class="pm-row pm-cancel" data-sb="close">Fermer</button>'
    );
    box.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-sb]") : null;
      if (!b) return;
      if (b.getAttribute("data-sb") === "close") return closeOverlay();
      var url = ((document.getElementById("sbUrl") || {}).value || "").trim();
      var key = ((document.getElementById("sbKey") || {}).value || "").trim();
      var bucket = ((document.getElementById("sbBucket") || {}).value || "promixte").trim();
      if (!/^https?:\/\//.test(url) || key.length < 20) {
        document.getElementById("sbResult").textContent = "Adresse invalide (https://…) ou clé trop courte.";
        return;
      }
      cloud.saveStorage(url, key, bucket).then(function () {
        return cloud.testStorage();
      }).then(function (d) {
        var box2 = document.getElementById("sbResult");
        if (!box2) return;
        if (d && d.storage === "supabase") {
          box2.textContent = "Stockage actif ✓ (" + (d.checks.table === "ok" ? "table OK" : d.checks.table) + ", bucket " + (d.checks.bucket === "ok" ? "OK" : d.checks.bucket) + "). L’application va se recharger.";
          setTimeout(function () { location.reload(); }, 1500);
        } else {
          box2.textContent = "Échec : " + JSON.stringify((d && d.checks) || {}) .slice(0, 220);
        }
      }).catch(function (err) { document.getElementById("sbResult").textContent = "Erreur : " + err.message; });
    });
  };

  /* lien partagé : /#p-<id> ouvre directement la publication */
  var sharedPostDone = false;
  function openSharedPost() {
    if (sharedPostDone) return;
    var m = /^#p-(.+)$/.exec(window.location.hash || "");
    if (!m) return;
    var id = decodeURIComponent(m[1]);
    var posts = (PM.db && PM.db.posts) || [];
    var post = null;
    posts.forEach(function (p) { if (p.id === id) post = p; });
    if (!post) return;
    sharedPostDone = true;
    var media = post.media
      ? (post.media.type === "video"
        ? '<video src="' + post.media.url + '" controls playsinline preload="auto" style="width:100%;max-height:70dvh;background:#05070f"></video>'
        : '<img src="' + post.media.url + '" alt="" style="width:100%;border-radius:14px">')
      : "";
    overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Publication</h3>' +
      media +
      '<p class="pm-text" style="margin-top:12px">' + (post.text ? String(post.text).replace(/[<>&]/g, "") : "") + "</p>" +
      '<button class="pm-row pm-cancel" data-shared="close">Fermer</button>'
    ).addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-shared]")) closeOverlay();
    });
  }

  cloud.sharePost = function (post) {
    var link = shareLink(post && post.id);
    var text = "Regarde sur ProMixte : " + link;
    var box = overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Partager</h3>' +
      '<button class="pm-row" data-share="copy">Copier le lien</button>' +
      '<a class="pm-row" data-share="wa" target="_blank" rel="noopener">WhatsApp</a>' +
      '<a class="pm-row" data-share="fb" target="_blank" rel="noopener">Facebook</a>' +
      '<a class="pm-row" data-share="tg" target="_blank" rel="noopener">Telegram</a>' +
      '<button class="pm-row" data-share="native">Autres applications</button>' +
      '<button class="pm-row pm-cancel" data-share="cancel">Annuler</button>'
    );
    box.querySelector('[data-share="wa"]').href = "https://wa.me/?text=" + encodeURIComponent(text);
    box.querySelector('[data-share="fb"]').href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link);
    box.querySelector('[data-share="tg"]').href = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent("ProMixte");
    box.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-share]") : null;
      if (!btn) return;
      var what = btn.getAttribute("data-share");
      if (what === "cancel") { closeOverlay(); return; }
      if (what === "copy") {
        var done = function () { toast("Lien copié"); closeOverlay(); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(done, function () { toast("Copie impossible"); });
        } else {
          var ta = document.createElement("textarea");
          ta.value = link;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); } catch (err) { toast(link); }
          ta.remove();
        }
        return;
      }
      if (what === "native") {
        if (navigator.share) {
          navigator.share({ title: "ProMixte", text: "Regarde sur ProMixte", url: link }).catch(function () {});
          closeOverlay();
        } else {
          toast("Copie le lien depuis « Copier le lien »");
        }
        return;
      }
      closeOverlay();
    });
  };

  /* ---------------- comptes multiples ---------------- */
  var ACCOUNTS_KEY = "promixte.accounts";

  function readAccounts() {
    try {
      var raw = window.localStorage.getItem(ACCOUNTS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function writeAccounts(list) {
    try { window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list.slice(0, 5))); } catch (e) {}
  }

  function rememberAccount(user, tok) {
    if (!user || !tok) return;
    var list = readAccounts().filter(function (a) { return a.id !== user.id; });
    list.unshift({ id: user.id, name: user.name || user.handle || "Compte", token: tok });
    writeAccounts(list);
  }

  cloud.accounts = readAccounts;

  cloud.switchAccount = function (id) {
    var list = readAccounts();
    var target = null;
    list.forEach(function (a) { if (a.id === id) target = a; });
    if (!target) return Promise.reject(new Error("Compte introuvable sur cet appareil"));
    setToken(target.token);
    return refresh(false).then(function () { closeOverlay(); location.reload(); });
  };

  cloud.createSpace = function (body) {
    return api("/spaces", { method: "POST", body: body }).then(function (d) {
      if (d.state) { applyState(d.state); PM.render(); }
      return d;
    });
  };

  cloud.addSound = function (name, url) {
    return api("/sounds", { method: "POST", body: { name: name, url: url } }).then(function (d) {
      if (d.state) { applyState(d.state); PM.render(); }
      return d;
    });
  };

  cloud.useSound = function (id) {
    return api("/sounds/" + id + "/use", { method: "POST", body: {} }).catch(function () {});
  };

  cloud.deleteSpace = function (id) {
    return api("/spaces/" + id, { method: "DELETE" }).then(function (d) {
      if (d.state) { applyState(d.state); PM.render(); }
      return d;
    });
  };

  cloud.openAccounts = function () {
    var list = readAccounts();
    var me = cloud.user || {};
    var rows = list.map(function (a) {
      var current = a.id === me.id;
      return '<button class="pm-row" data-acc="' + a.id + '">' + (current ? "✓ " : "") + a.name + "</button>";
    }).join("");
    var box = overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Comptes</h3>' +
      (rows || '<p class="pm-empty">Aucun autre compte enregistré.</p>') +
      '<button class="pm-row" data-acc="spaces"><b>Mes comptes et pages</b><span class="pm-sub">Page · Groupe · Entreprise · Boutique · Taxi-man · Motard · Restaurant · Musicien · Comédien</span></button>' +
      '<button class="pm-row" data-acc="new">+ Ajouter un autre compte</button>' +
      '<button class="pm-row pm-danger" data-acc="out">Se déconnecter de ce compte</button>' +
      '<button class="pm-row pm-cancel" data-acc="cancel">Annuler</button>'
    );
    box.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-acc]") : null;
      if (!btn) return;
      var what = btn.getAttribute("data-acc");
      if (what === "cancel") return closeOverlay();
      if (what === "new") {
        setToken(null);
        try { window.localStorage.removeItem("promixte.token"); } catch (err) {}
        closeOverlay();
        location.hash = "";
        openAuth("login");
        toast("Connecte-toi avec l'autre compte");
        return;
      }
      if (what === "spaces") {
        closeOverlay();
        PM.go("spaces");
        return;
      }
      if (what === "out") {
        setToken(null);
        closeOverlay();
        location.reload();
        return;
      }
      cloud.switchAccount(what).catch(function (err) { toast(err.message); });
    });
  };

  /* ---------------- mot de passe oublié ---------------- */
  cloud.forgotPassword = function () {
    overlay(
      '<div class="pm-grab"></div>' +
      '<h3 class="pm-title">Mot de passe oublié</h3>' +
      '<p class="pm-text">Les mots de passe sont chiffrés : personne ne peut les relire, pas même l’administrateur. ' +
      'Demande à l’administrateur de ProMixte de définir un nouveau mot de passe pour toi : ' +
      'il le fait depuis Administration → « Nouveau mot de passe », et tu pourras te connecter aussitôt.</p>' +
      '<button class="pm-row pm-cancel" data-close="1">Fermer</button>'
    ).addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-close]")) closeOverlay();
    });
  };

  function patchActions() {
    patch("markAllRead", function () { cloud.markNotifsRead(); });
    patch("go", function (orig, el) {
      orig(el);
      if (el && el.dataset && el.dataset.route === "notifications") {
        setTimeout(function () { cloud.markNotifsRead(); }, 400);
      }
    });
    patch("share", function (orig, el) {
      var post = PM.postById ? PM.postById(el.dataset.id) : null;
      cloud.sharePost(post || { id: el.dataset.id });
    });
    patch("addAccount", function () { cloud.openAccounts(); });
    patch("deleteAccount", function () {
      overlay(
        '<div class="pm-grab"></div>' +
        '<h3 class="pm-title">Supprimer le compte</h3>' +
        '<p class="pm-text">Cette action est définitive : ton compte, tes publications, tes messages et tes commandes seront supprimés pour tout le monde.</p>' +
        '<button class="pm-row pm-danger" data-del="yes">Supprimer définitivement</button>' +
        '<button class="pm-row pm-cancel" data-del="no">Annuler</button>'
      ).addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest("[data-del]") : null;
        if (!btn) return;
        if (btn.getAttribute("data-del") === "no") return closeOverlay();
        api("/me", { method: "DELETE" }).then(function () {
          setToken(null);
          try { window.localStorage.removeItem(ACCOUNTS_KEY); } catch (err) {}
          location.reload();
        }).catch(function (err) { closeOverlay(); toast(err.message); });
      });
    });
    patch("like", function (orig, el) {
      orig(el);
      afterState(api("/posts/" + el.dataset.id + "/like", { method: "POST" }));
    });
    patch("save", function (orig, el) {
      orig(el);
      afterState(api("/posts/" + el.dataset.id + "/save", { method: "POST" }));
    });
    patch("addComment", function (orig, el) {
      var input = $("#newComment");
      var text = input ? input.value.trim() : "";
      if (!text) return toast("Écris un commentaire");
      api("/posts/" + el.dataset.id + "/comment", { method: "POST", body: { text: text } })
        .then(function (data) {
          applyState(data.state);
          if (PM.closeLayers) PM.closeLayers();
          PM.render();
          if (PM.openComments) PM.openComments(el.dataset.id);
        })
        .catch(function (err) { toast(err.message); });
    });
    patch("follow", function (orig, el) {
      orig(el);
      afterState(api("/follow/" + el.dataset.id, { method: "POST" }));
    });
    patch("openChat", function (orig, el) {
      orig(el);
      if (el.dataset.id) api("/read", { method: "POST", body: { userId: el.dataset.id } }).then(function () {
        refresh(false).catch(function () {});
      }).catch(function () {});
    });
    patch("sendMessage", function (orig, el) {
      var input = $("#chatText");
      var text = input ? input.value.trim() : "";
      if (!text) return;
      api("/messages", { method: "POST", body: { to: el.dataset.id, text: text } })
        .then(function () { return refresh(true); })
        .then(function () { var box = $("#chatBody"); if (box) window.scrollTo(0, document.body.scrollHeight); })
        .catch(function (err) { toast(err.message); });
    });
    patch("doPublish", function (orig, el) {
      var type = el.dataset.id;
      var picked = PM.ui.pick;
      var file = picked && picked.file;
      if (type === "story" && !file) return toast("Ajoute une photo pour publier une story");
      orig(el);
      if (type === "story") {
        var story = PM.db.stories[0];
        upload(file).then(function (media) {
          return api("/stories", {
            method: "POST",
            body: { media: { url: media.url, type: media.type, filter: picked.filter, rotate: picked.rotate }, caption: story ? story.caption : "" }
          });
        }).then(function (data) { applyState(data.state); PM.render(); })
          .catch(function (err) { toast(err.message); });
        return;
      }
      var post = PM.db.posts.filter(function (p) { return p.by === "me" || p.by === PM.db.me.id; })[0];
      if (!post) return;
      if (["text", "photo", "product", "dish"].indexOf(post.kind) === -1) return;
      var chain = file ? upload(file) : Promise.resolve(null);
      chain.then(function (media) {
        return api("/posts", {
          method: "POST",
          body: {
            kind: post.kind === "photo" ? "text" : post.kind,
            text: post.text, title: post.title, price: post.price, art: post.art, seed: post.seed,
            place: (PM.db.me && PM.db.me.place) || undefined,
            media: media ? { url: media.url, type: media.type, filter: picked.filter, rotate: picked.rotate } : undefined
          }
        });
      }).then(function (data) { applyState(data.state); PM.render(); })
        .catch(function (err) { toast(err.message); });
    });
    patch("publishProduct", function (orig) {
      var picked = PM.ui.pick;
      var file = picked && picked.file;
      var sell = $("#sellPhoto");
      if (sell && sell.files && sell.files[0]) file = sell.files[0];
      orig();
      var post = PM.db.posts[0];
      var chain = file ? upload(file) : Promise.resolve(null);
      chain.then(function (media) {
        return api("/posts", {
          method: "POST",
          body: {
            kind: "product", text: post.text, title: post.title, price: post.price,
            art: "market", seed: post.seed, place: (PM.db.me && PM.db.me.place) || undefined,
            media: media ? { url: media.url, type: media.type, filter: picked && picked.filter, rotate: picked && picked.rotate } : undefined
          }
        });
      }).then(function (data) { applyState(data.state); PM.render(); })
        .catch(function (err) { toast(err.message); });
    });
    patch("checkout", function (orig) {
      var lines = PM.db.cart.slice();
      orig();
      Promise.all(lines.map(function (l) {
        return api("/orders", {
          method: "POST",
          body: {
            kind: "product", title: l.name, detail: l.qty + " × " + l.seller,
            amount: l.price * l.qty, sellerName: l.seller, art: l.art, seed: l.seed,
            payment: PM.ui.payMethod
          }
        }).catch(function () {});
      })).then(function () { refresh(true).catch(function () {}); });
    });
    function pushOrder(orig, el, e) {
      orig(el, e);
      var o = lastLocalOrder();
      if (!o) return;
      api("/orders", {
        method: "POST",
        body: {
          kind: o.kind, title: o.title, detail: o.detail, amount: o.amount,
          sellerName: o.seller, art: o.art, seed: o.seed, payment: PM.ui.payMethod
        }
      }).then(function (data) { applyState(data.state); PM.render(); })
        .catch(function (err) { toast(err.message); refresh(true).catch(function () {}); });
    }
    patch("orderDish", pushOrder);
    patch("orderNow", pushOrder);
    patch("buyProduct", pushOrder);
    patch("chooseRide", pushOrder);
    patch("requestRide", pushOrder);
    patch("saveProfile", function (orig) {
      var picked = PM.ui.pick;
      var file = picked && picked.file;
      orig();
      var me = PM.db.me;
      var chain = file ? upload(file) : Promise.resolve(null);
      chain.then(function (media) {
        return api("/profile", {
          method: "POST",
          body: {
            name: me.name, firstName: me.firstName, lastName: me.lastName,
            handle: me.handle, bio: me.bio, phone: me.phone, email: me.email,
            city: me.city, commune: me.commune, address: me.address,
            birth: me.birth, photo: media ? media.url : undefined
          }
        });
      }).then(function (data) { applyState(data.state); PM.render(); toast("Profil synchronisé"); })
        .catch(function (err) { toast(err.message); });
    });
    patch("startCall", function (orig, el) {
      orig(el);
      api("/calls", { method: "POST", body: { to: el.dataset.id, mode: el.dataset.mode || "audio", dir: "out" } }).catch(function () {});
    });
    patch("confirmDelete", function () {
      api("/me", { method: "DELETE" }).then(function () {
        setToken(null);
        window.location.reload();
      }).catch(function (err) { toast(err.message); });
    });
    patch("confirmLogout", function () {
      api("/logout", { method: "POST" }).catch(function () {}).then(function () {
        setToken(null);
        window.location.reload();
      });
    });
    patch("confirmDelete", function () {
      api("/me", { method: "DELETE" }).catch(function () {}).then(function () {
        setToken(null);
        try { window.localStorage.removeItem("promixte.v1"); } catch (e) {}
        window.location.reload();
      });
    });
  }

  /* ---------------- démarrage ---------------- */
  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") return;
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(function (r) { return r.update(); }).catch(function () {});
  }

  function openEntry() {
    return fetch("/api/setup/info", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.needsSetup) openSetup(!!d.requireKey);
        else openAuth();
      })
      .catch(function () { openAuth(); });
  }

  cloud.adminUsers = null;
  function loadAdmin() {
    if (!token) return Promise.resolve();
    return api("/admin/users").then(function (data) {
      cloud.adminUsers = data.users || [];
    }).catch(function () { cloud.adminUsers = null; });
  }
  cloud.loadAdmin = loadAdmin;
  cloud.setUserPassword = function (id, password) {
    return api("/admin/users/" + encodeURIComponent(id) + "/password", { method: "POST", body: { password: password } })
      .then(function (data) { cloud.adminUsers = data.users || cloud.adminUsers; PM.render(); return data; });
  };

  cloud.setUserStatus = function (id, status) {
    return api("/admin/users/" + id + "/status", { method: "POST", body: { status: status } })
      .then(function (data) { cloud.adminUsers = data.users || []; PM.render(); toast("Statut mis à jour"); });
  };
  cloud.deleteUser = function (id) {
    return api("/admin/users/" + id, { method: "DELETE" })
      .then(function (data) { cloud.adminUsers = data.users || []; PM.render(); toast("Compte supprimé"); });
  };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function offlineNotice() {
    if (document.getElementById("netNotice")) return;
    var el = document.createElement("div");
    el.id = "netNotice";
    el.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;background:#111a3a;color:#fff;padding:12px 14px;border-radius:14px;font:14px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;gap:10px;align-items:center";
    var txt = document.createElement("span");
    txt.style.cssText = "flex:1";
    txt.textContent = "Serveur indisponible. Ta session est conservée.";
    var b = document.createElement("button");
    b.textContent = "Réessayer";
    b.style.cssText = "background:#ffd233;color:#111;border:0;border-radius:10px;padding:8px 12px;font-weight:600";
    b.onclick = function () { el.remove(); cloud.start(); };
    el.appendChild(txt);
    el.appendChild(b);
    document.body.appendChild(el);
  }

  /* Render met le service en veille : le premier appel peut échouer.
     On réessaie avant de conclure quoi que ce soit. */
  function waitServer(tries) {
    var delays = [1500, 3000, 5000, 8000, 10000];
    var i = 0;
    function attempt() {
      return fetch("/api/health", { cache: "no-store" })
        .then(function (res) {
          if (!res.ok) { var e = new Error("Serveur " + res.status); e.status = res.status; throw e; }
          return res.json();
        })
        .then(function (data) {
          if (!data || data.app !== "promixte") { var e = new Error("Réponse inattendue"); e.status = 0; throw e; }
          return data;
        })
        .catch(function (err) {
          if (i >= (tries || 5) - 1) throw err;
          var d = delays[i] || 8000;
          i += 1;
          if (i === 1) toast("Réveil du serveur… jusqu'à 30 secondes");
          return sleep(d).then(attempt);
        });
    }
    return attempt();
  }

  function refreshWithRetry() {
    var delays = [1200, 3000, 6000];
    var i = 0;
    function attempt() {
      return refresh(true).catch(function (err) {
        if (err && err.status === 401) throw err;
        if (i >= delays.length) throw err;
        var d = delays[i];
        i += 1;
        return sleep(d).then(attempt);
      });
    }
    return attempt();
  }

  cloud.restore = function (file) {
    return file.text().then(function (txt) {
      var data;
      try { data = JSON.parse(txt); } catch (e) { throw new Error("Fichier illisible"); }
      return api("/restore", { method: "POST", body: data });
    });
  };

  cloud.backup = function () {
    var q = token ? "?token=" + encodeURIComponent(token) : "";
    return fetch("/api/backup" + q, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("Sauvegarde impossible");
        return res.blob();
      })
      .then(function (blob) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "promixte-sauvegarde-" + new Date().toISOString().slice(0, 10) + ".json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        toast("Sauvegarde téléchargée");
      });
  };

  cloud.start = function () {
    if (location.protocol === "file:") return Promise.resolve(false);
    var notice = document.getElementById("netNotice");
    if (notice) notice.remove();
    return waitServer(5)
      .then(function (data) {
        cloud.on = true;
        cloud.info = data;
        patchActions();
        registerSW();
        PM.render();
        return fetch("/api/setup/info", { cache: "no-store" })
          .then(function (r) { return r.json(); })
          .then(function (setup) {
            if (setup && setup.needsSetup) { openSetup(!!setup.requireKey); return true; }
            if (!token) { openAuth(); return true; }
            return refreshWithRetry().then(function () {
              return loadProviders();
            }).then(function () {
              connect();
              handlePaymentReturn();
              PM.render();
              if (cloud.user && cloud.user.role === "admin") loadAdmin();
              return true;
            }).catch(function (err) {
              if (err && err.status === 401) { setToken(null); openEntry(); }
              else offlineNotice();
              return true;
            });
          });
      })
      .catch(function () { offlineNotice(); return false; });
  };

  cloud.cardCheckout = function (orderId) {
    return api("/payments/checkout", { method: "POST", body: { orderId: orderId } });
  };
  cloud.topup = function (amount) {
    return api("/wallet/topup", { method: "POST", body: { amount: amount } }).then(function (data) {
      applyState(data.state); PM.render();
    });
  };
  cloud.payOrder = function (id, method) {
    return api("/orders/" + id + "/pay", { method: "POST", body: { method: method || "wallet" } }).then(function (data) {
      applyState(data.state); PM.render();
    });
  };

  // notifications navigateur (page ouverte)
  function notify() {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (!document.hidden) return;
      new Notification("ProMixte", { body: "Nouvelle activité sur ton compte", tag: "promixte" });
    } catch (e) {}
  }

  cloud.state = applyState;
  cloud.refresh = refresh;

  setTimeout(function () {
    if (token && cloud.user) cloud.autoLocate();
  }, 2500);
  cloud.openAuth = openAuth;
})();
