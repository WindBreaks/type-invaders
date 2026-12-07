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
const danger = "#ff526d";
const feverColors = ["#ff76dd", "#ffe67e", "#71f6ff"];
const powerWords = ["kaleidoscope", "chromosphere", "prismatic", "hyperspectral"];
const feverDuration = 8;
<<<<<<< HEAD
const controls = "Type to fire. Rainbow words trigger Fever Dream; red invaders dive fast.";
=======
const diveDuration = 1.8;
const diveSpace = 40;
const announcementDuration = 2.2;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const starLayers = [
  {count:36, size:1, speed:8, color:"#24442a"},
  {count:18, size:1, speed:20, color:"#365e44"},
  {count:8, size:2, speed:36, color:"#467352"}
];
const controls = "Type an invader’s word to fire. Rainbow words boost Fever Dream. Stop red invaders before they hit your ship.";
>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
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
if (!scores.length) {
  scores = [{ name: "Sample Pilot", score: 1200 }];
  try { localStorage.setItem(storageKey, JSON.stringify(scores)); } catch { /* Keep the sample row in memory. */ }
}

const leaderboardLikesStorageKey = "type-invaders-leaderboard-likes";
function readLeaderboardLikes() {
  try {
    const saved = JSON.parse(localStorage.getItem(leaderboardLikesStorageKey) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      return Object.fromEntries(Object.entries(saved)
        .filter(([, voters]) => Array.isArray(voters))
        .map(([name, voters]) => [name, voters.filter(voter => typeof voter === "string")]));
    }
  } catch { /* Start with no likes if storage is unavailable. */ }
  return {};
}

function currentLikeVoter() {
  const username = sessionStorage.getItem(leaderboardSessionKey);
  return username ? "user:" + username.toLowerCase() : "guest";
}

const game = { mode:"ready", score:0, wave:1, lives:3, kills:0, elapsed:0, spawn:0, enemies:[], effects:[], target:null, charge:0, fever:0, spawnCount:0, starTime:0, waveAt:-Infinity, feverAt:-Infinity };
let width, height, previous = 0, sound = true;
let musicEnabled = true, musicTrack = "", activeMusicClip = null, musicAttempt = 0, nextKeyboardClip = 0, nextClickClip = 0;
const pad = (value, length = 5) => String(value).padStart(length, "0");
<<<<<<< HEAD
const defenseY = () => height - 106;
const shipY = () => height - 85;
const shipX = () => game.ship * (width - 38) + 19;
=======
const defenseY = () => shipY() - 41 - diveSpace;
const shipY = () => height - 81;
const shipX = () => width / 2;
>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b

// NEW: Track score updates from other tabs of this site on the same browser profile.
const liveChatEntries = new Map();
const liveChatTabKey = "type-invaders-live-chat-tab";
let liveChatTabId = sessionStorage.getItem(liveChatTabKey);
if (!liveChatTabId) {
  liveChatTabId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  sessionStorage.setItem(liveChatTabKey, liveChatTabId);
}
const liveChatChannel = "BroadcastChannel" in window ? new BroadcastChannel("type-invaders-live-scores") : null;

// Show each incoming score update as a short-lived floating toast.
function renderLiveChat(entry) {
  const lists = [byId("liveChatLeftList"), byId("liveChatList")].filter(Boolean);
  if (!lists.length) return;
  for (const list of lists) {
    const item = document.createElement("li");
    item.className = "live-chat-float-up";
    item.textContent = entry.message;
    list.append(item);
    window.setTimeout(() => item.remove(), 5000);
  }
}

// Keep message IDs briefly so duplicate BroadcastChannel/storage events are ignored.
setInterval(() => {
  const cutoff = Date.now() - 10000;
  for (const [messageId, entry] of liveChatEntries) {
    if (entry.updatedAt <= cutoff) liveChatEntries.delete(messageId);
  }
}, 1000);

// NEW: Apply score updates received from sibling tabs, excluding this tab's own broadcast.
function receiveLiveChatUpdate(entry) {
  if (!entry || !entry.messageId || entry.tabId === liveChatTabId || typeof entry.message !== "string") return;
  if (liveChatEntries.has(entry.messageId)) return;
  liveChatEntries.set(entry.messageId, entry);
  renderLiveChat(entry);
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
  renderLiveChat(entry);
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
  const likes = readLeaderboardLikes();
  const voter = currentLikeVoter();
  for (let i = 0; i < 5; i++) {
    const row = document.createElement("li");
    const entry = scores[i];
    if (!entry) {
      row.textContent = "—";
      list.append(row);
      continue;
    }

    const record = document.createElement("span");
    record.className = "leaderboard-record";
    const name = document.createElement("span");
    name.textContent = entry.name;
    const score = document.createElement("strong");
    score.textContent = pad(entry.score);
    record.append(name, document.createTextNode(" · "), score);

    const playerKey = entry.name.toLowerCase();
    const voters = likes[playerKey] || [];
    const liked = voters.includes(voter);
    const likeButton = document.createElement("button");
    likeButton.type = "button";
    likeButton.className = "leaderboard-like";
    likeButton.setAttribute("aria-pressed", String(liked));
    likeButton.setAttribute("aria-label", (liked ? "Unlike " : "Like ") + entry.name);
    const heart = document.createElement("span");
    heart.className = "leaderboard-heart";
    heart.setAttribute("aria-hidden", "true");
    heart.textContent = liked ? "♥" : "♡";
    const likeCount = document.createElement("span");
    likeCount.textContent = voters.length;
    likeButton.append(heart, likeCount);
    likeButton.addEventListener("click", () => {
      const updated = readLeaderboardLikes();
      const current = updated[playerKey] || [];
      updated[playerKey] = current.includes(voter)
        ? current.filter(existing => existing !== voter)
        : [...current, voter];
      try { localStorage.setItem(leaderboardLikesStorageKey, JSON.stringify(updated)); } catch { /* Keep this click local if storage is unavailable. */ }
      renderScores();
    });

    row.append(record, likeButton);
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
  height = (width < 400 ? 350 : 420) + diveSpace;
  canvas.width = width;
  canvas.height = height;
  for (const id of ["playfield", "canvasFrame"]) {
    byId(id).setAttribute("width", width);
    byId(id).setAttribute("height", height);
  }
<<<<<<< HEAD
  byId("wordSlot").setAttribute("x", Math.round((width - typing.offsetWidth) / 2));
  byId("wordSlot").setAttribute("y", height - 50);
  byId("detailSlot").setAttribute("y", height - 21);
  byId("detailSlot").setAttribute("width", width);
=======
  const wordSlot = byId("wordSlot");
  const slotWidth = Math.min(356, width - 32);
  wordSlot.setAttribute("width", slotWidth);
  wordSlot.setAttribute("x", (width - slotWidth) / 2);
  wordSlot.setAttribute("y", height - 53);
>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
  if (oldHeight && oldHeight !== height) {
    for (const enemy of game.enemies) enemy.y *= defenseY() / oldDefense;
  }
}

function spawnEnemy() {
  const tier = Math.min(words.length - 1, Math.floor((game.wave - 1) / 2));
  const available = word => game.enemies.every(enemy => enemy.word[0] !== word[0]);
  const specials = powerWords.filter(available);
  const power = game.spawnCount % 6 === 3 && specials.length > 0;
  const pool = power ? specials : words[tier].filter(available);
  if (!pool.length) return;
  const word = pool[Math.floor(Math.random() * pool.length)];
  const speed = power ? 23 : 18 + Math.min(54, Math.max(9, game.wave * 4)) + Math.random() * 5;
  game.enemies.push({word, matched:0, lane:Math.random(), y:64, speed, drone:Math.random() > .45, power, dive:0});
  game.spawnCount++;
  describeEnemies();
}

function enemyX(enemy) {
  context.font = wordFont;
  const margin = Math.min(width / 2, Math.max(44, context.measureText(enemy.word).width / 2 + 18));
  const origin = margin + enemy.lane * (width - margin * 2);
  const progress = Math.min(1, enemy.dive / diveDuration);
  return origin + (shipX() - origin) * progress * progress;
}

function removeEnemy(enemy) {
  game.enemies.splice(game.enemies.indexOf(enemy), 1);
  describeEnemies();
}

function describeEnemies() {
  byId("targets").textContent = game.enemies.map(enemy => enemy.word + (enemy.power ? " (power-up)" : "") + (enemy.dive ? " (diving)" : "")).join(", ");
}

function setMode(mode) {
  game.mode = mode;
  syncMusic();
  byId("screenShell").classList.toggle("fever-active", mode === "running" && game.fever > 0);
  const running = mode === "running";
  action.hidden = running;
  typing.disabled = !running;
  if (running) {
    byId("detail").textContent = game.fever > 0 ? "Fever Dream active. Double points, slower invaders, and +1 second per kill." : controls;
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
  Object.assign(game,{score:0,wave:1,lives:3,kills:0,elapsed:0,spawn:2.2,enemies:[],effects:[],target:null,charge:0,fever:0,spawnCount:0, starTime:0, waveAt:-Infinity, feverAt:-Infinity});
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
  game.effects.push({ x, y:enemy.y, time:.36, hit:true });
  game.score += (enemy.word.length * 10 + game.wave * 5) * (game.fever > 0 ? 2 : 1);
  if (game.fever > 0) {
    game.fever += 1;
  } else {
    game.charge = Math.min(100, game.charge + (enemy.power ? 20 : 8));
    if (game.charge === 100) {
      game.fever = feverDuration;
      game.feverAt = game.elapsed;
      game.charge = 0;
<<<<<<< HEAD
      byId("detail").textContent = "Fever Dream active. Double points and slower invaders.";
      byId("screenShell").classList.add("fever-active");
=======
      byId("detail").textContent = "Fever Dream active. Double points, slower invaders, and +1 second per kill.";
>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
    }
  }
  game.kills++;
  const nextWave = 1 + Math.floor(game.kills / 6);
  if (nextWave > game.wave) game.waveAt = game.elapsed;
  game.wave = nextWave;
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
  if (!reducedMotion.matches) game.starTime += dt * (game.fever > 0 ? 1.7 : 1);
  if (game.fever > 0) {
    game.fever = Math.max(0, game.fever - dt);
    if (game.fever === 0) {
      byId("detail").textContent = controls;
      byId("screenShell").classList.remove("fever-active");
    }
  }
  const movement = dt * (game.fever > 0 ? .55 : 1);
  game.spawn -= dt;
  if (game.spawn <= 0 && game.enemies.length < 5) {
    spawnEnemy();
    game.spawn = Math.max(.92, Math.min(2.25, 2.8 - game.wave * .19));
  }
  for (const enemy of [...game.enemies]) {
    if (enemy.dive > 0) {
      enemy.dive += movement;
      const progress = Math.min(1, enemy.dive / diveDuration);
      enemy.y = defenseY() + (shipY() - defenseY()) * progress * progress;
    } else {
      enemy.y += enemy.speed * movement;
      if (enemy.y >= defenseY()) {
        enemy.y = defenseY();
        enemy.dive = Number.EPSILON;
        describeEnemies();
      }
    }
    if (enemy.y >= shipY()) {
      game.effects.push({x:shipX(), y:shipY(), time:.36, hit:false});
      const wasTarget = enemy === game.target;
      removeEnemy(enemy);
      if (wasTarget) resetInput();
      game.lives--;
      renderHud();
      if (game.lives === 0) { end(); break; }
    }
  }
<<<<<<< HEAD
  const aim = game.target ? (enemyX(game.target) - 19) / (width - 38) : .5;
  game.ship += (aim - game.ship) * Math.min(1, dt * (game.fever > 0 ? 15 : 8));
=======
>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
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

function placeWord(enemy, x, occupied) {
  context.font = wordFont;
  const textWidth = context.measureText(enemy.word).width;
  const left = Math.max(10, Math.min(width - textWidth - 10, x - textWidth / 2));
  const maxY = shipY() - 39;
  const preferred = Math.max(45, Math.min(maxY, enemy.y + (enemy.dive ? -36 : 12)));
  const boxLeft = left - 4;
  const boxRight = left + textWidth + 4;
  const fits = y => occupied.every(box =>
    boxRight + 6 <= box.left || boxLeft - 6 >= box.right ||
    y + 26 <= box.y || y >= box.y + 26
  );
  let y = preferred;
  for (let distance = 1; !fits(y) && distance <= maxY - 45; distance++) {
    if (preferred - distance >= 45 && fits(preferred - distance)) y = preferred - distance;
    else if (preferred + distance <= maxY && fits(preferred + distance)) y = preferred + distance;
  }
  occupied.push({left:boxLeft, right:boxRight, y});
  return {left, y, textWidth};
}

function drawInvader(enemy, occupied) {
  const x = enemyX(enemy);
  const y = enemy.y;
  const selected = enemy === game.target;
  const sprite = enemy.drone ? sprites.drone : sprites.invader;
  const color = enemy.dive ? danger : enemy.power ? feverColors[0] : selected ? "#71f6ff" : enemy.drone ? "#79d895" : "#b3f2bd";
  if (enemy.dive) {
    context.shadowColor = danger;
    context.shadowBlur = 12;
  }
  drawSprite(sprite, x, y, color, enemy.power ? 4 : 3);
  context.shadowBlur = 0;
  context.strokeStyle = color;
  if (enemy.power) {
    context.font = "bold 10px monospace";
    context.textAlign = "center";
    context.fillStyle = feverColors[2];
    context.fillText("POWER UP", x, y - 19);
  }
  const {left, y:labelY, textWidth} = placeWord(enemy, x, occupied);
  const labelCenter = left + textWidth / 2;
  const labelBelow = labelY > y;
  if (Math.abs(labelCenter - x) > 5 || Math.abs(labelY - y - (enemy.dive ? -36 : 12)) > 5) {
    path([[x, y + (labelBelow ? 10 : -10)], [labelCenter, labelY + (labelBelow ? 0 : 22)]]);
  }
  context.textAlign = "left";
  context.fillStyle = background;
  context.fillRect(left - 4, labelY, textWidth + 8, 22);
  context.fillStyle = enemy.dive ? danger : ink;
  if (enemy.power && !enemy.dive) {
    const rainbow = context.createLinearGradient(left, 0, left + textWidth, 0);
    feverColors.forEach((color, index) => rainbow.addColorStop(index / 2, color));
    context.fillStyle = rainbow;
  }
  context.fillText(enemy.word, left, labelY + 16);
  if (selected || enemy.power || enemy.dive) context.strokeRect(left - 4, labelY, textWidth + 8, 22);
  if (selected) {
    const accepted = enemy.word.slice(0, enemy.matched);
    context.fillStyle = green;
    context.fillText(accepted, left, labelY + 16);
    const matchedWidth = context.measureText(accepted).width;
    path([[left, labelY + 18], [left + matchedWidth, labelY + 18]]);
  }
}

function drawFeverMeter() {
  const active = game.fever > 0;
  const amount = active ? Math.min(1, game.fever / feverDuration) : game.charge / 100;
  const barWidth = Math.min(260, width - 36);
  const left = (width - barWidth) / 2;
  context.font = "bold 12px monospace";
  context.textAlign = "center";
  context.fillStyle = active ? feverColors[2] : ink;
  context.fillText(active ? "FEVER DREAM " + Math.ceil(game.fever) + "s" : "FEVER DREAM " + game.charge + "%", width / 2, 24);
  context.strokeStyle = feverColors[0];
  context.strokeRect(left, 30, barWidth, 7);
  const rainbow = context.createLinearGradient(left, 0, left + barWidth, 0);
  feverColors.forEach((color, index) => rainbow.addColorStop(index / 2, color));
  context.fillStyle = rainbow;
  context.fillRect(left, 30, barWidth * amount, 7);
}

<<<<<<< HEAD
function drawTurboExhaust() {
  if (game.fever <= 0 || game.mode !== "running" || game.lives <= 0) return;
  const x = shipX();
  const originY = shipY() + 12;
  const pulse = 10 + (Math.sin(game.elapsed * 46) + 1) * 4;
  context.save();
  context.globalCompositeOperation = "lighter";
  for (const [offset, length, halfWidth] of [[-8, pulse * .7, 2], [0, pulse, 3.5], [8, pulse * .7, 2]]) {
    const flame = context.createLinearGradient(x + offset, originY, x + offset, originY + length);
    flame.addColorStop(0, feverColors[2]);
    flame.addColorStop(.42, feverColors[0]);
    flame.addColorStop(1, "rgba(255, 230, 126, 0)");
    context.fillStyle = flame;
    context.beginPath();
    context.moveTo(x + offset - halfWidth, originY);
    context.lineTo(x + offset, originY + length);
    context.lineTo(x + offset + halfWidth, originY);
    context.closePath();
    context.fill();
  }
  context.restore();
}

=======
function drawSpace() {
  const time = reducedMotion.matches ? 0 : game.starTime;
  for (const [layerIndex, layer] of starLayers.entries()) {
    context.fillStyle = layer.color;
    for (let i = 0; i < layer.count; i++) {
      const x = 8 + ((i * 137 + layerIndex * 53) % 997) / 997 * (width - 16);
      const startY = ((i * 79 + layerIndex * 117) % 983) / 983 * (height - 16);
      const y = 8 + (startY + time * layer.speed) % (height - 16);
      context.fillRect(Math.floor(x), Math.floor(y), layer.size, layer.size);
    }
  }
}

function drawAnnouncements() {
  const titles = [
    {text:"NEXT WAVE " + pad(game.wave, 2), at:game.waveAt, color:green},
    {text:"FEVER DREAM", at:game.feverAt, color:feverColors[0]}
  ].filter(title => game.elapsed - title.at < announcementDuration);
  context.textAlign = "center";
  context.font = 'bold 28px "Press Start 2P", monospace';
  for (const [index, title] of titles.entries()) {
    const age = game.elapsed - title.at;
    const fade = reducedMotion.matches ? 1 : Math.min(1, age / .16, (announcementDuration - age) / .65);
    const offset = reducedMotion.matches ? 0 : 10 * age / announcementDuration;
    context.globalAlpha = .25 * fade;
    context.fillStyle = title.color;
    context.fillText(title.text, width / 2, defenseY() * .48 + (index - (titles.length - 1) / 2) * 43 - offset, width - 40);
  }
  context.globalAlpha = 1;
}

function shotAngle(target) {
  return Math.atan2(target.x - shipX(), shipY() - target.y);
}

function drawShip(shot) {
  const angle = shot ? shotAngle(shot) : 0;
  context.save();
  context.translate(shipX(), shipY());
  context.rotate(angle);
  drawSprite(sprites.ship, 0, 0, game.fever > 0 ? feverColors[2] : green, 4);
  context.restore();
}

function drawBeam(shot) {
  const angle = shotAngle(shot);
  const nose = Math.min(14, Math.hypot(shot.x - shipX(), shot.y - shipY()));
  context.moveTo(shipX() + Math.sin(angle) * nose, shipY() - Math.cos(angle) * nose);
  context.lineTo(shot.x, shot.y);
}

>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
function draw(dt) {
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  drawSpace();
  if (game.mode === "running") drawAnnouncements();
  context.strokeStyle = "#456c4a";
  context.strokeRect(4.5, 4.5, width - 9, height - 9);
  const diving = game.enemies.some(enemy => enemy.dive > 0);
  context.strokeStyle = diving ? danger : "#456c4a";
  context.setLineDash([4, 5]);
  path([[5, defenseY()], [width - 5, defenseY()]]);
  context.setLineDash([]);
  drawFeverMeter();
  if (diving && game.mode === "running") {
    context.font = "bold 12px monospace";
    context.textAlign = "left";
    context.fillStyle = danger;
    context.fillText("! INCOMING", 15, defenseY() + 15);
  }

  if (game.mode === "running") {
    const occupied = [];
    // Keep placement order stable when the player switches targets.
    for (const enemy of game.enemies) drawInvader(enemy, occupied);
  }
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
<<<<<<< HEAD
  if (game.lives > 0) {
    drawTurboExhaust();
    drawSprite(sprites.ship, shipX(), shipY(), game.fever > 0 ? feverColors[2] : green, 4);
  }
=======
  for (const effect of game.effects) effect.time -= dt;
  game.effects = game.effects.filter(effect => effect.time > 0);
  const shot = game.effects.findLast(effect => effect.hit && effect.time > .19);
  if (game.lives > 0) drawShip(shot);

>>>>>>> 7131d6f0088642864cd05b3a8d8d3dd438153c7b
  for (const effect of game.effects) {
    const progress = 1 - effect.time / .36;
    context.globalAlpha = 1 - progress;
    context.strokeStyle = effect.hit ? green : "#f18787";
    context.lineWidth = 2;
    context.beginPath();
    if (effect === shot && game.lives > 0) drawBeam(shot);
    const radius = 4 + progress * 33;
    context.moveTo(effect.x + radius, effect.y);
    context.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
    context.stroke();
    context.lineWidth = 1;
    context.globalAlpha = 1;
  }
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
