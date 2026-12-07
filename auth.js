
"use strict";

// =========================================
// AUTHENTICATION SYSTEM
// Handles user registration, login, password
// encryption through hashing, and logout.
// User information is stored in localStorage,
// while the current login session is stored
// in sessionStorage.
// =========================================


// Storage keys used to save user accounts and login sessions.
const USERS_KEY = "type-invaders-users";
const SESSION_KEY = "type-invaders-session";


// =========================================
// GET REGISTERED USERS
// Retrieves all registered user accounts
// from localStorage and converts the saved
// JSON data back into a JavaScript array.
//
// If the stored data is missing or invalid,
// an empty array is returned instead.
// =========================================

function getUsers() {

    try {

        // Read the registered users from localStorage.
        const users = JSON.parse(
            localStorage.getItem(USERS_KEY) || "[]"
        );

        // Make sure the retrieved data is an array.
        return Array.isArray(users) ? users : [];

    } catch {

        // Return an empty array if the saved JSON is invalid.
        return [];
    }
}


// =========================================
// HASH PASSWORD
// Converts a user's password into a fixed-length
// hash using the PBKDF2 password-based key
// derivation function and SHA-256.
//
// The salt makes identical passwords produce
// different hashes when different salts are used.
//
// The original password is not directly saved.
// =========================================

async function hashPassword(password, salt) {

    // TextEncoder converts the password into bytes.
    const encoder = new TextEncoder();

    // Import the password as a cryptographic key.
    const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );

    // Generate a password hash using PBKDF2.
    const result = await crypto.subtle.deriveBits(
        {
            name: "PBKDF2",

            // Convert the Base64 salt back into bytes.
            salt: Uint8Array.from(
                atob(salt),
                char => char.charCodeAt(0)
            ),

            // Number of iterations used during password hashing.
            iterations: 310000,

            // Hashing algorithm.
            hash: "SHA-256"
        },
        key,
        256
    );

    // Convert the resulting hash into a hexadecimal string.
    return Array.from(new Uint8Array(result))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}


// =========================================
// GENERATE RANDOM SALT
// Creates a random 16-byte value for password
// hashing.
//
// Each registered user receives a different salt.
// The salt is stored with the user's account so
// it can be used again during login verification.
// =========================================

function generateSalt() {

    // Generate 16 cryptographically random bytes.
    const salt = crypto.getRandomValues(
        new Uint8Array(16)
    );

    // Convert the random bytes into a Base64 string.
    return btoa(String.fromCharCode(...salt));
}

// Create a local demo account on the login and registration pages for testing.
const TEST_ADMIN_USERNAME = "admin";
const TEST_ADMIN_PASSWORD = "Admin123!";

async function ensureTestAdmin() {

    if (!window.crypto?.subtle) return;

    const isAdmin = user => user && typeof user.username === "string" &&
        user.username.toLowerCase() === TEST_ADMIN_USERNAME;

    if (getUsers().some(isAdmin)) return;

    try {
        const salt = generateSalt();
        const passwordHash = await hashPassword(TEST_ADMIN_PASSWORD, salt);
        const users = getUsers();

        // Recheck after hashing in case another tab registered the same name.
        if (users.some(isAdmin)) return;

        users.push({
            username: TEST_ADMIN_USERNAME,
            salt,
            password: passwordHash,
            role: "admin"
        });

        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch {
        // Keep the login and registration forms usable if storage is unavailable.
    }
}

const authPageHasForm = Boolean(
    document.getElementById("loginForm") ||
    document.getElementById("registerForm")
);
const testAdminReady = authPageHasForm ? ensureTestAdmin() : Promise.resolve();

// Let players reveal one or more password fields while filling out an auth form.
document.querySelectorAll("[data-password-targets]").forEach(toggle => {
    const fieldIds = toggle.dataset.passwordTargets.split(",");

    toggle.addEventListener("change", () => {
        for (const id of fieldIds) {
            const field = document.getElementById(id.trim());
            if (field) field.type = toggle.checked ? "text" : "password";
        }
    });
});


// =========================================
// USER REGISTRATION
// Checks whether the registration form exists
// before attaching the submit event.
//
// When submitted, it validates the username,
// checks password requirements, confirms that
// both passwords match, and checks whether the
// username is already registered.
//
// If everything is valid, it hashes the password,
// saves the new account, and redirects to login.
// =========================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {

    registerForm.addEventListener("reset", () => {
        for (const id of ["password", "confirmPassword"]) {
            const field = document.getElementById(id);
            if (field) field.type = "password";
        }
    });

    registerForm.addEventListener("submit", async function(event) {

        // Prevent the browser from refreshing the page.
        event.preventDefault();
        await testAdminReady;

        // Get the values entered in the registration form.
        const username = document.getElementById("username").value.trim();

        const password = document.getElementById("password").value;

        const confirmPassword = document.getElementById("confirmPassword").value;

        const message = document.getElementById("message");


        // =========================================
        // VALIDATE USERNAME
        // Username must contain 3-16 characters.
        // Only English letters, numbers, and underscores
        // are allowed.
        // =========================================

        if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {

            message.textContent =
                "Username must be 3-16 characters (letters, numbers, underscore).";

            return;
        }


        // =========================================
        // VALIDATE PASSWORD LENGTH
        // Checks whether the password contains
        // at least 8 characters.
        // =========================================

        if (password.length < 8) {

            message.textContent =
                "Password must contain at least 8 characters.";

            return;
        }


        // =========================================
        // CONFIRM PASSWORD
        // Checks whether the password and confirm
        // password fields contain exactly the same
        // text.
        // =========================================

        if (password !== confirmPassword) {

            message.textContent =
                "Passwords do not match!";

            return;
        }


        // =========================================
        // CHECK EXISTING USERS
        // Retrieves all registered accounts and
        // checks whether the username already exists.
        //
        // toLowerCase() makes the comparison
        // case-insensitive.
        // =========================================

        const users = getUsers();

        const exists = users.some(
            user => user.username.toLowerCase() === username.toLowerCase()
        );

        if (exists) {

            message.textContent =
                "Username already exists!";

            return;
        }


        // =========================================
        // CREATE NEW ACCOUNT
        // Generates a unique salt, hashes the password,
        // and saves the account information.
        //
        // The username, salt, and password hash are
        // stored together as one user object.
        // =========================================

        try {

            // Generate a random salt for this account.
            const salt = generateSalt();

            // Hash the password using the generated salt.
            const hashedPassword = await hashPassword(password, salt);

            // Add the new account to the registered users array.
            users.push({

                username: username,
                salt: salt,
                password: hashedPassword

            });

            // Save all registered users in localStorage.
            localStorage.setItem(
                USERS_KEY,
                JSON.stringify(users)
            );

            // Display a successful registration message.
            message.textContent =
                "Registration successful! Redirecting...";

            // Clear all registration input fields.
            registerForm.reset();

            // Redirect the player to the login page after one second.
            setTimeout(() => {

                window.location.href = "login.html";

            }, 1000);

        } catch (error) {

            // Display an error if password hashing or storage fails.
            message.textContent =
                "Registration failed. Please try again.";
        }

    });
}


// =========================================
// USER LOGIN
// Checks whether the login form exists
// before attaching the submit event.
//
// When submitted, it searches for the username,
// hashes the entered password using the user's
// saved salt, and compares the result with the
// stored password hash.
//
// If the password is correct, the username is
// saved in sessionStorage and the player is
// redirected to the main game page.
// =========================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {

    loginForm.addEventListener("submit", async function(event) {

        // Prevent the browser from refreshing the page.
        event.preventDefault();
        await testAdminReady;

        // Get the username and password entered by the player.
        const username = document.getElementById("username").value.trim();

        const password = document.getElementById("password").value;

        const message = document.getElementById("message");


        // =========================================
        // FIND USER ACCOUNT
        // Retrieves all registered accounts and
        // searches for a username that matches
        // the entered username.
        // =========================================

        const users = getUsers();

        const user = users.find(
            user => user.username.toLowerCase() === username.toLowerCase()
        );


        // Display an error if the username does not exist.
        if (!user) {

            message.textContent =
                "Username or password is incorrect!";

            return;
        }


        // =========================================
        // VERIFY PASSWORD
        // Uses the salt saved with the account to
        // hash the entered password again.
        //
        // Compares the newly generated hash with
        // the stored password hash.
        // =========================================

        try {

            const hashedPassword = await hashPassword(
                password,
                user.salt
            );

            // Check whether the entered password is correct.
            if (hashedPassword !== user.password) {

                message.textContent =
                    "Username or password is incorrect!";

                return;
            }


            // =========================================
            // CREATE LOGIN SESSION
            // Saves the registered username in
            // sessionStorage after successful login.
            //
            // The session allows the game to identify
            // the current player while the browser tab
            // remains open.
            // =========================================

            sessionStorage.setItem(
                SESSION_KEY,
                user.username
            );

            // Display a successful login message.
            message.textContent =
                "Login successful!";

            // Redirect the player to the main game page.
            window.location.href = "index.html";

        } catch (error) {

            // Display an error if password verification fails.
            message.textContent =
                "Login failed. Please try again.";
        }

    });
}


// =========================================
// GAME PAGE PROTECTION
// This section is currently disabled.
//
// If enabled, it checks whether a player has
// a registered login session before entering
// the game page.
//
// Without a session, the player is redirected
// to the login page.
//
// It is commented out because Type Invaders
// also supports Guest players.
// =========================================

/*

if (window.location.pathname.endsWith("index.html")) {

    const currentUser = sessionStorage.getItem(SESSION_KEY);

    if (!currentUser) {

        window.location.replace("login.html");
    }
}

*/


// =========================================
// USER LOGOUT
// Checks whether the Logout button exists.
//
// When clicked, it removes the current login
// session from sessionStorage and redirects
// the player to the login page.
//
// The registered account itself is not deleted.
// =========================================

const logoutButton = document.getElementById("logout");

if (logoutButton) {

    logoutButton.addEventListener("click", function() {

        // Remove the current player's login session.
        sessionStorage.removeItem(SESSION_KEY);

        // Return to the game as a Guest player.
        window.location.href = "index.html";

    });
}


// =========================================
// PLAY AS GUEST
// Clears any existing registered-player session
// before returning to the game as a Guest.
// =========================================

const playAsGuestButton = document.getElementById("playAsGuest");

if (playAsGuestButton) {

    playAsGuestButton.addEventListener("click", function() {

        sessionStorage.removeItem(SESSION_KEY);
        window.location.href = "index.html";

    });
}


// =========================================
// AUTH PAGE MENU MUSIC
// Tries to start the menu track on page load.
// If autoplay is blocked, the button can start it
// after the player presses it.
// =========================================

const authMusicButton = document.getElementById("authMusic");

if (authMusicButton) {

    const authMenuMusic = new Audio("./SFXs/MenuMusic.mp3");
    authMenuMusic.loop = true;
    authMenuMusic.volume = 0.38;
    let authMusicEnabled = false;
    let authMusicAttempt = 0;

    async function startAuthMusic() {

        const attempt = ++authMusicAttempt;
        authMusicEnabled = true;

        try {
            await authMenuMusic.play();
            if (attempt !== authMusicAttempt) return;

            authMusicButton.textContent = "Music on";
            authMusicButton.setAttribute("aria-pressed", "true");
        } catch {
            if (attempt !== authMusicAttempt) return;

            authMusicEnabled = false;
            authMusicButton.textContent = "Tap for music";
            authMusicButton.setAttribute("aria-pressed", "false");
        }
    }

    function stopAuthMusic() {

        authMusicAttempt++;
        authMusicEnabled = false;
        authMenuMusic.pause();
        authMenuMusic.currentTime = 0;
        authMusicButton.textContent = "Music off";
        authMusicButton.setAttribute("aria-pressed", "false");
    }

    authMusicButton.addEventListener("click", function() {

        if (authMusicEnabled) stopAuthMusic();
        else startAuthMusic();
    });

    document.addEventListener("visibilitychange", function() {

        if (document.hidden && authMusicEnabled) stopAuthMusic();

    });

    // Try to start music as soon as the auth page loads.
    startAuthMusic();
}


// =========================================
// DISPLAY CURRENT USERNAME
// Checks whether the account name element exists.
//
// If a registered player is logged in, their
// username is displayed.
//
// Otherwise, the page displays Guest.
// =========================================

const accountName = document.getElementById("accountName");
const currentUser = sessionStorage.getItem(SESSION_KEY);

if (accountName) {

    // NEW: Update only the clickable name; the static Player label stays outside the button.
    accountName.textContent = currentUser || "Guest";
}

const loginLink = document.getElementById("loginLink");
const registerLink = document.getElementById("registerLink");

if (loginLink) loginLink.hidden = Boolean(currentUser);
if (registerLink) registerLink.hidden = Boolean(currentUser);

if (logoutButton) {
    logoutButton.hidden = !currentUser;
}
