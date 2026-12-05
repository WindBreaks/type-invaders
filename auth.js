// Authentication page which include login and register script right here



"use strict";

const USERS_KEY = "type-invaders-users";
const SESSION_KEY = "type-invaders-session";

// Get registered users
function getUsers() {
    try {
        const users = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
        return Array.isArray(users) ? users : [];
    } catch {
        return [];
    }
}

// Hash password using PBKDF2
async function hashPassword(password, salt) {
    const encoder = new TextEncoder();

    const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );

    const result = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",
            salt: Uint8Array.from(
                atob(salt),
                char => char.charCodeAt(0)
            ),
            iterations: 310000,
            hash: "SHA-256"
        },
        key,
        256
    );

    return Array.from(new Uint8Array(result))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

// Generate random salt
function generateSalt() {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...salt));
}

// Register
const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        const message = document.getElementById("message");

        if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
            message.textContent =
                "Username must be 3-16 characters (letters, numbers, underscore).";
            return;
        }

        if (password.length < 8) {
            message.textContent = "Password must contain at least 8 characters.";
            return;
        }

        if (password !== confirmPassword) {
            message.textContent = "Passwords do not match!";
            return;
        }

        const users = getUsers();

        const exists = users.some(
            user => user.username.toLowerCase() === username.toLowerCase()
        );

        if (exists) {
            message.textContent = "Username already exists!";
            return;
        }

        try {
            const salt = generateSalt();
            const hashedPassword = await hashPassword(password, salt);

            users.push({
                username: username,
                salt: salt,
                password: hashedPassword
            });

            localStorage.setItem(USERS_KEY, JSON.stringify(users));

            message.textContent = "Registration successful! Redirecting...";

            registerForm.reset();

            setTimeout(() => {
                window.location.href = "login.html";
            }, 1000);

        } catch (error) {
            message.textContent = "Registration failed. Please try again.";
        }
    });
}

// Login
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;
        const message = document.getElementById("message");

        const users = getUsers();

        const user = users.find(
            user => user.username.toLowerCase() === username.toLowerCase()
        );

        if (!user) {
            message.textContent = "Username or password is incorrect!";
            return;
        }

        try {
            const hashedPassword = await hashPassword(
                password,
                user.salt
            );

            if (hashedPassword !== user.password) {
                message.textContent = "Username or password is incorrect!";
                return;
            }

            sessionStorage.setItem(SESSION_KEY, user.username);

            message.textContent = "Login successful!";

            window.location.href = "index.html";

        } catch (error) {
            message.textContent = "Login failed. Please try again.";
        }
    });
}

// Protect game page
if (window.location.pathname.endsWith("index.html")) {
    const currentUser = sessionStorage.getItem(SESSION_KEY);

    if (!currentUser) {
        window.location.replace("login.html");
    }
}

// Logout
const logoutButton = document.getElementById("logout");

if (logoutButton) {
    logoutButton.addEventListener("click", function() {
        sessionStorage.removeItem(SESSION_KEY);
        window.location.href = "login.html";
    });
}

// Display current username
const accountName = document.getElementById("accountName");

if (accountName) {
    accountName.textContent =
        "Player: " + (sessionStorage.getItem(SESSION_KEY) || "Guest");
}
