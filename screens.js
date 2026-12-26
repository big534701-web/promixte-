/* ProMixte — écrans (rendu HTML). Les actions sont dans app.js. */
(function () {
  "use strict";

  var PM = window.PM;
  var db = PM.db;
  var ui = PM.ui;
  var esc = PM.esc, fmt = PM.fmt, fc = PM.fc, ico = PM.ico, art = PM.art, avatar = PM.avatar;
  var L = PM.L;
  var person = PM.person;

  function render() {
    var fn = SCREENS[ui.screen] || SCREENS.home;
    PM.$("#screen").innerHTML = fn();
    renderTabbar();
    document.body.classList.toggle("chat-open", ui.screen === "chat");
    PM.applyLanguage(PM.$("#screen"));
    if (ui.screen === "chat") {
      var box = PM.$("#chatBody");
      if (box) window.scrollTo(0, document.body.scrollHeight);
    }
  }

  function renderTabbar() {
    var tabs = [
      { id: "home", label: "Accueil", icon: "home" },
      { id: "reels", label: "Vidéos", icon: "video" },
      { id: "publish", label: "Publier", icon: "plus", pub: true },
      { id: "calls", label: "Appels", icon: "phone" },
      { id: "profile", label: "Profil", icon: "user" }
    ];
    PM.$("#tabbar").innerHTML = tabs.map(function (t) {
      var active = ui.screen === t.id ? " active" : "";
      var inner = t.pub
        ? '<span class="oval">' + ico(t.icon) + "</span><span>" + L(t.label) + "</span>"
        : ico(t.icon) + "<span>" + L(t.label) + "</span>";
      return '<button class="tab' + active + (t.pub ? " pub" : "") + '" data-action="tab" data-id="' + t.id + '">' + inner + "</button>";
    }).join("");
  }

  function pageHead(title, sub, withBack) {
    return '<div class="page-head">' +
      (withBack === false ? "" : '<button class="icon-btn" data-action="back">' + ico("chevL") + "</button>") +
      '<div><h1>' + L(title) + "</h1>" + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + "</div></div>";
  }

  function mStyle(m) {
    if (!m) return "";
    var parts = [];
    if (m.filter && m.filter !== "none" && PM.FILTERS[m.filter]) parts.push("filter:" + PM.FILTERS[m.filter]);
    if (m.rotate) parts.push("transform:rotate(" + m.rotate + "deg)");
    return parts.length ? ' style="' + parts.join(";") + '"' : "";
  }

  function mediaHtml(m) {
    if (!m || !m.url) return "";
    if (m.type === "video") return '<video src="' + esc(m.url) + '" controls playsinline preload="metadata"' + mStyle(m) + "></video>";
    return '<img src="' + esc(m.url) + '" alt="" loading="lazy"' + mStyle(m) + ">";
  }

  function storyCard(s) {
    var a = person(s.by);
    return '<button class="story" data-action="story" data-id="' + s.id + '">' +
      (s.media ? (s.media.type === "video" ? '<video class="story-img" src="' + esc(s.media.url) + '" muted autoplay playsinline></video>' : '<img class="story-img" src="' + esc(s.media.url) + '" alt=""' + mStyle(s.media) + ">") : art(s.art, s.seed, 300, 460)) +
      '<span class="shade"></span><span class="name">' + esc(a.name.split(" ")[0]) + "</span></button>";
  }

  function postCard(p) {
    var a = person(p.by);
    var liked = PM.isLiked(p.id), saved = PM.isSaved(p.id);
    var tag = p.kind === "reel" ? "Vidéo" : p.kind === "dish" ? "Repas" : p.kind === "product" ? "Boutique" : p.kind === "ride" ? "Course" : "";
    return '<article class="post">' +
      '<div class="post-head">' +
        '<span class="avatar-wrap">' + avatar(a, 44) + (a.online ? '<i class="dot"></i>' : "") + "</span>" +
        '<div class="who"><b>' + esc(a.name) + "</b><span>" + esc(p.when || a.commune || "") + "</span></div>" +
        '<button class="icon-btn" data-action="postMenu" data-id="' + p.id + '">' + ico("dots") + "</button>" +
      "</div>" +
      '<p class="post-text">' + esc(p.text) + "</p>" +
      (p.media
        ? '<div class="post-media">' + mediaHtml(p.media) + (tag ? '<span class="tag">' + L(tag) + "</span>" : "") + "</div>"
        : p.art ? '<div class="post-media">' + art(p.art, p.seed, 400, 300) + (tag ? '<span class="tag">' + L(tag) + "</span>" : "") + "</div>" : "") +
      (p.price ? '<div class="buy-row"><div><b>' + esc(p.title) + '</b><div class="meta">' + fc(p.price) + '</div></div><span class="spacer"></span>' +
        '<button class="btn sm primary" data-action="orderNow" data-id="' + p.id + '">Commander</button></div>' : "") +
      '<div class="post-actions">' +
        '<button class="act ' + (liked ? "liked" : "") + '" data-action="like" data-id="' + p.id + '">' + ico("heart") + "<span>" + fmt(PM.likeCount(p)) + "</span></button>" +
        '<button class="act" data-action="comments" data-id="' + p.id + '">' + ico("comment") + "<span>" + p.comments + "</span></button>" +
        '<button class="act" data-action="share" data-id="' + p.id + '">' + ico("share") + "<span>" + (p.shares || 0) + "</span></button>" +
        '<button class="act ' + (saved ? "saved" : "") + '" data-action="save" data-id="' + p.id + '" style="margin-left:auto">' + ico("bookmark") + "</button>" +
      "</div></article>";
  }

  function screenHome() {
    var cats = [
      { cls: "marche", label: "Marché", icon: "store", route: "market" },
      { cls: "manger", label: "Manger", icon: "food", route: "food" },
      { cls: "moto", label: "Moto", icon: "moto", route: "moto" },
      { cls: "defis", label: "Défis", icon: "trophy", route: "defis" }
    ];
    return '<div class="home-head">' +
        '<button class="icon-btn" data-action="menu">' + ico("menu") + "</button>" +
        '<div class="logo-row"><span class="logo-dots"><i></i><i></i><i></i><i></i></span><b>ProMixte</b></div>' +
        '<button class="icon-btn" data-action="go" data-route="search">' + ico("search") + "</button>" +
        '<button class="icon-btn" data-action="go" data-route="notifications" style="position:relative">' + ico("bell") +
          (db.notifications.length ? '<span class="badge" style="position:absolute;top:-2px;right:-4px">' + db.notifications.length + "</span>" : "") + "</button>" +
        '<button class="icon-btn" data-action="go" data-route="messages" style="position:relative">' + ico("chat") +
          (PM.unreadTotal() ? '<span class="badge" style="position:absolute;top:-2px;right:-4px">' + PM.unreadTotal() + "</span>" : "") + "</button>" +
      "</div>" +
      '<div class="pad" style="padding-top:2px;padding-bottom:0">' +
        '<button class="searchbar" data-action="go" data-route="search">' + ico("search") + "<span>Amis, vidéos, produits, groupes</span></button>" +
      "</div>" +
      '<div class="cats">' + cats.map(function (c) {
        return '<button class="cat ' + c.cls + '" data-action="go" data-route="' + c.route + '"><span class="circle">' + ico(c.icon) + '</span><span class="lbl">' + L(c.label) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="stories">' +
        '<button class="story mine" data-action="publishType" data-id="story"><span class="avatar-wrap">' + avatar(db.me, 64) + '<span class="story-plus">' + ico("plus") + '</span></span><span class="small bold">Ma story</span></button>' +
        db.stories.map(storyCard).join("") +
      "</div>" +
      '<div class="feed">' + (db.posts.length ? db.posts.map(postCard).join("") :
        '<div class="empty"><b>' + L("Aucune publication pour l'instant") + "</b><p>" + L("Crée la première publication avec une photo ou une vidéo.") + '</p><button class="btn primary" data-action="publishType" data-id="text">' + L("Publier") + "</button></div>") + "</div>";
  }

  function reelCard(r) {
    var a = person(r.by);
    var liked = PM.isLiked(r.id), saved = PM.isSaved(r.id);
    return '<section class="reel">' +
      '<div class="reel-art">' + art(r.art, r.seed, 400, 720) + "</div>" +
      '<div class="reel-shade"></div>' +
      '<button class="mute-btn" data-action="mute">' + ico(ui.muted ? "mute" : "volume") + "</button>" +
      '<div class="reel-body">' +
        '<div class="handle">@' + esc(a.handle) + "</div>" +
        '<div class="cap">' + esc(r.caption) + "</div>" +
        '<div class="sound">' + ico("play") + " " + esc(r.sound) + "</div>" +
      "</div>" +
      '<div class="reel-rail">' +
        '<button data-action="personSheet" data-id="' + a.id + '"><span class="avatar-wrap">' + avatar(a, 38) + '<i class="dot"></i></span></button>' +
        '<button class="' + (liked ? "liked" : "") + '" data-action="like" data-id="' + r.id + '">' + ico("heart") + "<span>" + fmt(PM.likeCount(r)) + "</span></button>" +
        '<button data-action="comments" data-id="' + r.id + '">' + ico("comment") + "<span>" + r.comments + "</span></button>" +
        '<button class="' + (saved ? "saved" : "") + '" data-action="save" data-id="' + r.id + '">' + ico("bookmark") + "</button>" +
        '<button data-action="share" data-id="' + r.id + '">' + ico("share") + "<span>" + L("Partager") + "</span></button>" +
      "</div></section>";
  }

  function screenReels() {
    var tabs = [["foryou", "Pour toi"], ["following", "Abonnements"], ["liked", "Aimées"], ["saved", "Enregistrées"]];
    var list = db.reels.filter(function (r) {
      if (ui.reelTab === "following") return PM.isFollowing(r.by);
      if (ui.reelTab === "liked") return PM.isLiked(r.id);
      if (ui.reelTab === "saved") return PM.isSaved(r.id);
      return true;
    });
    return '<div class="reels-wrap">' +
      '<div class="reel-tabs">' + tabs.map(function (t) {
        return '<button class="reel-tab ' + (ui.reelTab === t[0] ? "active" : "") + '" data-action="reelTab" data-id="' + t[0] + '">' + L(t[1]) + "</button>";
      }).join("") + "</div>" +
      (list.length
        ? '<div class="reels-scroll">' + list.map(reelCard).join("") + "</div>"
        : '<div class="empty" style="background:#111a35"><b style="color:#fff">' + L("Aucune vidéo ici") + '</b><p style="color:#aab3cc">' + L("Like ou enregistre une vidéo pour la retrouver.") + "</p></div>") +
      "</div>";
  }

  var PUB_TYPES = [
    { id: "story", label: "Story (24 h)", icon: "clock", cls: "t-green" },
    { id: "live", label: "Live", icon: "live", cls: "t-pink" },
    { id: "text", label: "Texte", icon: "text", cls: "t-navy" },
    { id: "product", label: "Produit", icon: "store", cls: "t-brown" },
    { id: "group", label: "Groupe", icon: "users", cls: "t-purple" },
    { id: "challenge", label: "Défi", icon: "trophy", cls: "t-blue" },
    { id: "dish", label: "Plat", icon: "food", cls: "t-red" }
  ];

  function screenPublish() {
    return pageHead("Publier", "Choisis un format, tout se publie vraiment.", false) +
      '<div class="pub-grid">' + PUB_TYPES.map(function (t) {
        return '<button class="pub-tile ' + t.cls + (t.id === "dish" ? " wide" : "") + '" data-action="publishType" data-id="' + t.id + '">' +
          ico(t.icon) + "<span>" + L(t.label) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="note">' + L("Ce que tu publies apparaît immédiatement dans le fil, le marché ou les défis — et reste enregistré sur ce téléphone.") + "</div>";
  }

  function screenCalls() {
    var modes = [["audio", "Audio", "phone"], ["video", "Vidéo", "video"], ["group", "Groupe", "users"]];
    var recents = db.calls.slice().reverse();
    function callRow(c) {
      var p = person(c.by);
      var kind = c.mode === "video" ? L("vidéo") : L("audio");
      var label = c.dir === "missed" ? L("Appel manqué") + ", " + kind + ", " + c.t
        : c.dir === "in" ? L("Reçu") + ", " + kind + ", " + c.t
          : L("Émis") + ", " + kind + ", " + c.t;
      return '<div class="call-item">' + avatar(p, 48) +
        '<div class="who"><b class="' + (c.dir === "missed" ? "missed" : "") + '">' + esc(p.name) + "</b><span>" + label + "</span></div>" +
        '<button class="mini-call" data-action="startCall" data-id="' + p.id + '" data-mode="' + c.mode + '">' + ico(c.mode === "video" ? "video" : "phone") + "</button></div>";
    }
    return pageHead("Appels", null, false) +
      '<div class="seg">' + modes.map(function (m) {
        return '<button class="chip ' + m[0] + ' ' + (ui.callMode === m[0] ? "active" : "") + '" data-action="callMode" data-id="' + m[0] + '">' + ico(m[2]) + L(m[1]) + "</button>";
      }).join("") + "</div>" +
      '<div class="section-title">' + L("Appels récents") + "</div>" +
      (recents.length ? recents.map(callRow).join("") : '<div class="note">' + L("Aucun appel pour le moment.") + "</div>") +
      '<div class="section-title">' + L("Mes amis") + "</div>" +
      (db.people.length ? db.people.map(function (p) {
        return '<div class="call-friend"><span class="avatar-wrap">' + avatar(p, 48) + (p.online ? '<i class="dot"></i>' : "") + "</span>" +
          '<div class="who"><b>' + esc(p.name) + '</b><span class="' + (p.online ? "on" : "") + '">' + (p.online ? L("En ligne") : L("Hors ligne")) + " · " + esc(p.commune) + "</span></div>" +
          '<button class="mini-call" data-action="startCall" data-id="' + p.id + '" data-mode="audio">' + ico("phone") + "</button>" +
          '<button class="mini-call" data-action="startCall" data-id="' + p.id + '" data-mode="video">' + ico("video") + "</button></div>";
      }).join("") : '<div class="note">' + L("Aucun contact pour le moment.") + "</div>");
  }

  function screenProfile() {
    var me = db.me;
    var tabs = [["videos", "Mes vidéos"], ["photos", "Photos"], ["story", "Story"]];
    var tab = ui.profileTab || "videos";
    var totalViews = db.videos.reduce(function (s, v) { return s + v.views; }, 0);
    var grid = "";
    if (tab === "videos") {
      grid = '<div class="grid3">' + db.videos.map(function (v) {
        return '<button class="cell" data-action="openVideo" data-id="' + v.id + '">' + art(v.art, v.seed, 300, 430) +
          '<span class="views">' + ico("play") + fmt(v.views) + "</span></button>";
      }).join("") + "</div>";
    } else if (tab === "photos") {
      grid = '<div class="grid3">' + db.photos.map(function (p) {
        return '<button class="cell" data-action="openPhoto" data-id="' + p.id + '">' + art(p.art, p.seed, 300, 430) + "</button>";
      }).join("") + "</div>";
    } else {
      grid = '<div style="padding:12px 16px">' + db.stories.map(function (s) {
        return '<button class="story" style="width:100%;height:170px;margin-bottom:8px" data-action="story" data-id="' + s.id + '">' + art(s.art, s.seed, 300, 430) +
          '<span class="shade"></span><span class="name">' + esc(s.caption) + "</span></button>";
      }).join("") + "</div>";
    }
    return '<div class="cover-strip">' + art("city", 1, 800, 220) + "</div>" +
      '<div class="profile-top">' +
        '<div class="profile-ava"><span class="avatar-wrap">' + avatar(me, 104) + "</span></div>" +
        '<div class="handle">@' + esc(me.handle) + " " + ico("chevR") + "</div>" +
        '<div class="bio">' + esc(me.bio) + "</div>" +
        '<div class="pstats">' +
          "<div><b>" + (db.posts.filter(function (p) { return p.by === "me" || p.by === db.me.id; }).length + db.videos.length) + "</b><span>" + L("Publications") + "</span></div>" +
          "<div><b>" + fmt(me.followers) + "</b><span>" + L("Followers") + "</span></div>" +
          "<div><b>" + db.follows.length + "</b><span>" + L("Suivi") + "</span></div>" +
          "<div><b>" + fmt(me.likes) + "</b><span>" + L("J'aime") + "</span></div>" +
        "</div>" +
        '<div class="pro-btns"><button class="btn ghost" data-action="editProfile">' + ico("text") + " " + L("Modifier") + "</button>" +
          '<button class="btn primary" data-action="go" data-route="dashboard">' + ico("chart") + " " + L("Tableau de bord") + "</button></div>" +
        (db.profile.pro
          ? '<div class="pro-box"><span class="circle">' + ico("badge") + "</span><div><b>" + esc(db.profile.pageName || me.name) + " · " + L("Compte pro") + "</b><span>" + L("Page vérifiée") + " · " + fmt(totalViews) + " vues</span></div></div>"
          : '<button class="pro-box" style="width:100%;text-align:left" data-action="go" data-route="pro"><span class="circle">' + ico("badge") + "</span><div><b>" + L("Passer en compte professionnel") + "</b><span>" + L("Statistiques, pubs et bouton Contacter") + "</span></div></button>") +
        '<div class="info-row">' + ico("trophy") + "<span>" + L("Naissance") + '</span><span class="v">' + esc(me.birth) + "</span></div>" +
        '<div class="info-row">' + ico("phone") + "<span>" + L("Téléphone") + '</span><span class="v">' + esc(me.phone) + "</span></div>" +
        '<div class="info-row">' + ico("pin") + "<span>" + L("Ville") + '</span><span class="v">' + esc(me.city) + "</span></div>" +
        '<div class="info-row" data-action="go" data-route="wallet" style="cursor:pointer">' + ico("wallet") + "<span>" + L("Portefeuille") + '</span><span class="v">' + fc(me.wallet || 0) + " " + ico("chevR") + "</span></div>" +
      "</div>" +
      '<div class="ptabs">' + tabs.map(function (t) {
        return '<button class="' + (tab === t[0] ? "active" : "") + '" data-action="profileTab" data-id="' + t[0] + '">' + L(t[1]) + "</button>";
      }).join("") + "</div>" + grid;
  }

  function barsHtml(values) {
    var max = Math.max.apply(null, values) || 1;
    return '<div class="bars">' + values.map(function (v, i) {
      return '<div class="bar' + (i === values.length - 1 ? " today" : "") + '" style="height:' + Math.max(4, Math.round(v / max * 100)) + '%"></div>';
    }).join("") + "</div>" +
      '<div class="bars-x"><span>' + L("Il y a 14 jours") + "</span><span>" + L("Aujourd'hui") + "</span></div>";
  }

  function activityRow(icon, label, count, route) {
    return '<button class="rowlink" data-action="go" data-route="' + route + '">' +
      '<span class="icon-btn solid">' + ico(icon) + "</span>" +
      '<span class="lbl">' + L(label) + '</span><span class="count">' + count + " " + L("au total") + "</span>" + ico("chevR") + "</button>";
  }

  function screenDashboard() {
    var views = db.stats.views14;
    var totalVideos = db.videos.reduce(function (s, v) { return s + v.views; }, 0);
    var interactions = db.me.likes;
    return pageHead("Tableau de bord", "@" + db.me.handle) +
      '<div class="kpis"><div class="kpi"><b>' + fmt(totalVideos) + "</b><span>" + L("Vidéos") + "</span></div>" +
        '<div class="kpi"><b>' + fmt(412 + db.follows.length) + "</b><span>" + L("Profil") + "</span></div>" +
        '<div class="kpi"><b>189</b><span>' + L("Story") + "</span></div></div>" +
      '<div class="section-title" style="margin-top:6px">' + L("Vues") + "</div>" + barsHtml(views) +
      '<div class="section-title">' + L("Interactions") + "</div>" +
      '<div class="kpis"><div class="kpi"><b>' + fmt(interactions) + "</b><span>" + L("J'aime") + "</span></div>" +
        '<div class="kpi"><b>' + fmt(214 + db.orders.length) + "</b><span>" + L("Commentaires") + "</span></div>" +
        '<div class="kpi"><b>57</b><span>' + L("Partages") + "</span></div></div>" +
      '<div class="section-title">' + L("Mes activités") + "</div>" +
      '<div class="act-list">' +
        activityRow("bag", "Commandes", db.orders.length, "orders") +
        activityRow("tag", "Ventes", PM.salesTotal() > 0 ? 1 : 0, "orders") +
        activityRow("megaphone", "Publicités", db.campaigns.length, "ads") +
        activityRow("trophy", "Défis", db.joined.length, "defis") +
        activityRow("live", "Lives", 0, "live") +
      "</div>";
  }

  function screenPatron() {
    var launch = ui.patronSeg === "launch";
    var s = db.stats;
    var rev = s.revenue;
    var ads = rev.ads + db.campaigns.reduce(function (a, c) { return a + c.budget; }, 0);
    var meals = rev.meals + db.orders.filter(function (o) { return o.kind === "dish"; }).reduce(function (a, o) { return a + Math.round(o.amount * 0.1); }, 0);
    var rides = rev.rides + db.orders.filter(function (o) { return o.kind === "ride"; }).reduce(function (a, o) { return a + Math.round(o.amount * 0.1); }, 0);
    var total = ads + meals + rides;
    var traffic = launch ? [4, 6, 5, 8, 12, 16, 22, 30, 42, 55, 70, 62, 78, 96] : s.traffic14;
    var visits = launch ? s.launchVisits : (s.today || 0);
    var signups = launch ? s.launchSignups : s.signups;