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
        openAuth();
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
  function openAuth(mode) {
    var box = document.createElement("div");
    box.className = "layer center";
    box.id = "authLayer";
    box.innerHTML =
      '<div class="modal" style="max-height:92dvh;overflow:auto">' +
        '<div style="width:56px;height:56px;border-radius:18px;overflow:hidden;margin-bottom:10px">' + PM.art("dance", 1, 100, 100) + "</div>" +
        '<h3 style="margin-bottom:4px">ProMixte</h3>' +
        '<p style="margin-bottom:14px">Connecte-toi : le fil, les messages et les commandes sont partagés entre les comptes.</p>' +
        '<div class="chips" style="padding:0 0 12px">' +
          '<button type="button" class="chip active" id="tabLogin">Connexion</button>' +
          '<button type="button" class="chip" id="tabRegister">Créer un compte</button>' +
        "</div>" +
        '<div id="authFields"></div>' +
        '<div id="authError" class="tiny" style="color:#c0281c;min-height:16px;margin-bottom:8px"></div>' +
        '<button type="button" class="btn primary block" id="authSubmit">Entrer</button>' +
        '<div class="note center" style="margin-top:10px">Compte démo : 081 000 00 00 · mot de passe promixte</div>' +
      "</div>";
    document.getElementById("layers").appendChild(box);

    var current = mode || "login";
    var tabLogin = $("#tabLogin"), tabRegister = $("#tabRegister");
    var fields = $("#authFields"), errBox = $("#authError"), submit = $("#authSubmit");

    function draw() {
      errBox.textContent = "";
      if (current === "login") {
        tabLogin.classList.add("active"); tabRegister.classList.remove("active");
        submit.textContent = "Entrer";
        fields.innerHTML =
          '<div class="field"><label>Numéro de téléphone</label><input id="authPhone" inputmode="tel" autocomplete="tel" placeholder="081 000 00 00"></div>' +
          '<div class="field"><label>Mot de passe</label><input id="authPass" type="password" autocomplete="current-password" placeholder="••••••"></div>';
        var saved = "";
        try { saved = window.localStorage.getItem("promixte.lastPhone") || ""; } catch (e) {}
        if (saved) $("#authPhone").value = saved;
        setTimeout(function () { var el = $("#authPhone"); if (el) el.focus(); }, 30);
      } else {
        tabRegister.classList.add("active"); tabLogin.classList.remove("active");
        submit.textContent = "Créer mon compte";
        fields.innerHTML =
          '<div class="field"><label>Nom</label><input id="authName" autocomplete="name" placeholder="Ex. Aline Mbala"></div>' +
          '<div class="field"><label>Nom d\'utilisateur</label><input id="authHandle" autocomplete="off" placeholder="aline.kin"></div>' +
          '<div class="field"><label>Numéro de téléphone</label><input id="authPhone" inputmode="tel" autocomplete="tel" placeholder="081 000 00 00"></div>' +
          '<div class="field"><label>Mot de passe</label><input id="authPass" type="password" autocomplete="new-password" placeholder="4 caractères minimum"></div>';
      }
    }

    function busy(on) {
      submit.disabled = on;
      submit.style.opacity = on ? ".6" : "1";
      submit.textContent = on ? "Connexion…" : (current === "login" ? "Entrer" : "Créer mon compte");
    }

    function submitForm() {
      var phone = ($("#authPhone") || {}).value || "";
      var pass = ($("#authPass") || {}).value || "";
      var payload = { phone: phone, password: pass };
      var path = "/login";
      if (current === "register") {
        payload.name = ($("#authName") || {}).value || "";
        payload.handle = ($("#authHandle") || {}).value || "";
        path = "/register";
      }
      errBox.textContent = "";
      busy(true);
      api(path, { method: "POST", body: payload }).then(function (data) {
        setToken(data.token);
        cloud.user = data.state ? data.state.me : null;
        if (data.state) applyState(data.state);
        try { window.localStorage.setItem("promixte.lastPhone", String(phone)); } catch (e) {}
        var layer = $("#authLayer");
        if (layer) layer.remove();
        loadProviders().then(function () {
          PM.render();
          handlePaymentReturn();
        });
        connect();
        toast(current === "register" ? "Compte créé, bienvenue !" : "Content de te revoir");
      }).catch(function (err) {
        errBox.textContent = err.message;
        busy(false);
      });
    }

    tabLogin.addEventListener("click", function () { current = "login"; draw(); });
    tabRegister.addEventListener("click", function () { current = "register"; draw(); });
    submit.addEventListener("click", submitForm);
    box.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); submitForm(); }
    });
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
            name: me.name, handle: me.handle, bio: me.bio, phone: me.phone,
            city: me.city, birth: me.birth, photo: media ? media.url : undefined
          }
        });
      }).then(function (data) { applyState(data.state); PM.render(); toast("Profil synchronisé"); })
        .catch(function (err) { toast(err.message); });
    });
    patch("startCall", function (orig, el) {
      orig(el);
      api("/calls", { method: "POST", body: { to: el.dataset.id, mode: el.dataset.mode || "audio", dir: "out" } }).catch(function () {});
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
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  }

  cloud.start = function () {
    if (location.protocol === "file:") return Promise.resolve(false);
    return fetch("/api/health", { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || data.app !== "promixte") return false;
        cloud.on = true;
        patchActions();
        registerSW();
        PM.render();
        if (!token) { openAuth(); return true; }
        return refresh(true).then(function () {
          return loadProviders();
        }).then(function () {
          connect();
          handlePaymentReturn();
          PM.render();
          return true;
        }).catch(function () {
          setToken(null);
          openAuth();
          return true;
        });
      })
      .catch(function () { return false; });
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
  cloud.openAuth = openAuth;
})();
