"use strict";

let cloudUpdates;
const missingCloudConfig = location.hostname.endsWith(".github.io") && !cloudEnabled;

window.TypeInvaders = {
  cloudEnabled,

  watch(stream, refresh) {
    if (missingCloudConfig) return;
    setInterval(refresh, cloudEnabled ? 10000 : 2000);
    if (cloudEnabled) {
      onlineUpdates.addEventListener(stream, refresh);
      cloudUpdates ??= startCloudUpdates().catch(() => {});
    }
  },

  async request(path, method = "GET", body) {
    if (cloudEnabled) return requestCloud(path, method, body);
    if (missingCloudConfig) throw new Error("Cloud backend setup is pending. Guest play is available.");
    let response;
    try {
      response = await fetch("/api/" + path, {
        method,
        keepalive: method !== "GET",
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      throw new Error("Could not reach the server. Try again.");
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || "The game server is unavailable.");
    return result;
  },

  get session() {
    return this.sessionRequest ??= this.request("session").then(result => result.user);
  },

  async syncRuns(user) {
    const prefix = "type-invaders-pending-" + user.id + "-";
    let keys;
    try { keys = Object.keys(localStorage).filter(key => key.startsWith(prefix)); }
    catch { return; }
    for (const key of keys) {
      const run = JSON.parse(localStorage.getItem(key));
      if (!run) continue;
      await this.request("missions", "POST", run);
      localStorage.removeItem(key);
    }
  }
};
