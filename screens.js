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
    if (m.type === "video") return '<video src="' + esc(PM.mediaSrc(m.url)) + '" controls playsinline preload="metadata"' + mStyle(m) + "></video>";
    return '<img src="' + esc(PM.mediaSrc(m.url)) + '" alt="" loading="lazy"' + mStyle(m) + ">";
  }

  function storyCard(s) {
    var a = person(s.by);
    return '<button class="story" data-action="story" data-id="' + s.id + '">' +
      (s.media ? (s.media.type === "video" ? '<video class="story-img" src="' + esc(PM.mediaSrc(s.media.url)) + '" muted autoplay playsinline></video>' : '<img class="story-img" src="' + esc(PM.mediaSrc(s.media.url)) + '" alt=""' + mStyle(s.media) + ">") : art(s.art, s.seed, 300, 460)) +
      '<span class="shade"></span><span class="name">' + esc(a.name.split(" ")[0]) + "</span></button>";
  }

  function postCard(p) {
    var a = person(p.by);
    var liked = PM.isLiked(p.id), saved = PM.isSaved(p.id);
    var tag = p.kind === "reel" ? "Vidéo" : p.kind === "dish" ? "Repas" : p.kind === "product" ? "Boutique" : p.kind === "ride" ? "Course" : "";
    return '<article class="post">' +
      '<div class="post-head">' +
        '<span class="avatar-wrap">' + avatar(a, 44) + (a.online ? '<i class="dot"></i>' : "") + "</span>" +
        '<div class="who"><b>' + esc(a.name) + "</b><span>" + esc(p.when || a.commune || "") + (p.place ? ' · 📍 ' + esc(p.place) : "") + "</span></div>" +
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
          ((db.notifUnread || 0) ? '<span class="badge" style="position:absolute;top:-2px;right:-4px">' + db.notifUnread + "</span>" : "") + "</button>" +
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
    var online = launch ? s.launchOnline : s.online;
    var today = launch ? s.launchToday : s.today;
    var week = launch ? s.launchWeek : s.week;
    var tab = ui.patronTab;
    var tabs = [["overview", "Vue d'ensemble"], ["people", "Personnes"], ["content", "Contenus"]];
    var body = "";

    if (tab === "people") {
      var maxC = Math.max.apply(null, db.communes.map(function (c) { return c.n; })) || 1;
      body = '<div class="section-title">' + L("Inscrits par commune") + "</div>" +
        '<div class="split-list">' + db.communes.map(function (c) {
          return '<div class="split-line"><span style="width:96px">' + esc(c.name) + '</span><span class="track"><i class="fill" style="width:' + Math.round(c.n / maxC * 100) + '%"></i></span><span class="val">' + fmt(c.n) + "</span></div>";
        }).join("") + "</div>" +
        '<div class="section-title">' + L("Personnes") + "</div>" +
        '<div class="people-grid"><div><b>' + fmt(signups) + "</b><span>" + L("Inscrits") + "</span></div>" +
          "<div><b>" + fmt(online) + "</b><span>" + L("En ligne") + "</span></div>" +
          "<div><b>" + fmt(today) + "</b><span>" + L("Aujourd'hui") + "</span></div>" +
          "<div><b>" + fmt(week) + "</b><span>" + L("Cette semaine") + "</span></div>" +
          "<div><b>" + fmt(s.men) + "</b><span>" + L("Hommes") + "</span></div>" +
          "<div><b>" + fmt(s.women) + "</b><span>" + L("Femmes") + "</span></div></div>" +
        '<div class="section-title">' + L("Ventes") + "</div>" +
        '<div class="people-grid"><div><b>' + fmt(s.ads) + "</b><span>" + L("Pubs payées") + "</span></div>" +
          "<div><b>" + fmt(s.meals) + "</b><span>" + L("Repas") + "</span></div>" +
          "<div><b>" + fmt(s.rides) + "</b><span>" + L("Courses") + "</span></div>" +
          "<div><b>" + fmt(s.marketSales) + "</b><span>" + L("Ventes Marché") + "</span></div></div>";
    } else if (tab === "content") {
      body = '<div class="section-title">' + L("Contenus") + "</div>" +
        db.videos.map(function (v) {
          return '<div class="rowlink"><span class="art-fill" style="width:44px;height:44px;border-radius:10px;overflow:hidden;display:block;flex:0 0 44px">' + art(v.art, v.seed, 100, 100) + "</span>" +
            '<span class="lbl">' + esc(v.title) + '<br><span class="tiny muted">' + fmt(v.views) + " vues · " + fmt(Math.round(v.views / 12)) + " j'aime</span></span>" + ico("chevR") + "</div>";
        }).join("") +
        '<div class="note">' + L("Ces chiffres sont des exemples de démonstration : ils ne proviennent pas d'audiences réelles.") + "</div>";
    } else {
      body = '<div class="section-title">' + L("Trafic des 14 derniers jours") + "</div>" +
        '<div class="note">' + fmt(visits) + " " + L("visites aujourd'hui") + "</div>" + barsHtml(traffic) +
        '<div class="section-title">' + L("Où vont les gens") + "</div>" +
        '<div class="split-list">' +
          '<div class="split-line"><span style="width:96px">' + L("Vidéos") + '</span><span class="track"><i class="fill" style="width:38%"></i></span><span class="val">38 %</span></div>' +
          '<div class="split-line"><span style="width:96px">' + L("Accueil") + '</span><span class="track"><i class="fill" style="width:24%"></i></span><span class="val">24 %</span></div>' +
          '<div class="split-line"><span style="width:96px">' + L("Messages") + '</span><span class="track"><i class="fill" style="width:16%"></i></span><span class="val">16 %</span></div>' +
          '<div class="split-line"><span style="width:96px">' + L("Marché") + '</span><span class="track"><i class="fill" style="width:9%"></i></span><span class="val">9 %</span></div>' +
          '<div class="split-line"><span style="width:96px">' + L("Manger") + '</span><span class="track"><i class="fill" style="width:7%"></i></span><span class="val">7 %</span></div>' +
          '<div class="split-line"><span style="width:96px">' + L("Moto et taxi") + '</span><span class="track"><i class="fill" style="width:6%"></i></span><span class="val">6 %</span></div>' +
        "</div>" +
        '<div class="section-title">' + L("Personnes") + "</div>" +
        '<div class="people-grid"><div><b>' + fmt(signups) + "</b><span>" + L("Inscrits") + "</span></div>" +
          "<div><b>" + fmt(online) + "</b><span>" + L("En ligne") + "</span></div>" +
          "<div><b>" + fmt(today) + "</b><span>" + L("Aujourd'hui") + "</span></div>" +
          "<div><b>" + fmt(week) + "</b><span>" + L("Cette semaine") + "</span></div></div>" +
        '<div class="section-title">' + L("Ventes") + "</div>" +
        '<div class="people-grid"><div><b>' + fmt(s.ads) + "</b><span>" + L("Pubs payées") + "</span></div>" +
          "<div><b>" + fmt(s.meals) + "</b><span>" + L("Repas") + "</span></div>" +
          "<div><b>" + fmt(s.rides) + "</b><span>" + L("Courses") + "</span></div>" +
          "<div><b>" + fmt(s.marketSales) + "</b><span>" + L("Ventes Marché") + "</span></div></div>";
    }

    return pageHead("Espace patron") +
      '<div class="seg">' + tabs.map(function (t) {
        return '<button class="chip ' + (tab === t[0] ? "active" : "") + '" data-action="patronTab" data-id="' + t[0] + '">' + L(t[1]) + "</button>";
      }).join("") + '<button class="icon-btn" data-action="desktopMode" style="margin-left:auto">' + ico("desktop") + "</button></div>" +
      '<div class="seg"><button class="chip ' + (!launch ? "active" : "") + '" data-action="patronSeg" data-id="m3">' + L("Exemple après 3 mois") + "</button>" +
        '<button class="chip ' + (launch ? "active" : "") + '" data-action="patronSeg" data-id="launch">' + L("Jour du lancement") + "</button></div>" +
      '<div class="note">' + L("Données calculées à partir de l'activité réelle de l'application.") + "</div>" +
      '<div class="revenue"><div class="label">' + L("Argent du patron") + '</div><div class="total">' + fc(total) + "</div>" +
        '<div class="split"><div><b>' + fc(ads) + "</b><span>" + L("Publicités") + "</span></div>" +
          "<div><b>" + fc(meals) + "</b><span>" + L("Repas (10 %)") + "</span></div>" +
          "<div><b>" + fc(rides) + "</b><span>" + L("Moto et taxi (10 %)") + "</span></div></div></div>" + body;
  }

  /* ---------------- commandes ---------------- */
  function usdText(fcAmount) {
    var card = PM.payments && PM.payments.card;
    if (!card || !card.rate) return "";
    return "≈ $" + (fcAmount / card.rate).toFixed(2);
  }

  function orderRow(o) {
    return '<div class="order-item"><span class="thumb">' + art(o.art || "food", o.seed || 1, 100, 100) + "</span>" +
      '<div class="body"><b>' + esc(o.title) + "</b><span>" + esc(o.detail) + "</span>" +
      '<span class="status ' + (o.status === "Livré" ? "done" : o.status === "En route" ? "sent" : "") + '">' + esc(o.status) + "</span>" +
      (o.payment ? (o.payment.status === "paid" ? '<span class="status">' + L("Payé") + "</span>" : '<span class="status sent">' + L("À payer") + "</span>") : "") +
      "</div>" +
      '<div class="amount">' + fc(o.amount) + (usdText(o.amount) ? '<div class="tiny muted">' + usdText(o.amount) + "</div>" : "") +
      '<div class="tiny muted">' + esc(o.t) + "</div>" +
      (o.payment && o.payment.status !== "paid" ? '<button class="btn sm primary" style="margin-top:6px" data-action="payMenu" data-id="' + o.id + '">' + L("Payer") + "</button>" : "") +
      "</div></div>";
  }

  function screenOrders() {
    var tab = ui.ordersTab;
    var mine = db.orders.slice().reverse();
    var sales = Array.isArray(db.sales) ? db.sales : mine.filter(function (o) { return o.seller === "me" || o.seller === db.me.name; });
    var list = tab === "sales" ? sales : mine;
    return pageHead("Commandes et ventes") +
      '<div class="seg"><button class="chip ' + (tab === "orders" ? "active" : "") + '" data-action="ordersTab" data-id="orders">' + L("Mes commandes") + "</button>" +
        '<button class="chip ' + (tab === "sales" ? "active" : "") + '" data-action="ordersTab" data-id="sales">' + L("Mes ventes") + "</button></div>" +
      '<div class="totals"><div><b>' + mine.length + "</b><span>" + L("Commandes") + "</span></div>" +
        "<div><b>" + sales.length + "</b><span>" + L("Ventes") + "</span></div>" +
        "<div><b>" + fc(PM.salesTotal()) + "</b><span>" + L("Gagné") + "</span></div></div>" +
      (list.length
        ? list.map(orderRow).join("")
        : '<div class="empty"><b>' + (tab === "sales" ? L("Aucune vente pour le moment") : "0 " + L("commande")) + "</b>" +
          "<p>" + (tab === "sales" ? L("Tes ventes apparaîtront ici dès qu'un client commande.") : L("Tes achats et tes repas s'affichent ici.")) + "</p>" +
          '<button class="btn primary" data-action="go" data-route="market">' + L("Voir le Marché") + "</button></div>") +
      '<div class="note" style="margin-top:14px">' + L("Paiement à la livraison. Les commandes sont enregistrées sur ce téléphone.") + "</div>";
  }

  /* ---------------- marché ---------------- */
  function productCard(p) {
    return '<div class="product"><button class="ph" data-action="productSheet" data-id="' + p.id + '" style="border:0;padding:0">' +
      (p.media ? '<img src="' + esc(PM.mediaSrc(p.media.url)) + '" alt="" loading="lazy"' + mStyle(p.media) + ">" : art(p.art, p.seed, 300, 300)) + "</button>" +
      '<div class="info"><b>' + esc(p.name) + "</b><span class=\"price\">" + fc(p.price) + "</span>" +
      '<span class="seller">' + esc(p.seller) + " · " + esc(p.commune) + "</span>" +
      '<button class="btn sm primary add" data-action="addToCart" data-id="' + p.id + '">' + L("Ajouter au panier") + "</button></div></div>";
  }

  function screenMarket() {
    var cats = ["Tout"].concat(db.products.map(function (p) { return p.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    var cat = ui.marketCat || "Tout";
    var list = db.products.filter(function (p) { return cat === "Tout" || p.cat === cat; });
    var count = db.cart.reduce(function (s, l) { return s + l.qty; }, 0);
    return '<div class="page-head"><button class="icon-btn" data-action="back">' + ico("chevL") + "</button>" +
      '<div><h1>' + L("Marché") + '</h1><div class="sub">' + list.length + " " + L("articles") + "</div></div>" +
      '<button class="icon-btn solid" data-action="openCart" style="margin-left:auto;position:relative">' + ico("cart") +
      (count ? '<span class="badge" style="position:absolute;top:-2px;right:-2px">' + count + "</span>" : "") + "</button></div>" +
      '<div class="chips">' + cats.map(function (c) {
        return '<button class="chip ' + (cat === c ? "active" : "") + '" data-action="marketCat" data-id="' + esc(c) + '">' + (c === "Tout" ? L("Tout") : esc(c)) + "</button>";
      }).join("") + "</div>" +
      '<div class="pad" style="padding-top:0"><button class="btn primary block" data-action="go" data-route="shop">' + ico("plus") + " " + L("Vendre un article") + "</button></div>" +
      (list.length ? '<div class="products">' + list.map(productCard).join("") + "</div>" : '<div class="empty">' + L("Aucun article en vente pour l'instant.") + "</div>") +
      (count ? '<div style="height:64px"></div><button class="cart-bar" data-action="openCart"><span>' + ico("cart") + " " + count + " " + L("article(s)") + '</span><b>' + fc(PM.cartTotal()) + "</b></button>" : "");
  }

  /* ---------------- manger ---------------- */
  function screenFood() {
    var restos = (db.shops || []).filter(function (x) { return x.type === "restaurant"; });
    var mine = db.myShop && db.myShop.type === "restaurant";
    var myDishes = (db.dishes || []).filter(function (d) { return d.ownerId === (db.me && db.me.id); });
    var head = pageHead("Manger") +
      '<div class="note">' + L("Les plats publiés par les restaurants de ta ville. Appelle le restaurant pour commander.") + "</div>";

    if (restos.length) {
      head += '<div class="section-title">' + L("Restaurants") + "</div>" +
        restos.map(function (r) {
          return '<div class="order-item"><span class="thumb">' + (r.photo ? '<img src="' + esc(PM.mediaSrc(r.photo)) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : art("food", 2, 100, 100)) + "</span>" +
            '<div class="body"><b>' + esc(r.name) + "</b><span>" + esc(r.about || "") + "</span>" +
            '<span class="small muted">' + esc(r.phone || "") + "</span></div>" +
            '<div style="display:flex;flex-direction:column;gap:6px">' +
            (r.phone ? '<a class="btn sm primary" href="tel:' + esc(r.phone) + '">' + L("Appeler") + "</a>" : "") +
          (r.lat ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + r.lat + "," + r.lng + '">' + L("Carte") + "</a>" : "") +
            '<button class="btn sm ghost" data-action="go" data-route="chat" data-id="' + r.ownerId + '">' + L("Message") + "</button>" +
            (r.lat ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + r.lat + "," + r.lng + '">' + L("Carte") + "</a>" : "") +
            "</div></div>";
        }).join("");
    }

    head += '<div class="section-title">' + (mine ? L("Mon restaurant") : L("Vendre mes plats")) + "</div>";
    head += mine
      ? '<div class="pad" style="padding-top:0"><div class="note">' + esc(db.myShop.name) + " · " + esc(db.myShop.phone || "") + "</div>" +
        '<div class="field"><label>' + L("Nom du plat") + '</label><input id="dishName" maxlength="80" placeholder="Ex. Poulet mayo"></div>' +
        '<div class="field"><label>' + L("Prix (FC)") + '</label><input id="dishPrice" inputmode="numeric" placeholder="8000"></div>' +
        '<div class="field"><label>' + L("Prêt en") + '</label><input id="dishPrep" placeholder="25 min"></div>' +
        '<div class="field"><label>' + L("Photo du plat") + '</label><button class="btn ghost block" data-action="dishPhoto">' + ico("camera") + " Choisir une photo</button>" +
        '<input id="dishPhoto" type="file" accept="image/*" hidden><div id="dishPhotoPrev" class="media-pick" style="margin-top:10px;min-height:0;border:0"></div></div>' +
        '<button class="btn primary block" data-action="addDish">' + L("Publier le plat") + "</button>" +
        (myDishes.length ? myDishes.map(function (d) {
          return '<div class="order-item"><span class="thumb">' + (d.media ? '<img src="' + esc(PM.mediaSrc(d.media.url)) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : art("food", 1, 100, 100)) + "</span>" +
            '<div class="body"><b>' + esc(d.name) + "</b><span>" + fc(d.price) + "</span></div></div>";
        }).join("") : "") + "</div>"
      : '<div class="pad" style="padding-top:0"><div class="field"><label>' + L("Nom du restaurant") + '</label><input id="restoName" maxlength="60" placeholder="Ex. Chez Mama Nicole"></div>' +
        '<div class="field"><label>' + L("Téléphone pour les commandes") + '</label><input id="restoPhone" inputmode="tel" placeholder="08…" value="' + esc((db.me && db.me.phone) || "") + '"></div>' +
        '<div class="field"><label>' + L("Quartier / présentation") + '</label><input id="restoAbout" maxlength="200" placeholder="Ex. Matonge, plats à emporter"></div>' +
        '<button class="btn primary block" data-action="createResto">' + L("Créer mon compte restaurant") + "</button></div>";

    head += '<div class="section-title">' + L("Plats disponibles") + "</div>" +
      (db.dishes.length ? db.dishes.map(function (d) {
        return '<div class="order-item" style="align-items:flex-start"><span class="thumb" style="width:76px;height:76px;flex:0 0 76px">' +
          (d.media ? '<img src="' + esc(PM.mediaSrc(d.media.url)) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : art("food", 2, 100, 100)) + "</span>" +
          '<div class="body"><b>' + esc(d.name) + "</b><span>" + esc(d.seller) + " · " + esc(d.commune) + "</span>" +
          '<span class="tiny muted">' + L("Prêt en") + " " + esc(d.prep) + "</span><br>" +
          '<button class="btn sm primary" style="margin-top:8px" data-action="orderDish" data-id="' + d.id + '">' + L("Commander") + " · " + fc(d.price) + "</button></div></div>";
      }).join("") : '<div class="empty">' + L("Aucun plat publié pour l'instant.") + "</div>");
    return head;
  }

  /* ---------------- moto ---------------- */
  function screenMoto() {
    var rides = db.rideRequests || [];
    return pageHead("Moto et taxi") +
      '<div class="note">' + L("Dis où tu es et où tu vas : les chauffeurs de Kin voient ta demande, t’appellent ou t’écrivent.") + "</div>" +
      '<div class="ride-form">' +
        '<div class="field"><label>' + L("Départ") + '</label><input id="rideFrom" placeholder="Ex. Bandalungwa" autocomplete="off"></div>' +
        '<div class="field"><label>' + L("Arrivée") + '</label><input id="rideTo" placeholder="Ex. Gombe" autocomplete="off"></div>' +
        '<div class="field"><label>' + L("Repère / localisation") + '</label><input id="rideNote" placeholder="Ex. devant la pharmacie, avenue Kasa-Vubu" autocomplete="off"></div>' +
        '<div class="field"><label>' + L("Téléphone à appeler") + '</label><input id="ridePhone" inputmode="tel" placeholder="08…" value="' + esc((db.me && db.me.phone) || "") + '"></div>' +
        '<div class="field"><label>' + L("Prix proposé (FC, facultatif)") + '</label><input id="ridePrice" inputmode="numeric" placeholder="5000"></div>' +
        '<button class="btn ghost block" data-action="myLocation" style="margin-bottom:10px">' + L("Utiliser ma position GPS") + "</button>" +
        '<button class="btn primary block" data-action="requestRide">' + L("Demander une course") + "</button>" +
      "</div>" +
      '<div class="section-title">' + L("Chauffeurs disponibles") + "</div>" +
      (function () {
        var drivers = (db.shops || []).filter(function (x) { return x.type === "chauffeur"; });
        if (!drivers.length || (db.ui && db.ui.driverForm)) {
          return '<div class="pad" style="padding-top:0"><div class="field"><label>' + L("Nom (chauffeur)") + '</label><input id="drvName" maxlength="60" placeholder="Ex. Papa Moto"></div>' +
            '<div class="field"><label>' + L("Téléphone") + '</label><input id="drvPhone" inputmode="tel" placeholder="08…" value="' + esc((db.me && db.me.phone) || "") + '"></div>' +
            '<div class="field"><label>' + L("Zone de travail") + '</label><input id="drvZone" maxlength="120" placeholder="Ex. Limete, Matete"></div>' +
            '<button class="btn primary block" data-action="createDriver">' + L("Créer mon compte chauffeur") + "</button></div>";
        }
        return drivers.map(function (d) {
          return '<div class="order-item"><span class="thumb">' + art("moto", 1, 100, 100) + "</span>" +
            '<div class="body"><b>' + esc(d.name) + "</b><span>" + esc(d.about || "") + "</span>" +
            '<span class="small muted">' + esc(d.phone || "") + "</span></div>" +
            '<div style="display:flex;flex-direction:column;gap:6px">' +
            (d.phone ? '<a class="btn sm primary" href="tel:' + esc(d.phone) + '">' + L("Appeler") + "</a>" : "") +
            '<button class="btn sm ghost" data-action="go" data-route="chat" data-id="' + d.ownerId + '">' + L("Message") + "</button>" +
            (d.lat ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=' + d.lat + "," + d.lng + '">' + L("Carte") + "</a>" : "") + "</div></div>";
        }).join("") + '<div class="pad" style="padding-top:0"><button class="btn ghost block" data-action="becomeDriver">' + L("Devenir chauffeur moi aussi") + "</button></div>";
      })() +
      '<div class="section-title">' + L("Demandes en cours") + "</div>" +
      (rides.length ? rides.map(function (r) {
        return '<div class="order-item"><span class="thumb">' + art("ride", 2, 100, 100) + "</span>" +
          '<div class="body"><b>' + esc(r.from) + " → " + esc(r.to) + "</b>" +
          '<span>' + esc(r.byName) + (r.price ? " · " + fc(r.price) : "") + (r.note ? " · " + esc(r.note) : "") + "</span>" +
          '<span class="small muted">' + esc(r.phone || "") + " · " + (r.status === "accepted" ? L("Chauffeur trouvé") : L("En attente")) + "</span></div>" +
          '<div style="display:flex;flex-direction:column;gap:6px">' +
          (r.phone ? '<a class="btn sm primary" href="tel:' + esc(r.phone) + '">' + L("Appeler") + "</a>" : "") +
          (r.mine ? "" : '<button class="btn sm ghost" data-action="go" data-route="chat" data-id="' + r.by + '">' + L("Message") + "</button>") +
          (r.mine || r.accepted ? "" : '<button class="btn sm ghost" data-action="acceptRide" data-id="' + r.id + '">' + L("J’accepte") + "</button>") +
          "</div></div>";
      }).join("") : '<div class="empty"><b>' + L("Aucune demande") + "</b><p>" + L("Sois le premier à demander une course.") + "</p></div>") +
      '<div class="section-title">' + L("Trajets fréquents") + "</div>" +
      db.rides.map(function (r) {
        return '<div class="order-item"><span class="thumb">' + art("ride", r.seed || 2, 100, 100) + "</span>" +
          '<div class="body"><b>' + esc(r.from) + " → " + esc(r.to) + "</b><span>" + r.min + " min · " + L("Prix estimé") + " " + fc(r.price) + "</span></div>" +
          '<button class="btn sm primary" data-action="chooseRide" data-id="' + r.id + '">' + L("Choisir") + "</button></div>";
      }).join("");
  }

  /* ---------------- défis ---------------- */
  function screenDefis() {
    var list = db.challenges || [];
    var head = pageHead("Défis") +
      '<div class="note">' + L("Musiciens, humoristes, danseurs : lance un défi, les gens postulent, le public vote. Le gagnant reçoit le lot moins 15 % de commission.") + "</div>" +
      '<div class="pad" style="padding-top:0"><div class="field"><label>' + L("Lancer un défi") + '</label><input id="chName" maxlength="80" placeholder="Ex. Meilleur humoriste de Kin"></div>' +
      '<div class="field"><label>' + L("Catégorie") + '</label><input id="chKind" maxlength="20" placeholder="musique, humour, danse"></div>' +
      '<div class="field"><label>' + L("Lot (FC)") + '</label><input id="chPrize" inputmode="numeric" placeholder="100000"></div>' +
      '<div class="field"><label>' + L("Durée (jours)") + '</label><input id="chDays" inputmode="numeric" placeholder="7"></div>' +
      '<button class="btn primary block" data-action="createChallenge">' + L("Créer le défi") + "</button></div>";

    head += list.length ? list.map(function (c) {
      var gain = Math.round((c.prize || 0) * 0.85);
      var com = (c.prize || 0) - gain;
      return '<div class="card" style="margin:12px 16px;padding:14px">' +
        '<b style="font-size:1.02rem">' + esc(c.name) + "</b>" +
        '<div class="small muted">' + esc(c.kind) + " · " + L("fin") + " " + esc(c.ends) +
        (c.prize ? " · " + L("lot") + " " + fc(c.prize) : "") + "</div>" +
        (c.prize ? '<div class="tiny muted">' + L("Gagnant") + " " + fc(gain) + " · " + L("commission 15 %") + " " + fc(com) + "</div>" : "") +
        '<div class="small" style="margin:8px 0 4px">' + c.totalVotes + " " + L("vote(s)") + " · " + c.entries.length + " " + L("candidat(s)") + "</div>" +
        (c.entries.length ? c.entries.map(function (e) {
          var win = c.status === "closed" && c.winnerId === e.id;
          return '<div class="order-item" style="padding:8px 0"><span class="thumb" style="width:46px;height:46px;flex:0 0 46px">' + avatar({ name: e.byName }, 46) + "</span>" +
            '<div class="body"><b>' + esc(e.byName) + (win ? " 🏆" : "") + "</b><span>" + e.votes + " " + L("voix") + "</span></div>" +
            (c.status === "open" ? '<button class="btn sm ' + (c.myVote === e.id ? "ghost" : "primary") + '" data-action="voteChallenge" data-cid="' + c.id + '" data-id="' + e.id + '">' + (c.myVote === e.id ? L("Voté") : L("Voter")) + "</button>" : "") +
            "</div>";
        }).join("") : '<div class="tiny muted">' + L("Aucun candidat pour l’instant.") + "</div>") +
        '<div class="row" style="margin-top:10px">' +
        (c.status === "open" && !c.entries.some(function (e) { return e.mine; })
          ? '<button class="btn sm primary" data-action="joinChallenge" data-id="' + c.id + '">' + L("Participer") + "</button>"
          : "") +
        (c.status === "open" && (c.mine || (db.me && db.me.role === "admin"))
          ? '<button class="btn sm ghost" data-action="closeChallenge" data-id="' + c.id + '">' + L("Clôturer et désigner le gagnant") + "</button>"
          : "") +
        "</div></div>";
    }).join("") : '<div class="empty"><b>' + L("Aucun défi") + "</b><p>" + L("Lance le premier défi.") + "</p></div>";
    return head + '<div style="height:12px"></div>';
  }

  /* ---------------- messages ---------------- */
  function screenMessages() {
    var ids = Object.keys(db.threads);
    return '<div class="page-head"><button class="icon-btn" data-action="back">' + ico("chevL") + "</button>" +
      '<div><h1>' + L("Messages") + "</h1></div>" +
      '<button class="icon-btn" data-action="newMessage" style="margin-left:auto">' + ico("userplus") + "</button></div>" +
      '<div class="avatars-row">' + db.people.map(function (p) {
        return '<button class="item" data-action="openChat" data-id="' + p.id + '"><span class="avatar-wrap">' + avatar(p, 58) + (p.online ? '<i class="dot"></i>' : "") + "</span><span>" + esc(p.name.split(" ")[0]) + "</span></button>";
      }).join("") + "</div>" +
      (ids.length ? ids.map(function (id) {
        var p = person(id);
        var th = db.threads[id];
        var last = th.messages[th.messages.length - 1] || { text: "", t: "" };
        return '<button class="thread" data-action="openChat" data-id="' + id + '">' +
          '<span class="avatar-wrap">' + avatar(p, 50) + (p.online ? '<i class="dot"></i>' : "") + "</span>" +
          '<span class="body"><span class="top"><b>' + esc(p.name) + '</b><span class="time">' + esc(last.t) + "</span></span>" +
          "<p>" + (last.by === "me" ? "Toi : " : "") + esc(last.text) + "</p></span>" +
          (th.unread ? '<span class="badge">' + th.unread + "</span>" : "") + "</button>";
      }).join("") : '<div class="empty">' + L("Aucune conversation. Écris à un membre.") + "</div>");
  }

  function screenChat() {
    var id = ui.params.id || "grace";
    var p = person(id);
    var th = db.threads[id] || { messages: [] };
    return '<div class="chat-head"><button class="icon-btn" data-action="back">' + ico("chevL") + "</button>" +
      '<span class="avatar-wrap">' + avatar(p, 42) + (p.online ? '<i class="dot"></i>' : "") + "</span>" +
      '<div class="who"><b>' + esc(p.name) + "</b><span>" + (p.online ? L("En ligne") : L("Hors ligne")) + "</span></div>" +
      '<button class="icon-btn" data-action="startCall" data-id="' + id + '" data-mode="audio">' + ico("phone") + "</button>" +
      '<button class="icon-btn" data-action="startCall" data-id="' + id + '" data-mode="video">' + ico("video") + "</button></div>" +
      '<div class="chat-body" id="chatBody">' + th.messages.map(function (m) {
        var inner = m.audio
          ? '<audio controls preload="metadata" src="' + esc(m.audio) + '"></audio>' +
            (m.text ? '<div class="cap">' + esc(m.text) + "</div>" : "")
          : esc(m.text);
        return '<div class="bubble ' + (m.by === "me" ? "me" : "") + (m.audio ? " audio" : "") + '">' +
          inner + '<span class="t">' + esc(m.t) + "</span></div>";
      }).join("") + "</div>" +
      '<div class="typing" id="typingLine"></div>' +
      '<div class="chat-input">' +
      '<button class="mic" data-action="recordAudio" data-id="' + id + '" id="micBtn">' + ico("mic") + "</button>" +
      '<input id="chatText" placeholder="' + L("Écrire un message") + '" autocomplete="off">' +
      '<button data-action="sendMessage" data-id="' + id + '">' + ico("send") + "</button></div>";
  }


  /* ---------------- boutique ---------------- */
  function screenShop() {
    var shop = db.myShop;
    var mine = db.products.filter(function (p) { return p.ownerId === (db.me && db.me.id); });
    if (!shop) {
      return pageHead("Ma boutique") +
        '<div class="pad">' +
        '<p class="small muted" style="margin:0 0 14px">Crée ta boutique pour vendre tes articles sur le Marché de ProMixte. C’est gratuit.</p>' +
        '<div class="field"><label>Nom de la boutique</label><input id="shopName" placeholder="Ex. Chez Aline" maxlength="60"></div>' +
        '<div class="field"><label>Présentation (facultatif)</label><input id="shopAbout" placeholder="Ce que tu vends, ton quartier" maxlength="300"></div>' +
        '<div class="field"><label>Photo de la boutique (facultatif)</label>' +
        '<button class="btn ghost block" data-action="shopPhoto">' + ico("camera") + " Choisir une photo</button>" +
        '<input id="shopPhoto" type="file" accept="image/*" hidden>' +
        '<div id="shopPhotoPrev" class="media-pick" style="margin-top:10px;min-height:0;border:0"></div></div>' +
        '<button class="btn primary block" data-action="createShop">Créer ma boutique</button>' +
        "</div>";
    }
    return pageHead(shop.name) +
      '<div class="pad">' +
      '<div class="note">Boutique ouverte · ' + mine.length + " article(s)</div>" +
      '<div class="section-title">Ajouter un article</div>' +
      '<div class="field"><label>Nom de l’article</label><input id="prName" maxlength="80" placeholder="Ex. Sac à main"></div>' +
      '<div class="field"><label>Prix (FC)</label><input id="prPrice" inputmode="numeric" placeholder="15000"></div>' +
      '<div class="field"><label>Catégorie</label><input id="prCat" maxlength="30" placeholder="Mode, téléphone, maison…"></div>' +
      '<div class="field"><label>Détails (facultatif)</label><input id="prAbout" maxlength="500" placeholder="Taille, couleur, état"></div>' +
      '<div class="field"><label>Stock disponible</label><input id="prStock" inputmode="numeric" placeholder="5"></div>' +
      '<div class="field"><label>Photo de l’article</label>' +
      '<button class="btn ghost block" data-action="productPhoto">' + ico("camera") + " Choisir une photo</button>" +
      '<input id="prPhoto" type="file" accept="image/*" hidden>' +
      '<div id="prPhotoPrev" class="media-pick" style="margin-top:10px;min-height:0;border:0"></div></div>' +
      '<button class="btn primary block" data-action="addProduct">Publier l’article</button>' +
      '<div class="section-title">Mes articles</div>' +
      (mine.length ? mine.map(function (p) {
        return '<div class="call-item">' + avatar(db.me, 44) +
          '<div class="who"><b>' + esc(p.name) + "</b><span>" + fc(p.price) + " · " + esc(p.cat) + "</span></div>" +
          '<button class="btn sm ghost" data-action="delProduct" data-id="' + p.id + '">Retirer</button></div>';
      }).join("") : '<div class="empty"><b>Aucun article</b><p>Publie ton premier article pour apparaître dans le Marché.</p></div>') +
      "</div>";
  }

  /* ---------------- conditions d'utilisation ---------------- */
  function screenTerms() {
    return pageHead("Conditions d’utilisation") +
      '<div class="pad small" style="line-height:1.65;color:#3c4765">' +
      "<p><b>1. Objet.</b> ProMixte est un réseau social et une place de marché qui met en relation des habitants de Kinshasa : publications, vidéos, messages, appels, vente d’articles et de plats, courses de moto.</p>" +
      "<p><b>2. Compte.</b> Tu dois donner un prénom, un nom et un numéro de téléphone exacts. Un compte par personne. Tu es responsable de la confidentialité de ton mot de passe et de tout ce qui est publié depuis ton compte.</p>" +
      "<p><b>3. Contenus interdits.</b> Sont interdits : contenus violents, haineux, sexuels impliquant des mineurs, harcèlement, usurpation d’identité, escroquerie, vente de produits illégaux, contrefaçons, armes, drogues, espèces protégées.</p>" +
      "<p><b>4. Ventes.</b> Le vendeur décrit loyalement son article, son prix et son stock. L’acheteur paie le prix affiché. ProMixte facilite la mise en relation et ne garantit pas la qualité d’un article : vérifie avant de payer, conserve la preuve de paiement, signale tout problème.</p>" +
      "<p><b>5. Modération.</b> L’administrateur peut suspendre un compte ou retirer un contenu qui enfreint ces règles, sans préavis en cas de danger pour les personnes.</p>" +
      "<p><b>6. Responsabilité.</b> Les propos publiés engagent leur auteur. ProMixte ne peut être tenu responsable des transactions conclues entre utilisateurs.</p>" +
      "<p><b>7. Suppression.</b> Tu peux supprimer ton compte à tout moment depuis Paramètres. La suppression est définitive.</p>" +
      "<p><b>8. Contact.</b> Pour toute question : l’administrateur de ProMixte, via l’onglet Aide.</p>" +
      "<p class=\"muted\">Dernière mise à jour : décembre 2026.</p></div>";
  }

  /* ---------------- réglages ---------------- */
  function screenSettings() {
    var fonts = [[0.92, "Petit"], [1, "Normal"], [1.12, "Grand"]];
    var langs = [["fr", "Français"], ["en", "English"], ["sw", "Swahili"], ["ln", "Lingala"]];
    return pageHead("Paramètres") +
      '<div class="set-group">' +
        '<div class="chips" style="padding:0 0 6px">' + fonts.map(function (f) {
          return '<button class="chip ' + (Math.abs(db.settings.font - f[0]) < 0.01 ? "active" : "") + '" data-action="font" data-id="' + f[0] + '">' + L(f[1]) + "</button>";
        }).join("") + "</div>" +
        '<h3>' + L("Langue du menu") + "</h3>" +
        '<div class="chips" style="padding:0;flex-wrap:wrap">' + langs.map(function (l) {
          return '<button class="chip ' + (db.settings.lang === l[0] ? "active" : "") + '" data-action="lang" data-id="' + l[0] + '">' + l[1] + "</button>";
        }).join("") + "</div>" +
        (db.settings.lang === "sw" || db.settings.lang === "ln" ? '<div class="note" style="padding:8px 0 0">' + L("Traduction partielle : les libellés non traduits restent en français.") + "</div>" : "") +
      "</div>" +
      '<div class="section-title">' + L("Mon compte") + "</div>" +
      '<button class="rowlink" data-action="editProfile"><span class="lbl">' + L("Modifier mon profil, mon numéro, ma date de naissance") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="changePassword"><span class="lbl">' + L("Changer le mot de passe") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="pro"><span class="lbl">' + L("Passer en compte professionnel") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="notifsettings"><span class="lbl">' + L("Notifications") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="enableNotifications"><span class="lbl">' + L("Alertes du navigateur") + "</span>" + ico("bell") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="wallet"><span class="lbl">' + L("Portefeuille") + "</span>" + ico("chevR") + "</button>" +
      '<div class="section-title">' + L("Aide") + "</div>" +
      '<button class="rowlink" data-action="go" data-route="help"><span class="lbl">' + L("Aide") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="policy"><span class="lbl">' + L("Politique de confidentialité") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="storageSettings"><span class="lbl">' + L("Stockage permanent (Supabase)") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="terms"><span class="lbl">' + L("Conditions d’utilisation") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="go" data-route="about"><span class="lbl">' + L("À propos") + "</span>" + ico("chevR") + "</button>" +
      '<div class="section-title">' + L("Compte") + "</div>" +
      '<button class="rowlink" data-action="addAccount"><span class="lbl">' + L("Ajouter un autre compte") + "</span>" + ico("chevR") + "</button>" +
      '<button class="rowlink" data-action="logout"><span class="lbl">' + L("Se déconnecter") + "</span>" + ico("chevR") + "</button>" +
      '<div style="text-align:center;padding:18px 16px 8px"><button class="btn danger" data-action="deleteAccount">' + L("Supprimer mon compte") + "</button></div>" +
      '<div class="note center">ProMixte · version 1.0 · données stockées sur cet appareil</div>';
  }

  function screenNotifications() {
    return pageHead("Notifications") +
      '<div class="row" style="padding:0 16px 6px"><span class="small muted">' + db.notifications.length + " " + L("nouvelles") + '</span><span class="spacer"></span>' +
      '<button class="btn sm ghost" data-action="markAllRead">' + L("Tout marquer comme lu") + "</button></div>" +
      db.notifications.map(function (n) {
        var p = person(n.by);
        var icon = n.type === "like" ? "heart" : n.type === "comment" ? "comment" : n.type === "follow" ? "userplus" : "bag";
        return '<div class="call-item">' + avatar(p, 46) +
          '<div class="who"><b>' + esc(p.name) + "</b><span>" + esc(n.text) + " · " + esc(n.t) + "</span></div>" +
          '<span class="icon-btn solid">' + ico(icon) + "</span></div>";
      }).join("") +
      '<div class="empty" style="margin-top:18px"><b>' + L("Rien d'autre pour le moment") + "</b><p>" + L("Les likes, commentaires et commandes apparaîtront ici.") + "</p></div>";
  }

  function screenSearch() {
    var q = (ui.query || "").trim().toLowerCase();
    var people = db.people.filter(function (p) { return !q || (p.name + " " + p.handle).toLowerCase().indexOf(q) > -1; });
    var products = db.products.filter(function (p) { return !q || (p.name + " " + p.cat + " " + p.seller).toLowerCase().indexOf(q) > -1; });
    var posts = db.posts.filter(function (p) { return !q || (p.text + " " + (p.title || "")).toLowerCase().indexOf(q) > -1; });
    return pageHead("Recherche") +
      '<div class="pad" style="padding-bottom:6px"><div class="searchbar" style="padding:0 16px"><span>' + ico("search") + "</span>" +
      '<input id="searchInput" value="' + esc(ui.query || "") + '" placeholder="' + L("Amis, vidéos, produits, groupes") + '" style="border:0;background:none;outline:none;flex:1;font-size:.85rem;padding:13px 0"></div></div>' +
      (q ? "" : '<div class="note">' + L("Tape un nom, un produit ou un mot-clé.") + "</div>") +
      (people.length ? '<div class="section-title">' + L("Personnes") + "</div>" + people.map(function (p) {
        return '<div class="call-friend">' + avatar(p, 46) + '<div class="who"><b>' + esc(p.name) + "</b><span>@" + esc(p.handle) + " · " + esc(p.commune) + "</span></div>" +
          '<button class="btn sm ' + (PM.isFollowing(p.id) ? "ghost" : "primary") + '" data-action="follow" data-id="' + p.id + '">' + (PM.isFollowing(p.id) ? L("Suivi") : L("Suivre")) + "</button></div>";
      }).join("") : "") +
      (products.length ? '<div class="section-title">' + L("Produits") + "</div>" + products.slice(0, 6).map(function (p) {
        return '<button class="rowlink" data-action="productSheet" data-id="' + p.id + '"><span class="art-fill" style="width:40px;height:40px;border-radius:10px;overflow:hidden;display:block;flex:0 0 40px">' + art(p.art, p.seed, 80, 80) + "</span>" +
          '<span class="lbl">' + esc(p.name) + '<br><span class="tiny muted">' + fc(p.price) + " · " + esc(p.seller) + "</span></span>" + ico("chevR") + "</button>";
      }).join("") : "") +
      (posts.length ? '<div class="section-title">' + L("Publications") + "</div>" + posts.slice(0, 5).map(function (p) {
        return '<button class="rowlink" data-action="openPost" data-id="' + p.id + '"><span class="lbl">' + esc(p.text.slice(0, 70)) + (p.text.length > 70 ? "…" : "") +
          '<br><span class="tiny muted">' + esc(PM.person(p.by).name) + "</span></span>" + ico("chevR") + "</button>";
      }).join("") : "") +
      (!people.length && !products.length && !posts.length ? '<div class="empty"><b>' + L("Aucun résultat") + "</b><p>" + L("Essaie un autre mot.") + "</p></div>" : "");
  }

  function screenGroups() {
    return pageHead("Groupes") +
      db.groups.map(function (g) {
        var joined = g.joined || db.joined.indexOf(g.id) > -1;
        return '<div class="card" style="margin:10px 16px;padding:0;overflow:hidden"><div class="art-fill" style="height:120px">' + art(g.art, g.seed, 400, 180) + "</div>" +
          '<div style="padding:12px"><b>' + esc(g.name) + '</b><div class="small muted">' + fmt(g.members + (joined ? 1 : 0)) + " " + L("membres") + "</div>" +
          '<button class="btn sm ' + (joined ? "ghost" : "primary") + '" style="margin-top:8px" data-action="joinGroup" data-id="' + g.id + '">' + (joined ? L("Rejoint") : L("Rejoindre")) + "</button></div></div>";
      }).join("");
  }

  function screenLive() {
    return pageHead("Live") +
      '<div class="note">' + L("Les lives de la communauté, en direct.") + "</div>" +
      db.lives.map(function (l) {
        var p = person(l.by);
        return '<div class="card" style="margin:10px 16px;padding:0;overflow:hidden"><div class="art-fill" style="height:170px;position:relative">' + art(l.art, l.seed, 400, 220) +
          '<span class="tag" style="position:absolute;left:10px;top:10px;background:#e0342b;color:#fff">' + L("En direct") + "</span>" +
          '<span class="tag" style="position:absolute;right:10px;top:10px;background:rgba(0,0,0,.55);color:#fff">' + fmt(l.viewers) + " " + L("spectateurs") + "</span></div>" +
          '<div style="padding:12px" class="row">' + avatar(p, 38) + '<div><b class="small">' + esc(p.name) + '</b><div class="tiny muted">' + esc(l.title) + "</div></div>" +
          '<span class="spacer"></span><button class="btn sm primary" data-action="joinLive" data-id="' + l.id + '">' + L("Rejoindre") + "</button></div></div>";
      }).join("");
  }


  var SPACE_TYPES = [
    { id: "page",       label: "Page personnelle", icon: "user",     hint: "Mon compte de tous les jours" },
    { id: "groupe",     label: "Groupe",           icon: "group",    hint: "Communauté, membres, publications" },
    { id: "entreprise", label: "Entreprise",       icon: "badge",    hint: "Société, services, contact" },
    { id: "boutique",   label: "Boutique (shop)",  icon: "store",    hint: "Produits, prix, commandes" },
    { id: "taxi",       label: "Taxi-man",         icon: "pin",      hint: "Courses en voiture" },
    { id: "motard",     label: "Motard",           icon: "moto",     hint: "Courses en moto" },
    { id: "restaurant", label: "Restaurant",       icon: "food",     hint: "Plats, menu, livraison" },
    { id: "musicien",   label: "Musicien",         icon: "mic",      hint: "Sons, défis, prestations" },
    { id: "comedien",   label: "Comédien",         icon: "video",    hint: "Sketchs, humour, défis" }
  ];

  PM.spaceTypes = SPACE_TYPES;
  function spaceType(id) {
    var t = null;
    SPACE_TYPES.forEach(function (x) { if (x.id === id) t = x; });
    return t || SPACE_TYPES[0];
  }

  PM.spaceType = spaceType;

  function screenSpaces() {
    var me = db.me || {};
    var spaces = db.spaces || [];
    var activeId = PM.activeSpaceId ? PM.activeSpaceId() : "";
    var rows = spaces.map(function (sp) {
      var t = spaceType(sp.type);
      var on = sp.id === activeId;
      return '<div class="card flat" style="margin:10px 0">' +
        '<div class="row" style="gap:10px;align-items:center">' +
          '<span class="circle" style="width:40px;height:40px;border-radius:12px;background:var(--blue-soft,#e8efff);display:grid;place-items:center">' + ico(t.icon) + "</span>" +
          '<div style="flex:1"><b>' + esc(sp.name) + "</b>" +
            '<div class="tiny muted">' + L(t.label) + (on ? " · " + L("actif") : "") + "</div></div>" +
          (on ? '<span class="tag">' + L("Actif") + "</span>" : '<button class="btn sm ghost" data-action="openSpace" data-id="' + sp.id + '">' + L("Ouvrir") + "</button>") +
        "</div>" +
        (sp.about ? '<p class="small muted" style="margin:8px 0 0">' + esc(sp.about) + "</p>" : "") +
        '<button class="btn sm ghost" style="margin-top:8px" data-action="deleteSpace" data-id="' + sp.id + '">' + L("Supprimer ce compte") + "</button>" +
      "</div>";
    }).join("");

    var grid = SPACE_TYPES.map(function (t) {
      return '<button class="card flat" style="text-align:left;margin:0" data-action="createSpace" data-type="' + t.id + '">' +
        '<span class="circle" style="width:38px;height:38px;border-radius:12px;background:var(--blue-soft,#e8efff);display:grid;place-items:center">' + ico(t.icon) + "</span>" +
        "<b style=\"display:block;margin-top:8px;font-size:14px\">" + L(t.label) + "</b>" +
        '<span class="tiny muted">' + L(t.hint) + "</span></button>";
    }).join("");

    return pageHead(L("Comptes et pages"), L("Tout ce que tu gères")) +
      '<div class="pad">' +
        '<div class="card"><div class="row" style="gap:12px;align-items:center">' + avatar(me, 48) +
          '<div style="flex:1"><b>' + esc(me.name || me.phone || "") + "</b>" +
          '<div class="tiny muted">' + L("Compte principal") + " · " + (me.role === "admin" ? L("Administrateur") : L("Membre")) + "</div></div>" +
          '<button class="btn sm ghost" data-action="accounts">' + L("Changer") + "</button>" +
        "</div></div>" +
        (rows ? '<h3 class="h3" style="margin:16px 0 4px">' + L("Mes pages et comptes") + "</h3>" + rows
              : '<div class="note">' + L("Tu n'as pas encore de page. Crée ton premier compte ci-dessous.") + "</div>") +
        '<h3 class="h3" style="margin:18px 0 6px">' + L("Créer un compte") + "</h3>" +
        '<div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + grid + "</div>" +
      "</div>";
  }

  function screenLocalisation() {
    var counts = {};
    db.products.forEach(function (p) { counts[p.commune] = (counts[p.commune] || 0) + 1; });
    db.dishes.forEach(function (d) { counts[d.commune] = (counts[d.commune] || 0) + 1; });
    var me = db.me || {};
    var here = me.place || [me.city, me.country].filter(Boolean).join(", ");
    return pageHead("Localisation", here || L("Ma position")) +
      '<div class="card" style="margin:12px 16px">' +
        '<div class="info-row">' + ico("pin") + "<span>" + L("Ma position actuelle") + '</span><span class="v">' + esc(here || L("Non activée")) + "</span></div>" +
        '<button class="btn primary block" style="margin-top:12px" data-action="locateMe">' + L("Activer / actualiser ma position") + "</button>" +
        '<p class="tiny muted" style="margin:10px 0 0">' + L("La position vient du GPS du téléphone (Chrome). Rien n'est inventé : si la localisation est refusée, aucune ville n'est affichée.") + "</p>" +
      "</div>" +
      '<div class="art-fill" style="margin:8px 16px;border-radius:18px;overflow:hidden;height:160px">' + art("city", 3, 420, 220) + "</div>" +
      '<div class="note">' + L("Vendeurs et livreurs autour de toi, par commune.") + "</div>" +
      db.communes.map(function (c) {
        return '<div class="rowlink"><span class="icon-btn solid">' + ico("pin") + "</span>" +
          '<span class="lbl">' + esc(c.name) + '<br><span class="tiny muted">' + (counts[c.name] || 0) + " " + L("articles et plats en ligne") + '</span></span>' +
          '<button class="btn sm ghost" data-action="go" data-route="market">' + L("Voir") + "</button></div>";
      }).join("");
  }

  function screenPro() {
    if (db.profile.pro) {
      return pageHead("Pages pro") +
        '<div class="card" style="margin:16px"><div class="row"><span class="circle" style="width:44px;height:44px;border-radius:50%;background:var(--yellow);display:grid;place-items:center">' + ico("badge") + "</span>" +
        '<div><b>' + esc(db.profile.pageName) + '</b><div class="small muted">' + L("Compte professionnel actif") + "</div></div></div>" +
        '<div class="info-row">' + ico("phone") + "<span>" + L("Téléphone") + '</span><span class="v">' + esc(db.profile.pagePhone || db.me.phone) + "</span></div>" +
        '<div class="info-row">' + ico("chart") + "<span>" + L("Statistiques") + '</span><span class="v">' + L("Disponibles") + "</span></div>" +
        '<button class="btn primary block" style="margin-top:14px" data-action="go" data-route="patron">' + L("Ouvrir l'Espace patron") + "</button>" +
        '<button class="btn ghost block" style="margin-top:8px" data-action="go" data-route="ads">' + L("Créer une publicité") + "</button></div>";
    }
    return pageHead("Passer en compte professionnel") +
      '<div class="pad"><div class="card flat"><b class="small">' + L("Ta page pro") + "</b>" +
      '<div class="field" style="margin-top:10px"><label>' + L("Nom de la page") + '</label><input id="proName" value="' + esc(db.me.name) + '"></div>' +
      '<div class="field"><label>' + L("Téléphone / WhatsApp") + '</label><input id="proPhone" value="' + esc(db.me.phone) + '"></div>' +
      '<div class="field"><label>' + L("Activité") + '</label><select id="proCat"><option>' + L("Restauration") + "</option><option>" + L("Boutique") + "</option><option>" + L("Transport") + "</option><option>" + L("Beauté") + "</option><option>" + L("Autre") + "</option></select></div>" +
      '<button class="btn primary block" data-action="savePage">' + L("Créer ma page") + "</button></div>" +
      '<div class="note">' + L("Le compte pro ajoute les statistiques, la publicité et un bouton Contacter sur ton profil.") + "</div></div>";
  }

  function screenAds() {
    return pageHead("Publicité") +
      '<div class="pad"><div class="card flat"><b class="small">' + L("Nouvelle campagne") + "</b>" +
      '<div class="field" style="margin-top:10px"><label>' + L("Titre") + '</label><input id="adTitle" placeholder="' + L("Ex. Poulet braisé à Bandal") + '"></div>' +
      '<div class="field"><label>' + L("Budget (FC)") + '</label><input id="adBudget" type="number" inputmode="numeric" value="50000"></div>' +
      '<div class="field"><label>' + L("Audience") + '</label><select id="adAudience"><option>' + L("Ma ville") + "</option><option>" + L("Tout le pays") + "</option><option>" + L("Tout le monde") + "</option></select></div>" +
      '<button class="btn primary block" data-action="createAd">' + L("Lancer la campagne") + "</button>" +
      '<div class="hint">' + L("La campagne est enregistrée en attente de validation. Aucun paiement n'est débité dans cette démo.") + "</div></div>" +
      (db.campaigns.length ? '<div class="section-title" style="margin:18px 0 6px">' + L("Mes campagnes") + "</div>" + db.campaigns.map(function (c) {
        return '<div class="order-item"><span class="thumb">' + ico("megaphone") + "</span><div class=\"body\"><b>" + esc(c.title) + "</b><span>" + esc(c.audience) + " · " + fc(c.budget) + '</span><span class="status sent">' + L("En validation") + "</span></div></div>";
      }).join("") : "") + "</div>";
  }

  function screenSell() {
    return pageHead("Vendre") +
      '<div class="pad"><div class="card flat">' +
      '<div class="field"><label>' + L("Nom du produit") + '</label><input id="sellName" placeholder="' + L("Ex. Pagne wax 6 yards") + '"></div>' +
      '<div class="field"><label>' + L("Prix (FC)") + '</label><input id="sellPrice" type="number" inputmode="numeric" placeholder="18000"></div>' +
      '<div class="field"><label>' + L("Catégorie") + '</label><select id="sellCat"><option>Tissu</option><option>Chaussures</option><option>Accessoires</option><option>Alimentation</option><option>Maison</option><option>' + L("Autre") + "</option></select></div>" +
      '<div class="field"><label>' + L("Photo du produit") + ' (' + L("optionnel") + ')</label>' +
        '<div class="media-pick" id="pickPreview" style="min-height:100px">' + PM.pickHtml() + "</div>" +
        '<div class="row" style="gap:6px;margin-top:8px">' +
          '<button class="btn ghost sm" data-action="pickMedia" data-id="file">' + ico("image") + " " + L("Choisir") + "</button>" +
          '<button class="btn ghost sm" data-action="pickMedia" data-id="camera">' + ico("camera") + " " + L("Caméra") + "</button>" +
        "</div>" +
        '<input id="pubFile" type="file" accept="image/*" hidden>' +
        '<input id="pubCamera" type="file" accept="image/*" capture="environment" hidden>' +
        '<div class="hint">' + L("25 Mo maximum.") + "</div></div>" +
      '<div class="field"><label>' + L("Description") + '</label><textarea id="sellDesc" placeholder="' + L("Ce que tu vends, où tu livres…") + '"></textarea></div>' +
      '<button class="btn primary block" data-action="publishProduct">' + L("Mettre en vente") + "</button></div>" +
      '<div class="note">' + L("Le produit apparaît dans le Marché et dans le fil, avec un bouton Commander.") + "</div></div>";
  }

  function screenHelp() {
    return pageHead("Aide") +
      '<div class="pad">' +
      [["Commandes et livraison", "Tu commandes depuis le Marché ou Manger. Le paiement se fait à la livraison ; la commande apparaît dans Commandes et ventes."],
       ["Publier", "Le bouton central ouvre les formats : story, live, texte, produit, groupe, défi, plat. Tout ce que tu publies reste enregistré sur ton téléphone."],
       ["Appels", "Audio ou vidéo : l'appel se lance vraiment dans l'application (démo locale, sans réseau). Tu peux aussi simuler un appel entrant."],
       ["Compte pro", "Active le compte pro pour voir l'Espace patron, lancer des publicités et afficher un bouton Contacter sur ton profil."],
       ["Données", "Cette version enregistre tout dans le navigateur (localStorage). Pour retrouver les mêmes données sur plusieurs téléphones, il faut un serveur."]]
        .map(function (f) {
          return '<div class="card flat" style="margin-bottom:10px"><b class="small">' + f[0] + '</b><p class="small muted" style="margin:6px 0 0;line-height:1.5">' + f[1] + "</p></div>";
        }).join("") +
      "</div>";
  }

  function screenPolicy() {
    return pageHead("Politique de confidentialité") +
      '<div class="pad small" style="line-height:1.65;color:#3c4765">' +
      "<p><b>Qui traite tes données.</b> ProMixte, Kinshasa, République démocratique du Congo. L’administrateur de l’application est responsable du traitement.</p>" +
      "<p><b>Données collectées.</b> Identité (prénom, nom, date de naissance), téléphone, e-mail si tu le donnes, ville, commune, adresse ; photo de profil ; publications, vidéos, stories, commentaires, messages et notes vocales ; articles et commandes ; données techniques (date de connexion, adresse IP).</p>" +
      "<p><b>Pourquoi.</b> Créer et sécuriser ton compte, afficher tes contenus, permettre les messages et les appels, gérer les ventes et les commandes, modérer les contenus, répondre à tes demandes.</p>" +
      "<p><b>Base légale.</b> Ton consentement lors de l’inscription, et l’exécution du service que tu utilises.</p>" +
      "<p><b>Où sont stockées les données.</b> Sur le serveur de l’application et, pour la base de données et les fichiers (photos, vidéos, notes vocales), chez notre hébergeur Supabase, protégé par une clé privée connue du seul serveur.</p>" +
      "<p><b>Mots de passe.</b> Jamais stockés en clair : ils sont transformés par un algorithme de hachage (scrypt) et ne peuvent pas être relus, même par l’administrateur.</p>" +
      "<p><b>Qui voit quoi.</b> Ton profil, tes publications et tes articles sont visibles par les autres utilisateurs. Tes messages et tes notes vocales ne sont visibles que par toi et ton destinataire. Ton numéro n’est pas affiché publiquement.</p>" +
      "<p><b>Partage.</b> Aucune donnée n’est vendue. Aucun partage avec un tiers publicitaire.</p>" +
      "<p><b>Durée de conservation.</b> Tant que ton compte existe. À la suppression du compte, tes données sont effacées du serveur.</p>" +
      "<p><b>Tes droits.</b> Accéder à tes données, les corriger, les exporter (Administration → Sauvegarder), supprimer ton compte depuis Paramètres, ou demander une correction à l’administrateur.</p>" +
      "<p><b>Sécurité.</b> Connexion chiffrée (HTTPS), sessions par jeton, limitation des tentatives de connexion, protection du compte administrateur.</p>" +
      "<p><b>Enfants.</b> L’application est réservée aux personnes de 15 ans et plus.</p>" +
      "<p><b>Contact.</b> L’administrateur de ProMixte, via l’onglet Aide.</p>" +
      "<p class=\"muted\">Dernière mise à jour : décembre 2026.</p></div>";
  }

  function screenAbout() {
    return pageHead("À propos") +
      '<div class="pad center"><div class="art-fill" style="width:84px;height:84px;margin:12px auto;border-radius:24px;overflow:hidden">' + art("dance", 1, 120, 120) + "</div>" +
      '<h2 style="margin:6px 0 2px">ProMixte</h2><div class="small muted">Version ' + esc(PM.VERSION || "1.0") + ((db.me && db.me.place) ? " · " + esc(db.me.place) : "") + "</div>" +
      '<p class="small" style="margin:16px 0;line-height:1.6;color:#3c4765">Le réseau qui mélange le marché, la cuisine, les motos et les défis de Kin. Cette version est une application réelle : les écrans fonctionnent, les données restent sur ton téléphone.</p>' +
      '<div class="note">Fait pour être installé sur l\'écran d\'accueil de ton téléphone.</div></div>';
  }

  function screenNotifSettings() {
    var keys = [["all", "Toutes"], ["likes", "Likes"], ["comments", "Commentaires"], ["followers", "Nouveaux followers"], ["groups", "Groupes"], ["sound", "Son"], ["vib", "Vibration"]];
    return pageHead("Notifications") +
      '<div class="set-group">' + keys.map(function (k) {
        return '<div class="rowlink"><span class="lbl">' + L(k[1]) + '</span><button class="switch ' + (db.settings.notif[k[0]] ? "on" : "") + '" data-action="toggleNotif" data-id="' + k[0] + '" aria-label="' + esc(k[1]) + '"></button></div>';
      }).join("") + "</div>" +
      '<div class="note">' + L("Ces réglages restent enregistrés sur cet appareil.") + "</div>";
  }

  function screenAdmin() {
    var me = db.me || {};
    if (me.role !== "admin") {
      return pageHead("Administration") + '<div class="empty">' + L("Accès réservé à l'administrateur.") + "</div>";
    }
    var users = (PM.cloud && PM.cloud.adminUsers) || null;
    if (!users) return pageHead("Administration") + '<div class="empty">' + L("Chargement des comptes…") + "</div>";
    var suspended = users.filter(function (u) { return u.status === "suspended"; }).length;
    var admins = users.filter(function (u) { return u.role === "admin"; }).length;
    return pageHead("Administration", L("Comptes et sécurité")) +
      '<div class="kpis" style="padding-bottom:6px">' +
        '<div><b>' + users.length + "</b><span>" + L("Comptes") + "</span></div>" +
        '<div><b>' + admins + "</b><span>" + L("Admins") + "</span></div>" +
        '<div><b>' + suspended + "</b><span>" + L("Suspendus") + "</span></div>" +
      "</div>" +
      (function () {
        var info = (PM.cloud && PM.cloud.info) || {};
        return '<div class="note" style="margin:0 16px 10px">' +
          (info.storage === "supabase"
            ? L("Stockage Supabase : comptes, publications et fichiers sont conservés même après un redémarrage.")
            : (info.persistent
              ? L("Stockage persistant : les publications, les comptes et les vidéos restent après un redémarrage.")
              : L("Stockage temporaire : ce serveur efface les comptes et les publications à chaque redémarrage. Connecte Supabase ou ajoute un disque persistant.")) +
            (info.storageError ? " " + L("Dernière erreur Supabase :") + " " + info.storageError : "")) +
          "</div>" +
          '<div class="row" style="padding:0 16px 14px;gap:8px;flex-wrap:wrap">' +
            '<button class="btn ghost sm" data-action="backup">' + L("Sauvegarder les données") + "</button>" +
            '<button class="btn ghost sm" data-action="restore">' + L("Restaurer une sauvegarde") + "</button>" +
          "</div>";
      })() +
      '<div class="section-title">' + L("Utilisateurs") + "</div>" +
      users.map(function (u) {
        var p = { id: u.id, name: u.name, handle: u.handle, photo: null, hair: "bun" };
        return '<div class="admin-card">' +
          '<div class="admin-top"><span class="avatar-wrap">' + avatar(p, 42) + "</span>" +
            "<div><b>" + esc(u.name) + "</b>" +
              '<div class="tiny muted">@' + esc(u.handle) + " · " + (u.role === "admin" ? L("Administrateur") : L("Utilisateur")) + "</div>" +
            "</div>" +
            '<span class="status ' + (u.status === "suspended" ? "wait" : "") + '">' + (u.status === "suspended" ? L("Suspendu") : L("Actif")) + "</span>" +
          "</div>" +
          '<div class="tiny muted admin-info">' + esc(u.phone || "") + " · " + esc(u.email || "") + "</div>" +
          '<div class="tiny muted admin-info">' + esc(u.city || "") + (u.commune ? ", " + esc(u.commune) : "") + (u.address ? " · " + esc(u.address) : "") + "</div>" +
          '<div class="tiny muted admin-info">' + L("Naissance") + " : " + esc(u.birth || "—") + " · " + (u.posts || 0) + " " + L("publications") + "</div>" +
          (u.lastSeen ? '<div class="tiny muted admin-info">' + L("Dernière connexion") + " : " + esc(new Date(u.lastSeen).toLocaleString("fr-FR")) + "</div>" : "") +
          (u.role === "admin" ? "" :
            '<div class="admin-actions">' +
              '<button class="btn ghost sm" data-action="adminStatus" data-id="' + u.id + '">' + (u.status === "suspended" ? L("Réactiver") : L("Suspendre")) + "</button>" +
              '<button class="btn ghost sm" data-action="adminPassword" data-id="' + u.id + '" data-name="' + esc(u.name) + '">' + L("Nouveau mot de passe") + "</button>" +
              '<button class="btn danger sm" data-action="adminDelete" data-id="' + u.id + '">' + L("Supprimer") + "</button>" +
            "</div>") +
        "</div>";
      }).join("") +
      '<div class="note center" style="margin:12px 16px 20px">' + L("Les mots de passe sont chiffrés : impossible de les relire, mais l’administrateur peut en définir un nouveau à tout moment — la personne n’est plus bloquée. Les comptes supprimés perdent leurs publications et messages. L’administrateur ne peut pas être supprimé.") + "</div>";
  }

  function screenPayments() {
    var card = PM.payments && PM.payments.card;
    var cardStatus = card && card.enabled ? (card.demo ? L("Mode test") : L("Activée")) : L("Contrat en attente");
    var rows = [
      { name: "M-Pesa", desc: "Mobile Money · Vodacom", status: L("Contrat en attente"), icon: "phone", tone: "warn" },
      { name: "Orange Money", desc: "Mobile Money · Orange", status: L("Contrat en attente"), icon: "phone", tone: "warn" },
      { name: "Airtel Money", desc: "Mobile Money · Airtel", status: L("Contrat en attente"), icon: "phone", tone: "warn" },
      { name: "Visa Pay", desc: "Carte bancaire locale · contrat à signer", status: L("Contrat en attente"), icon: "wallet", tone: "warn" },
      { name: "Carte bancaire (Stripe)", desc: "Visa / Mastercard · USD", status: cardStatus, icon: "wallet", tone: card && card.enabled ? "ok" : "warn" },
      { name: "Portefeuille ProMixte", desc: L("Solde") + " · " + fc(db.me.wallet || 0), status: L("Actif"), icon: "bag", tone: "ok", route: "wallet" },
      { name: "Paiement à la livraison", desc: L("Espèces à la réception"), status: L("Actif"), icon: "store", tone: "ok" }
    ];
    return pageHead("Moyens de paiement") +
      '<div class="note" style="margin:0 16px 10px">' + L("Les contrats Mobile Money et Visa Pay sont en cours. Aucun montant ne sera débité avant leur activation.") + "</div>" +
      '<div class="set-group">' + rows.map(function (m) {
        return '<div class="rowlink"' + (m.route ? ' data-action="go" data-route="' + m.route + '" style="cursor:pointer"' : "") + ">" +
          '<span class="icon-btn solid">' + ico(m.icon) + "</span>" +
          '<div style="flex:1"><b class="small">' + m.name + '</b><div class="tiny muted">' + esc(m.desc) + "</div></div>" +
          '<span class="status ' + (m.tone === "ok" ? "" : "wait") + '">' + m.status + "</span>" +
          (m.route ? ico("chevR") : "") + "</div>";
      }).join("") + "</div>" +
      '<div class="note center" style="margin-top:14px">' + L("Dès réception des contrats, les mêmes boutons passeront en paiement réel sans changer l'application.") + "</div>";
  }

  function screenWallet() {
    var me = db.me;
    var txs = db.transactions || [];
    return pageHead("Portefeuille") +
      '<div class="revenue" style="margin-top:4px"><div class="label">' + L("Solde disponible") + '</div><div class="total">' + fc(me.wallet || 0) + "</div>" +
        '<div class="split"><div><b>' + esc(me.handle) + "</b><span>" + L("Compte") + "</span></div>" +
        '<div><b>' + fmt(txs.length) + "</b><span>" + L("Mouvements") + "</span></div></div></div>" +
      '<div class="pad">' +
        '<div class="field"><label>' + L("Recharger le portefeuille") + '</label><input id="topupAmount" type="number" inputmode="numeric" placeholder="5000"></div>' +
        '<div class="chips" style="padding:0 0 10px">' +
          ["5000", "10000", "25000"].map(function (v) { return '<button class="chip" data-action="topupPreset" data-id="' + v + '">' + fc(Number(v)) + "</button>"; }).join("") +
        "</div>" +
        '<button class="btn primary block" data-action="topup">' + L("Recharger") + "</button>" +
        '<div class="note center" style="margin-top:10px">' + L("Démo : le rechargement crédite un solde fictif, aucun paiement réel n'est débité.") + "</div>" +
      "</div>" +
      '<button class="btn ghost block" style="margin:0 16px 12px" data-action="go" data-route="payments">' + ico("tag") + " " + L("Tous les moyens de paiement") + "</button>" +
      '<div class="section-title">' + L("Carte bancaire") + "</div>" +
      '<div class="card flat" style="margin:0 16px 10px"><div class="row"><span class="icon-btn solid">' + ico("wallet") + "</span>" +
        "<div><b class=\"small\">" + ((PM.payments && PM.payments.card && PM.payments.card.enabled) ? (PM.payments.card.demo ? L("Mode test") + " · USD" : L("Activée") + " · USD") : L("Non configurée")) + "</b>" +
        '<div class="tiny muted">' + ((PM.payments && PM.payments.card && PM.payments.card.rate) ? "1 USD = " + fmt(PM.payments.card.rate) + " FC" : L("Renseigne la clé Stripe et le taux USD sur le serveur.")) + "</div></div></div></div>" +
      '<div class="section-title">' + L("Mouvements") + "</div>" +
      (txs.length ? txs.map(function (t) {
        var positive = t.amount >= 0;
        return '<div class="rowlink" style="cursor:default"><span class="icon-btn solid">' + ico(positive ? "wallet" : "bag") + "</span>" +
          '<span class="lbl">' + esc(t.label) + '<br><span class="tiny muted">' + esc(t.t) + "</span></span>" +
          '<span class="bold" style="color:' + (positive ? "#0b7a52" : "#b4241a") + '">' + (positive ? "+" : "") + fc(t.amount) + "</span></div>";
      }).join("") : '<div class="note">' + L("Aucun mouvement pour le moment.") + "</div>");
  }

  /* ---------------- table des écrans ---------------- */
  var SCREENS = {
    home: screenHome,
    reels: screenReels,
    publish: screenPublish,
    calls: screenCalls,
    profile: screenProfile,
    dashboard: screenDashboard,
    patron: screenPatron,
    orders: screenOrders,
    market: screenMarket,
    food: screenFood,
    moto: screenMoto,
    defis: screenDefis,
    messages: screenMessages,
    chat: screenChat,
    settings: screenSettings,
    notifications: screenNotifications,
    notifsettings: screenNotifSettings,
    search: screenSearch,
    groups: screenGroups,
    live: screenLive,
    localisation: screenLocalisation,
    spaces: screenSpaces,
    pro: screenPro,
    ads: screenAds,
    sell: screenSell,
    help: screenHelp,
    policy: screenPolicy,
    terms: screenTerms,
    shop: screenShop,
    about: screenAbout,
    wallet: screenWallet,
    payments: screenPayments,
    admin: screenAdmin
  };

  ui.stack = ui.stack || [];


  /* Remonter en haut de façon fiable (iOS ignore parfois window.scrollTo). */
  function topOfPage() {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch (e) {
      window.scrollTo(0, 0);
    }
    try {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      var sc = document.getElementById("screen");
      if (sc && sc.scrollTo) sc.scrollTo(0, 0);
    } catch (e) {}
  }

  PM.go = function (screen, params, keepStack) {
    if (!SCREENS[screen]) screen = "home";
    if (!keepStack && ui.screen !== screen) {
      ui.stack.push({ screen: ui.screen, params: ui.params });
      if (ui.stack.length > 30) ui.stack.shift();
    }
    ui.screen = screen;
    ui.params = params || {};
    render();
    topOfPage();
    setTimeout(topOfPage, 60);
    if (screen === "admin" && PM.cloud && PM.cloud.on && PM.cloud.loadAdmin) {
      PM.cloud.loadAdmin().then(function () { render(); });
    }
  };
  PM.back = function () {
    var prev = ui.stack.pop();
    if (prev && SCREENS[prev.screen]) {
      ui.screen = prev.screen;
      ui.params = prev.params || {};
      render();
      topOfPage();
      setTimeout(topOfPage, 60);
    } else {
      PM.go("home", {}, true);
    }
  };
  PM.render = render;
  PM.SCREENS = SCREENS;
  PM.pageHead = pageHead;
  PM.orderRow = orderRow;
  PM.PUB_TYPES = PUB_TYPES;
})();
