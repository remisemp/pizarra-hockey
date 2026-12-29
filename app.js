(() => {
  "use strict";

  const STORAGE_PLAYS = "rinklab-plays-v1";
  const STORAGE_TEAM = "rinklab-team-v1";
  const STORAGE_CLOUD_DELETES = "rinklab-cloud-deletes-v1";
  const SHARED_TOKEN_KEY = "rinklab-shared-token-v1";
  const SHARED_CACHE_KEY = "rinklab-shared-library-v1";
  const SHARED_PLAYS_KEY = "rinklab-shared-plays-v1";
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const VIEW = { width: 1200, height: 680 };

  const initialPlayers = [
    { id: "h1", side: "home", number: "7", name: "M. Roca", x: 35, y: 25 },
    { id: "h2", side: "home", number: "4", name: "P. Soler", x: 35, y: 75 },
    { id: "h3", side: "home", number: "10", name: "A. Vidal", x: 44, y: 39 },
    { id: "h4", side: "home", number: "9", name: "J. Costa", x: 44, y: 61 },
    { id: "hg", side: "home", number: "1", name: "L. Puig", x: 9, y: 50, keeper: true },
    { id: "a1", side: "away", number: "6", name: "Rival", x: 65, y: 25 },
    { id: "a2", side: "away", number: "8", name: "Rival", x: 65, y: 75 },
    { id: "a3", side: "away", number: "11", name: "Rival", x: 56, y: 39 },
    { id: "a4", side: "away", number: "5", name: "Rival", x: 56, y: 61 },
    { id: "ag", side: "away", number: "1", name: "POR", x: 91, y: 50, keeper: true }
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clone = data => JSON.parse(JSON.stringify(data));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const safeParse = (value, fallback) => { try { return JSON.parse(value) ?? fallback; } catch { return fallback; } };

  const els = {
    rink: $("#rink"), playersLayer: $("#playersLayer"), savedDrawings: $("#savedDrawings"), draftDrawing: $("#draftDrawing"),
    boardHint: $("#boardHint"), playsList: $("#playsList"), recordBtn: $("#recordBtn"), recordLabel: $("#recordLabel"),
    recordTime: $("#recordTime"), clockLabel: $("#clockLabel"), playNameInput: $("#playNameInput"), saveDialog: $("#saveDialog"), saveForm: $("#saveForm"), saveSummary: $("#saveSummary"), saveEyebrow: $("#saveEyebrow"), saveTitle: $("#saveTitle"), savePlayBtn: $("#savePlayBtn"), playMenuDialog: $("#playMenuDialog"), playMenuTitle: $("#playMenuTitle"), discardPlayBtn: $("#discardPlayBtn"), rotateHint: $("#rotateHint"), rotateHintClose: $("#rotateHintClose"),
    teamDialog: $("#teamDialog"), rosterEditor: $("#rosterEditor"), teamNameInput: $("#teamNameInput"), homeTeamName: $("#homeTeamName"), ball: $("#ball"),
    sharedModePanel: $("#sharedModePanel"), exitSharedBtn: $("#exitSharedBtn"), shareCard: $("#shareCard"), shareHelp: $("#shareHelp"), shareActive: $("#shareActive"), shareLinkInput: $("#shareLinkInput"), shareCopyBtn: $("#shareCopyBtn"), shareNativeBtn: $("#shareNativeBtn"), shareEnableBtn: $("#shareEnableBtn"), shareDisableBtn: $("#shareDisableBtn"), shareError: $("#shareError"),
    toast: $("#toast"), playbackBar: $("#playbackBar"), pbToggle: $("#pbToggle"), pbRestart: $("#pbRestart"), pbSeek: $("#pbSeek"), pbSpeed: $("#pbSpeed"), pbClose: $("#pbClose"), toastText: $("#toastText"), toastIcon: $("#toastIcon"), playsPanel: $("#playsPanel"), panelScrim: $("#panelScrim"),
    toolbar: $(".toolbar"), toolbarToggle: $("#toolbarToggleBtn"), toolbarPin: $("#toolbarPinBtn"), landscapeTopActions: $("#landscapeTopActions"), mobileMenu: $("#mobileMenuBtn"),
    cloudDialog: $("#cloudDialog"), cloudAccountBtn: $("#cloudAccountBtn"), cloudAccountLabel: $("#cloudAccountLabel"), cloudStatusDot: $("#cloudStatusDot"),
    cloudSyncBadge: $("#cloudSyncBadge"), mobileCloudBtn: $("#mobileCloudBtn"), mobileCloudLabel: $("#mobileCloudLabel"), storageStatusText: $("#storageStatusText"),
    cloudLoginForm: $("#cloudLoginForm"), cloudLoginBtn: $("#cloudLoginBtn"), cloudEmailInput: $("#cloudEmailInput"), cloudPasswordInput: $("#cloudPasswordInput"), cloudLoginError: $("#cloudLoginError"), cloudModeBtn: $("#cloudModeBtn"), cloudLoginHelp: $("#cloudLoginHelp"),
    membersCard: $("#membersCard"), memberList: $("#memberList"), memberAddForm: $("#memberAddForm"), memberEmailInput: $("#memberEmailInput"), memberRoleSelect: $("#memberRoleSelect"), memberAddBtn: $("#memberAddBtn"), memberError: $("#memberError"),
    cloudSessionPanel: $("#cloudSessionPanel"), cloudUserEmail: $("#cloudUserEmail"), cloudTeamRole: $("#cloudTeamRole"), cloudPlayCount: $("#cloudPlayCount"), cloudLastSync: $("#cloudLastSync"), cloudSessionError: $("#cloudSessionError"), cloudSyncBtn: $("#cloudSyncBtn")
  };

  const TOOLBAR_POSITION_KEY = "rinklab-toolbar-position-v1";
  const TOOLBAR_PINNED_KEY = "rinklab-toolbar-pinned-v1";
  const TOOLBAR_COLLAPSED_KEY = "rinklab-toolbar-collapsed-v1";
  const LANDSCAPE_HELP_KEY = "rinklab-landscape-help-v1";
  const landscapeMedia = matchMedia("(orientation: landscape) and (pointer: coarse) and (max-height: 820px) and (max-width: 1180px)");
  const createHomeMarker = element => { const marker = document.createComment(`home:${element.id || element.className}`); element.parentNode.insertBefore(marker, element); return marker; };
  const elementHomes = new Map([[els.toolbar, createHomeMarker(els.toolbar)], [els.recordBtn, createHomeMarker(els.recordBtn)], [els.mobileMenu, createHomeMarker(els.mobileMenu)]]);

  let team = safeParse(localStorage.getItem(STORAGE_TEAM), { name: "HCCocentainta", roster: {} });
  if (team.name === "Rink Club") team.name = "HCCocentainta";
  let players = clone(initialPlayers).map(p => ({ ...p, ...(p.side === "home" ? team.roster?.[p.id] : {}) }));
  let ball = { ownerId: "h1", x: 38, y: 28 };
  let ballAnimationFrame = null;
  let drawings = [];
  let history = [];
  let tool = "select";
  let gesture = null;
  let recording = null;
  let pendingRecording = null;
  let saveMode = "new";
  let menuPlayId = null;
  let sharedMode = false;
  let sharedBackup = null;
  let sharedFetchedAt = 0;
  const sharedMeta = { team: "", offline: false };
  let wakeLock = null;
  let recordTimer = null;
  let plays = safeParse(localStorage.getItem(STORAGE_PLAYS), []);
  let activePlayId = null;
  let toolbarPinned = localStorage.getItem(TOOLBAR_PINNED_KEY) === "true";
  let toolbarCollapsed = localStorage.getItem(TOOLBAR_COLLAPSED_KEY) !== "false";
  let toolbarHandleGesture = null;
  const cloud = window.RinkLabCloud;
  let cloudSyncing = false;
  let cloudLastSyncAt = null;

  function renderPlayers() {
    els.playersLayer.innerHTML = "";
    players.forEach(player => {
      const node = document.createElement("div");
      node.className = `player ${player.side}${player.keeper ? " keeper" : ""}${ball.ownerId === player.id ? " has-ball" : ""}`;
      node.dataset.id = player.id;
      node.style.setProperty("--x", player.x);
      node.style.setProperty("--y", player.y);
      node.innerHTML = `<span class="player-disc">${escapeHtml(player.number)}</span>${ball.ownerId === player.id ? '<span class="possession-badge">POSESIÓN</span>' : ""}<span class="player-label">${escapeHtml(player.name)}</span>`;
      els.playersLayer.appendChild(node);
    });
  }

  function ownerBallPoint(ownerId = ball.ownerId) {
    const owner = players.find(player => player.id === ownerId);
    if (!owner) return { x: ball.x / 100 * VIEW.width, y: ball.y / 100 * VIEW.height };
    const offsetX = owner.side === "home" ? 3.2 : -3.2;
    return { x: (owner.x + offsetX) / 100 * VIEW.width, y: (owner.y + 3) / 100 * VIEW.height };
  }

  function syncBallToOwner() {
    if (!ball.ownerId) return;
    const point = ownerBallPoint(); const pos = percentFromPoint(point); ball.x = pos.x; ball.y = pos.y;
  }

  function renderBall() {
    syncBallToOwner();
    els.ball.style.setProperty("--ball-x", ball.x); els.ball.style.setProperty("--ball-y", ball.y);
    const owner = players.find(player => player.id === ball.ownerId);
    els.ball.classList.toggle("is-owned", Boolean(owner));
    els.ball.setAttribute("aria-label", owner ? `Bola en posesión de ${owner.name}, dorsal ${owner.number}` : "Bola libre");
  }

  function refreshPossession() {
    $$(".player", els.playersLayer).forEach(node => {
      const active = node.dataset.id === ball.ownerId; node.classList.toggle("has-ball", active);
      const badge = $(".possession-badge", node);
      if (active && !badge) node.insertAdjacentHTML("beforeend", '<span class="possession-badge">POSESIÓN</span>');
      if (!active && badge) badge.remove();
    });
    renderBall();
  }

  function setBallOwner(playerId, announce = false) {
    cancelAnimationFrame(ballAnimationFrame);
    ballAnimationFrame = null;
    els.ball.classList.remove("travelling");
    $$(".player.receiving", els.playersLayer).forEach(node => node.classList.remove("receiving"));
    ball.ownerId = playerId;
    syncBallToOwner();
    refreshPossession();
    if (announce) {
      const owner = players.find(player => player.id === playerId);
      if (owner) showToast(`Posesión: ${owner.name} · ${owner.number}`, "●");
    }
  }

  function nearestPlayer(point, excludeId = null, radius = 125) {
    let result = null; let best = radius;
    players.forEach(player => {
      if (player.id === excludeId) return;
      const candidate = svgPoint(player); const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y);
      if (distance < best) { best = distance; result = player; }
    });
    return result;
  }

  function pointAlong(points, progress) {
    const segments = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
    const total = segments.reduce((sum, value) => sum + value, 0) || 1; const target = total * progress; let passed = 0;
    for (let i = 0; i < segments.length; i++) {
      if (passed + segments[i] >= target) { const t = (target - passed) / (segments[i] || 1); return { point: { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t }, segment: i }; }
      passed += segments[i];
    }
    return { point: points[points.length - 1], segment: Math.max(0, segments.length - 1) };
  }

  function ballTween(points, duration, targetId) {
    $$(".player.receiving", els.playersLayer).forEach(node => node.classList.remove("receiving"));
    const receiver = targetId ? $(`.player[data-id="${targetId}"]`) : null;
    if (receiver) receiver.classList.add("receiving");
    ball.ownerId = null; refreshPossession(); els.ball.classList.add("travelling");
    return {
      duration: Math.max(280, duration),
      update(progress) { const pos = percentFromPoint(pointAlong(points, progress).point); ball.x = pos.x; ball.y = pos.y; renderBall(); },
      finish() { els.ball.classList.remove("travelling"); receiver?.classList.remove("receiving"); ball.ownerId = targetId; if (targetId) syncBallToOwner(); refreshPossession(); }
    };
  }

  function animateBallPath(points, duration = 650, targetId = null) {
    if (!points?.length) return;
    cancelAnimationFrame(ballAnimationFrame);
    const tween = ballTween(points, duration, targetId); const started = performance.now();
    const frame = now => {
      const progress = clamp((now - started) / tween.duration, 0, 1); tween.update(progress);
      if (progress < 1) ballAnimationFrame = requestAnimationFrame(frame);
      else { ballAnimationFrame = null; tween.finish(); }
    };
    ballAnimationFrame = requestAnimationFrame(frame);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c]));
  }

  function pointFromEvent(event) {
    const rect = els.rink.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width * VIEW.width, 24, VIEW.width - 24),
      y: clamp((event.clientY - rect.top) / rect.height * VIEW.height, 24, VIEW.height - 24)
    };
  }

  function percentFromPoint(point) { return { x: point.x / VIEW.width * 100, y: point.y / VIEW.height * 100 }; }
  function svgPoint(player) { return { x: player.x / 100 * VIEW.width, y: player.y / 100 * VIEW.height }; }
  function pathData(points) {
    if (!points.length) return "";
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const mid = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
      d += ` Q ${points[i].x} ${points[i].y} ${mid.x} ${mid.y}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function drawingMarkup(drawing, draft = false) {
    const d = pathData(drawing.points);
    const opacity = draft ? .72 : 1;
    if (drawing.type === "shot") return `<path class="shot-accent" d="${d}" opacity="${opacity}"/><path class="tactical-line shot" d="${d}" opacity="${opacity}"/>`;
    return `<path class="tactical-line ${drawing.type}" d="${d}" opacity="${opacity}"/>`;
  }

  function renderDrawings() { els.savedDrawings.innerHTML = drawings.map(d => drawingMarkup(d)).join(""); }
  function renderDraft() { els.draftDrawing.innerHTML = gesture?.drawing ? drawingMarkup(gesture.drawing, true) : ""; }

  function snapshot() { return { players: clone(players), drawings: clone(drawings), ball: clone(ball), rec: recording?.startedAt ?? null, actionCount: recording?.actions.length ?? 0 }; }
  function blockedWhileRecording() {
    if (!recording) return false;
    showToast("No disponible mientras grabas", "!");
    return true;
  }
  function pushHistory() { history.push(snapshot()); if (history.length > 30) history.shift(); }
  function undo() {
    if (playback.running) return;
    const previous = history[history.length - 1];
    if (!previous) return;
    if (recording && previous.rec !== recording.startedAt) { showToast("No se puede deshacer lo anterior a la grabación", "!"); return; }
    history.pop();
    if (recording) recording.actions.length = Math.min(recording.actions.length, previous.actionCount);
    cancelAnimationFrame(ballAnimationFrame); ballAnimationFrame = null; els.ball.classList.remove("travelling");
    $$(".player.receiving", els.playersLayer).forEach(node => node.classList.remove("receiving"));
    players = previous.players; drawings = previous.drawings; ball = previous.ball || { ownerId: "h1", x: 38, y: 28 }; renderPlayers(); renderBall(); renderDrawings();
  }

  function setTool(next) {
    tool = next;
    $$(".tool").forEach(button => { const active = button.dataset.tool === tool; button.classList.toggle("active", active); button.setAttribute("aria-pressed", active); });
    const hints = { select: "Toca una ficha para darle la bola o arrástrala para colocarla", move: "Arrastra una ficha para dibujar su recorrido", pass: "Toca o arrastra hacia el receptor para pasarle la bola", shot: "Arrastra hacia una portería para lanzar la bola" };
    els.boardHint.textContent = hints[tool];
    els.boardHint.classList.add("visible");
    clearTimeout(setTool.hintTimer); setTool.hintTimer = setTimeout(() => els.boardHint.classList.remove("visible"), 1800);
  }

  function onPointerDown(event) {
    if (playback.running || gesture || event.button > 0) return;
    if (event.target.closest("button, input, .toolbar, .landscape-top-actions, .playback-bar")) return;
    if (playback.play) stopPlayback();
    const playerNode = event.target.closest(".player");
    const start = pointFromEvent(event);
    if ((tool === "select" || tool === "move") && playerNode) {
      event.preventDefault(); pushHistory();
      const player = players.find(p => p.id === playerNode.dataset.id);
      playerNode.classList.add("dragging");
      gesture = { kind: "player", pointerId: event.pointerId, playerId: player.id, node: playerNode, startAt: performance.now(), recordAt: recording ? Date.now() - recording.startedAt : null, startPosition: { x: player.x, y: player.y }, points: [svgPoint(player)] };
      if (tool === "move") gesture.drawing = { type: "move", points: gesture.points };
    } else if (tool === "pass" || tool === "shot") {
      event.preventDefault(); pushHistory();
      const ballStart = ownerBallPoint();
      gesture = { kind: "drawing", pointerId: event.pointerId, startAt: performance.now(), recordAt: recording ? Date.now() - recording.startedAt : null, drawing: { type: tool, points: [ballStart, start] } };
      renderDraft();
    } else return;
    els.rink.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const samples = event.getCoalescedEvents?.() || [event];
    const point = pointFromEvent(samples[samples.length - 1]);
    if (gesture.kind === "player") {
      const pos = percentFromPoint(point);
      const player = players.find(p => p.id === gesture.playerId);
      player.x = pos.x; player.y = pos.y;
      gesture.node.style.setProperty("--x", player.x); gesture.node.style.setProperty("--y", player.y);
      if (ball.ownerId === player.id) renderBall();
      samples.forEach(sample => {
        const samplePoint = pointFromEvent(sample); const last = gesture.points[gesture.points.length - 1];
        if (Math.hypot(samplePoint.x - last.x, samplePoint.y - last.y) > 8) gesture.points.push(samplePoint);
      });
      if (gesture.drawing) renderDraft();
    } else {
      const points = gesture.drawing.points; points[points.length - 1] = point; renderDraft();
    }
  }

  function onPointerUp(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const duration = Math.max(280, performance.now() - gesture.startAt);
    if (gesture.kind === "player") {
      gesture.node.classList.remove("dragging");
      const player = players.find(p => p.id === gesture.playerId);
      const endPoint = svgPoint(player);
      const last = gesture.points[gesture.points.length - 1];
      if (Math.hypot(endPoint.x - last.x, endPoint.y - last.y) > 2) gesture.points.push(endPoint);
      const moved = Math.hypot(player.x - gesture.startPosition.x, player.y - gesture.startPosition.y) > .15;
      if (moved) {
        if (gesture.drawing && gesture.points.length > 1) drawings.push(clone(gesture.drawing));
        captureAction({ type: "move", playerId: player.id, points: clone(gesture.points), trail: Boolean(gesture.drawing), duration, at: gesture.recordAt });
      } else if (tool === "select" && ball.ownerId !== player.id) {
        setBallOwner(player.id, true);
        captureAction({ type: "possession", playerId: player.id, duration: 0, at: gesture.recordAt });
      } else history.pop();
    } else {
      const points = gesture.drawing.points; const first = points[0]; let last = points[points.length - 1]; let targetId = null;
      if (gesture.drawing.type === "pass") {
        const receiver = nearestPlayer(last, ball.ownerId);
        if (receiver) { targetId = receiver.id; last = svgPoint(receiver); points[points.length - 1] = last; }
      } else if (gesture.drawing.type === "shot") {
        last = { x: last.x >= first.x ? 1135 : 65, y: clamp(last.y, 270, 410) }; points[points.length - 1] = last;
      }
      if (Math.hypot(last.x - first.x, last.y - first.y) > 15) {
        drawings.push(clone(gesture.drawing));
        const travelDuration = gesture.drawing.type === "pass" ? 650 : 520;
        captureAction({ type: gesture.drawing.type, points: clone(points), targetId, duration: travelDuration, at: gesture.recordAt });
        animateBallPath(clone(points), travelDuration, targetId);
      } else history.pop();
    }
    gesture = null; renderDraft(); renderDrawings();
    try { els.rink.releasePointerCapture(event.pointerId); } catch { /* pointer already released */ }
  }

  function captureAction(action) {
    if (!recording) return;
    recording.actions.push({ ...action, at: action.at ?? Date.now() - recording.startedAt });
  }

  function toggleRecording() { recording ? stopRecording() : startRecording(); }
  function startRecording(options) {
    if (recording) return;
    if (sharedMode) { showToast("Modo jugador: solo lectura", "!"); return; }
    stopPlayback();
    recording = { replaceId: typeof options?.replaceId === "string" ? options.replaceId : null, startedAt: Date.now(), initialPlayers: clone(players), initialDrawings: clone(drawings), initialBall: clone(ball), actions: [] };
    els.recordBtn.classList.add("recording"); els.recordLabel.textContent = "Detener"; els.recordTime.hidden = false;
    closeMobilePanel(); updateWakeLock(); updateRecordClock(); recordTimer = setInterval(updateRecordClock, 250);
    showToast("Grabación iniciada", "●");
  }

  function updateRecordClock() {
    if (!recording) return;
    const elapsed = Date.now() - recording.startedAt; els.recordTime.textContent = formatDuration(elapsed); els.clockLabel.textContent = formatDuration(elapsed);
  }

  function stopRecording() {
    if (!recording) return;
    clearInterval(recordTimer);
    const finished = recording; finished.duration = Date.now() - finished.startedAt;
    recording = null; resetRecordingUI(); updateWakeLock();
    if (!finished.actions.length) { showToast("Grabación vacía descartada", "!"); return; }
    pendingRecording = finished;
    const target = finished.replaceId ? plays.find(item => item.id === finished.replaceId) : null;
    const summary = `${formatDuration(finished.duration)} · ${actionsLabel(finished.actions.length)}`;
    if (target) openSaveDialog("replace", { eyebrow: "REGRABAR", title: "Reemplazar jugada", summary: `Sustituye a «${target.name}» · ${summary}`, value: target.name, button: "Reemplazar", secondary: "Descartar", placeholder: target.name });
    else openSaveDialog("new", { eyebrow: "GRABACIÓN TERMINADA", title: "Guardar jugada", summary, value: "", button: "Guardar", secondary: "Descartar", placeholder: `Jugada ${plays.length + 1}` });
  }

  function openSaveDialog(mode, { eyebrow, title, summary, value, button, secondary, placeholder }) {
    saveMode = mode;
    els.saveEyebrow.textContent = eyebrow; els.saveTitle.textContent = title; els.saveSummary.textContent = summary; els.saveSummary.hidden = !summary;
    els.playNameInput.value = value; els.playNameInput.placeholder = placeholder; els.savePlayBtn.textContent = button; els.discardPlayBtn.textContent = secondary;
    els.saveDialog.showModal();
  }

  async function savePendingRecording(event) {
    event.preventDefault();
    const name = els.playNameInput.value.trim() || els.playNameInput.placeholder;
    if (saveMode === "rename") {
      const play = plays.find(item => item.id === menuPlayId); els.saveDialog.close();
      if (play && name !== play.name) { play.name = name.slice(0, 80); await commitPlayEdit(play, `Renombrada a “${play.name}”`); }
      return;
    }
    if (!pendingRecording) { els.saveDialog.close(); return; }
    const rec = pendingRecording; pendingRecording = null;
    const target = saveMode === "replace" ? plays.find(item => item.id === rec.replaceId) : null;
    els.saveDialog.close();
    if (target) {
      Object.assign(target, { name: name.slice(0, 80), duration: rec.duration, initialPlayers: rec.initialPlayers, initialDrawings: rec.initialDrawings, initialBall: rec.initialBall, actions: rec.actions });
      activePlayId = target.id; await commitPlayEdit(target, `“${target.name}” reemplazada`);
      return;
    }
    const play = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, name, createdAt: new Date().toISOString(), duration: rec.duration, initialPlayers: rec.initialPlayers, initialDrawings: rec.initialDrawings, initialBall: rec.initialBall, actions: rec.actions };
    plays.unshift(play); persistPlays();
    activePlayId = play.id; renderPlays(); showToast(`“${name}” guardada`);
    if (cloud?.signedIn) uploadPlayToCloud(play);
  }

  function discardPendingRecording() {
    if (saveMode === "rename") { els.saveDialog.close(); return; }
    const rec = pendingRecording; pendingRecording = null; els.saveDialog.close();
    if (rec) { players = rec.initialPlayers; drawings = rec.initialDrawings; ball = rec.initialBall; history = []; renderPlayers(); renderBall(); renderDrawings(); }
    showToast("Grabación descartada", "×");
  }

  // Aplica un cambio (renombrar o reemplazar) a una jugada, en local y en la biblioteca compartida.
  async function commitPlayEdit(play, message) {
    let note = message;
    if (play.cloudId) {
      if (cloud?.signedIn && cloud.role !== "viewer") {
        try {
          const row = await cloud.updatePlay(play.cloudId, play);
          const saved = fromCloudRow(row); const index = plays.findIndex(item => item.id === play.id);
          if (index >= 0) plays[index] = saved;
        } catch (error) { play.dirty = true; note = "Cambio guardado en este dispositivo; pendiente de sincronizar"; }
      } else { play.dirty = true; note = `${message} (pendiente de sincronizar)`; }
    }
    persistPlays(); renderPlays(); showToast(note);
  }

  function canEditPlay(play) {
    if (sharedMode) { showToast("Modo jugador: solo lectura", "!"); return false; }
    if (play.cloudId && cloud?.signedIn && cloud.role === "viewer") { showToast("Tu usuario es de solo lectura", "!"); return false; }
    return true;
  }

  function openPlayMenu(play) {
    menuPlayId = play.id; els.playMenuTitle.textContent = play.name;
    $('[data-menu="unshare"]', els.playMenuDialog).hidden = !play.shareToken;
    els.playMenuDialog.showModal();
  }

  async function onPlayMenuClick(event) {
    const button = event.target.closest("button[data-menu]"); if (!button) return;
    const play = plays.find(item => item.id === menuPlayId); els.playMenuDialog.close();
    if (!play || button.dataset.menu === "close") return;
    const action = button.dataset.menu;
    if (action === "delete") { if (confirm(`¿Eliminar “${play.name}”?`)) deletePlay(play.id); return; }
    if (action === "rename") {
      if (!canEditPlay(play) || blockedWhileRecording()) return;
      openSaveDialog("rename", { eyebrow: "JUGADA", title: "Renombrar jugada", summary: "", value: play.name, button: "Guardar", secondary: "Cancelar", placeholder: play.name });
    }
    if (action === "rerecord") {
      if (!canEditPlay(play) || blockedWhileRecording()) return;
      loadPlay(play); startRecording({ replaceId: play.id });
    }
    if (action === "share") sharePlayLink(play);
    if (action === "unshare") unsharePlay(play);
  }

  function playShareUrl(token) { return shareUrl(token, "play"); }

  async function sharePlayLink(play) {
    if (!cloud?.signedIn || cloud.role === "viewer") { showToast("Inicia sesión como entrenador para compartir jugadas", "!"); return; }
    try {
      if (!play.cloudId) { showToast("Subiendo la jugada…", "☁"); play = await uploadPlayToCloud(play); }
      if (!play?.cloudId) { showToast("No se pudo subir la jugada; revisa la conexión", "!"); return; }
      let token = play.shareToken;
      if (!token) { token = crypto.randomUUID(); await cloud.setPlayShareToken(play.cloudId, token); play.shareToken = token; persistPlays(); renderPlays(); }
      const url = playShareUrl(token);
      if (navigator.share) { try { await navigator.share({ title: play.name, text: `Jugada «${play.name}» · ${cloud.team?.name || "RinkLab"}`, url }); return; } catch (error) { if (error?.name === "AbortError") return; } }
      try { await navigator.clipboard.writeText(url); showToast("Enlace de la jugada copiado", "🔗"); }
      catch { prompt("Copia el enlace de la jugada:", url); }
    } catch (error) { showToast(friendlyCloudError(error), "!"); }
  }

  async function unsharePlay(play) {
    if (!confirm(`El enlace de “${play.name}” dejará de funcionar. ¿Continuar?`)) return;
    try { await cloud.setPlayShareToken(play.cloudId, null); play.shareToken = null; persistPlays(); renderPlays(); showToast("Jugada dejada de compartir", "×"); }
    catch (error) { showToast(friendlyCloudError(error), "!"); }
  }

  async function updateWakeLock() {
    const needed = Boolean(recording) || (playback.running && !playback.paused);
    try {
      if (needed && !wakeLock && navigator.wakeLock && document.visibilityState === "visible") {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      } else if (!needed && wakeLock) { const lock = wakeLock; wakeLock = null; await lock.release(); }
    } catch { /* la pantalla podrá apagarse; no es crítico */ }
  }

  function actionsLabel(n) { return `${n} ${n === 1 ? "acción" : "acciones"}`; }

  function resetRecordingUI() {
    els.recordBtn.classList.remove("recording"); els.recordLabel.textContent = "Grabar jugada"; els.recordTime.hidden = true; els.clockLabel.textContent = "00:00";
  }

  function formatDuration(ms) { const seconds = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
  function persistPlays() { if (sharedMode) return; localStorage.setItem(STORAGE_PLAYS, JSON.stringify(plays)); }

  function renderPlays() {
    if (!plays.length) {
      els.playsList.innerHTML = `<div class="empty-state"><span class="empty-icon"><svg viewBox="0 0 24 24"><path d="M8 5h8M7 9h10M7 13h6M5 3h14v18H5z"/></svg></span><strong>Aún no hay jugadas</strong><p>${sharedMode ? "Tu entrenador todavía no ha compartido ninguna jugada." : "Graba movimientos, pases y disparos para volver a reproducirlos aquí."}</p></div>`;
      return;
    }
    els.playsList.innerHTML = plays.map(play => `<article class="play-card ${activePlayId === play.id ? "active" : ""}" data-play-id="${play.id}">
      <button class="play-menu-btn" data-action="menu" title="Más acciones" aria-label="Más acciones de ${escapeHtml(play.name)}"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>
      <h3>${escapeHtml(play.name)}</h3><div class="play-meta"><span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${formatDuration(play.duration)}</span><span><svg viewBox="0 0 24 24"><path d="M5 19V9M12 19V5M19 19v-7"/></svg>${actionsLabel(play.actions.length)}</span><span class="play-sync ${play.cloudId && !play.dirty ? "synced" : "pending"}">${play.dirty ? "● Cambios sin subir" : play.cloudId ? (play.shareToken ? "🔗 Con enlace" : "☁ Compartida") : "● Local"}</span></div>
      <div class="card-actions"><button class="play-action primary" data-action="play"><svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"/></svg> Reproducir</button><button class="play-action" data-action="load">Cargar</button></div>
    </article>`).join("");
  }

  function onPlayListClick(event) {
    const button = event.target.closest("button[data-action]"); if (!button) return;
    const card = button.closest("[data-play-id]"); const play = plays.find(item => item.id === card.dataset.playId); if (!play) return;
    if (button.dataset.action === "menu") { if (sharedMode) return; openPlayMenu(play); return; }
    if (button.dataset.action === "load" || button.dataset.action === "play") {
      if (blockedWhileRecording()) return;
      if (button.dataset.action === "load") loadPlay(play); else playSequence(play);
    }
  }

  function deletePlay(id) {
    if (sharedMode) { showToast("Modo jugador: solo lectura", "!"); return; }
    const play = plays.find(item => item.id === id); if (!play) return;
    if (play.cloudId && cloud?.signedIn && cloud.role !== "admin" && play.createdBy !== cloud.user?.id) {
      showToast("Solo el autor o un administrador puede eliminarla", "!"); return;
    }
    plays = plays.filter(item => item.id !== id); if (activePlayId === id) activePlayId = null; persistPlays(); renderPlays(); showToast(`“${play.name}” eliminada`, "×");
    if (play.cloudId) { queueCloudDelete(play.cloudId); if (cloud?.signedIn) processCloudDeletes(); }
  }

  function cloudDeleteQueue() {
    const queue = safeParse(localStorage.getItem(STORAGE_CLOUD_DELETES), []);
    return Array.isArray(queue) ? [...new Set(queue.filter(Boolean))] : [];
  }

  function queueCloudDelete(id) {
    localStorage.setItem(STORAGE_CLOUD_DELETES, JSON.stringify([...new Set([...cloudDeleteQueue(), id])]));
  }

  async function processCloudDeletes() {
    if (!cloud?.signedIn) return;
    const remaining = [];
    for (const id of cloudDeleteQueue()) {
      try { await cloud.deletePlay(id); }
      catch { remaining.push(id); }
    }
    localStorage.setItem(STORAGE_CLOUD_DELETES, JSON.stringify(remaining));
  }

  function fromCloudRow(row) {
    const payload = row?.payload && typeof row.payload === "object" ? row.payload : {};
    return {
      ...payload,
      id: row.id,
      cloudId: row.id,
      name: row.name || payload.name || "Jugada",
      duration: Number(row.duration_ms ?? payload.duration ?? 0),
      actions: Array.isArray(payload.actions) ? payload.actions : [],
      createdAt: row.created_at || payload.createdAt,
      updatedAt: row.updated_at,
      createdBy: row.created_by,
      shareToken: row.share_token || null,
      dirty: false,
      syncStatus: "synced"
    };
  }

  function friendlyCloudError(error) {
    const message = String(error?.message || error || "No se pudo conectar con la biblioteca.");
    if (/invalid login credentials/i.test(message)) return "El correo o la contraseña no son correctos.";
    if (/email not confirmed/i.test(message)) return "Debes confirmar el correo electrónico antes de entrar.";
    const codes = { not_admin: "Solo un administrador puede gestionar los miembros.", invalid_role: "Rol no válido.", user_not_found: "Ese correo no tiene cuenta. La persona debe crearla primero con «Crear cuenta».", user_in_other_team: "Ese usuario ya pertenece a otro equipo.", member_not_found: "Ese miembro ya no está en el equipo.", last_admin: "El equipo debe conservar al menos un administrador.", "user already registered": "Ese correo ya tiene cuenta. Inicia sesión.", "signup is disabled": "El registro está desactivado en Supabase (Authentication → Sign In / Providers → Allow new users to sign up)." };
    for (const [code, text] of Object.entries(codes)) if (message.toLowerCase().includes(code)) return text;
    if (/password should be at least/i.test(message)) return "La contraseña debe tener al menos 6 caracteres.";
    if (/failed to fetch|networkerror|load failed/i.test(message)) return "No hay conexión con la biblioteca. Las jugadas siguen guardadas en este dispositivo.";
    return message;
  }

  function setCloudError(element, message = "") {
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
  }

  function setStorageStatus(text) {
    const textNode = [...els.storageStatusText.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
    if (textNode) textNode.textContent = ` ${text}`;
  }

  function updateCloudUI(mode = cloud?.signedIn ? "online" : "local", error = "") {
    const signedIn = Boolean(cloud?.signedIn);
    const dots = [els.cloudStatusDot, $(".cloud-status-dot", els.mobileCloudBtn)].filter(Boolean);
    dots.forEach(dot => { dot.classList.remove("online", "syncing", "error"); if (mode !== "local") dot.classList.add(mode); });
    els.cloudSyncBadge.className = `sync-badge ${mode === "local" ? "local" : mode}`;

    if (mode === "syncing") els.cloudSyncBadge.textContent = "SINCRONIZANDO…";
    else if (mode === "error") els.cloudSyncBadge.textContent = "PENDIENTE DE SINCRONIZAR";
    else if (signedIn) els.cloudSyncBadge.textContent = `${cloud.team?.name || "HCC"} · SINCRONIZADO`;
    else els.cloudSyncBadge.textContent = "SOLO LOCAL";

    els.cloudAccountLabel.textContent = signedIn ? (cloud.team?.name || "HCC") : "Conectar";
    els.mobileCloudLabel.textContent = signedIn ? (mode === "syncing" ? "Sincronizando jugadas…" : `Biblioteca ${cloud.team?.name || "HCC"}`) : "Conectar biblioteca compartida";
    setStorageStatus(signedIn ? "Copia local y biblioteca compartida" : "Guardado automático en este dispositivo");
    els.cloudLoginForm.hidden = signedIn;
    els.cloudSessionPanel.hidden = !signedIn;

    if (signedIn) {
      const roles = { admin: "Administrador", editor: "Editor", viewer: "Solo lectura" };
      els.cloudUserEmail.textContent = cloud.user?.email || "Usuario HCC";
      els.cloudTeamRole.textContent = `${cloud.team?.name || "HCCocentainta"} · ${roles[cloud.role] || cloud.role || "Miembro"}`;
      els.cloudPlayCount.textContent = String(plays.filter(play => play.cloudId).length);
      els.cloudLastSync.textContent = cloudLastSyncAt ? cloudLastSyncAt.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "Pendiente";
      setCloudError(els.cloudSessionError, error);
    } else {
      setCloudError(els.cloudSessionError);
    }

    const asPlayer = sharedMode && !signedIn;
    if (asPlayer) {
      els.cloudSyncBadge.className = `sync-badge ${sharedMeta.offline ? "syncing" : "online"}`;
      els.cloudSyncBadge.textContent = sharedMeta.offline ? "SIN CONEXIÓN · COPIA GUARDADA" : "JUGADOR · SOLO LECTURA";
      els.cloudAccountLabel.textContent = "Entrenador";
      els.mobileCloudLabel.textContent = "Acceso de entrenador";
      setStorageStatus(`Biblioteca de ${sharedMeta.team || "tu equipo"} · solo lectura`);
    }
    els.sharedModePanel.hidden = !asPlayer;
    updateShareUI();
    updateMembersUI();
  }

  function shareUrl(token, param = "lib") { return `${location.origin}${location.pathname.replace(/index\.html$/, "")}?${param}=${token}`; }

  function updateShareUI() {
    const signedIn = Boolean(cloud?.signedIn);
    els.shareCard.hidden = !signedIn;
    if (!signedIn) return;
    const admin = cloud.role === "admin"; const supported = cloud.team && "share_token" in cloud.team; const token = cloud.team?.share_token;
    els.shareActive.hidden = !token; els.shareEnableBtn.hidden = Boolean(token) || !admin; els.shareDisableBtn.hidden = !token || !admin;
    els.shareEnableBtn.disabled = !supported; els.shareNativeBtn.hidden = !navigator.share;
    els.shareLinkInput.value = token ? shareUrl(token) : "";
    els.shareHelp.textContent = !supported ? "Falta activar esta función en Supabase: ejecuta supabase/share-link.sql en el SQL Editor."
      : token ? "Quien tenga este enlace puede ver y reproducir las jugadas, sin cuenta y sin poder modificarlas."
      : admin ? "Crea un enlace para que los jugadores vean y reproduzcan las jugadas sin necesidad de cuenta."
      : "Solo un administrador puede crear el enlace para jugadores.";
  }

  // ----- Miembros del equipo (solo administradores) -----
  let members = [], membersLoadedFor = null;

  function updateMembersUI() {
    const admin = Boolean(cloud?.signedIn) && cloud.role === "admin";
    els.membersCard.hidden = !admin;
    if (!admin) { membersLoadedFor = null; return; }
    if (membersLoadedFor !== cloud.user?.id) { membersLoadedFor = cloud.user?.id; refreshMembers(); }
  }

  async function refreshMembers(keepError = false) {
    try { members = await cloud.listMembers(); if (!keepError) setCloudError(els.memberError); }
    catch (error) { setCloudError(els.memberError, /failed to fetch/i.test(error?.message) ? "Sin conexión: no se puede cargar la lista de miembros." : /function .* not found|could not find the function/i.test(error?.message || "") ? "Falta activar esta función en Supabase: ejecuta supabase/members.sql en el SQL Editor." : friendlyCloudError(error)); members = []; }
    renderMembers();
  }

  function renderMembers() {
    const me = cloud?.user?.id, admins = members.filter(member => member.role === "admin").length;
    els.memberList.replaceChildren(...members.map(member => {
      const row = document.createElement("li"); row.dataset.userId = member.user_id;
      const label = document.createElement("span"); label.className = "member-email"; label.textContent = member.email || "(sin correo)";
      if (member.user_id === me) { const small = document.createElement("small"); small.textContent = "Tú"; label.append(small); }
      const select = document.createElement("select"); select.setAttribute("aria-label", `Rol de ${member.email}`);
      for (const [value, text] of [["admin", "Administrador"], ["editor", "Editor"], ["viewer", "Solo lectura"]]) { const option = new Option(text, value, false, value === member.role); select.append(option); }
      const lastAdmin = member.role === "admin" && admins <= 1;
      select.disabled = lastAdmin; select.dataset.action = "role";
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "member-remove"; remove.dataset.action = "remove"; remove.textContent = "×"; remove.setAttribute("aria-label", `Quitar a ${member.email}`); remove.disabled = lastAdmin;
      row.append(label, select, remove); return row;
    }));
  }

  async function memberAction(action) {
    setCloudError(els.memberError);
    try { await action(); await refreshMembers(); }
    catch (error) { setCloudError(els.memberError, friendlyCloudError(error)); await refreshMembers(true).catch(() => {}); }
  }

  function onMemberListChange(event) {
    const select = event.target.closest('select[data-action="role"]'); if (!select) return;
    const userId = select.closest("li").dataset.userId, previous = members.find(member => member.user_id === userId)?.role;
    if (userId === cloud.user?.id && select.value !== "admin" && !confirm("Vas a quitarte el rol de administrador y no podrás deshacerlo tú. ¿Continuar?")) { select.value = previous; return; }
    memberAction(async () => { await cloud.setMemberRole(userId, select.value); showToast("Rol actualizado", "✓"); if (userId === cloud.user?.id) { await cloud.loadMembership(); updateCloudUI(); } });
  }

  function onMemberListClick(event) {
    const button = event.target.closest('button[data-action="remove"]'); if (!button) return;
    const userId = button.closest("li").dataset.userId, member = members.find(item => item.user_id === userId); if (!member) return;
    if (!confirm(`¿Quitar a ${member.email} del equipo? Perderá el acceso a las jugadas.`)) return;
    memberAction(async () => { await cloud.removeMember(userId); showToast("Miembro eliminado", "×"); if (userId === cloud.user?.id) { await logoutCloud(); } });
  }

  function onMemberAdd(event) {
    event.preventDefault(); els.memberAddBtn.disabled = true;
    const email = els.memberEmailInput.value.trim();
    memberAction(async () => { await cloud.addMember(email, els.memberRoleSelect.value); els.memberEmailInput.value = ""; showToast("Miembro añadido", "✓"); }).finally(() => { els.memberAddBtn.disabled = false; });
  }

  async function enableShareLink() {
    els.shareEnableBtn.disabled = true; setCloudError(els.shareError);
    try { await cloud.setShareToken(crypto.randomUUID()); showToast("Enlace para jugadores activado", "🔗"); }
    catch (error) { setCloudError(els.shareError, friendlyCloudError(error)); }
    finally { updateShareUI(); }
  }

  async function disableShareLink() {
    if (!confirm("Los jugadores dejarán de ver las jugadas con el enlace actual. ¿Desactivarlo?")) return;
    els.shareDisableBtn.disabled = true; setCloudError(els.shareError);
    try { await cloud.setShareToken(null); showToast("Enlace desactivado", "×"); }
    catch (error) { setCloudError(els.shareError, friendlyCloudError(error)); }
    finally { els.shareDisableBtn.disabled = false; updateShareUI(); }
  }

  async function copyShareLink() {
    const link = els.shareLinkInput.value; if (!link) return;
    try { await navigator.clipboard.writeText(link); }
    catch { els.shareLinkInput.select(); document.execCommand?.("copy"); }
    showToast("Enlace copiado", "🔗");
  }

  async function nativeShareLink() {
    const link = els.shareLinkInput.value; if (!link) return;
    try { await navigator.share({ title: `Jugadas de ${cloud.team?.name || "RinkLab"}`, text: "Jugadas del equipo en RinkLab", url: link }); }
    catch { /* el usuario canceló */ }
  }

  // ----- Modo jugador (enlace de solo lectura) -----
  function sharedToken() { const token = localStorage.getItem(SHARED_TOKEN_KEY); return UUID_RE.test(token || "") ? token : null; }

  function captureShareParams() {
    const params = new URLSearchParams(location.search);
    if (!params.has("lib") && !params.has("play")) return { lib: null, play: null };
    const valid = value => (UUID_RE.test(value || "") ? value : null);
    const found = { lib: valid(params.get("lib")), play: valid(params.get("play")) };
    window.history.replaceState(null, "", location.pathname + location.hash);
    return found;
  }

  function sharedPlayTokens() {
    const list = safeParse(localStorage.getItem(SHARED_PLAYS_KEY), []);
    return Array.isArray(list) ? [...new Set(list.filter(token => UUID_RE.test(token || "")))].slice(-30) : [];
  }

  function applySharedLibrary(lib) {
    if (!sharedMode) sharedBackup = plays;
    sharedMode = true; sharedMeta.team = lib.team || "";
    plays = (Array.isArray(lib.plays) ? lib.plays : []).map(row => ({ ...fromCloudRow(row), readOnly: true }));
    if (!plays.some(play => play.id === activePlayId)) activePlayId = null;
    document.body.classList.add("shared-mode"); renderPlays(); updateCloudUI();
  }

  function exitSharedMode() {
    if (!sharedMode) return;
    plays = sharedBackup || []; sharedBackup = null; sharedMode = false; activePlayId = null;
    document.body.classList.remove("shared-mode"); renderPlays(); updateCloudUI();
  }

  function forgetSharedLink() { localStorage.removeItem(SHARED_TOKEN_KEY); localStorage.removeItem(SHARED_PLAYS_KEY); localStorage.removeItem(SHARED_CACHE_KEY); }

  // Carga la biblioteca (token de equipo) y las jugadas sueltas recibidas por enlace. Devuelve {token: idDeJugada} o null.
  async function refreshSharedLibrary({ announce = false } = {}) {
    const libToken = sharedToken(); const playTokens = sharedPlayTokens();
    if ((!libToken && !playTokens.length) || cloud?.signedIn || !cloud?.enabled) return null;
    sharedMeta.offline = false; let merged = null; const idByToken = {};
    try {
      const [libData, ...singles] = await Promise.all([libToken ? cloud.getSharedLibrary(libToken) : null, ...playTokens.map(token => cloud.getSharedPlay(token))]);
      const byId = new Map(); let team = libData?.team || "";
      if (libToken && !libData) { localStorage.removeItem(SHARED_TOKEN_KEY); showToast("El enlace de la biblioteca ya no es válido. Pide uno nuevo a tu entrenador.", "!"); }
      (libData?.plays || []).forEach(row => byId.set(row.id, row));
      const validTokens = [];
      singles.forEach((data, index) => { const row = data?.plays?.[0]; if (row) { validTokens.push(playTokens[index]); byId.set(row.id, row); idByToken[playTokens[index]] = row.id; team = team || data.team || ""; } });
      if (validTokens.length !== playTokens.length) { localStorage.setItem(SHARED_PLAYS_KEY, JSON.stringify(validTokens)); if (!libData) showToast("Un enlace de jugada ya no es válido.", "!"); }
      merged = { team, plays: [...byId.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) };
      if (!libData && !validTokens.length) { forgetSharedLink(); exitSharedMode(); return null; }
      localStorage.setItem(SHARED_CACHE_KEY, JSON.stringify({ library: merged }));
    } catch {
      const cached = safeParse(localStorage.getItem(SHARED_CACHE_KEY), null);
      if (cached?.library) { merged = cached.library; sharedMeta.offline = true; merged.plays.forEach(row => { const token = playTokens.find(t => idByToken[t] === row.id); if (token) idByToken[token] = row.id; }); }
      else { showToast("No se pudo cargar la biblioteca. Comprueba la conexión.", "!"); return null; }
    }
    sharedFetchedAt = Date.now(); applySharedLibrary(merged);
    if (announce) showToast(sharedMeta.offline ? "Sin conexión: mostrando la última copia guardada" : `Jugadas de ${merged.team || "tu equipo"} cargadas`, sharedMeta.offline ? "!" : "☁");
    return idByToken;
  }

  function leaveSharedMode() {
    forgetSharedLink(); exitSharedMode(); els.cloudDialog.close(); showToast("Has salido del modo jugador");
  }

  async function initializeApp() {
    const link = captureShareParams();
    await initializeCloud();
    if (cloud?.signedIn) {
      if (link.play && cloud.enabled) {
        try { const data = await cloud.getSharedPlay(link.play); const row = data?.plays?.[0]; if (row) playSequence({ ...fromCloudRow(row), readOnly: true }); else showToast("El enlace de la jugada ya no es válido", "!"); }
        catch { showToast("No se pudo abrir la jugada. Comprueba la conexión.", "!"); }
      } else if (link.lib) showToast("Ya tienes sesión de entrenador: ves la biblioteca completa", "☁");
      return;
    }
    if (link.lib) localStorage.setItem(SHARED_TOKEN_KEY, link.lib);
    if (link.play) localStorage.setItem(SHARED_PLAYS_KEY, JSON.stringify([...new Set([...sharedPlayTokens(), link.play])].slice(-30)));
    if (!sharedToken() && !sharedPlayTokens().length) return;
    const ids = await refreshSharedLibrary({ announce: Boolean(link.lib || link.play) });
    const target = link.play && ids ? plays.find(play => play.id === ids[link.play]) : null;
    if (target) playSequence(target);
  }

  async function uploadPlayToCloud(play) {
    if (!cloud?.signedIn || play.cloudId || cloud.role === "viewer") return;
    try {
      const row = await cloud.createPlay(play);
      const saved = fromCloudRow(row);
      const index = plays.findIndex(item => item.id === play.id);
      if (index >= 0) plays[index] = saved;
      if (activePlayId === play.id) activePlayId = saved.id;
      persistPlays(); renderPlays(); updateCloudUI("online");
      showToast(`“${saved.name}” compartida con el equipo`, "☁");
      return saved;
    } catch (error) {
      const message = friendlyCloudError(error);
      updateCloudUI("error", message);
      showToast("Guardada localmente; sincronización pendiente", "!");
      return null;
    }
  }

  async function syncCloudLibrary({ announce = false } = {}) {
    if (!cloud?.signedIn || cloudSyncing) return;
    cloudSyncing = true; updateCloudUI("syncing"); setCloudError(els.cloudSessionError);
    let uploadError = "";
    try {
      await processCloudDeletes();
      const pending = plays.filter(play => !play.cloudId);
      if (cloud.role !== "viewer") {
        for (const play of pending) {
          try {
            const saved = fromCloudRow(await cloud.createPlay(play));
            const index = plays.findIndex(item => item.id === play.id);
            if (index >= 0) plays[index] = saved;
            if (activePlayId === play.id) activePlayId = saved.id;
          } catch (error) { uploadError = friendlyCloudError(error); break; }
        }
      } else if (pending.length) uploadError = "Tu usuario es de solo lectura; las jugadas nuevas permanecen guardadas localmente.";

      if (cloud.role !== "viewer") {
        for (const play of plays.filter(item => item.cloudId && item.dirty)) {
          try { const saved = fromCloudRow(await cloud.updatePlay(play.cloudId, play)); const index = plays.findIndex(item => item.id === play.id); if (index >= 0) plays[index] = saved; }
          catch (error) { uploadError = friendlyCloudError(error); }
        }
      }

      const remoteRows = await cloud.listPlays();
      const hiddenIds = new Set(cloudDeleteQueue());
      const pendingLocal = plays.filter(play => !play.cloudId);
      const dirtyLocal = new Map(plays.filter(play => play.cloudId && play.dirty).map(play => [play.cloudId, play]));
      plays = [...pendingLocal, ...remoteRows.filter(row => !hiddenIds.has(row.id)).map(row => dirtyLocal.get(row.id) || fromCloudRow(row))];
      cloudLastSyncAt = new Date(); persistPlays(); renderPlays();
      updateCloudUI(uploadError ? "error" : "online", uploadError);
      if (announce) showToast(uploadError ? "Biblioteca actualizada; quedan jugadas pendientes" : "Biblioteca compartida actualizada", uploadError ? "!" : "☁");
    } catch (error) {
      const message = friendlyCloudError(error);
      updateCloudUI("error", message);
      if (announce) showToast("No se pudo sincronizar; puedes seguir trabajando", "!");
    } finally {
      cloudSyncing = false;
      els.cloudSyncBtn.disabled = false;
      els.cloudLoginBtn.disabled = false;
    }
  }

  function openCloudDialog() {
    closeMobilePanel(); updateCloudUI(); setCloudError(els.cloudLoginError);
    if (!els.cloudDialog.open) els.cloudDialog.showModal();
  }

  let signupMode = false;
  function setSignupMode(on) {
    signupMode = on; setCloudError(els.cloudLoginError);
    els.cloudLoginBtn.textContent = on ? "Crear cuenta" : "Iniciar sesión y sincronizar";
    els.cloudModeBtn.textContent = on ? "¿Ya tienes cuenta? Iniciar sesión" : "¿No tienes cuenta? Crear cuenta";
    els.cloudPasswordInput.autocomplete = on ? "new-password" : "current-password";
    els.cloudLoginHelp.textContent = on ? "Crear la cuenta no da acceso por sí solo: después tu administrador debe añadirte al equipo con tu correo." : "Solo los miembros dados de alta en HCCocentainta pueden acceder.";
  }

  async function signUpToCloud() {
    setCloudError(els.cloudLoginError); els.cloudLoginBtn.disabled = true; els.cloudLoginBtn.textContent = "Creando cuenta…";
    try {
      const { needsConfirmation } = await cloud.signUp(els.cloudEmailInput.value.trim(), els.cloudPasswordInput.value);
      els.cloudPasswordInput.value = ""; setSignupMode(false);
      els.cloudLoginHelp.textContent = needsConfirmation ? "Cuenta creada. Confirma tu correo con el mensaje que te hemos enviado y pide a tu administrador que te añada al equipo." : "Cuenta creada. Pide a tu administrador que te añada al equipo con este correo y después inicia sesión.";
      showToast("Cuenta creada", "✓");
    } catch (error) { setCloudError(els.cloudLoginError, friendlyCloudError(error)); }
    finally { els.cloudLoginBtn.disabled = false; els.cloudLoginBtn.textContent = signupMode ? "Crear cuenta" : "Iniciar sesión y sincronizar"; }
  }

  async function loginToCloud(event) {
    event.preventDefault();
    if (signupMode) return signUpToCloud();
    setCloudError(els.cloudLoginError); els.cloudLoginBtn.disabled = true; els.cloudLoginBtn.textContent = "Conectando…";
    try {
      await cloud.signIn(els.cloudEmailInput.value.trim(), els.cloudPasswordInput.value);
      forgetSharedLink(); exitSharedMode();
      els.cloudPasswordInput.value = ""; updateCloudUI("syncing");
      await syncCloudLibrary({ announce: true });
    } catch (error) {
      setCloudError(els.cloudLoginError, friendlyCloudError(error));
      updateCloudUI(cloud?.signedIn ? "error" : "local");
    } finally {
      els.cloudLoginBtn.disabled = false; els.cloudLoginBtn.textContent = "Iniciar sesión y sincronizar";
    }
  }

  async function logoutCloud() {
    try { await cloud.signOut(); }
    catch { cloud.clearSession(); }
    cloudLastSyncAt = null; updateCloudUI("local"); els.cloudDialog.close(); showToast("Sesión cerrada; queda disponible la copia local");
  }

  async function initializeCloud() {
    if (!cloud?.enabled) { updateCloudUI("local"); return; }
    updateCloudUI("local");
    try {
      if (await cloud.restoreSession()) await syncCloudLibrary();
    } catch (error) {
      const message = friendlyCloudError(error);
      updateCloudUI(cloud.signedIn ? "error" : "local", message);
    }
  }

  function loadPlay(play) {
    stopPlayback(); activePlayId = play.id; players = clone(play.initialPlayers); drawings = clone(play.initialDrawings || []); ball = clone(play.initialBall || { ownerId: "h1", x: 38, y: 28 }); renderPlayers(); renderBall(); renderDrawings(); renderPlays(); closeMobilePanel(); showToast(`“${play.name}” cargada`);
  }

  const SPEEDS = [0.5, 1, 2];
  let playbackSpeed = 1;
  const newPlayback = () => ({ running: false, paused: false, play: null, time: 0, next: 0, tweens: [], raf: null, last: 0 });
  let playback = newPlayback();

  function moveTween(action) {
    const player = players.find(p => p.id === action.playerId); const node = $(`.player[data-id="${action.playerId}"]`); if (!player || !node) return null;
    const points = action.points; const trail = action.trail ? { type: "move", points: [points[0]] } : null; if (trail) drawings.push(trail);
    return {
      start: action.at, duration: Math.max(300, action.duration),
      update(progress) {
        const { point, segment } = pointAlong(points, progress); const pos = percentFromPoint(point);
        player.x = pos.x; player.y = pos.y; node.style.setProperty("--x", pos.x); node.style.setProperty("--y", pos.y);
        if (ball.ownerId === player.id) renderBall();
        if (trail) { trail.points = progress >= 1 ? clone(points) : points.slice(0, segment + 1).concat(point); renderDrawings(); }
      },
      finish() {}
    };
  }

  function startAction(action) {
    if (action.type === "move") { const tween = moveTween(action); if (tween) playback.tweens.push(tween); }
    else if (action.type === "possession") setBallOwner(action.playerId);
    else {
      drawings.push({ type: action.type, points: clone(action.points) }); renderDrawings();
      const tween = ballTween(clone(action.points), action.duration, action.type === "pass" ? action.targetId : null);
      tween.start = action.at; playback.tweens.push(tween);
    }
  }

  function advanceTo(time) {
    const actions = playback.play.actions;
    playback.time = time;
    while (playback.next < actions.length && actions[playback.next].at <= time) startAction(actions[playback.next++]);
    playback.tweens = playback.tweens.filter(tween => {
      const progress = clamp((time - tween.start) / tween.duration, 0, 1); tween.update(progress);
      if (progress >= 1) { tween.finish(); return false; }
      return true;
    });
  }

  function resetPlaybackBoard(play) {
    cancelAnimationFrame(ballAnimationFrame); ballAnimationFrame = null; els.ball.classList.remove("travelling");
    $$(".player.receiving", els.playersLayer).forEach(node => node.classList.remove("receiving"));
    players = clone(play.initialPlayers); drawings = clone(play.initialDrawings || []); ball = clone(play.initialBall || { ownerId: "h1", x: 38, y: 28 });
    playback.time = 0; playback.next = 0; playback.tweens = [];
    renderPlayers(); renderBall(); renderDrawings();
  }

  function updatePlaybackUI() {
    const ended = !playback.running;
    els.pbToggle.textContent = ended ? "↺" : playback.paused ? "▶" : "❚❚";
    els.pbToggle.setAttribute("aria-label", ended ? "Repetir jugada" : playback.paused ? "Reanudar" : "Pausar");
    els.pbSpeed.textContent = `${playbackSpeed}×`;
    const total = Math.max(1, playback.play?.duration || 1);
    els.pbSeek.max = String(total); els.pbSeek.value = String(Math.min(total, playback.time));
    els.clockLabel.textContent = formatDuration(playback.time);
  }

  function playbackTick(now) {
    if (!playback.running || playback.paused) return;
    const dt = Math.min(now - playback.last, 100); playback.last = now;
    advanceTo(playback.time + dt * playbackSpeed);
    const finished = playback.time >= playback.play.duration && playback.next >= playback.play.actions.length && !playback.tweens.length;
    if (finished) { playback.running = false; playback.raf = null; updatePlaybackUI(); updateWakeLock(); return; }
    updatePlaybackUI();
    playback.raf = requestAnimationFrame(playbackTick);
  }

  function resumePlayback() {
    if (!playback.play) return;
    if (!playback.running) { resetPlaybackBoard(playback.play); playback.running = true; }
    playback.paused = false; playback.last = performance.now();
    cancelAnimationFrame(playback.raf); playback.raf = requestAnimationFrame(playbackTick); updatePlaybackUI(); updateWakeLock();
  }

  function pausePlayback() {
    if (!playback.running) return;
    playback.paused = true; cancelAnimationFrame(playback.raf); playback.raf = null; updatePlaybackUI(); updateWakeLock();
  }

  function seekPlayback(time) {
    if (!playback.play) return;
    pausePlayback();
    const target = clamp(time, 0, playback.play.duration);
    resetPlaybackBoard(playback.play); playback.running = true; playback.paused = true;
    for (let t = 0; t < target; t += 100) advanceTo(t);
    advanceTo(target); updatePlaybackUI();
  }

  function togglePlayback() {
    if (!playback.play) return;
    if (!playback.running || playback.paused) resumePlayback(); else pausePlayback();
  }

  function restartPlayback() { if (playback.play) { seekPlayback(0); resumePlayback(); } }

  function cyclePlaybackSpeed() { playbackSpeed = SPEEDS[(SPEEDS.indexOf(playbackSpeed) + 1) % SPEEDS.length]; updatePlaybackUI(); }

  function playSequence(play) {
    if (blockedWhileRecording()) return;
    stopPlayback();
    activePlayId = play.id; playback.play = play; resetPlaybackBoard(play); renderPlays(); closeMobilePanel();
    els.playbackBar.hidden = false; resumePlayback();
  }

  function stopPlayback() {
    cancelAnimationFrame(playback.raf); cancelAnimationFrame(ballAnimationFrame); ballAnimationFrame = null; els.ball.classList.remove("travelling");
    $$(".player.receiving", els.playersLayer).forEach(node => node.classList.remove("receiving"));
    playback = newPlayback(); els.playbackBar.hidden = true; els.clockLabel.textContent = "00:00"; updateWakeLock();
  }

  function resetBoard() {
    if (blockedWhileRecording()) return;
    stopPlayback(); pushHistory();
    players = clone(initialPlayers).map(p => ({ ...p, ...(p.side === "home" ? team.roster?.[p.id] : {}) })); drawings = []; ball = { ownerId: "h1", x: 38, y: 28 }; activePlayId = null; renderPlayers(); renderBall(); renderDrawings(); renderPlays(); showToast("Pizarra restablecida", "↺");
  }

  function openTeamDialog() {
    els.teamNameInput.value = team.name || "HCCocentainta";
    els.rosterEditor.innerHTML = players.filter(p => p.side === "home").map(player => `<div class="roster-row" data-id="${player.id}"><span class="roster-preview ${player.keeper ? "keeper" : ""}">${escapeHtml(player.number)}</span><label class="roster-field">Dorsal<input class="number-input" maxlength="3" value="${escapeHtml(player.number)}"></label><label class="roster-field">Nombre del jugador<input class="name-input" maxlength="20" value="${escapeHtml(player.name)}"></label></div>`).join("");
    els.teamDialog.showModal();
  }

  function saveTeam(event) {
    event.preventDefault();
    team.name = els.teamNameInput.value.trim() || "HCCocentainta"; team.roster ||= {};
    $$(".roster-row", els.rosterEditor).forEach(row => { const number = $(".number-input", row).value.trim() || "–"; const name = $(".name-input", row).value.trim() || "Jugador"; team.roster[row.dataset.id] = { number, name }; const player = players.find(p => p.id === row.dataset.id); Object.assign(player, { number, name }); });
    localStorage.setItem(STORAGE_TEAM, JSON.stringify(team)); els.homeTeamName.textContent = team.name; els.teamDialog.close(); renderPlayers(); renderBall(); showToast("Plantilla actualizada");
  }

  function showToast(message, icon = "✓") {
    els.toastText.textContent = message; els.toastIcon.textContent = icon; els.toast.classList.add("show"); clearTimeout(showToast.timer); showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function isLandscapeBoardMode() { return landscapeMedia.matches; }

  function restoreElement(element) {
    const marker = elementHomes.get(element);
    if (marker?.parentNode) marker.parentNode.insertBefore(element, marker.nextSibling);
  }

  function setToolbarCollapsed(collapsed, persist = true) {
    toolbarCollapsed = toolbarPinned ? false : collapsed;
    els.toolbar.classList.toggle("collapsed", toolbarCollapsed);
    els.toolbarToggle.setAttribute("aria-label", toolbarCollapsed ? "Abrir herramientas; mantén pulsado para mover la barra" : "Cerrar herramientas; mantén pulsado para mover la barra");
    els.toolbarToggle.title = toolbarCollapsed ? "Abrir · Mantén pulsado para mover" : "Cerrar · Mantén pulsado para mover";
    if (persist) localStorage.setItem(TOOLBAR_COLLAPSED_KEY, String(toolbarCollapsed));
    if (isLandscapeBoardMode()) requestAnimationFrame(keepToolbarInsideRink);
  }

  function setToolbarPinned(pinned) {
    toolbarPinned = pinned;
    localStorage.setItem(TOOLBAR_PINNED_KEY, String(toolbarPinned));
    els.toolbar.classList.toggle("pinned", toolbarPinned);
    els.toolbarPin.setAttribute("aria-pressed", String(toolbarPinned));
    els.toolbarPin.setAttribute("aria-label", toolbarPinned ? "Desfijar barra de herramientas" : "Fijar barra de herramientas abierta");
    els.toolbarPin.title = toolbarPinned ? "Desfijar barra" : "Fijar barra abierta";
    if (toolbarPinned) setToolbarCollapsed(false);
  }

  function positionToolbar(left, top) {
    const rinkRect = els.rink.getBoundingClientRect();
    const maxLeft = Math.max(4, rinkRect.width - els.toolbar.offsetWidth - 4);
    const maxTop = Math.max(4, rinkRect.height - els.toolbar.offsetHeight - 4);
    els.toolbar.style.left = `${clamp(left, 4, maxLeft)}px`;
    els.toolbar.style.top = `${clamp(top, 4, maxTop)}px`;
    els.toolbar.style.right = "auto";
    els.toolbar.style.bottom = "auto";
  }

  function keepToolbarInsideRink() {
    if (!isLandscapeBoardMode() || els.toolbar.parentElement !== els.rink) return;
    const rinkRect = els.rink.getBoundingClientRect(); const toolbarRect = els.toolbar.getBoundingClientRect();
    positionToolbar(toolbarRect.left - rinkRect.left, toolbarRect.top - rinkRect.top);
  }

  function saveToolbarPosition() {
    const rinkRect = els.rink.getBoundingClientRect(); const toolbarRect = els.toolbar.getBoundingClientRect();
    const availableX = Math.max(1, rinkRect.width - toolbarRect.width); const availableY = Math.max(1, rinkRect.height - toolbarRect.height);
    localStorage.setItem(TOOLBAR_POSITION_KEY, JSON.stringify({ x: clamp((toolbarRect.left - rinkRect.left) / availableX, 0, 1), y: clamp((toolbarRect.top - rinkRect.top) / availableY, 0, 1) }));
  }

  function applySavedToolbarPosition() {
    const saved = safeParse(localStorage.getItem(TOOLBAR_POSITION_KEY), null);
    if (!saved || typeof saved.x !== "number" || typeof saved.y !== "number") return;
    const rinkRect = els.rink.getBoundingClientRect();
    positionToolbar(saved.x * Math.max(1, rinkRect.width - els.toolbar.offsetWidth), saved.y * Math.max(1, rinkRect.height - els.toolbar.offsetHeight));
  }

  function syncLandscapeMode() {
    const active = isLandscapeBoardMode();
    document.body.classList.toggle("landscape-board-mode", active);
    if (active) {
      els.rink.appendChild(els.toolbar);
      els.landscapeTopActions.append(els.mobileMenu, els.recordBtn);
      setToolbarPinned(toolbarPinned);
      setToolbarCollapsed(toolbarPinned ? false : toolbarCollapsed, false);
      requestAnimationFrame(() => { applySavedToolbarPosition(); keepToolbarInsideRink(); });
      if (!localStorage.getItem(LANDSCAPE_HELP_KEY)) {
        localStorage.setItem(LANDSCAPE_HELP_KEY, "shown");
        setTimeout(() => showToast("Herramientas: toca el botón · mantenlo pulsado para moverlo", "↔"), 650);
      }
    } else {
      restoreElement(els.toolbar); restoreElement(els.recordBtn); restoreElement(els.mobileMenu);
      els.toolbar.classList.remove("collapsed", "dragging");
      els.toolbar.style.left = ""; els.toolbar.style.top = ""; els.toolbar.style.right = ""; els.toolbar.style.bottom = "";
    }
  }

  function beginToolbarHandle(event) {
    if (!isLandscapeBoardMode()) return;
    event.preventDefault(); event.stopPropagation();
    const toolbarRect = els.toolbar.getBoundingClientRect();
    toolbarHandleGesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - toolbarRect.left, offsetY: event.clientY - toolbarRect.top, moved: false, dragging: false, timer: null };
    toolbarHandleGesture.timer = setTimeout(() => {
      if (!toolbarHandleGesture) return;
      toolbarHandleGesture.dragging = true; els.toolbar.classList.add("dragging"); navigator.vibrate?.(20);
    }, 480);
    els.toolbarToggle.setPointerCapture(event.pointerId);
  }

  function moveToolbarHandle(event) {
    const state = toolbarHandleGesture;
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (!state.dragging && distance > 10) { state.moved = true; clearTimeout(state.timer); }
    if (!state.dragging) return;
    const rinkRect = els.rink.getBoundingClientRect();
    positionToolbar(event.clientX - rinkRect.left - state.offsetX, event.clientY - rinkRect.top - state.offsetY);
  }

  function endToolbarHandle(event, cancelled = false) {
    const state = toolbarHandleGesture;
    if (!state || event.pointerId !== state.pointerId) return;
    event.preventDefault(); event.stopPropagation(); clearTimeout(state.timer);
    if (state.dragging) { els.toolbar.classList.remove("dragging"); saveToolbarPosition(); }
    else if (!state.moved && !cancelled) setToolbarCollapsed(!toolbarCollapsed);
    try { els.toolbarToggle.releasePointerCapture(event.pointerId); } catch { /* captura ya liberada */ }
    toolbarHandleGesture = null;
  }

  function openMobilePanel() {
    if (matchMedia("(max-width: 1180px)").matches || isLandscapeBoardMode()) { els.playsPanel.classList.add("open"); els.panelScrim.classList.add("open"); }
    if (cloud?.signedIn && (!cloudLastSyncAt || Date.now() - cloudLastSyncAt.getTime() > 30_000)) syncCloudLibrary();
    if (sharedMode && Date.now() - sharedFetchedAt > 30_000) refreshSharedLibrary();
  }
  function closeMobilePanel() { els.playsPanel.classList.remove("open"); els.panelScrim.classList.remove("open"); }

  $$(".tool").forEach(button => button.addEventListener("click", () => {
    setTool(button.dataset.tool);
    if (isLandscapeBoardMode() && !toolbarPinned) setTimeout(() => setToolbarCollapsed(true), 180);
  }));
  els.pbToggle.addEventListener("click", togglePlayback); els.pbRestart.addEventListener("click", restartPlayback); els.pbSpeed.addEventListener("click", cyclePlaybackSpeed); els.pbClose.addEventListener("click", stopPlayback);
  els.pbSeek.addEventListener("input", () => seekPlayback(Number(els.pbSeek.value)));
  els.saveForm.addEventListener("submit", savePendingRecording); els.discardPlayBtn.addEventListener("click", discardPendingRecording);
  els.saveDialog.addEventListener("cancel", event => { if (saveMode !== "rename") event.preventDefault(); });
  if (sessionStorage.getItem("rinklab-rotate-hint") === "closed") els.rotateHint.hidden = true;
  els.rotateHintClose.addEventListener("click", () => { els.rotateHint.hidden = true; sessionStorage.setItem("rinklab-rotate-hint", "closed"); });
  document.addEventListener("visibilitychange", updateWakeLock);
  els.rink.addEventListener("pointerdown", onPointerDown); els.rink.addEventListener("pointermove", onPointerMove); els.rink.addEventListener("pointerup", onPointerUp); els.rink.addEventListener("pointercancel", onPointerUp);
  els.recordBtn.addEventListener("click", toggleRecording); $("#newPlayBtn").addEventListener("click", startRecording); $("#resetBtn").addEventListener("click", resetBoard); $("#undoBtn").addEventListener("click", undo);
  $("#clearDrawingsBtn").addEventListener("click", () => { if (!drawings.length || blockedWhileRecording()) return; pushHistory(); drawings = []; renderDrawings(); });
  $("#editTeamBtn").addEventListener("click", openTeamDialog); $("#mobileEditTeamBtn").addEventListener("click", () => { closeMobilePanel(); openTeamDialog(); }); $("#saveTeamBtn").addEventListener("click", saveTeam); els.playsList.addEventListener("click", onPlayListClick);
  $("#mobileMenuBtn").addEventListener("click", openMobilePanel); $("#closePanelBtn").addEventListener("click", closeMobilePanel); els.panelScrim.addEventListener("click", closeMobilePanel);
  els.shareEnableBtn.addEventListener("click", enableShareLink); els.shareDisableBtn.addEventListener("click", disableShareLink); els.shareCopyBtn.addEventListener("click", copyShareLink); els.shareNativeBtn.addEventListener("click", nativeShareLink); els.exitSharedBtn.addEventListener("click", leaveSharedMode);
  els.playMenuDialog.addEventListener("click", onPlayMenuClick);
  els.playMenuDialog.addEventListener("click", event => { if (event.target === els.playMenuDialog) els.playMenuDialog.close(); });
  els.cloudAccountBtn.addEventListener("click", openCloudDialog); els.mobileCloudBtn.addEventListener("click", openCloudDialog); els.cloudLoginForm.addEventListener("submit", loginToCloud);
  els.cloudModeBtn.addEventListener("click", () => setSignupMode(!signupMode));
  els.memberAddForm.addEventListener("submit", onMemberAdd); els.memberList.addEventListener("change", onMemberListChange); els.memberList.addEventListener("click", onMemberListClick);
  $("#closeCloudDialogBtn").addEventListener("click", () => els.cloudDialog.close()); $("#cloudLogoutBtn").addEventListener("click", logoutCloud);
  els.cloudSyncBtn.addEventListener("click", () => { els.cloudSyncBtn.disabled = true; syncCloudLibrary({ announce: true }); });
  els.toolbarPin.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); setToolbarPinned(!toolbarPinned); });
  els.toolbarToggle.addEventListener("pointerdown", beginToolbarHandle); els.toolbarToggle.addEventListener("pointermove", moveToolbarHandle);
  els.toolbarToggle.addEventListener("pointerup", event => endToolbarHandle(event)); els.toolbarToggle.addEventListener("pointercancel", event => endToolbarHandle(event, true));
  els.toolbarToggle.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); if (event.detail === 0) setToolbarCollapsed(!toolbarCollapsed); });
  els.toolbarToggle.addEventListener("contextmenu", event => event.preventDefault());
  els.rosterEditor.addEventListener("input", event => { const row = event.target.closest(".roster-row"); if (row && event.target.classList.contains("number-input")) $(".roster-preview", row).textContent = event.target.value || "–"; });
  document.addEventListener("keydown", event => {
    if (event.target.matches("input")) return;
    if (event.key === " " && playback.play && !event.target.closest("button")) { event.preventDefault(); togglePlayback(); return; }
    if (["1", "2", "3", "4"].includes(event.key)) setTool({ 1: "select", 2: "move", 3: "pass", 4: "shot" }[event.key]);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
    if (event.key === "Escape") { stopPlayback(); closeMobilePanel(); if (els.cloudDialog.open) els.cloudDialog.close(); }
  });
  window.addEventListener("beforeunload", event => { if (recording || pendingRecording) { event.preventDefault(); event.returnValue = ""; } });
  (landscapeMedia.addEventListener ? landscapeMedia.addEventListener("change", syncLandscapeMode) : landscapeMedia.addListener(syncLandscapeMode));
  window.addEventListener("resize", () => { if (isLandscapeBoardMode()) requestAnimationFrame(keepToolbarInsideRink); });
  window.addEventListener("focus", () => { if (sharedMode && Date.now() - sharedFetchedAt > 60_000) refreshSharedLibrary(); if (cloud?.signedIn && (!cloudLastSyncAt || Date.now() - cloudLastSyncAt.getTime() > 60_000)) syncCloudLibrary(); });
  els.rink.addEventListener("contextmenu", event => event.preventDefault());

  syncLandscapeMode();
  els.homeTeamName.textContent = team.name || "HCCocentainta"; renderPlayers(); renderBall(); renderDrawings(); renderPlays(); initializeApp(); setTimeout(() => setTool("select"), 350);
})();
