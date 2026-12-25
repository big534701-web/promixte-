/* ProMixte — données, illustrations, traductions, persistance.
   Aucune dépendance externe : tout fonctionne hors ligne. */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  /* ---------------- utilitaires ---------------- */
  PM.$ = function (sel, root) { return (root || document).querySelector(sel); };
  PM.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  PM.FILTERS = {
    none: "none",
    clair: "brightness(1.08) contrast(1.05)",
    chaud: "sepia(.25) saturate(1.2)",
    froid: "hue-rotate(-12deg) saturate(1.1)",
    nb: "grayscale(1) contrast(1.1)",
    vif: "saturate(1.5) contrast(1.08)"
  };

  PM.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  PM.hash = function (str) {
    var h = 2166136261, i;
    str = String(str || "x");
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  };
  PM.fmt = function (n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " "); };
  PM.fc = function (n) { return PM.fmt(n) + " FC"; };
  PM.uid = function (p) { return (p || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  PM.clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  PM.nowTime = function () {
    var d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  };

  /* ---------------- icônes ---------------- */
  var ICONS = {
    home: '<path d="M3 10.6 12 3l9 7.6V21h-6.2v-6.2H9.2V21H3z"/>',
    video: '<rect x="2.6" y="5" width="18.8" height="14" rx="4"/><path d="M10 9.3 15 12l-5 2.7z" fill="currentColor" stroke="none"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    phone: '<path d="M6.4 3h3.2l1.5 4-2 1.5a12.4 12.4 0 0 0 6.4 6.4l1.5-2 4 1.5v3.2A2.4 2.4 0 0 1 18.6 20C10.6 19.4 4.6 13.4 4 5.4A2.4 2.4 0 0 1 6.4 3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.7-4 4-6 7.5-6s6.8 2 7.5 6"/>',
    users: '<circle cx="9.2" cy="8.4" r="3.4"/><path d="M2.8 20c.6-3.2 3-4.9 6.4-4.9s5.8 1.7 6.4 4.9"/><path d="M16.2 6.2a3 3 0 0 1 0 5.4"/><path d="M17.6 15.4c2.1.5 3.4 2 3.8 4.2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M16.4 16.4 21 21"/>',
    bell: '<path d="M6.5 17.5h11l-1.4-2.4V10a4.1 4.1 0 0 0-8.2 0v5.1z"/><path d="M10 20.2a2 2 0 0 0 4 0"/>',
    chat: '<path d="M4 4.8h16v11.4H9.4L4 20.6z"/>',
    store: '<path d="M4 9.2h16V21H4z"/><path d="M2.8 9.2 4.8 4h14.4l2 5.2"/><path d="M9.4 21v-5h5.2v5"/>',
    food: '<path d="M8 3v6.2a2.5 2.5 0 0 0 5 0V3"/><path d="M10.5 11.4V21"/><path d="M17.4 21V3c1.9 2 1.9 6.4 0 8.4"/>',
    moto: '<circle cx="5.6" cy="16.4" r="3.1"/><circle cx="18.4" cy="16.4" r="3.1"/><path d="M5.6 16.4 9.2 9h4.4l3.4 7.4"/><path d="M9.2 9h5.2"/>',
    trophy: '<path d="M8.2 4h7.6v3.6a3.8 3.8 0 0 1-7.6 0z"/><path d="M8.2 5.2H5.4v1.6a3 3 0 0 0 3 3"/><path d="M15.8 5.2h2.8v1.6a3 3 0 0 1-3 3"/><path d="M12 11.4V15"/><path d="M8.8 20h6.4"/><path d="M10.4 15h3.2l.8 5h-4.8z"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
    tag: '<path d="M3.2 12.2 12 3.4h8.6v8.6l-8.8 8.8z"/><circle cx="16.4" cy="7.6" r="1.4"/>',
    cart: '<circle cx="9.6" cy="19.4" r="1.5"/><circle cx="17.6" cy="19.4" r="1.5"/><path d="M3 4h2.2l2.3 10.6h10.2L20 7.4H6"/>',
    bag: '<path d="M5 8.4h14V21H5z"/><path d="M8.8 8.4V6.6a3.2 3.2 0 0 1 6.4 0v1.8"/>',
    chart: '<path d="M5 20v-6.4M11 20V8M17 20v-9.6"/><path d="M3 20h18"/>',
    badge: '<circle cx="12" cy="12" r="8.4"/><path d="M8.4 12.4 10.8 15l4.8-5"/>',
    megaphone: '<path d="M4 10.2v3.6l9.6 4.4V5.8z"/><path d="M13.6 8.2a3.8 3.8 0 0 1 0 7.6"/><path d="M6.6 14.6V20h3v-4"/>',
    shield: '<path d="M12 3.2 19 6v6c0 4.2-2.9 7.2-7 8.8-4.1-1.6-7-4.6-7-8.8V6z"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
    help: '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.7.4-1.2.9-1.2 1.8"/><path d="M12 16.6v.4"/>',
    info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.4M12 7.6v.6"/>',
    userplus: '<circle cx="9.6" cy="8" r="3.6"/><path d="M3 20c.6-3.4 3.1-5.2 6.6-5.2 1.3 0 2.5.3 3.5.8"/><path d="M17.4 11.4v6M14.4 14.4h6"/>',
    logout: '<path d="M15 3.8h4.2V20H15"/><path d="M10.4 8 6.4 12l4 4"/><path d="M6.4 12h8.4"/>',
    trash: '<path d="M4 6.6h16"/><path d="M9.4 6.6V3.8h5.2v2.8"/><path d="M6.4 6.6 7.4 21h9.2l1-14.4"/>',
    chevR: '<path d="M9.4 4.8 16.6 12l-7.2 7.2"/>',
    chevL: '<path d="M14.6 4.8 7.4 12l7.2 7.2"/>',
    heart: '<path d="M12 20.4S3.6 15.2 3.6 9.8a4.6 4.6 0 0 1 8.4-2.7 4.6 4.6 0 0 1 8.4 2.7c0 5.4-8.4 10.6-8.4 10.6z"/>',
    comment: '<path d="M4 4.8h16v11H9.6L4 20.4z"/>',
    bookmark: '<path d="M6.4 3.4h11.2V21L12 17.2 6.4 21z"/>',
    share: '<path d="M12 16.4V3.6"/><path d="M8 7.6 12 3.6l4 4"/><path d="M4.4 14.4V21h15.2v-6.6"/>',
    mute: '<path d="M4 9.4h3.6L12 5.6v12.8L7.6 14.6H4z"/><path d="M16 9.2l4.4 5.6M20.4 9.2 16 14.8"/>',
    volume: '<path d="M4 9.4h3.6L12 5.6v12.8L7.6 14.6H4z"/><path d="M15.6 9.2a4 4 0 0 1 0 5.6"/><path d="M18 6.6a7.4 7.4 0 0 1 0 10.8"/>',
    image: '<rect x="3.4" y="4.6" width="17.2" height="14.8" rx="3"/><circle cx="8.6" cy="9.6" r="1.5"/><path d="M3.8 16.4 8.8 12l3.6 3.2 3-2.4 4.6 4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    send: '<path d="M3.6 12 21 3.6l-6.6 16.8-3-6.6z"/><path d="M11.4 13.8 21 3.6"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3.2 2"/>',
    text: '<path d="M5 5.4h14"/><path d="M12 5.4V20"/>',
    live: '<circle cx="12" cy="12" r="2.4"/><path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8"/><path d="M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4"/>',
    check: '<path d="M4.8 12.4 9.2 16.8 19.2 6.8"/>',
    play: '<path d="M8 5.4 18.6 12 8 18.6z" fill="currentColor" stroke="none"/>',
    dots: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    desktop: '<rect x="3" y="4.6" width="18" height="12" rx="2"/><path d="M9 20.4h6M12 16.6v3.8"/>',
    camera: '<path d="M3.4 8.4h4l1.6-2.4h6l1.6 2.4h4V19H3.4z"/><circle cx="12" cy="13.4" r="3.4"/>',
    lock: '<rect x="4.6" y="10" width="14.8" height="10.6" rx="3"/><path d="M8.4 10V7.8a3.6 3.6 0 0 1 7.2 0V10"/>',
    wallet: '<rect x="3.4" y="6" width="17.2" height="13" rx="3"/><path d="M3.4 10h17.2"/><circle cx="17" cy="14.6" r="1.2"/>',
    flag: '<path d="M6 21V3.6h11l-2 4 2 4H6"/>',
    group: '<circle cx="8.4" cy="8.6" r="3"/><circle cx="16.4" cy="9.6" r="2.4"/><path d="M2.8 19c.5-3 2.7-4.6 5.6-4.6s5.1 1.6 5.6 4.6"/><path d="M15 14.6c2.2.2 3.7 1.7 4.2 4.4"/>'
  };
  PM.ico = function (name, cls) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="' + (cls || "") + '" aria-hidden="true">' + (ICONS[name] || "") + "</svg>";
  };

  /* ---------------- avatars illustrés ---------------- */
  var SKINS = ["#7c4a2d", "#8d5a34", "#6d3d22", "#a06b42", "#5e3520"];
  var SHIRTS = ["#e23b3b", "#1e3bf0", "#046b5c", "#f5b301", "#5b3fd6", "#dd2f86", "#0c8f76"];
  var BGS = ["#c9d4ff", "#ffd9a8", "#c8efe4", "#ffc7d9", "#d8d2ff", "#fff0b8", "#cfe3ff"];
  var HAIRS = ["#1b1310", "#2a1a12", "#120c09"];

  PM.avatar = function (p, size) {
    p = p || {};
    size = size || 44;
    if (p.photo) {
      return '<img class="avatar" width="' + size + '" height="' + size + '" src="' + PM.esc(p.photo) + '" alt="" loading="lazy">';
    }
    var seed = PM.hash(p.id || p.name || "x");
    var skin = p.skin || SKINS[seed % SKINS.length];
    var shirt = p.shirt || SHIRTS[(seed >> 3) % SHIRTS.length];
    var bg = p.bg || BGS[(seed >> 6) % BGS.length];
    var style = p.hair || ["bun", "afro", "wrap", "cap", "short"][(seed >> 9) % 5];
    var hc = p.hairColor || HAIRS[(seed >> 12) % HAIRS.length];
    var wrap = p.wrapColor || SHIRTS[(seed >> 14) % SHIRTS.length];
    var s = '<svg class="avatar" width="' + size + '" height="' + size + '" viewBox="0 0 100 100" aria-hidden="true">' +
      '<rect width="100" height="100" rx="50" fill="' + bg + '"/>';
    if (style === "afro") s += '<circle cx="50" cy="40" r="27" fill="' + hc + '"/>';
    s += '<path d="M17 100c0-15 15-24 33-24s33 9 33 24z" fill="' + shirt + '"/>' +
      '<rect x="42" y="56" width="16" height="15" rx="7" fill="' + skin + '"/>' +
      '<circle cx="50" cy="45" r="19" fill="' + skin + '"/>';
    if (style === "bun") s += '<circle cx="50" cy="20" r="9" fill="' + hc + '"/><path d="M31 44c0-12 8-20 19-20s19 8 19 20c-4-6-10-8-19-8s-15 2-19 8z" fill="' + hc + '"/>';
    if (style === "short") s += '<path d="M31 44c0-12 8-20 19-20s19 8 19 20c-5-7-11-9-19-9s-14 2-19 9z" fill="' + hc + '"/>';
    if (style === "afro") s += '<path d="M33 42c0-10 7-16 17-16s17 6 17 16c-4-5-10-7-17-7s-13 2-17 7z" fill="' + hc + '"/>';
    if (style === "wrap") s += '<path d="M30 40c2-13 10-19 20-19s18 6 20 19c-6-4-13-6-20-6s-14 2-20 6z" fill="' + wrap + '"/><rect x="27" y="35" width="46" height="6" rx="3" fill="' + wrap + '"/>';
    if (style === "cap") s += '<path d="M31 40c1-11 9-18 19-18s18 7 19 18z" fill="' + wrap + '"/><rect x="27" y="37" width="49" height="5" rx="2.5" fill="' + wrap + '"/>';
    s += '<circle cx="43" cy="45.5" r="1.9" fill="#1b1310"/><circle cx="57" cy="45.5" r="1.9" fill="#1b1310"/>' +
      '<path d="M43.5 53.5c3.5 3 9.5 3 13 0" stroke="#1b1310" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    return s + "</svg>";
  };

  /* ---------------- illustrations ---------------- */
  var PALS = [
    { bg: "#1e3bf0", sun: "#f5b301", dark: "#0b1b46", alt: "#e23b3b" },
    { bg: "#0b1b46", sun: "#f6e7c1", dark: "#1e3bf0", alt: "#f5b301" },
    { bg: "#046b5c", sun: "#ffd24a", dark: "#063a31", alt: "#e23b3b" },
    { bg: "#dd2f86", sun: "#ffd24a", dark: "#4a0f2b", alt: "#1e3bf0" },
    { bg: "#f5b301", sun: "#fff3c4", dark: "#8a6200", alt: "#d42a1e" },
    { bg: "#5b3fd6", sun: "#ffd24a", dark: "#22124f", alt: "#f5b301" }
  ];

  function figure(x, y, s, color, arms) {
    var a = arms
      ? '<path d="M' + (x - s * 0.5) + " " + (y - s * 0.7) + "L" + (x - s * 1.15) + " " + (y - s * 1.5) + '" stroke="' + color + '" stroke-width="' + (s * 0.22) + '" stroke-linecap="round"/>' +
        '<path d="M' + (x + s * 0.5) + " " + (y - s * 0.7) + "L" + (x + s * 1.15) + " " + (y - s * 1.5) + '" stroke="' + color + '" stroke-width="' + (s * 0.22) + '" stroke-linecap="round"/>'
      : '<path d="M' + (x - s * 0.5) + " " + (y - s * 0.6) + "L" + (x - s * 0.75) + " " + y + '" stroke="' + color + '" stroke-width="' + (s * 0.2) + '" stroke-linecap="round"/>' +
        '<path d="M' + (x + s * 0.5) + " " + (y - s * 0.6) + "L" + (x + s * 0.75) + " " + y + '" stroke="' + color + '" stroke-width="' + (s * 0.2) + '" stroke-linecap="round"/>';
    return "<g>" + a +
      '<path d="M' + (x - s * 0.5) + " " + (y - s * 0.72) + " L" + (x - s * 0.4) + " " + (y - s * 0.05) + " L" + (x + s * 0.4) + " " + (y - s * 0.05) + " L" + (x + s * 0.5) + " " + (y - s * 0.72) + 'z" fill="' + color + '"/>' +
      '<circle cx="' + x + '" cy="' + (y - s * 0.95) + '" r="' + (s * 0.24) + '" fill="' + color + '"/></g>';
  }

  PM.art = function (kind, seed, w, h) {
    seed = seed == null ? 1 : seed;
    w = w || 400; h = h || 300;
    var p = PALS[seed % PALS.length];
    var out = '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="' + w + '" height="' + h + '" fill="' + p.bg + '"/>';
    if (kind === "dance") {
      out += '<circle cx="' + w / 2 + '" cy="' + h * 0.46 + '" r="' + h * 0.34 + '" fill="' + p.sun + '"/>' +
        figure(w * 0.5, h * 0.9, h * 0.42, p.dark, true) +
        figure(w * 0.24, h * 0.93, h * 0.33, p.alt, true) +
        figure(w * 0.76, h * 0.93, h * 0.33, p.alt, true) +
        '<rect x="0" y="' + h * 0.93 + '" width="' + w + '" height="' + h * 0.07 + '" fill="' + p.dark + '"/>';
    } else if (kind === "city") {
      out += '<circle cx="' + w * 0.78 + '" cy="' + h * 0.22 + '" r="' + h * 0.09 + '" fill="' + p.sun + '"/>';
      var bx = 18, i = 0;
      while (bx < w) {
        var bw = 42 + ((seed + i * 37) % 34), bh = 70 + ((seed + i * 53) % 110);
        out += '<rect x="' + bx + '" y="' + (h * 0.92 - bh) + '" width="' + bw + '" height="' + bh + '" fill="' + p.dark + '" opacity="' + (0.75 + (i % 3) * 0.1) + '"/>';
        for (var wy = h * 0.92 - bh + 12; wy < h * 0.9; wy += 22) {
          for (var wx = bx + 8; wx < bx + bw - 10; wx += 16) {
            out += '<rect x="' + wx + '" y="' + wy + '" width="7" height="8" fill="' + p.sun + '" opacity=".75"/>';
          }
        }
        bx += bw + 12; i++;
      }
      out += '<rect x="0" y="' + h * 0.92 + '" width="' + w + '" height="' + h * 0.08 + '" fill="' + p.alt + '"/>';
    } else if (kind === "food") {
      out += '<circle cx="' + w * 0.5 + '" cy="' + h * 0.34 + '" r="' + h * 0.22 + '" fill="' + p.sun + '" opacity=".9"/>' +
        '<rect x="0" y="' + h * 0.78 + '" width="' + w + '" height="' + h * 0.22 + '" fill="' + p.dark + '"/>' +
        '<path d="M' + w * 0.32 + " " + h * 0.56 + "h" + w * 0.36 + "l-" + w * 0.03 + " " + h * 0.18 + "h-" + w * 0.3 + 'z" fill="' + p.alt + '"/>' +
        '<rect x="' + w * 0.3 + '" y="' + h * 0.54 + '" width="' + w * 0.4 + '" height="10" rx="5" fill="' + p.alt + '"/>' +
        '<path d="M' + w * 0.44 + " " + h * 0.5 + 'c-10-16 10-20 0-34" stroke="#fff" stroke-width="5" fill="none" opacity=".85" stroke-linecap="round"/>' +
        '<path d="M' + w * 0.56 + " " + h * 0.5 + 'c-10-16 10-20 0-34" stroke="#fff" stroke-width="5" fill="none" opacity=".6" stroke-linecap="round"/>';
    } else if (kind === "market") {
      out += '<rect x="0" y="' + h * 0.55 + '" width="' + w + '" height="' + h * 0.45 + '" fill="' + p.dark + '"/>' +
        '<path d="M' + w * 0.1 + " " + h * 0.55 + "a" + w * 0.16 + " " + h * 0.16 + " 0 0 1 " + w * 0.32 + ' 0z" fill="' + p.alt + '"/>' +
        '<path d="M' + w * 0.45 + " " + h * 0.55 + "a" + w * 0.16 + " " + h * 0.16 + " 0 0 1 " + w * 0.32 + ' 0z" fill="' + p.sun + '"/>' +
        '<path d="M' + w * 0.1 + " " + h * 0.55 + "v" + h * 0.2 + 'M' + w * 0.42 + " " + h * 0.55 + "v" + h * 0.2 + 'M' + w * 0.45 + " " + h * 0.55 + "v" + h * 0.2 + 'M' + w * 0.77 + " " + h * 0.55 + "v" + h * 0.2 + '" stroke="#fff" stroke-width="4" opacity=".7"/>' +
        '<circle cx="' + w * 0.22 + '" cy="' + h * 0.62 + '" r="' + h * 0.05 + '" fill="' + p.sun + '"/>' +
        '<circle cx="' + w * 0.59 + '" cy="' + h * 0.63 + '" r="' + h * 0.05 + '" fill="' + p.alt + '"/>' +
        '<rect x="0" y="' + h * 0.86 + '" width="' + w + '" height="' + h * 0.14 + '" fill="' + p.alt + '" opacity=".55"/>';
    } else if (kind === "style") {
      out += '<circle cx="' + w * 0.5 + '" cy="' + h * 0.4 + '" r="' + h * 0.3 + '" fill="' + p.sun + '"/>' +
        figure(w * 0.5, h * 0.88, h * 0.5, p.dark, false) +
        '<path d="M0 ' + h * 0.72 + "h" + w + 'v10H0z" fill="#fff" opacity=".35"/>' +
        '<path d="M0 ' + h * 0.82 + "h" + w + 'v6H0z" fill="#fff" opacity=".2"/>' +
        '<rect x="0" y="' + h * 0.95 + '" width="' + w + '" height="' + h * 0.05 + '" fill="' + p.alt + '"/>';
    } else if (kind === "ride") {
      out += '<circle cx="' + w * 0.72 + '" cy="' + h * 0.24 + '" r="' + h * 0.11 + '" fill="' + p.sun + '"/>' +
        '<rect x="0" y="' + h * 0.66 + '" width="' + w + '" height="' + h * 0.34 + '" fill="' + p.dark + '"/>' +
        '<rect x="' + w * 0.16 + '" y="' + h * 0.52 + '" width="' + w * 0.46 + '" height="' + h * 0.16 + '" rx="14" fill="' + p.sun + '"/>' +
        '<rect x="' + w * 0.24 + '" y="' + h * 0.44 + '" width="' + w * 0.28 + '" height="' + h * 0.1 + '" rx="10" fill="' + p.sun + '"/>' +
        '<circle cx="' + w * 0.28 + '" cy="' + h * 0.7 + '" r="' + h * 0.07 + '" fill="' + p.alt + '"/>' +
        '<circle cx="' + w * 0.62 + '" cy="' + h * 0.7 + '" r="' + h * 0.07 + '" fill="' + p.alt + '"/>' +
        '<path d="M0 ' + h * 0.86 + "h" + w + '" stroke="#fff" stroke-width="6" stroke-dasharray="26 22" opacity=".7"/>';
    } else {
      out += '<circle cx="' + w * 0.5 + '" cy="' + h * 0.45 + '" r="' + h * 0.3 + '" fill="' + p.sun + '"/>' +
        figure(w * 0.5, h * 0.9, h * 0.4, p.dark, true);
    }
    return out + "</svg>";
  };

  /* ---------------- données de départ ---------------- */
  var SEED = {
    me: {
      id: "me", name: "Aline M.", handle: "aline.mk",
      bio: "Je partage Kin au quotidien.", birth: "12 avril 1998",
      phone: "081 000 00 00", city: "Kinshasa", followers: 1286, following: 3, likes: 9430
    },
    people: [
      { id: "grace", name: "Grâce Mbuyi", handle: "grace.mbuyi", commune: "Bandalungwa", online: true, hair: "bun", i: 3 },
      { id: "patrick", name: "Patrick Ilunga", handle: "patrick.ilunga", commune: "Ngaba", online: true, hair: "short", i: 0 },
      { id: "merveille", name: "Merveille Kanku", handle: "merveille.kanku", commune: "Matonge", online: true, hair: "wrap", wrapColor: "#f5b301", i: 4 },
      { id: "nadine", name: "Nadine Tshala", handle: "nadine.tshala", commune: "Bandalungwa", online: true, hair: "bun", i: 2 },
      { id: "sarah", name: "Sarah Nsimba", handle: "sarah.nsimba", commune: "Limete", online: true, hair: "afro", i: 5 },
      { id: "christian", name: "Christian Mavungu", handle: "christian.mav", commune: "Matonge", online: false, hair: "cap", wrapColor: "#e23b3b", i: 1 }
    ],
    posts: [
      { id: "p1", by: "nadine", kind: "dish", sponsored: true, title: "Poulet braisé, riz et pondu",
        text: "Poulet braisé, riz et pondu. Livraison à Bandalungwa et alentours.",
        price: 12000, likes: 326, comments: 12, shares: 5, art: "food", seed: 3, when: "Sponsorisé · Bandalungwa" },
      { id: "p2", by: "grace", kind: "reel", text: "On répète pour le défi Pagne en fête. Qui nous rejoint samedi ?",
        likes: 1840, comments: 3, shares: 21, art: "dance", seed: 1, when: "Bandalungwa · il y a 2 h" },
      { id: "p3", by: "christian", kind: "product", title: "Ensemble Lipopo",
        text: "Collection Lipopo, 5 pièces en pagne. Atelier à Matonge, retouches offertes.",
        price: 45000, likes: 214, comments: 18, shares: 9, art: "style", seed: 5, when: "Matonge · il y a 3 h" },
      { id: "p4", by: "merveille", kind: "dish", title: "Madesu + plantain",
        text: "Madesu ya bana + plantain, prêt en 25 minutes. Livraison Matonge et Kalamu.",
        price: 7500, likes: 158, comments: 6, shares: 4, art: "food", seed: 4, when: "Matonge · il y a 4 h" },
      { id: "p5", by: "sarah", kind: "photo", text: "Ciel de Kin ce matin, depuis le fleuve.",
        likes: 412, comments: 9, shares: 7, art: "city", seed: 1, when: "Limete · il y a 5 h" },
      { id: "p6", by: "patrick", kind: "ride", title: "Course Ngaba → Centenaire",
        text: "Nouveau trajet : Rond-point Ngaba → Gare du Centenaire. 3 500 FC, casque fourni.",
        price: 3500, likes: 96, comments: 2, shares: 3, art: "ride", seed: 2, when: "Ngaba · il y a 6 h" }
    ],
    stories: [
      { id: "s1", by: "grace", caption: "Défi Pagne en fête", art: "dance", seed: 1 },
      { id: "s2", by: "nadine", caption: "Poulet braisé du jour", art: "food", seed: 3 },
      { id: "s3", by: "christian", caption: "Atelier Lipopo", art: "style", seed: 5 },
      { id: "s4", by: "patrick", caption: "Ngaba → Gombe", art: "ride", seed: 2 }
    ],
    reels: [
      { id: "r1", by: "grace", caption: "On répète pour le défi Pagne en fête. Qui nous rejoint samedi ?", sound: "Son original de Grâce", likes: 1840, comments: 3, art: "dance", seed: 1 },
      { id: "r2", by: "nadine", caption: "Poulet braisé : la marinade en 20 secondes. Livraison Bandalungwa.", sound: "Son original de Nadine", likes: 932, comments: 41, art: "food", seed: 3 },
      { id: "r3", by: "merveille", caption: "Liboke de poisson au marché de Matonge. 15 000 FC la commande.", sound: "Son original de Merveille", likes: 512, comments: 12, art: "market", seed: 5 },
      { id: "r4", by: "patrick", caption: "Ngaba → Gare du Centenaire en 14 minutes. Casque obligatoire.", sound: "Son original de Patrick", likes: 208, comments: 6, art: "ride", seed: 2 }
    ],
    products: [
      { id: "pr1", name: "Pagne wax 6 yards", price: 18000, seller: "Mama Bijou", commune: "Marché de la Liberté", art: "market", seed: 2, cat: "Tissu" },
      { id: "pr2", name: "Sandales en cuir", price: 25000, seller: "Atelier Lipopo", commune: "Matonge", art: "style", seed: 5, cat: "Chaussures" },
      { id: "pr3", name: "Sac à main (cuir)", price: 32000, seller: "Sarah Nsimba", commune: "Limete", art: "style", seed: 3, cat: "Accessoires" },
      { id: "pr4", name: "Tecno Spark 20", price: 95000, seller: "Kin Phone", commune: "Gombe", art: "city", seed: 1, cat: "Téléphone" },
      { id: "pr5", name: "Riz parfumé 25 kg", price: 42000, seller: "Dépôt Bandal", commune: "Bandalungwa", art: "market", seed: 4, cat: "Alimentation" },
      { id: "pr6", name: "Savon Okapi ×6", price: 9000, seller: "Dépôt Bandal", commune: "Bandalungwa", art: "market", seed: 1, cat: "Maison" }
    ],
    dishes: [
      { id: "d1", name: "Poulet braisé + pondu", price: 12000, seller: "Nadine Tshala", commune: "Bandalungwa", prep: "35 min", art: "food", seed: 3 },
      { id: "d2", name: "Madesu + plantain", price: 7500, seller: "Merveille Kanku", commune: "Matonge", prep: "25 min", art: "food", seed: 4 },
      { id: "d3", name: "Liboke de poisson", price: 15000, seller: "Merveille Kanku", commune: "Matonge", prep: "40 min", art: "market", seed: 5 },
      { id: "d4", name: "Chikwange + saka-saka", price: 6000, seller: "Nadine Tshala", commune: "Bandalungwa", prep: "20 min", art: "food", seed: 1 }
    ],
    rides: [
      { id: "rt1", from: "Bandalungwa", to: "Gombe", price: 5000, min: 22 },
      { id: "rt2", from: "Ngaba", to: "Gare du Centenaire", price: 3500, min: 14 },
      { id: "rt3", from: "Matonge", to: "Limete", price: 4500, min: 18 },
      { id: "rt4", from: "Lemba", to: "Aéroport de N'djili", price: 12000, min: 41 }
    ],
    challenges: [
      { id: "c1", name: "Pagne en fête", prize: "50 000 FC", ends: "samedi", joined: 2140, art: "dance", seed: 1 },
      { id: "c2", name: "Meilleur liboke", prize: "30 000 FC", ends: "dimanche", joined: 860, art: "food", seed: 3 },
      { id: "c3", name: "Danse ndombolo", prize: "25 000 FC", ends: "vendredi", joined: 1320, art: "dance", seed: 5 },
      { id: "c4", name: "Vitrine du mois", prize: "100 000 FC", ends: "30 jours", joined: 430, art: "style", seed: 2 }
    ],
    videos: [
      { id: "v1", title: "Marché de la Liberté", views: 2140, art: "market", seed: 2 },
      { id: "v2", title: "Kin la nuit", views: 1320, art: "city", seed: 1 },
      { id: "v3", title: "Répétition Pagne en fête", views: 4870, art: "dance", seed: 1 }
    ],
    photos: [
      { id: "ph1", title: "Fleuve", art: "city", seed: 4 },
      { id: "ph2", title: "Pagne", art: "market", seed: 2 },
      { id: "ph3", title: "Atelier", art: "style", seed: 5 }
    ],
    threads: {
      grace: { unread: 1, messages: [
        { by: "grace", text: "À 15 h, à Bandal. Prends ton pagne 🎽", t: "20:44" },
        { by: "grace", text: "On répète devant la parcelle de Mama Bijou.", t: "20:45" }
      ] },
      patrick: { unread: 0, messages: [
        { by: "patrick", text: "Je passe te prendre à 14 h 30 ?", t: "16:30" },
        { by: "me", text: "Bien reçu, à dimanche.", t: "16:34" }
      ] },
      merveille: { unread: 1, messages: [
        { by: "merveille", text: "Oui, elle est prête. Livraison demain matin à Matonge.", t: "18:10" }
      ] },
      nadine: { unread: 0, messages: [{ by: "me", text: "Merci Nadine !", t: "12:21" }] },
      sarah: { unread: 0, messages: [
        { by: "me", text: "Superbe photo.", t: "Hier" },
        { by: "sarah", text: "Merci 🙏 c'est le fleuve à 6 h.", t: "Hier" }
      ] }
    },
    calls: [
      { id: "ca1", by: "grace", mode: "video", dir: "in", t: "19:12" },
      { id: "ca2", by: "merveille", mode: "audio", dir: "out", t: "17:40" },
      { id: "ca3", by: "patrick", mode: "audio", dir: "missed", t: "14:03" }
    ],
    notifications: [
      { id: "n1", by: "grace", type: "like", text: "a aimé ta vidéo « Répétition Pagne en fête »", t: "il y a 12 min" },
      { id: "n2", by: "patrick", type: "comment", text: "a commenté : « On se retrouve à Ngaba à 14 h »", t: "il y a 48 min" },
      { id: "n3", by: "sarah", type: "follow", text: "a commencé à te suivre", t: "il y a 2 h" },
      { id: "n4", by: "merveille", type: "order", text: "a commandé Liboke de poisson (15 000 FC)", t: "il y a 3 h" }
    ],
    groups: [
      { id: "g1", name: "Danse Kin", members: 2410, art: "dance", seed: 1, joined: false },
      { id: "g2", name: "Cuisine congolaise", members: 5820, art: "food", seed: 3, joined: true },
      { id: "g3", name: "Moto Kinshasa", members: 1340, art: "ride", seed: 2, joined: false }
    ],
    lives: [
      { id: "l1", by: "merveille", title: "Liboke en direct du marché", viewers: 214, art: "food", seed: 3 },
      { id: "l2", by: "patrick", title: "Ngaba → Gombe, on part maintenant", viewers: 88, art: "ride", seed: 2 }
    ],
    communes: [
      { name: "Limete", n: 3240 }, { name: "Lemba", n: 2980 }, { name: "Ngaliema", n: 2710 },
      { name: "Masina", n: 2450 }, { name: "Gombe", n: 1960 }, { name: "Bandalungwa", n: 1720 }
    ],
    stats: {
      views14: [12, 16, 14, 22, 34, 30, 18, 22, 28, 36, 44, 58, 66, 52],
      traffic14: [10, 12, 11, 16, 20, 26, 30, 18, 22, 24, 28, 34, 42, 56],
      signups: 18460, online: 1313, today: 214, week: 1530, men: 9870, women: 8590,
      launchVisits: 5485, launchSignups: 214, launchOnline: 180, launchToday: 48, launchWeek: 320,
      ads: 126, meals: 2310, rides: 4180, marketSales: 1920,
      revenue: { ads: 1840000, meals: 2540000, rides: 1460000 }
    },
    settings: {
      font: 1, lang: "fr",
      notif: { all: true, likes: true, comments: true, followers: true, groups: true, sound: true, vib: true }
    },
    profile: { pro: false, pageName: "", pagePhone: "" },
    campaigns: [], likes: [], saves: [],
    follows: ["grace", "merveille"],
    orders: [], sales: [], cart: [], joined: []
  };

  /* ---------------- persistance ---------------- */
  var LS_KEY = "promixte.v1";
  var memoryStore = null;

  function migrate(d) {
    var base = PM.clone(SEED);
    Object.keys(base).forEach(function (k) { if (d[k] === undefined) d[k] = base[k]; });
    d.settings = Object.assign({}, base.settings, d.settings || {});
    d.settings.notif = Object.assign({}, base.settings.notif, (d.settings || {}).notif || {});
    d.profile = Object.assign({}, base.profile, d.profile || {});
    d.stats = Object.assign({}, base.stats, d.stats || {});
    d.stats.revenue = Object.assign({}, base.stats.revenue, (d.stats || {}).revenue || {});
    ["likes", "saves", "follows", "orders", "cart", "joined", "campaigns"].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    return d;
  }

  var db;
  try {
    var raw = window.localStorage.getItem(LS_KEY);
    db = raw ? migrate(JSON.parse(raw)) : PM.clone(SEED);
  } catch (e) {
    db = PM.clone(SEED);
  }

  function save() {
    try { window.localStorage.setItem(LS_KEY, JSON.stringify(db)); }
    catch (e) { memoryStore = JSON.stringify(db); }
  }
  function resetDb() {
    db = PM.clone(SEED);
    save();
  }

  var ui = {
    screen: "home", params: {}, stack: [], reelTab: "foryou", profileTab: "videos",
    ordersTab: "orders", patronTab: "overview", patronSeg: "live",
    callMode: "audio", query: "", muted: true, commentFor: null, story: null, pick: null
  };

  /* ---------------- traductions ---------------- */
  var DICT = {
    en: {
      "Accueil": "Home", "Vidéos": "Videos", "Publier": "Publish", "Appels": "Calls", "Profil": "Profile",
      "Parcours": "Tour", "Amis, vidéos, produits, groupes": "Friends, videos, products, groups",
      "Marché": "Market", "Manger": "Food", "Défis": "Challenges", "Ma story": "My story",
      "Messages": "Messages", "Notifications": "Notifications", "Groupes": "Groups", "Recherche": "Search",
      "Live": "Live", "Photos": "Photos", "Story": "Story", "Services": "Services", "Compte": "Account",
      "Défi": "Challenge", "Nourriture": "Food", "Localisation": "Location", "Vendre": "Sell",
      "Commander": "Order", "Commandes": "Orders", "Tableau": "Dashboard", "Pages pro": "Pro pages",
      "Publicité": "Advertising", "Patron": "Owner space", "Paramètres": "Settings", "Politique": "Policy",
      "Aide": "Help", "À propos": "About", "Ajouter un autre compte": "Add another account",
      "Se déconnecter": "Log out", "Supprimer le compte": "Delete account",
      "Mon compte": "My account", "Modifier": "Edit", "Tableau de bord": "Dashboard",
      "Passer en compte professionnel": "Switch to business account",
      "Statistiques, pubs et bouton Contacter": "Insights, ads and Contact button",
      "Naissance": "Birthday", "Téléphone": "Phone", "Ville": "City", "Publications": "Posts",
      "Followers": "Followers", "Suivi": "Following", "J'aime": "Likes",
      "Mes vidéos": "My videos", "Mes commandes": "My orders", "Mes ventes": "My sales",
      "Commandes et ventes": "Orders and sales", "Gagné": "Earned", "Ventes": "Sales",
      "Voir le Marché": "Browse the Market", "Vue d'ensemble": "Overview", "Personnes": "People",
      "Contenus": "Content", "Exemple après 3 mois": "Example after 3 months", "Jour du lancement": "Launch day",
      "Argent du patron": "Owner money", "Publicités": "Ads", "Repas (10 %)": "Meals (10 %)",
      "Moto et taxi (10 %)": "Moto and taxi (10 %)", "Trafic des 14 derniers jours": "Traffic, last 14 days",
      "Où vont les gens": "Where people go", "Inscrits": "Sign-ups", "En ligne": "Online",
      "Aujourd'hui": "Today", "Cette semaine": "This week", "Hommes": "Men", "Femmes": "Women",
      "Inscrits par commune": "Sign-ups by commune", "Pubs payées": "Paid ads", "Courses": "Rides",
      "Ventes Marché": "Market sales", "Il y a 14 jours": "14 days ago",
      "Interactions": "Interactions", "Partages": "Shares", "Mes activités": "My activity",
      "Lives": "Lives", "Vues": "Views", "Toutes": "All", "Likes": "Likes", "Commentaires": "Comments",
      "Nouveaux followers": "New followers", "Son": "Sound", "Vibration": "Vibration",
      "Langue du menu": "Menu language", "Petit": "Small", "Normal": "Normal", "Grand": "Large",
      "Modifier mon profil, mon numéro, ma date de naissance": "Edit my profile, number, birthday",
      "Changer le mot de passe": "Change password", "Politique de confidentialité": "Privacy policy",
      "Supprimer mon compte": "Delete my account", "Mot de passe": "Password",
      "Texte": "Text", "Produit": "Product", "Groupe": "Group", "Plat": "Dish",
      "Simuler un appel entrant": "Simulate an incoming call", "Appels récents": "Recent calls",
      "Mes amis": "My friends", "Audio": "Audio", "Vidéo": "Video",
      "Envoyer": "Send", "Enregistrées": "Saved", "Aimées": "Liked", "Abonnements": "Following",
      "Pour toi": "For you", "Partager": "Share",
      "Retour": "Back", "Fermer": "Close", "Annuler": "Cancel", "Confirmer": "Confirm",
      "Publier la story": "Publish story", "Ajouter au panier": "Add to cart", "Panier": "Cart",
      "Total": "Total", "Valider la commande": "Place order", "Payer à la livraison": "Pay on delivery",
      "Demander une course": "Request a ride", "Prix estimé": "Estimated price",
      "Choisir cette course": "Choose this ride", "Rejoindre": "Join", "Rejoint": "Joined",
      "En direct": "Live", "Voir": "View", "Tout marquer comme lu": "Mark all as read",
      "Écrire un message": "Write a message", "Créer une page pro": "Create a pro page",
      "Lancer la campagne": "Launch campaign", "Budget": "Budget", "Titre": "Title",
      "Description": "Description", "Nom": "Name", "Prix": "Price", "Catégorie": "Category",
      "Enregistrer": "Save", "Publier maintenant": "Publish now", "Filtrer": "Filter", "Suivre": "Follow", "Ne plus suivre": "Unfollow", "Message": "Message", "En ligne": "Online", "Hors ligne": "Offline", "Appel manqué": "Missed call", "Reçu": "Received", "Émis": "Outgoing", "vidéo": "video", "Commandes et ventes": "Orders and sales", "Prêt en": "Ready in", "articles et plats en ligne": "items online", "articles": "items", "article(s)": "item(s)", "Panier vide": "Empty cart", "Sois le premier à commenter.": "Be the first to comment.",
      "Aucun résultat": "No result", "Tout": "All", "Repas": "Meals", "Courses ": "Rides",
      "Mes paiements": "My payments", "Livraison": "Delivery", "Retrait": "Pickup",
      "Ce mois-ci": "This month", "Tous": "All", "Aujourd'hui ": "Today"
    },
    sw: {
      "Accueil": "Nyumbani", "Vidéos": "Video", "Publier": "Chapisha", "Appels": "Simu", "Profil": "Wasifu",
      "Parcours": "Ziara", "Marché": "Soko", "Manger": "Chakula", "Moto": "Pikipiki", "Défis": "Mashindano",
      "Messages": "Ujumbe", "Notifications": "Arifa", "Groupes": "Vikundi", "Recherche": "Tafuta",
      "Live": "Moja kwa moja", "Photos": "Picha", "Story": "Hadithi", "Services": "Huduma", "Compte": "Akaunti",
      "Localisation": "Mahali", "Vendre": "Uza", "Commander": "Agiza", "Commandes": "Maagizo",
      "Tableau": "Dashibodi", "Publicité": "Matangazo", "Paramètres": "Mipangilio", "Aide": "Msaada",
      "À propos": "Kuhusu", "Se déconnecter": "Toka", "Mon compte": "Akaunti yangu", "Modifier": "Badilisha",
      "Tableau de bord": "Dashibodi", "Naissance": "Kuzaliwa", "Téléphone": "Simu", "Ville": "Mji",
      "Publications": "Machapisho", "Followers": "Wafuasi", "Suivi": "Unafuatilia", "J'aime": "Napenda",
      "Mes vidéos": "Video zangu", "Mes commandes": "Maagizo yangu", "Mes ventes": "Mauzo yangu",
      "Ventes": "Mauzo", "Vue d'ensemble": "Muhtasari", "Personnes": "Watu", "Contenus": "Maudhui",
      "Argent du patron": "Pesa ya mmiliki", "Aujourd'hui": "Leo", "Cette semaine": "Wiki hii",
      "Hommes": "Wanaume", "Femmes": "Wanawake", "Inscrits": "Waliojiandikisha", "En ligne": "Mtandaoni",
      "Toutes": "Zote", "Likes": "Napenda", "Commentaires": "Maoni", "Envoyer": "Tuma", "Partager": "Shiriki",
      "Retour": "Rudi", "Fermer": "Funga", "Annuler": "Ghairi", "Confirmer": "Thibitisha", "Panier": "Kikapu",
      "Total": "Jumla", "Nom": "Jina", "Prix": "Bei", "Enregistrer": "Hifadhi", "Audio": "Sauti", "Vidéo": "Video"
    },
    ln: {
      "Accueil": "Ndako", "Vidéos": "Bavideo", "Publier": "Bimisa", "Appels": "Babengi", "Profil": "Profil",
      "Parcours": "Mobembo", "Marché": "Zando", "Manger": "Biléi", "Moto": "Moto", "Défis": "Makambo",
      "Messages": "Nsango", "Notifications": "Basango", "Groupes": "Bikópo", "Recherche": "Koluka",
      "Photos": "Bafɔtɔ", "Services": "Misala", "Compte": "Konte", "Vendre": "Tɛ́kɛ", "Commandes": "Mabonza",
      "Paramètres": "Mibeko", "Aide": "Lisalisi", "Se déconnecter": "Kobima", "Mon compte": "Konte na ngai",
      "Modifier": "Kobongisa", "Naissance": "Mbotama", "Téléphone": "Telefone", "Ville": "Engumba",
      "Publications": "Makomi", "Followers": "Balandi", "J'aime": "Nalingi", "Mes vidéos": "Bavideo na ngai",
      "Ventes": "Matɛ́kɛ", "Personnes": "Bato", "Aujourd'hui": "Lelo", "Hommes": "Mibali", "Femmes": "Basí",
      "En ligne": "Na nzela", "Toutes": "Nyonso", "Envoyer": "Tinda", "Partager": "Kabola", "Retour": "Kozonga",
      "Fermer": "Kokanga", "Annuler": "Kotika", "Panier": "Kikapu", "Total": "Nyonso", "Nom": "Nkombo", "Prix": "Ntalo"
    }
  };

  function L(text) {
    var lang = db.settings.lang;
    if (!lang || lang === "fr") return text;
    var d = DICT[lang];
    if (!d) return text;
    return d[text] !== undefined ? d[text] : text;
  }

  function applyLanguage(root) {
    if (!db.settings.lang || db.settings.lang === "fr") return;
    var dict = DICT[db.settings.lang];
    if (!dict) return;
    root = root || document.body;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var raw = node.nodeValue, key = raw.trim();
      if (!key || !dict[key]) return;
      if (node.parentNode && /^(SCRIPT|STYLE)$/.test(node.parentNode.nodeName)) return;
      node.nodeValue = raw.replace(key, dict[key]);
    });
    PM.$$("[placeholder]", root).forEach(function (el) {
      var key = el.getAttribute("placeholder");
      if (dict[key]) el.setAttribute("placeholder", dict[key]);
    });
  }

  /* ---------------- accès données ---------------- */
  function person(id) {
    if (id === "me" || (db.me && id === db.me.id)) return db.me;
    for (var i = 0; i < db.people.length; i++) if (db.people[i].id === id) return db.people[i];
    return { id: id, name: "Compte", handle: "compte", commune: "" };
  }
  function isLiked(id) { return db.likes.indexOf(id) > -1; }
  function isSaved(id) { return db.saves.indexOf(id) > -1; }
  function isFollowing(id) { return db.follows.indexOf(id) > -1; }
  function postById(id) {
    var all = db.posts.concat(db.reels);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function likeCount(p) { return p.likes + (isLiked(p.id) ? 1 : 0); }
  function unreadTotal() {
    return Object.keys(db.threads).reduce(function (s, k) { return s + (db.threads[k].unread || 0); }, 0);
  }
  function cartTotal() {
    return db.cart.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
  }
  function salesTotal() {
    var list = Array.isArray(db.sales) ? db.sales : db.orders.filter(function (o) { return o.seller === "me" || o.seller === db.me.name; });
    return list.reduce(function (s, o) { return s + o.amount; }, 0);
  }

  /* ---------------- exports ---------------- */
  PM.db = db;
  PM.ui = ui;
  PM.save = save;
  PM.resetDb = resetDb;
  PM.L = L;
  PM.applyLanguage = applyLanguage;
  PM.person = person;
  PM.isLiked = isLiked;
  PM.isSaved = isSaved;
  PM.isFollowing = isFollowing;
  PM.postById = postById;
  PM.likeCount = likeCount;
  PM.unreadTotal = unreadTotal;
  PM.cartTotal = cartTotal;
  PM.salesTotal = salesTotal;
  PM.SEED = SEED;
  PM.DICT = DICT;
  PM.storyById = function (id) {
    for (var i = 0; i < db.stories.length; i++) if (db.stories[i].id === id) return db.stories[i];
    return null;
  };
})();
