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

  function api(path, opts) {
    opts = opts || {};
    var headers = { "content-type": "application/json" };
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
    var headers = {};
    if (token) headers.authorization = "Bearer " + token;
    headers["content-type"] = file.type || "application/octet-stream";
    return fetch("/api/upload", { method: "POST", headers: headers, body: file }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) throw new Error(data.error || "Envoi impossible");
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

  function refresh(render) {
    return api("/state").then(function (state) {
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
    es.onmessage = scheduleSync;
    es.onerror = function () { /* reconnexion automatique du navigateur */ };
  }

  /* ---------------- écran de connexion ---------------- */
  function field(id, label, type, extra) {
    return '<div class="field"><label>' + label + '</label><input id="' + id + '" type="' + (type || "text") + '" ' + (extra || "") + '></div>';
  }

  function authBox(html) {
    var box = document.createElement("div");
    box.className = "layer center";
    box.id = "authLayer";
    box.innerHTML = html;
    document.getElementById("layers").appendChild(box);
    return box;
  }

  function finishAuth(data, message) {
    setToken(data.token);
    cloud.user = data.state ? data.state.me : null;
    if (data.state) applyState(data.state);
    var layer = $("#authLayer");
    if (layer) layer.remove();
    loadProviders().then(function () {
      PM.render();
      handlePaymentReturn();
      if (PM.cloud.user && PM.cloud.user.role === "admin") loadAdmin();
    });
    connect();
    toast(message);
  }

  function openSetup(requireKey) {
    var box = authBox(
      '<div class="modal" style="max-height:92dvh;overflow:auto">' +
        '<h3 style="margin-bottom:4px">Configuration administrateur <span class="tiny muted">v' + PM.VERSION + '</span></h3>' +
        '<p style="margin-bottom:12px">Premier démarrage : crée le compte administrateur avec ton identité complète. Ce compte ne peut pas être supprimé depuis l’application.</p>' +
        '<div id="setupFields">' +
          field("stFirst", "Prénom", "text", 'autocomplete="given-name"') +
          field("stLast", "Nom", "text", 'autocomplete="family-name"') +
          field("stPhone", "Téléphone", "tel", 'inputmode="tel" autocomplete="tel"') +
          field("stEmail", "E-mail", "email", 'autocomplete="email"') +
          field("stCity", "Ville", "text", 'value="Kinshasa"') +
          field("stCommune", "Commune", "text") +
          field("stAddress", "Adresse", "text", 'autocomplete="street-address"') +
          field("stBirth", "Date de naissance", "date") +
          field("stPass", "Mot de passe (8 caractères minimum)", "password", 'autocomplete="new-password"') +
          field("stPass2", "Confirme le mot de passe", "password", 'autocomplete="new-password"') +
        "</div>" +
        '<div id="authError" class="tiny" style="color:#c0281c;min-height:16px;margin-bottom:8px"></div>' +
        '<button type="button" class="btn primary block" id="authSubmit">Créer le compte administrateur</button>' +
        '<button type="button" class="btn ghost block" id="setupRestore" style="margin-top:8px">Restaurer une sauvegarde</button>' +
      "</div>"
    );
    var submit = $("#authSubmit"), errBox = $("#authError");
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
        city: ($("#stCity") || {}).value || "",
        commune: ($("#stCommune") || {}).value || "",
        address: ($("#stAddress") || {}).value || "",
        birth: ($("#stBirth") || {}).value || "",
        password: ($("#stPass") || {}).value || "",
        passwordConfirm: ($("#stPass2") || {}).value || ""
      };
      errBox.textContent = "";
      if (payload.password.length < 8) { errBox.textContent = "Mot de passe : 8 caractères minimum"; return; }
      if (payload.password !== payload.passwordConfirm) { errBox.textContent = "Les deux mots de passe ne correspondent pas"; return; }
      submit.disabled = true;
      submit.textContent = "Création…";
      api("/setup", { method: "POST", body: payload }).then(function (data) {
        finishAuth(data, "Compte administrateur créé");
      }).catch(function (err) {
        errBox.textContent = err.message;
        submit.disabled = false;
        submit.textContent = "Créer le compte administrateur";
      });
    }
    submit.addEventListener("click", run);
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
  }

  function openAuth(mode) {
    var box = authBox(
      '<div class="modal" style="max-height:92dvh;overflow:auto">' +
        '<div style="width:56px;height:56px;border-radius:18px;overflow:hidden;margin-bottom:10px">' + PM.art("dance", 1, 100, 100) + "</div>" +
        '<h3 style="margin-bottom:4px">ProMixte</h3>' +
        '<p style="margin-bottom:14px">Connecte-toi ou crée ton compte avec ton identité.</p>' +
        '<div class="chips" style="padding:0 0 12px">' +
          '<button type="button" class="chip active" id="tabLogin">Connexion</button>' +
          '<button type="button" class="chip" id="tabRegister">Créer un compte</button>' +
        "</div>" +
        '<div id="authFields"></div>' +
        '<div id="authError" class="tiny" style="color:#c0281c;min-height:16px;margin-bottom:8px"></div>' +
        '<button type="button" class="btn primary block" id="authSubmit">Entrer</button>' +
      "</div>"
    );

    var current = mode || "login";
    var tabLogin = $("#tabLogin"), tabRegister = $("#tabRegister");
    var fields = $("#authFields"), errBox = $("#authError"), submit = $("#authSubmit");

    function draw() {
      errBox.textContent = "";
      if (current === "login") {
        tabLogin.classList.add("active"); tabRegister.classList.remove("active");
        submit.textContent = "Entrer";
        fields.innerHTML =
          field("authLogin", "Téléphone ou e-mail", "text", 'autocomplete="username"') +
          field("authPass", "Mot de passe", "password", 'autocomplete="current-password"');
        var saved = "";
        try { saved = window.localStorage.getItem("promixte.lastLogin") || ""; } catch (e) {}
        if (saved) $("#authLogin").value = saved;
        setTimeout(function () { var el = $("#authLogin"); if (el) el.focus(); }, 30);
      } else {
        tabRegister.classList.add("active"); tabLogin.classList.remove("active");
        submit.textContent = "Créer mon compte";
        fields.innerHTML =
          field("authFirst", "Prénom", "text", 'autocomplete="given-name"') +
          field("authLast", "Nom", "text", 'autocomplete="family-name"') +
          field("authPhone", "Téléphone", "tel", 'inputmode="tel" autocomplete="tel"') +
          field("authEmail", "E-mail", "email", 'autocomplete="email"') +
          field("authCity", "Ville", "text", 'value="Kinshasa"') +
          field("authCommune", "Commune", "text") +
          field("authAddress", "Adresse", "text", 'autocomplete="street-address"') +
          field("authBirth", "Date de naissance", "date") +
          field("authPass", "Mot de passe (8 caractères minimum)", "password", 'autocomplete="new-password"') +
          field("authPass2", "Confirme le mot de passe", "password", 'autocomplete="new-password"');
      }
    }

    function busy(on) {
      submit.disabled = on;
      submit.style.opacity = on ? ".6" : "1";
      submit.textContent = on ? "Patientez…" : (current === "login" ? "Entrer" : "Créer mon compte");
    }

    function submitForm() {
      var login = ($("#authLogin") || {}).value || "";
      var pass = ($("#authPass") || {}).value || "";
      var payload = { password: pass };
      var pass2 = ($("#authPass2") || {}).value || "";
      var path = "/login";
      if (current === "login") {
        payload.login = login;
      } else {
        payload.firstName = ($("#authFirst") || {}).value || "";
        payload.lastName = ($("#authLast") || {}).value || "";
        payload.phone = ($("#authPhone") || {}).value || "";
        payload.email = ($("#authEmail") || {}).value || "";
        payload.city = ($("#authCity") || {}).value || "";
        payload.commune = ($("#authCommune") || {}).value || "";
        payload.address = ($("#authAddress") || {}).value || "";
        payload.birth = ($("#authBirth") || {}).value || "";
        payload.passwordConfirm = pass2;
        path = "/register";
        login = payload.phone;
      }
      errBox.textContent = "";
      if (current === "register") {
        if (pass.length < 8) { errBox.textContent = "Mot de passe : 8 caractères minimum"; return; }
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

    tabLogin.addEventListener("click", function () { current = "login"; draw(); });
    tabRegister.addEventListener("click", function () { current = "register"; draw(); });
    submit.addEventListener("click", submitForm);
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

  function patchActions() {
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
            art: "market", seed: post.seed,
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
        }).catch(function 