"use strict";

(() => {
  const storageKey = "type-invaders-music-state";
  const sources = {
    menu: "./SFXs/MenuMusic.mp3",
    game: "./SFXs/BattleTheme.mp3"
  };
  const volume = .38;
  let savedState = {};
  try {
    const parsed = JSON.parse(sessionStorage.getItem(storageKey) || "{}");
    if (parsed && typeof parsed === "object") savedState = parsed;
  } catch { /* Keep default playback settings if storage is unavailable. */ }

  let enabled = savedState.enabled !== false;
  const positions = {
    menu: Number.isFinite(savedState.positions?.menu) ? savedState.positions.menu : 0,
    game: Number.isFinite(savedState.positions?.game) ? savedState.positions.game : 0
  };
  let activeTrack = "";
  let requestedTrack = "";
  let activeClip = null;
  let playAttempt = 0;
  const clips = {};
  const restoredTracks = new Set();

  function saveState() {
    if (activeClip && activeTrack && Number.isFinite(activeClip.currentTime)) {
      positions[activeTrack] = activeClip.currentTime;
    }
    savedState = {
      enabled,
      activeTrack: activeTrack || requestedTrack || savedState.activeTrack || "",
      positions
    };
    try { sessionStorage.setItem(storageKey, JSON.stringify(savedState)); } catch { /* Keep playback working if storage is unavailable. */ }
  }

  function getClip(track) {
    if (!clips[track]) {
      clips[track] = new Audio(sources[track]);
      clips[track].loop = true;
      clips[track].volume = volume;
      clips[track].preload = "none";
    }
    return clips[track];
  }

  function pause() {
    playAttempt++;
    if (activeClip) activeClip.pause();
    saveState();
  }

  function play(track) {
    if (!Object.prototype.hasOwnProperty.call(sources, track)) return Promise.resolve(false);
    requestedTrack = track;
    if (!enabled || document.hidden) {
      pause();
      return Promise.resolve(false);
    }

    const clip = getClip(track);
    if (activeClip && activeClip !== clip) {
      if (activeTrack && Number.isFinite(activeClip.currentTime)) positions[activeTrack] = activeClip.currentTime;
      activeClip.pause();
    }
    activeTrack = track;
    activeClip = clip;
    if (!clip.paused) return Promise.resolve(true);

    const attempt = ++playAttempt;
    let restorePosition;
    if (!restoredTracks.has(track)) {
      clip.volume = 0;
      restorePosition = () => {
        if (attempt !== playAttempt || activeClip !== clip) return;
        const duration = clip.duration;
        const savedPosition = positions[track];
        if (savedPosition > 0 && Number.isFinite(duration) && duration > 0) {
          try { clip.currentTime = savedPosition % duration; } catch { /* Resume from the start if seeking is unavailable. */ }
        }
        restoredTracks.add(track);
        clip.volume = volume;
      };
      if (clip.readyState >= 1) restorePosition();
      else clip.addEventListener("loadedmetadata", restorePosition, { once: true });
    } else {
      clip.volume = volume;
    }

    try {
      return Promise.resolve(clip.play()).then(() => {
        if (attempt !== playAttempt || activeClip !== clip) {
          clip.pause();
          return false;
        }
        if (!restoredTracks.has(track) && clip.readyState >= 1) restorePosition?.();
        saveState();
        return true;
      }).catch(() => {
        if (attempt === playAttempt) {
          if (restorePosition) clip.removeEventListener("loadedmetadata", restorePosition);
          clip.volume = volume;
        }
        return false;
      });
    } catch {
      if (restorePosition) clip.removeEventListener("loadedmetadata", restorePosition);
      clip.volume = volume;
      return Promise.resolve(false);
    }
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (!enabled) pause();
    else saveState();
  }

  window.TypeInvadersMusic = {
    isEnabled: () => enabled,
    isPlaying: () => Boolean(activeClip && !activeClip.paused),
    setEnabled,
    play,
    pause
  };

  window.addEventListener("pagehide", pause);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else if (requestedTrack) play(requestedTrack);
  });
  window.addEventListener("pageshow", () => {
    if (!document.hidden && requestedTrack) play(requestedTrack);
  });
})();
