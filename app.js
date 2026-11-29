(() => {
  "use strict";

  const STORAGE_PLAYS = "rinklab-plays-v1";
  const STORAGE_TEAM = "rinklab-team-v1";
  const VIEW = { width: 1200, height: 680 };

  const initialPlayers = [
    { id: "h1", side: "home", number: "7", name: "M. Roca", x: 35, y: 25 },
    { id: "h2", side: "home", number: "4", name: "P. Soler", x: 35, y: 75 },
    { id: "h3", side: "home", number: "10", name: "A. Vidal", x: 48, y: 39 },
    { id: "h4", side: "home", number: "9", name: "J. Costa", x: 48, y: 61 },
    { id: "hg", side: "home", number: "1", name: "L. Puig", x: 9, y: 50, keeper: true },
    { id: "a1", side: "away", number: "6", name: "Rival", x: 65, y: 25 },
    { id: "a2", side: "away", number: "8", name: "Rival", x: 65, y: 75 },
    { id: "a3", side: "away", number: "11", name: "Rival", x: 54, y: 39 },
    { id: "a4", side: "away", number: "5", name: "Rival", x: 54, y: 61 },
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
    recordTime: $("#recordTime"), clockLabel: $("#clockLabel"), recordingCard: $("#recordingCard"), playNameInput: $("#playNameInput"),
    teamDialog: $("#teamDialog"), rosterEditor: $("#rosterEditor"), teamNameInput: $("#teamNameInput"), homeTeamName: $("#homeTeamName"),
    toast: $("#toast"), toastText: $("#toastText"), toastIcon: $("#toastIcon"), playsPanel: $("#playsPanel"), panelScrim: $("#panelScrim")
  };

  let team = safeParse(localStorage.getItem(STORAGE_TEAM), { name: "Rink Club", roster: {} });
  let players = clone(initialPlayers).map(p => ({ ...p, ...(p.side === "home" ? team.roster?.[p.id] : {}) }));
  let drawings = [];
  let history = [];
  let tool = "select";
  let gesture = null;
  let recording = null;
  let recordTimer = null;
  let playback = { running: false, timers: [], frames: [] };
  let plays = safeParse(localStorage.getItem(STORAGE_PLAYS), []);
  let activePlayId = null;

  function renderPlayers() {
    els.playersLayer.innerHTML = "";
    players.forEach(player => {
      const node = document.createElement("div");
      node.className = `player ${player.side}${player.keeper ? " keeper" : ""}`;
      node.dataset.id = player.id;
      node.style.setProperty("--x", player.x);
      node.style.setProperty("--y", player.y);
      node.innerHTML = `<span class="player-disc">${escapeHtml(player.number)}</span><span class="player-label">${escapeHtml(player.name)}</span>`;
      els.playersLayer.appendChild(node);
    });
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

  function snapshot() { return { players: clone(players), drawings: clone(drawings) }; }
  function pushHistory() { history.push(snapshot()); if (history.length > 30) history.shift(); }
  function undo() {
    const previous = history.pop();
    if (!previous || playback.running) return;
    players = previous.players; drawings = previous.drawings; renderPlayers(); renderDrawings();
  }

  function setTool(next) {
    tool = next;
    $$(".tool").forEach(button => { const active = button.dataset.tool === tool; button.classList.toggle("active", active); button.setAttribute("aria-pressed", active); });
    const hints = { select: "Arrastra las fichas para colocarlas", move: "Arrastra una ficha para dibujar su recorrido", pass: "Arrastra sobre la pista para dibujar un pase", shot: "Arrastra hacia la portería para dibujar un disparo" };
    els.boardHint.textContent = hints[tool];
    els.boardHint.classList.add("visible");
    clearTimeout(setTool.hintTimer); setTool.hintTimer = setTimeout(() => els.boardHint.classList.remove("visible"), 1800);
  }

  function onPointerDown(event) {
    if (playback.running || gesture || event.button > 0) return;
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
      gesture = { kind: "drawing", pointerId: event.pointerId, startAt: performance.now(), recordAt: recording ? Date.now() - recording.startedAt : null, drawing: { type: tool, points: [start, start] } };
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
      } else history.pop();
    } else {
      const [first, last] = gesture.drawing.points;
      if (Math.hypot(last.x - first.x, last.y - first.y) > 15) {
        drawings.push(clone(gesture.drawing));
        captureAction({ type: gesture.drawing.type, points: clone(gesture.drawing.points), duration: 350, at: gesture.recordAt });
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
  function startRecording() {
    if (recording) return;
    stopPlayback();
    recording = { startedAt: Date.now(), initialPlayers: clone(players), initialDrawings: clone(drawings), actions: [] };
    els.recordBtn.classList.add("recording"); els.recordLabel.textContent = "Detener"; els.recordTime.hidden = false; els.recordingCard.hidden = false;
    els.playNameInput.value = ""; els.playNameInput.focus(); openMobilePanel(); updateRecordClock(); recordTimer = setInterval(updateRecordClock, 250);
    showToast("Grabación iniciada", "●");
  }

  function updateRecordClock() {
    if (!recording) return;
    const elapsed = Date.now() - recording.startedAt; els.recordTime.textContent = formatDuration(elapsed); els.clockLabel.textContent = formatDuration(elapsed);
  }

  function stopRecording() {
    if (!recording) return;
    clearInterval(recordTimer);
    const name = els.playNameInput.value.trim() || `Jugada ${plays.length + 1}`;
    const play = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, name, createdAt: new Date().toISOString(), duration: Date.now() - recording.startedAt, initialPlayers: recording.initialPlayers, initialDrawings: recording.initialDrawings, actions: recording.actions };
    plays.unshift(play); persistPlays(); recording = null;
    els.recordBtn.classList.remove("recording"); els.recordLabel.textContent = "Grabar jugada"; els.recordTime.hidden = true; els.recordingCard.hidden = true; els.clockLabel.textContent = "00:00";
    activePlayId = play.id; renderPlays(); showToast(`“${name}” guardada`);
  }

  function formatDuration(ms) { const seconds = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
  function persistPlays() { localStorage.setItem(STORAGE_PLAYS, JSON.stringify(plays)); }

  function renderPlays() {
    if (!plays.length) {
      els.playsList.innerHTML = `<div class="empty-state"><span class="empty-icon"><svg viewBox="0 0 24 24"><path d="M8 5h8M7 9h10M7 13h6M5 3h14v18H5z"/></svg></span><strong>Aún no hay jugadas</strong><p>Graba movimientos, pases y disparos para volver a reproducirlos aquí.</p></div>`;
      return;
    }
    els.playsList.innerHTML = plays.map(play => `<article class="play-card ${activePlayId === play.id ? "active" : ""}" data-play-id="${play.id}">
      <button class="delete-play" data-action="delete" title="Eliminar jugada" aria-label="Eliminar ${escapeHtml(play.name)}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M8 10v8M12 10v8M16 10v8M6 7l1 14h10l1-14"/></svg></button>
      <h3>${escapeHtml(play.name)}</h3><div class="play-meta"><span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${formatDuration(play.duration)}</span><span><svg viewBox="0 0 24 24"><path d="M5 19V9M12 19V5M19 19v-7"/></svg>${play.actions.length} acciones</span></div>
      <div class="card-actions"><button class="play-action primary" data-action="play"><svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"/></svg> Reproducir</button><button class="play-action" data-action="load">Cargar</button></div>
    </article>`).join("");
  }

  function onPlayListClick(event) {
    const button = event.target.closest("button[data-action]"); if (!button) return;
    const card = button.closest("[data-play-id]"); const play = plays.find(item => item.id === card.dataset.playId); if (!play) return;
    if (button.dataset.action === "delete") deletePlay(play.id);
    if (button.dataset.action === "load") loadPlay(play);
    if (button.dataset.action === "play") playSequence(play);
  }

  function deletePlay(id) {
    const play = plays.find(item => item.id === id); if (!play) return;
    plays = plays.filter(item => item.id !== id); if (activePlayId === id) activePlayId = null; persistPlays(); renderPlays(); showToast(`“${play.name}” eliminada`, "×");
  }

  function loadPlay(play) {
    stopPlayback(); activePlayId = play.id; players = clone(play.initialPlayers); drawings = clone(play.initialDrawings || []); renderPlayers(); renderDrawings(); renderPlays(); closeMobilePanel(); showToast(`“${play.name}” cargada`);
  }

  function playSequence(play) {
    stopPlayback(); loadPlay(play); playback.running = true;
    const start = performance.now();
    play.actions.forEach(action => {
      const timer = setTimeout(() => {
        if (!playback.running) return;
        if (action.type === "move") animateMove(action);
        else { drawings.push({ type: action.type, points: clone(action.points) }); renderDrawings(); }
      }, Math.max(0, action.at));
      playback.timers.push(timer);
    });
    const finalTimer = setTimeout(() => { playback.running = false; els.clockLabel.textContent = formatDuration(play.duration); showToast(`Reproducción de “${play.name}” finalizada`); }, play.duration + 700);
    playback.timers.push(finalTimer);
    const tick = () => {
      if (!playback.running) return;
      els.clockLabel.textContent = formatDuration(performance.now() - start);
      playback.frames.push(requestAnimationFrame(tick));
    };
    tick(); closeMobilePanel();
  }

  function animateMove(action) {
    const player = players.find(p => p.id === action.playerId); const node = $(`.player[data-id="${action.playerId}"]`); if (!player || !node) return;
    const points = action.points; const segments = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y)); const total = segments.reduce((sum, n) => sum + n, 0) || 1;
    const started = performance.now(); const trail = action.trail ? { type: "move", points: [points[0]] } : null; if (trail) drawings.push(trail);
    const frame = now => {
      if (!playback.running) return;
      const progress = clamp((now - started) / Math.max(300, action.duration), 0, 1); const target = total * progress; let passed = 0; let point = points[points.length - 1]; let segmentIndex = segments.length - 1;
      for (let i = 0; i < segments.length; i++) { if (passed + segments[i] >= target) { const t = (target - passed) / (segments[i] || 1); point = { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t }; segmentIndex = i; break; } passed += segments[i]; }
      const pos = percentFromPoint(point); player.x = pos.x; player.y = pos.y; node.style.setProperty("--x", pos.x); node.style.setProperty("--y", pos.y);
      if (trail) { trail.points = points.slice(0, segmentIndex + 1).concat(point); renderDrawings(); }
      if (progress < 1) playback.frames.push(requestAnimationFrame(frame)); else if (trail) { trail.points = clone(points); renderDrawings(); }
    };
    playback.frames.push(requestAnimationFrame(frame));
  }

  function stopPlayback() {
    playback.running = false; playback.timers.forEach(clearTimeout); playback.frames.forEach(cancelAnimationFrame); playback = { running: false, timers: [], frames: [] }; els.clockLabel.textContent = "00:00";
  }

  function resetBoard() {
    stopPlayback(); pushHistory();
    players = clone(initialPlayers).map(p => ({ ...p, ...(p.side === "home" ? team.roster?.[p.id] : {}) })); drawings = []; activePlayId = null; renderPlayers(); renderDrawings(); renderPlays(); showToast("Pizarra restablecida", "↺");
  }

  function openTeamDialog() {
    els.teamNameInput.value = team.name || "Rink Club";
    els.rosterEditor.innerHTML = players.filter(p => p.side === "home").map(player => `<div class="roster-row" data-id="${player.id}"><span class="roster-preview ${player.keeper ? "keeper" : ""}">${escapeHtml(player.number)}</span><label class="roster-field">Dorsal<input class="number-input" maxlength="3" value="${escapeHtml(player.number)}"></label><label class="roster-field">Nombre del jugador<input class="name-input" maxlength="20" value="${escapeHtml(player.name)}"></label></div>`).join("");
    els.teamDialog.showModal();
  }

  function saveTeam(event) {
    event.preventDefault();
    team.name = els.teamNameInput.value.trim() || "Rink Club"; team.roster ||= {};
    $$(".roster-row", els.rosterEditor).forEach(row => { const number = $(".number-input", row).value.trim() || "–"; const name = $(".name-input", row).value.trim() || "Jugador"; team.roster[row.dataset.id] = { number, name }; const player = players.find(p => p.id === row.dataset.id); Object.assign(player, { number, name }); });
    localStorage.setItem(STORAGE_TEAM, JSON.stringify(team)); els.homeTeamName.textContent = team.name; els.teamDialog.close(); renderPlayers(); showToast("Plantilla actualizada");
  }

  function showToast(message, icon = "✓") {
    els.toastText.textContent = message; els.toastIcon.textContent = icon; els.toast.classList.add("show"); clearTimeout(showToast.timer); showToast.timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
  }

  function openMobilePanel() { if (matchMedia("(max-width: 860px)").matches) { els.playsPanel.classList.add("open"); els.panelScrim.classList.add("open"); } }
  function closeMobilePanel() { els.playsPanel.classList.remove("open"); els.panelScrim.classList.remove("open"); }

  $$(".tool").forEach(button => button.addEventListener("click", () => setTool(button.dataset.tool)));
  els.rink.addEventListener("pointerdown", onPointerDown); els.rink.addEventListener("pointermove", onPointerMove); els.rink.addEventListener("pointerup", onPointerUp); els.rink.addEventListener("pointercancel", onPointerUp);
  els.recordBtn.addEventListener("click", toggleRecording); $("#newPlayBtn").addEventListener("click", startRecording); $("#resetBtn").addEventListener("click", resetBoard); $("#undoBtn").addEventListener("click", undo);
  $("#clearDrawingsBtn").addEventListener("click", () => { if (!drawings.length) return; pushHistory(); drawings = []; renderDrawings(); });
  $("#editTeamBtn").addEventListener("click", openTeamDialog); $("#mobileEditTeamBtn").addEventListener("click", () => { closeMobilePanel(); openTeamDialog(); }); $("#saveTeamBtn").addEventListener("click", saveTeam); els.playsList.addEventListener("click", onPlayListClick);
  $("#mobileMenuBtn").addEventListener("click", openMobilePanel); $("#closePanelBtn").addEventListener("click", closeMobilePanel); els.panelScrim.addEventListener("click", closeMobilePanel);
  els.rosterEditor.addEventListener("input", event => { const row = event.target.closest(".roster-row"); if (row && event.target.classList.contains("number-input")) $(".roster-preview", row).textContent = event.target.value || "–"; });
  document.addEventListener("keydown", event => {
    if (event.target.matches("input")) return;
    if (["1", "2", "3", "4"].includes(event.key)) setTool({ 1: "select", 2: "move", 3: "pass", 4: "shot" }[event.key]);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
    if (event.key === "Escape") { stopPlayback(); closeMobilePanel(); }
  });
  window.addEventListener("beforeunload", event => { if (recording) { event.preventDefault(); event.returnValue = ""; } });
  els.rink.addEventListener("contextmenu", event => event.preventDefault());

  els.homeTeamName.textContent = team.name || "Rink Club"; renderPlayers(); renderDrawings(); renderPlays(); setTimeout(() => setTool("select"), 350);
})();
