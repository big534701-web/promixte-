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
      { title: "Services", items: [["Défi", "trophy", "defis"], ["Nourriture", "food", "food"], ["Moto", "moto", "moto"], ["Localisation", "pin", "localisation"], ["Marché", "store", "market"], ["Vendre", "tag", "sell"], ["Commander", "cart", "orders"], ["Commandes", "bag", "orders"], ["Portefeuille", "wallet", "wallet"], ["Paiements", "tag", "payments"]] },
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
          ? '<video src="' + esc(s.media.url) + '" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain;border-radius:18px"></video>'
          : '<img src="' + esc(s.media.url) + '" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:18px;' + (s.media.filter && s.media.filter !== "none" ? PM.FILTERS[s.media.filter] + ";" : "") + (s.media.rotate ? "transform:rotate(" + s.media.rotate + "deg);" : "") + '">')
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
    if (pick.type === "video") return '<video src="' + esc(pick.url) + '" controls playsinline' + mediaStyle(m) + "></video>";
    return '<img src="' + esc(pick.url) + '" alt=""' + mediaStyle(m) + ">";
  }

  function filterChips() {
    if (ui.pick && ui.pick.type === "video") return "";
    return Object.keys(PM.FILTERS).map(function (key) {
      var label = { none: "Original", clair: "Clair", chaud: "Chaud", froid: "Froid", nb: "N&B", vif: "Vif" }[key];
      var active = ui.pick && ui.pick.filter === key;
      return '<button class="chip ' + (active ? "active" : "") + '" data-action="filterMedia" data-id="' + key + '">' + L(label) + "</button>";
    }).join("");
  }

  function refreshPick() {
    var box = PM.$("#pickPreview");
    if (box) box.innerHTML = pickHtml();
    var chips = PM.$("#pickFilters");
    if (chips) chips.innerHTML = filterChips();
  }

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

  function handlePick(file) {
    if (!file) return;
    if (file.size > PM.MAX_UPLOAD) return toast("Fichier trop lourd (" + Math.round(PM.MAX_UPLOAD / (1024 * 1024)) + " Mo maximum)");
    if ((file.type || "").indexOf("video") === 0) {
      ui.pick = { url: URL.createObjectURL(file), type: "video", file: file, filter: "none", rotate: 0 };
      return refreshPick();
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
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
        '<button class="btn ghost sm" data-action="pickMedia" data-id="file">' + ico("image") + " " + L("Choisir") + "</button>" +
        '<button class="btn ghost sm" data-action="pickMedia" data-id="camera">' + ico("camera") + " " + L("Caméra") + "</button>" +
        '<button class="btn ghost sm" data-action="rotateMedia">' + ico("refresh") + " " + L("Pivoter") + "</button>" +
        '<button class="btn ghost sm" data-action="clearMedia">' + ico("x") + " " + L("Retirer") + "</button>" +
      "</div>" +
      '<input id="pubFile" type="file" accept="image/*,video/*" hidden>' +
      '<input id="pubCamera" type="file" accept="image/*" capture="environment" hidden>' +
      '<div class="hint">' + L("Choisis dans la galerie ou prends une photo. Vidéo : 120 Mo maximum.") + "</div></div>";
    return f;
  }

  function openCompose(type) {
    ui.pick = null;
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
    var media = ui.pick && ui.pick.url ? { url: ui.pick.url, type: ui.pick.type, filter: ui.pick.filter, rotate: ui.pick.rotate } : null;
    if ((type === "text" || type === "story") && !text.trim() && !media) return toast("Ajoute un texte ou une photo");
    if (["product", "dish", "group", "challenge", "live"].indexOf(type) > -1 && !name.trim()) return toast("Ajoute un nom");

    if (type === "story") {
      db.stories.unshift({ id: PM.uid("s"), by: "me", caption: text, art: "dance", seed: seed, media: media });
      closeLayers(); PM.go("home"); toast("Story publiée");
    } else if (type === "text") {
      db.posts.unshift({ id: PM.uid("p"), by: "me", kind: "photo", text: text, likes: 0, comments: 0, shares: 0, art: "city", seed: seed, when: "À l'instant", media: media });
      closeLayers(); PM.go("home"); toast("Publication ajoutée");
    } else if (type === "product") {
      var prod = { id: PM.uid("pr"), name: name, price: price, seller: db.me.name, comm