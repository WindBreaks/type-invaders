"use strict";

document.querySelectorAll("[data-password-targets]").forEach(toggle => {
    const fieldIds = toggle.dataset.passwordTargets.split(",");

    toggle.addEventListener("change", () => {
        for (const id of fieldIds) {
            const field = document.getElementById(id.trim());
            if (field) field.type = toggle.checked ? "text" : "password";
        }
    });
});

const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");
const form = registerForm || loginForm;
const authStatus = document.getElementById("message");

if (form) {
  const usernameField = document.getElementById("username");
  const emailField = document.getElementById("email");
  if (TypeInvaders.cloudEnabled) {
    document.getElementById("email-field").hidden = false;
    emailField.disabled = false;
    emailField.required = true;
    if (loginForm) {
      usernameField.required = false;
      usernameField.disabled = true;
      usernameField.parentElement.hidden = true;
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const username = usernameField.value.trim();
    const email = emailField.value.trim();
    const password = document.getElementById("password").value;
    if (registerForm && password !== document.getElementById("confirmPassword").value) {
      authStatus.textContent = "Passwords do not match.";
      return;
    }
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    authStatus.textContent = "";
    try {
      const result = await TypeInvaders.request(registerForm ? "register" : "login", "POST", { username, password, email });
      if (result.confirmEmail) {
        authStatus.textContent = "Check your email to confirm your account, then sign in.";
        button.disabled = false;
        return;
      }
      location.replace("index.html");
    } catch (error) {
      authStatus.textContent = error.message;
      button.disabled = false;
    }
  });
}

async function leaveAccount() {
  try {
    await TypeInvaders.request("logout", "POST", {});
    location.replace("index.html");
  } catch (error) {
    (authStatus || document.getElementById("networkStatus")).textContent = error.message;
  }
}

const logoutButton = document.getElementById("logout");
logoutButton?.addEventListener("click", leaveAccount);
document.getElementById("playAsGuest")?.addEventListener("click", async () => {
  try {
    if (await TypeInvaders.session) await leaveAccount();
    else location.replace("index.html");
  } catch {
    location.replace("index.html");
  }
});

const accountName = document.getElementById("accountName");
if (accountName) {
  TypeInvaders.session.then(user => {
    accountName.textContent = user?.username || "Guest";
    document.getElementById("loginLink").hidden = Boolean(user);
    document.getElementById("registerLink").hidden = Boolean(user);
    logoutButton.hidden = !user;
  }).catch(error => {
    document.getElementById("networkStatus").textContent = error.message;
  });
}

const authMusicButton = document.getElementById("authMusic");

if (authMusicButton) {
    const authMusicController = window.TypeInvadersMusic;

    function updateAuthMusicButton(isPlaying) {
        const enabled = authMusicController.isEnabled();
        authMusicButton.textContent = isPlaying ? "Music on" : enabled ? "Tap for music" : "Music off";
        authMusicButton.setAttribute("aria-pressed", String(isPlaying));
    }

    function startAuthMusic() {
        if (!authMusicController.isEnabled()) {
            updateAuthMusicButton(false);
            return;
        }
        authMusicController.play("menu").then(updateAuthMusicButton);
    }

    authMusicButton.addEventListener("click", function() {
        const shouldStop = authMusicController.isEnabled() && authMusicController.isPlaying();
        authMusicController.setEnabled(!shouldStop);
        startAuthMusic();
    });

    // Resume the saved menu position when this page opens.
    startAuthMusic();
}
