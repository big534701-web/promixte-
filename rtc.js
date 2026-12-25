/* ProMixte — appels audio/vidéo réels (WebRTC, signalisation HTTP).
   Nécessite HTTPS (ou localhost) pour la caméra et le micro.
   Si WebRTC est indisponible, l'appel simulé de l'application reste utilisé. */
(function () {
  "use strict";

  var PM = window.PM;
  if (!PM || !PM._actions) return;

  var supported = !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  PM.rtc = { supported: supported, active: false };
  if (!supported) return;

  var baseStart = PM._actions.startCall;
  var S = {
    pc: null, local: null, peer: null, mode: "audio", pending: [],
    lastId: 0, incoming: null, active: false, outgoing: false,
    polling: false, timer: null, muted: false, camOff: false
  };

  function token() {
    return (PM.cloud && PM.cloud.token) || (function () {
      try { return window.localStorage.getItem("promixte.token"); } catch (e) { return null; }
    })();
  }
  function headers() {
    return { "content-type": "application/json", authorization: "Bearer " + token() };
  }
  function toast(msg) { if (PM.toast) PM.toast(msg); else console.log(msg); }
  function person(id) { return PM.person(id); }

  function signal(to, type, data) {
    return fetch("/api/signal", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ to: to, type: type, data: data || null })
    }).catch(function () {});
  }
  function logCall(to, mode, dir) {
    return fetch("/api/calls", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ to: to, mode: mode, dir: dir })
    }).catch(function () {});
  }

  function makePC() {
    var pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    pc.onicecandidate = function (e) {
      if (e.candidate && S.peer) signal(S.peer, "ice", { candidate: e.candidate });
    };
    pc.ontrack = function (e) {
      var v = document.getElementById("rtcRemote");
      if (v && e.streams && e.streams[0]) v.srcObject = e.streams[0];
    };
    return pc;
  }

  async function getMedia(mode) {
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mode === "video" ? { facingMode: "user" } : false
    });
  }

  function drawActive(name, mode, hint) {
    PM.closeLayers();
    var html = '<div class="call-screen ' + (mode === "video" ? "" : "audio") + '">' +
      '<video id="rtcRemote" autoplay playsinline></video>' +
      '<div class="rtc-shade"></div>' +
      (mode === "video" ? '<video id="rtcLocal" class="rtc-local" autoplay playsinline muted></video>' : "") +
      '<div class="rtc-top" style="width:100%;text-align:center;padding-top:6px;color:#fff;font-size:.76rem;opacity:.8">' +
        (mode === "video" ? "Appel vidéo" : "Appel audio") + " · WebRTC</div>" +
      '<div class="who"><div class="big-ava">' + PM.avatar(person(S.peer), 132) + "</div>" +
        "<b>" + PM.esc(name) + "</b><span id='rtcTimer'>00:00</span></div>" +
      '<div class="rtc-hint">' + PM.esc(hint || "Connecté en pair-à-pair") + "</div>" +
      '<div class="controls">' +
        '<button class="call-ctl" data-rtc="mute">' + PM.ico("mute") + "</button>" +
        '<button class="call-ctl end" data-rtc="end">' + PM.ico("phone") + "</button>" +
        (mode === "video" ? '<button class="call-ctl" data-rtc="cam">' + PM.ico("camera") + "</button>" : '<button class="call-ctl" data-rtc="speaker">' + PM.ico("volume") + "</button>") +
      "</div></div>";
    PM.openLayer(html);
    bind();
    attachLocal();
    startTimer();
  }

  function drawIncoming(name, mode) {
    PM.closeLayers();
    var html = '<div class="call-screen ' + (mode === "video" ? "" : "audio") + '">' +
      '<div class="rtc-shade"></div>' +
      '<div class="rtc-top" style="width:100%;text-align:center;padding-top:6px;color:#fff;font-size:.76rem;opacity:.8">Appel entrant · ' +
        (mode === "video" ? "vidéo" : "audio") + "</div>" +
      '<div class="who"><div class="big-ava">' + PM.avatar(person(S.peer), 132) + "</div>" +
        "<b>" + PM.esc(name) + "</b><span>Sonnerie…</span></div>" +
      '<div class="rtc-hint">Appel chiffré de navigateur à navigateur</div>' +
      '<div class="controls">' +
        '<button class="call-ctl end" data-rtc="decline">' + PM.ico("phone") + "</button>" +
        '<button class="call-ctl accept" data-rtc="accept">' + PM.ico("phone") + "</button>" +
      "</div></div>";
    PM.openLayer(html);
    bind();
  }

  function bind() {
    var root = document.querySelector("#layers .call-screen");
    if (!root || root.dataset.bound) return;
    root.dataset.bound = "1";
    root.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-rtc]") : null;
      if (!btn) return;
      var a = btn.dataset.rtc;
      if (a === "end") hangup(true);
      else if (a === "decline") decline();
      else if (a === "accept") accept();
      else if (a === "mute") {
        S.muted = !S.muted;
        if (S.local) S.local.getAudioTracks().forEach(function (t) { t.enabled = !S.muted; });
        btn.classList.toggle("on", S.muted);
      } else if (a === "cam") {
        S.camOff = !S.camOff;
        if (S.local) S.local.getVideoTracks().forEach(function (t) { t.enabled = !S.camOff; });
        btn.classList.toggle("on", S.camOff);
      } else if (a === "speaker") {
        btn.classList.toggle("on");
      }
    });
  }

  function attachLocal() {
    var v = document.getElementById("rtcLocal");
    if (v && S.local) v.srcObject = S.local;
  }
  function startTimer() {
    if (S.timer) clearInterval(S.timer);
    var started = Date.now();
    S.timer = setInterval(function () {
      var el = document.getElementById("rtcTimer");
      if (!el) return;
      var s = Math.floor((Date.now() - started) / 1000);
      el.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    }, 1000);
  }

  function cleanup(message) {
    if (S.pc) { try { S.pc.close(); } catch (e) {} }
    if (S.local) S.local.getTracks().forEach(function (t) { t.stop(); });
    if (S.timer) clearInterval(S.timer);
    S.pc = null; S.local = null; S.peer = null; S.pending = [];
    S.active = false; S.outgoing = false; S.incoming = null;
    S.muted = false; S.camOff = false; S.timer = null;
    PM.closeLayers();
    if (message) toast(message);
  }

  async function startReal(el) {
    if (!token()) return baseStart(el);
    var id = el.dataset.id, mode = el.dataset.mode || "audio";
    var stream;
    try { stream = await getMedia(mode); }
    catch (e) {
      toast("Micro ou caméra indisponible (HTTPS requis) — appel simulé");
      return baseStart(el);
    }
    S.local = stream; S.peer = id; S.mode = mode;
    S.active = true; S.outgoing = true; S.pending = [];
    S.pc = makePC();
    stream.getTracks().forEach(function (t) { S.pc.addTrack(t, stream); });
    try {
      var offer = await S.pc.createOffer();
      await S.pc.setLocalDescription(offer);
      drawActive(person(id).name, mode, "Appel en cours…");
      await signal(id, "offer", { sdp: S.pc.localDescription, mode: mode });
      logCall(id, mode, "out");
    } catch (e) {
      cleanup("Appel impossible");
    }
  }

  async function accept() {
    var inc = S.incoming;
    if (!inc) return;
    var stream;
    try { stream = await getMedia(inc.mode); }
    catch (e) { toast("Micro ou caméra indisponible (HTTPS requis)"); decline(); return; }
    S.local = stream; S.peer = inc.from; S.mode = inc.mode; S.incoming = null;
    S.active = true; S.outgoing = false; S.pending = [];
    S.pc = makePC();
    stream.getTracks().forEach(function (t) { S.pc.addTrack(t, stream); });
    try {
      await S.pc.setRemoteDescription(inc.sdp);
      var ans = await S.pc.createAnswer();
      await S.pc.setLocalDescription(ans);
      drawActive(person(inc.from).name, inc.mode, "Connecté");
      await signal(inc.from, "answer", { sdp: S.pc.localDescription });
      flush();
      logCall(inc.from, inc.mode, "in");
    } catch (e) {
      cleanup("Appel impossible");
    }
  }

  function decline() {
    var inc = S.incoming;
    if (inc) signal(inc.from, "decline", null);
    cleanup(null);
    toast("Appel refusé");
  }

  function hangup(notify) {
    if (notify && S.peer) signal(S.peer, "end", null);
    cleanup(null);
    toast("Appel terminé");
  }

  function flush() {
    if (!S.pc || !S.pc.remoteDescription) return;
    S.pending.splice(0).forEach(function (c) {
      try { S.pc.addIceCandidate(c); } catch (e) {}
    });
  }

  async function handle(msg) {
    if (!S.pc && msg.type === "offer") {
      if (S.active) return signal(msg.from, "decline", null);
      S.peer = msg.from;
      S.incoming = { from: msg.from, sdp: msg.data && msg.data.sdp, mode: (msg.data && msg.data.mode) || "audio" };
      drawIncoming(person(msg.from).name, S.incoming.mode);
      try {
        if (document.hidden && "Notification" in window && Notification.permission === "granted") {
          new Notification("ProMixte", { body: "Appel de " + person(msg.from).name, tag: "promixte-call" });
        }
      } catch (e) {}
      return;
    }
    if (msg.type === "answer" && S.pc && S.outgoing) {
      try {
        await S.pc.setRemoteDescription(msg.data.sdp);
        S.outgoing = false;
        flush();
        var hint = document.querySelector("#layers .rtc-hint");
        if (hint) hint.textContent = "Connecté en pair-à-pair";
      } catch (e) {}
      return;
    }
    if (msg.type === "ice" && msg.data && msg.data.candidate) {
      if (S.pc && S.pc.remoteDescription) {
        try { await S.pc.addIceCandidate(msg.data.candidate); } catch (e) {}
      } else {
        S.pending.push(msg.data.candidate);
      }
      return;
    }
    if (msg.type === "end" && S.active && msg.from === S.peer) return cleanup("Appel terminé");
    if (msg.type === "decline" && S.active && msg.from === S.peer) return cleanup("Appel refusé");
  }

  async function pollTick() {
    var t = token();
    if (!t || S.polling) return;
    if (!(PM.cloud && PM.cloud.on)) return;
    S.polling = true;
    try {
      var res = await fetch("/api/signal?since=" + S.lastId, { headers: { authorization: "Bearer " + t } });
      if (res.ok) {
        var data = await res.json();
        if (data.last) S.lastId = data.last;
        (data.messages || []).forEach(handle);
      }
    } catch (e) {}
    S.polling = false;
  }
  setInterval(pollTick, 1600);

  PM._actions.startCall = function (el) {
    if (!token()) return baseStart(el);
    return startReal(el);
  };
  PM.rtc.hangup = hangup;
})();
