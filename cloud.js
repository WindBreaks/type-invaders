"use strict";

const cloudConfig = window.TypeInvadersCloud;
const cloudEnabled = Boolean(cloudConfig?.url && cloudConfig?.publishableKey);
let cloudClientRequest;

function getCloudClient() {
  return cloudClientRequest ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    script.onload = () => {
      try {
        resolve(window.supabase.createClient(cloudConfig.url, cloudConfig.publishableKey));
      } catch (error) {
        reject(error);
      }
    };
    script.onerror = () => {
      cloudClientRequest = undefined;
      reject(new Error("Could not load the cloud connection. Try again."));
    };
    document.head.append(script);
  });
}

const cloudActions = {
  "GET session": "session",
  "GET missions": "missions",
  "POST missions": "save_run",
  "GET leaderboard": "leaderboard",
  "PUT likes": "set_like",
  "GET chat": "chat",
  "POST chat": "send_message",
  "GET activity": "activity",
  "POST activity": "send_activity"
};

async function requestCloud(path, method, body) {
  const client = await getCloudClient();
  if (method === "POST") {
    if (path === "register") {
      const { data, error } = await client.auth.signUp({
        email: body.email,
        password: body.password,
        options: {
          data: { app: "type-invaders", username: body.username },
          emailRedirectTo: new URL("index.html", location.href).href
        }
      });
      if (error) throw new Error(error.message);
      return { confirmEmail: !data.session };
    }
    if (path === "login") {
      const { error } = await client.auth.signInWithPassword({ email: body.email, password: body.password });
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (path === "logout") {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw new Error(error.message);
      return { ok: true };
    }
  }

  const action = cloudActions[method + " " + path];
  if (!action) throw new Error("Unknown request.");
  const { data, error } = await client.rpc("ti_api", { action, payload: body || {} })
    .abortSignal(AbortSignal.timeout(10000));
  if (error) throw new Error(error.message);
  return data;
}

const onlineUpdates = new EventTarget();

async function startCloudUpdates() {
  const client = await getCloudClient();
  return client.channel("type-invaders")
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "ti_streams" }, event => {
      onlineUpdates.dispatchEvent(new Event(event.new.name));
    })
    .subscribe(status => {
      if (status === "SUBSCRIBED") {
        for (const stream of ["chat", "leaderboard", "activity"]) {
          onlineUpdates.dispatchEvent(new Event(stream));
        }
      }
    });
}
