"use strict";

const byId = id => document.getElementById(id);
const canvas = byId("field");
const context = canvas.getContext("2d");
const typing = byId("typing");
const action = byId("action");
const words = [
  "arc ash bit cry dot fly gas ion jet key log map net orb pod ray sun urn vex zap",
  "atom bolt core drift echo flare glow haze iris jolt kilo lunar mist nova orbit pulse quark rune solar tide ultra vapor warp zenith",
  "asteroid beacon cipher comet cosmic eclipse flux fusion galaxy gravity meteor nebula photon plasma quantum rocket saturn signal spectrum stellar vortex",
  "afterglow andromeda antimatter blackhole chronicle constellation equilibrium hyperspace interstellar luminance magnetosphere microgravity supernova trajectory ultraviolet"
].map(group => group.split(" "));

const background = "#06100a";
const ink = "#d9f5dd";
const green = "#a8ff91";
const sprites = {
  ship: ["0001000","0001000","0011100","1011101","1111111","1101011","0100010"],
  invader: ["0100010","0010100","0111110","1101011","1111111","1011101","1010101"],
  drone: ["0011100","0111110","1111111","1101011","1111111","0100010","1000001"]
};
const wordFont = "14px 'Press Start 2P', monospace";

const storageKey = "type-invaders-high-scores";
// NEW: Read the same account session key that auth.js sets after login.
const leaderboardSessionKey = "type-invaders-session";
// NEW: Store each player's personal bests alongside the existing profile records.
const playerProfilePrefix = "type-invaders-profile-";
let scores = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  // NEW: Keep only named account scores; older guest and number-only entries are excluded.
  if (Array.isArray(saved)) scores = saved.filter(entry => entry && typeof entry.name === "string" && entry.name.trim() && Number.isSafeInteger(entry.score) && entry.score > 0).sort((a,b) => b.score-a.score).slice(0,5);
} catch { /* Storage can be unavailable. */ }

const game = { mode:"ready", score:0, wave:1, lives:3, kills:0, elapsed:0, spawn:0, ship:.5, enemies:[], effects:[], target:null };
let width, height, previous = 0, sound = true;
let musicEnabled = true, musicTrack = "", activeMusicClip = null, musicAttempt = 0, nextKeyboardClip = 0, nextClickClip = 0;
const pad = (value, length = 5) => String(value).padStart(length, "0");
const defenseY = () => height - 106;
const shipY = () => height - 65;

// NEW: Track score updates from other tabs of this site on the same browser profile.
const liveChatEntries = new Map();
const liveChatTabKey = "type-invaders-live-chat-tab";
let liveChatTabId = sessionStorage.getItem(liveChatTabKey);
if (!liveChatTabId) {
  liveChatTabId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  sessionStorage.setItem(liveChatTabKey, liveChatTabId);
}
const liveChatChannel = "BroadcastChannel" in window ? new BroadcastChannel("type-invaders-live-scores") : null;

// NEW: Render recent gameplay announcements as chat-style text messages.
function renderLiveChat() {
  const list = byId("liveChatList");
  if (!list) return;
  list.replaceChildren();
  const entries = [...liveChatEntries.values()].filter(entry => Date.now() - entry.updatedAt < 20000).sort((a, b) => a.updatedAt - b.updatedAt).slice(-30);
  for (const entry of entries) {
    const item = document.createElement("li");
    item.textContent = entry.message;
    list.append(item);
  }
}

// NEW: Remove chat announcements and refresh the panel once they have been visible for 10 seconds.
setInterval(() => {
  const cutoff = Date.now() - 10000;
  let removedMessage = false;
  for (const [messageId, entry] of liveChatEntries) {
    if (entry.updatedAt <= cutoff) {
      liveChatEntries.delete(messageId);
      removedMessage = true;
    }
  }
  if (removedMessage) renderLiveChat();
}, 1000);

// NEW: Apply score updates received from sibling tabs, excluding this tab's own broadcast.
function receiveLiveChatUpdate(entry) {
  if (!entry || !entry.messageId || entry.tabId === liveChatTabId || typeof entry.message !== "string") return;
  if (liveChatEntries.has(entry.messageId)) return;
  liveChatEntries.set(entry.messageId, entry);
  renderLiveChat();
}

// NEW: Send this tab's current score and receive live score messages from other tabs.
if (liveChatChannel) liveChatChannel.addEventListener("message", event => receiveLiveChatUpdate(event.data));
window.addEventListener("storage", event => {
  if (event.key !== "type-invaders-live-score-message" || !event.newValue) return;
  try { receiveLiveChatUpdate(JSON.parse(event.newValue)); } catch { /* Ignore an invalid cross-tab message. */ }
});

// NEW: Publish a start, timed score, or game-over message to every other local tab.
function publishLiveChatMessage(kind) {
  const name = sessionStorage.getItem(leaderboardSessionKey) || "Guest";
  const message = kind === "start"
    ? name + " start playing!"
    : kind === "lost"
      ? name + " died with " + game.score + " scores!"
      : name + " got " + game.score + " scores";
  const entry = {
    messageId: liveChatTabId + "-" + Date.now() + "-" + Math.random(),
    tabId: liveChatTabId,
    message,
    updatedAt: Date.now()
  };
  liveChatEntries.set(entry.messageId, entry);
  while (liveChatEntries.size > 30) liveChatEntries.delete(liveChatEntries.keys().next().value);
  renderLiveChat();
  if (liveChatChannel) liveChatChannel.postMessage(entry);
  try { localStorage.setItem("type-invaders-live-score-message", JSON.stringify(entry)); } catch { /* BroadcastChannel remains available when storage is blocked. */ }
}

// NEW: Post the current score every 20 seconds while gameplay is active in this tab.
setInterval(() => {
  if (game.mode === "running") publishLiveChatMessage("score");
}, 20000);

function createAudioClip(path, volume, loop = false, preload = "none") {
  const clip = new Audio();
  clip.preload = preload;
  clip.volume = volume;
  clip.loop = loop;
  clip.src = path;
  return clip;
}

const keyboardClips = [
  createAudioClip("./SFXs/KeyboardType-1.mp3", .3),
  createAudioClip("./SFXs/KeyboardType-2.mp3", .3)
];
const clickClips = [
  createAudioClip("./SFXs/Click1.mp3", .35),
  createAudioClip("./SFXs/Click2.mp3", .35)
];
const beamClip = createAudioClip("./SFXs/BeamAttack.mp3", .5);
const startGameClip = createAudioClip("./SFXs/StartGameClick.mp3", .45);
const typingWrongClip = createAudioClip("./SFXs/TypingWrong.mp3", .45);
const sfxClips = [...keyboardClips, ...clickClips, beamClip, startGameClip, typingWrongClip];
const musicClips = {
  menu: createAudioClip("./SFXs/MenuMusic.mp3", .38, true, "none"),
  game: createAudioClip("./SFXs/BattleTheme.mp3", .38, true, "none")
};

function playClip(clip) {
  if (!sound || !clip) return;
  try {
    clip.pause();
    clip.currentTime = 0;
    const playback = clip.play();
    playback?.catch(() => {});
  } catch { /* Keep gameplay running if audio is unavailable. */ }
}

function playTypingSfx() {
  playClip(keyboardClips[nextKeyboardClip]);
  nextKeyboardClip = 1 - nextKeyboardClip;
}

function playUiClick() {
  playClip(clickClips[nextClickClip]);
  nextClickClip = 1 - nextClickClip;
}

function syncMusic() {
  if (!musicEnabled || document.hidden) {
    musicAttempt++;
    activeMusicClip?.pause();
    if (activeMusicClip) {
      try { activeMusicClip.currentTime = 0; } catch { /* Ignore an unfinished media seek. */ }
    }
    activeMusicClip = null;
    musicTrack = "";
    return;
  }
  const nextTrack = game.mode === "running" ? "game" : "menu";
  if (musicTrack === nextTrack && activeMusicClip) return;
  activeMusicClip?.pause();
  if (activeMusicClip) {
    try { activeMusicClip.currentTime = 0; } catch { /* Ignore an unfinished media seek. */ }
  }
  musicTrack = nextTrack;
  activeMusicClip = musicClips[nextTrack];
  const attempt = ++musicAttempt;
  const handleMusicStartFailure = () => {
    if (attempt !== musicAttempt) return;
    musicEnabled = false;
    musicTrack = "";
    activeMusicClip = null;
    byId("music").textContent = "Tap for music";
    byId("music").setAttribute("aria-pressed", "false");
  };
  try {
    const playback = activeMusicClip.play();
    playback?.catch(handleMusicStartFailure);
  } catch {
    handleMusicStartFailure();
  }
}

function renderScores() {
  const list = byId("scores");
  list.replaceChildren();
  for (let i = 0; i < 5; i++) {
    const row = document.createElement("li");
    // NEW: Show each registered player's name beside their saved score.
    row.textContent = scores[i] ? scores[i].name + " : " + pad(scores[i].score) : "—";
    list.append(row);
  }
}

// NEW: Use a separate local profile for each registered account and one for Guest.
function getPlayerProfileKey() {
  const username = sessionStorage.getItem(leaderboardSessionKey);
  return playerProfilePrefix + (username ? "user-" + username.toLowerCase() : "guest");
}

// NEW: Load validated personal bests while retaining any other saved profile fields.
function getPlayerProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(getPlayerProfileKey()) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      return {
        ...saved,
        highestScore: Number.isSafeInteger(saved.highestScore) && saved.highestScore >= 0 ? saved.highestScore : 0,
        highestWave: Number.isSafeInteger(saved.highestWave) && saved.highestWave > 0 ? saved.highestWave : 1
      };
    }
  } catch { /* Use default profile values if stored data is unavailable. */ }
  return { highestScore: 0, highestWave: 1 };
}

// NEW: Save personal bests for the current player after a game ends.
function savePlayerProfile() {
  const profile = getPlayerProfile();
  profile.highestScore = Math.max(profile.highestScore, game.score);
  profile.highestWave = Math.max(profile.highestWave, game.wave);
  try {
    localStorage.setItem(getPlayerProfileKey(), JSON.stringify(profile));
  } catch { /* Keep the completed game playable if profile storage is unavailable. */ }
}

// NEW: Refresh the profile dialog from the logged-in account or Guest's saved record.
function renderPlayerProfile() {
  const username = sessionStorage.getItem(leaderboardSessionKey);
  const profile = getPlayerProfile();
  byId("profileDialogName").textContent = username || "Guest";
  byId("profileHighscore").textContent = pad(profile.highestScore);
  byId("profileHighestWave").textContent = pad(profile.highestWave, 2);
}

// NEW: Open and close the profile dialog from the player name button.
byId("accountName").addEventListener("click", () => {
  renderPlayerProfile();
  byId("profileDialog").showModal();
});
byId("closeProfile").addEventListener("click", () => byId("profileDialog").close());
byId("profileDialog").addEventListener("click", event => {
  if (event.target === byId("profileDialog")) byId("profileDialog").close();
});

function renderHud() {
  byId("score").textContent = pad(game.score);
  byId("wave").textContent = pad(game.wave, 2);
  byId("hull").textContent = Array.from({length:3}, (_, i) => i < game.lives ? "♥" : "♡").join(" ");
  byId("hull").setAttribute("aria-label", game.lives + " lives");
}

byId("sound").addEventListener("click", () => {
  sound = !sound;
  if (sound) {
    for (const clip of sfxClips) {
      clip.preload = "auto";
      clip.load();
    }
    playUiClick();
  } else {
    for (const clip of sfxClips) clip.pause();
  }
  byId("sound").textContent = sound ? "Sound on" : "Sound off";
  byId("sound").setAttribute("aria-pressed", String(sound));
});

byId("music").addEventListener("click", () => {
  musicEnabled = !musicEnabled;
  byId("music").textContent = musicEnabled ? "Music on" : "Music off";
  byId("music").setAttribute("aria-pressed", String(musicEnabled));
  syncMusic();
});

byId("sound").textContent = "Sound on";
byId("sound").setAttribute("aria-pressed", "true");
byId("music").textContent = "Music on";
byId("music").setAttribute("aria-pressed", "true");
syncMusic();

const crtSettings = [
  ["crtScanlines", "crt-scanlines", true],
  ["crtGlow", "crt-glow", true],
  ["crtVignette", "crt-vignette", false]
];
let savedCrtSettings = {};
try {
  const saved = JSON.parse(localStorage.getItem("type-invaders-crt-settings") || "{}");
  if (saved && typeof saved === "object" && !Array.isArray(saved)) savedCrtSettings = saved;
} catch { /* Use the default display settings. */ }
for (const [id, className, defaultValue] of crtSettings) {
  const option = byId(id);
  option.checked = typeof savedCrtSettings[id] === "boolean" ? savedCrtSettings[id] : defaultValue;
  document.body.classList.toggle(className, option.checked);
  option.addEventListener("change", () => {
    document.body.classList.toggle(className, option.checked);
    savedCrtSettings[id] = option.checked;
    try { localStorage.setItem("type-invaders-crt-settings", JSON.stringify(savedCrtSettings)); } catch { /* Keep the setting for this page. */ }
  });
}

function resize() {
  width = Math.min(560, document.documentElement.clientWidth - 16);
  const oldHeight = height;
  const oldDefense = defenseY();
  height = width < 400 ? 350 : 420;
  canvas.width = width;
  canvas.height = height;
  for (const id of ["playfield", "canvasFrame"]) {
    byId(id).setAttribute("width", width);
    byId(id).setAttribute("height", height);
  }
  byId("wordSlot").setAttribute("x", Math.round((width - typing.offsetWidth) / 2));
  byId("wordSlot").setAttribute("y", height - 39);
  if (oldHeight && oldHeight !== height) {
    for (const enemy of game.enemies) enemy.y *= defenseY() / oldDefense;
  }
}

function spawnEnemy() {
  const tier = Math.min(words.length - 1, Math.floor((game.wave - 1) / 2));
  const pool = words[tier].filter(word => game.enemies.every(enemy => enemy.word[0] !== word[0]));
  if (!pool.length) return;
  const word = pool[Math.floor(Math.random() * pool.length)];
  game.enemies.push({ word, matched:0, lane:Math.random(), y:42, speed:18 + Math.min(54,game.wave * 4) + Math.random() * 5, drone:Math.random() > .45 });
  describeEnemies();
}

function enemyX(enemy) {
  context.font = wordFont;
  const margin = Math.min(width / 2, Math.max(44, context.measureText(enemy.word).width / 2 + 18));
  return margin + enemy.lane * (width - margin * 2);
}

function removeEnemy(enemy) {
  game.enemies.splice(game.enemies.indexOf(enemy), 1);
  describeEnemies();
}

function describeEnemies() {
  byId("targets").textContent = game.enemies.map(enemy => enemy.word).join(", ");
}

function setMode(mode) {
  game.mode = mode;
  syncMusic();
  const running = mode === "running";
  action.hidden = running;
  typing.disabled = !running;
  if (running) {
    byId("detail").textContent = "Type an invader’s word to fire.";
    typing.focus({preventScroll:true});
    return;
  }
  byId("detail").textContent = mode === "paused"
    ? "Paused. Press Esc to resume."
    : "Game over. Score " + pad(game.score) + " · Wave " + pad(game.wave, 2);
  action.textContent = mode === "paused" ? "Resume" : "Play again";
  action.focus({preventScroll:true});
}

function resetInput() {
  typing.value = "";
  updateTarget();
}

function start() {
  playClip(startGameClip);
  Object.assign(game,{score:0,wave:1,lives:3,kills:0,elapsed:0,spawn:2.5,ship:.5,enemies:[],effects:[],target:null});
  resetInput();
  renderHud();
  spawnEnemy();
  setMode("running");
  // NEW: Announce when a player starts a new game.
  publishLiveChatMessage("start");
}

function end() {
  // NEW: Announce the player's final score when the game ends after losing their lives.
  publishLiveChatMessage("lost");
  // NEW: Update personal bests for any player, including Guest, separately from the leaderboard.
  savePlayerProfile();
  // NEW: Only save leaderboard entries when a registered account is logged in.
  const username = sessionStorage.getItem(leaderboardSessionKey);
  if (game.score > 0 && username) {
    scores = [...scores, { name: username, score: game.score }].sort((a,b) => b.score-a.score).slice(0,5);
    try { localStorage.setItem(storageKey, JSON.stringify(scores)); } catch { /* Keep scores in memory. */ }
    renderScores();
  }
  setMode("over");
}

function activate() {
  if (game.mode === "paused") {
    playUiClick();
    setMode("running");
  }
  else if (game.mode !== "running") start();
}

function updateTarget() {
  const input = typing.value.toLowerCase();
  game.target = input && game.enemies.find(enemy => enemy.word.startsWith(input[0])) || null;
  for (const enemy of game.enemies) {
    const selected = enemy === game.target;
    let count = 0;
    while (selected && count < input.length && enemy.word[count] === input[count]) count++;
    enemy.matched = count;
  }
  const match = game.target?.word.startsWith(input);
  typing.setAttribute("aria-invalid", String(Boolean(input && !match)));
  return match;
}

function shoot() {
  const enemy = game.target;
  const x = enemyX(enemy);
  game.effects.push({ x, y:enemy.y, from:game.ship * (width - 38) + 19, time:.36, hit:true });
  game.score += enemy.word.length * 10 + game.wave * 5;
  game.kills++;
  game.wave = 1 + Math.floor(game.kills / 6);
  removeEnemy(enemy);
  resetInput();
  renderHud();
  playClip(beamClip);
}

typing.addEventListener("beforeinput", event => {
  if (["insertFromPaste","insertFromDrop"].includes(event.inputType)) event.preventDefault();
});
typing.addEventListener("input", event => {
  if (game.mode !== "running" || event.isComposing) return;
  typing.value = typing.value.toLowerCase().replace(/[^a-z]/g, "");
  const wasInvalid = typing.getAttribute("aria-invalid") === "true";
  const matches = updateTarget();
  if (event.inputType?.startsWith("insert")) {
    if (typing.value && !matches && !wasInvalid) playClip(typingWrongClip);
    else playTypingSfx();
  }
  if (matches && typing.value === game.target.word) shoot();
});
action.addEventListener("click", activate);
document.addEventListener("click", event => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest("button, summary, .crt-options input");
  if (control && !control.matches("#sound, #action")) playUiClick();
}, true);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && ["running","paused"].includes(game.mode)) {
    event.preventDefault();
    setMode(game.mode === "running" ? "paused" : "running");
  } else if (event.key === "Enter" && game.mode !== "running" && (!event.target.closest("button") || event.target === action)) {
    event.preventDefault();
    activate();
  } else if (game.mode === "running" && event.target !== typing && /^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    typing.focus({preventScroll:true});
    typing.value += event.key.toLowerCase();
    const wasInvalid = typing.getAttribute("aria-invalid") === "true";
    const matches = updateTarget();
    if (typing.value && !matches && !wasInvalid) playClip(typingWrongClip);
    else playTypingSfx();
    if (matches && typing.value === game.target.word) shoot();
  }
});
canvas.addEventListener("click", () => {
  if (game.mode === "running") typing.focus({preventScroll:true});
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.mode === "running") setMode("paused");
  else syncMusic();
});

function update(dt) {
  game.elapsed += dt;
  game.spawn -= dt;
  if (game.spawn <= 0 && game.enemies.length < 5) {
    spawnEnemy();
    game.spawn = Math.max(.92, 2.8 - game.wave * .19);
  }
  for (const enemy of [...game.enemies]) {
    enemy.y += enemy.speed * dt;
    if (enemy.y >= defenseY() - 12) {
      game.effects.push({x:enemyX(enemy), y:defenseY(), time:.36, hit:false});
      const wasTarget = enemy === game.target;
      removeEnemy(enemy);
      if (wasTarget) resetInput();
      game.lives--;
      renderHud();
      if (game.lives === 0) { end(); break; }
    }
  }
  const aim = game.target ? enemyX(game.target) / width : .5;
  game.ship += (aim - game.ship) * Math.min(1, dt * 8);
}

function path(points) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();
}

function drawSprite(sprite, x, y, color, size) {
  context.fillStyle = color;
  for (const [row, pixels] of sprite.entries()) {
    for (let column = 0; column < pixels.length; column++) {
      if (pixels[column] === "1") {
        context.fillRect(Math.round(x + (column - 3.5) * size), Math.round(y + (row - 3.5) * size), size, size);
      }
    }
  }
}

function drawInvader(enemy) {
  const x = enemyX(enemy);
  const y = enemy.y;
  const selected = enemy === game.target;
  const sprite = enemy.drone ? sprites.drone : sprites.invader;
  drawSprite(sprite, x, y, selected ? green : enemy.drone ? "#79d895" : "#b3f2bd", 3);
  context.strokeStyle = green;
  context.font = wordFont;
  const textWidth = context.measureText(enemy.word).width;
  const left = x - textWidth / 2;
  context.textAlign = "left";
  context.fillStyle = background;
  context.fillRect(left - 4, y + 12, textWidth + 8, 22);
  context.fillStyle = ink;
  context.fillText(enemy.word, left, y + 28);
  if (selected) {
    context.strokeRect(left - 4, y + 12, textWidth + 8, 22);
    const accepted = enemy.word.slice(0, enemy.matched);
    context.fillStyle = green;
    context.fillText(accepted, left, y + 28);
    const matchedWidth = context.measureText(accepted).width;
    path([[left, y + 30], [left + matchedWidth, y + 30]]);
  }
}

function draw(dt) {
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#24442a";
  for (let i = 0; i < 46; i++) {
    context.fillRect(8 + (i * 137) % (width - 16), 8 + (i * 79) % (height - 16), 1, 1);
  }
  context.strokeStyle = "#456c4a";
  context.strokeRect(4.5, 4.5, width - 9, height - 9);
  context.setLineDash([4, 5]);
  path([[5, defenseY()], [width - 5, defenseY()]]);
  context.setLineDash([]);

  if (game.mode === "running") game.enemies.forEach(drawInvader);
  else {
    const center = width / 2;
    const middle = defenseY() / 2;
    if (game.mode === "ready") drawSprite(sprites.invader, center, middle - 29, "#b3f2bd", 5);
    context.textAlign = "center";
    context.fillStyle = ink;
    context.font = "14px 'Press Start 2P', monospace";
    const titles = {ready:"PRESS START", paused:"PAUSED", over:"GAME OVER"};
    context.fillText(titles[game.mode], center, middle + 13);
  }
  if (game.lives > 0) {
    drawSprite(sprites.ship, game.ship * (width - 38) + 19, shipY(), green, 4);
  }
  for (const effect of game.effects) {
    effect.time -= dt;
    const progress = 1 - Math.max(0,effect.time)/.36;
    context.globalAlpha = 1 - progress;
    context.strokeStyle = effect.hit ? green : "#f18787";
    context.lineWidth = 2;
    context.beginPath();
    if (effect.hit && progress < .45) {
      context.moveTo(effect.from, shipY() - 12);
      context.lineTo(effect.x,effect.y);
    }
    const radius = 4 + progress * 33;
    context.moveTo(effect.x + radius, effect.y);
    context.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
    context.stroke();
    context.lineWidth = 1;
    context.globalAlpha = 1;
  }
  game.effects = game.effects.filter(effect => effect.time > 0);
}

function frame(now) {
  const dt = Math.min(.05, (now - (previous || now)) / 1000);
  previous = now;
  if (game.mode === "running") update(dt);
  draw(game.mode === "paused" ? 0 : dt);
  requestAnimationFrame(frame);
}

renderScores();
renderHud();
resize();
window.addEventListener("resize", resize);
requestAnimationFrame(frame);
