
"use strict";

// =========================================
// PLAYER SYSTEM
// Handles Guest accounts, registered players,
// player profiles, statistics, and profile UI.
// =========================================

const PlayerSystem = (() => {

    // Storage keys used to save player information.
    const SESSION_KEY = "type-invaders-session";
    const GUEST_TOKEN_KEY = "type-invaders-guest-token";
    const PROFILE_PREFIX = "type-invaders-profile-";


    // =========================================
    // GET GUEST TOKEN
    // Creates a unique Guest Token if one does
    // not already exist in localStorage.
    // This allows Guest players to keep their
    // statistics when they return to the game.
    // =========================================
    function getGuestToken() {

        let token = localStorage.getItem(GUEST_TOKEN_KEY);

        // Generate a new token if no Guest Token exists.
        if (!token) {

            token = "guest-" +
                Date.now().toString(36) + "-" +
                Math.random().toString(36).slice(2);

            // Save the generated token on this device.
            localStorage.setItem(GUEST_TOKEN_KEY, token);
        }

        return token;
    }


    // =========================================
    // GET CURRENT PLAYER IDENTITY
    // Checks whether the player is logged in.
    // Returns the username and player type if
    // registered, otherwise returns Guest data.
    // =========================================
    function getIdentity() {

        const username = sessionStorage.getItem(SESSION_KEY);

        // Return registered player information.
        if (username) {

            return {
                name: username,
                type: "registered",
                key: "user-" + username.toLowerCase()
            };
        }

        // Get the Guest Token for Guest players.
        const token = getGuestToken();

        return {
            name: "Guest",
            type: "guest",
            token: token,
            key: "guest-" + token
        };
    }


    // =========================================
    // GET STORAGE KEY
    // Creates the localStorage key used to save
    // the current player's profile.
    // =========================================
    function getStorageKey() {

        return PROFILE_PREFIX + getIdentity().key;
    }


    // =========================================
    // GET PLAYER PROFILE
    // Loads the player's saved statistics from
    // localStorage.
    // If no valid profile exists, creates a
    // default profile with zero score and Wave 1.
    // =========================================
    function getProfile() {

        const key = getStorageKey();

        try {

            const saved = JSON.parse(localStorage.getItem(key));

            // Check whether the saved profile is valid.
            if (saved && typeof saved === "object") {

                return {
                    highestScore: Number(saved.highestScore) || 0,
                    highestWave: Number(saved.highestWave) || 1,
                    promptShown: saved.promptShown === true
                };
            }

        } catch {

            // Create a new profile if stored data is invalid.
        }

        // Default profile for a new player.
        return {
            highestScore: 0,
            highestWave: 1,
            promptShown: false
        };
    }


    // =========================================
    // SAVE PLAYER PROFILE
    // Converts the profile object into JSON
    // and stores it in localStorage.
    // =========================================
    function saveProfile(profile) {

        localStorage.setItem(
            getStorageKey(),
            JSON.stringify(profile)
        );
    }


    // =========================================
    // RECORD COMPLETED GAME
    // Updates the player's highest score and
    // highest wave after a game is completed.
    // Also determines whether the Guest player
    // should see the registration popup.
    // =========================================
    function recordRun(score, wave) {

        const identity = getIdentity();
        const profile = getProfile();

        // Update the highest score if the new score is higher.
        profile.highestScore = Math.max(
            profile.highestScore,
            score
        );

        // Update the highest wave if the new wave is higher.
        profile.highestWave = Math.max(
            profile.highestWave,
            wave
        );

        let showPopup = false;

        // Show the registration popup only once
        // after the Guest player completes a game.
        if (identity.type === "guest" && !profile.promptShown) {

            profile.promptShown = true;
            showPopup = true;
        }

        // Save the updated player statistics.
        saveProfile(profile);

        // Return whether the registration popup should appear.
        return showPopup;
    }


    // =========================================
    // UPDATE PROFILE UI
    // Updates the account area and profile popup
    // with the current player's username, account
    // type, highest score, and highest wave.
    // =========================================
    function updateProfileUI() {

        const identity = getIdentity();
        const profile = getProfile();

        // Display the current player's name.
        document.getElementById("accountName").textContent =
            identity.name;

        // Display the username inside the profile popup.
        document.getElementById("profileUsername").textContent =
            identity.name;

        // Display whether the player is a Guest or registered user.
        document.getElementById("profileType").textContent =
            identity.type === "guest"
                ? "Guest Player"
                : "Registered Player";

        // Display the player's highest score with five digits.
        document.getElementById("highestScore").textContent =
            String(profile.highestScore).padStart(5, "0");

        // Display the highest wave with two digits.
        document.getElementById("highestWave").textContent =
            String(profile.highestWave).padStart(2, "0");

        // Hide Login and Register links for registered players.
        document.getElementById("loginLink").hidden =
            identity.type === "registered";

        document.getElementById("registerLink").hidden =
            identity.type === "registered";

        // Make sure the account button is visible.
        document.getElementById("accountButton").hidden =
            false;

        // Show Logout only when a registered player is logged in.
        document.getElementById("logout").hidden =
            identity.type !== "registered";
    }


    // =========================================
    // OPEN PROFILE POPUP
    // Gets the account button and profile popup.
    // When the account button is clicked, updates
    // the profile information and toggles the popup.
    // =========================================
    const accountButton =
        document.getElementById("accountButton");

    const profilePopup =
        document.getElementById("profilePopup");

    accountButton.addEventListener("click", () => {

        // Refresh the player's information before opening.
        updateProfileUI();

        // Open or close the profile popup.
        profilePopup.classList.toggle("active");
    });


    // =========================================
    // CLOSE PROFILE POPUP
    // Closes the profile popup when the player
    // clicks the close button.
    // =========================================
    document.getElementById("closeProfile")
        .addEventListener("click", () => {

            profilePopup.classList.remove("active");
        });


    // =========================================
    // DRAGGABLE PROFILE WINDOW
    // Allows the player to move the profile popup
    // by dragging its header with the mouse or touch.
    // =========================================
    const profileHeader =
        document.getElementById("profileHeader");

    // Variables used to track the dragging process.
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;


    // =========================================
    // START DRAGGING
    // Detects when the player presses the profile
    // header and calculates the cursor's position
    // relative to the popup.
    // =========================================
    profileHeader.addEventListener("pointerdown", event => {

        // Do not start dragging when clicking a button.
        if (event.target.closest("button")) return;

        dragging = true;

        // Get the current position of the popup.
        const rect = profilePopup.getBoundingClientRect();

        // Calculate the cursor offset from the popup.
        offsetX = event.clientX - rect.left;
        offsetY = event.clientY - rect.top;

        // Keep receiving pointer events while dragging.
        profileHeader.setPointerCapture(event.pointerId);
    });


    // =========================================
    // MOVE PROFILE WINDOW
    // Updates the popup position while the player
    // moves the mouse or finger.
    // Keeps the popup inside the browser window.
    // =========================================
    profileHeader.addEventListener("pointermove", event => {

        // Stop if the player is not dragging.
        if (!dragging) return;

        // Calculate the new horizontal position.
        const x = Math.max(
            0,
            Math.min(
                window.innerWidth - profilePopup.offsetWidth,
                event.clientX - offsetX
            )
        );

        // Calculate the new vertical position.
        const y = Math.max(
            0,
            Math.min(
                window.innerHeight - profilePopup.offsetHeight,
                event.clientY - offsetY
            )
        );

        // Apply the new popup position.
        profilePopup.style.left = x + "px";
        profilePopup.style.top = y + "px";

        // Disable the original right positioning.
        profilePopup.style.right = "auto";
    });


    // =========================================
    // STOP DRAGGING
    // Stops moving the profile popup when the
    // player releases the mouse or touch pointer.
    // =========================================
    function stopDragging() {

        dragging = false;
    }


    // Detect when the player releases the pointer.
    profileHeader.addEventListener("pointerup", stopDragging);

    // Also stop dragging if the pointer interaction is cancelled.
    profileHeader.addEventListener("pointercancel", stopDragging);


    // =========================================
    // GUEST REGISTRATION POPUP
    // Gets the Guest registration popup element.
    // =========================================
    const guestPopup =
        document.getElementById("guestPopup");


    // =========================================
    // SHOW GUEST POPUP
    // Displays the registration popup when the
    // Guest player finishes their first game.
    // =========================================
    function showGuestPopup() {

        guestPopup.classList.add("active");
    }


    // =========================================
    // CLOSE GUEST POPUP
    // Hides the registration popup when the
    // player chooses to continue as a Guest.
    // =========================================
    function closeGuestPopup() {

        guestPopup.classList.remove("active");
    }


    // =========================================
    // GUEST POPUP CLOSE BUTTON
    // Closes the popup when the player clicks X.
    // =========================================
    document.getElementById("closeGuestPopup")
        .addEventListener("click", closeGuestPopup);


    // =========================================
    // CONTINUE AS GUEST BUTTON
    // Closes the registration popup without
    // requiring the player to create an account.
    // =========================================
    document.getElementById("continueGuest")
        .addEventListener("click", closeGuestPopup);


    // =========================================
    // LOGOUT
    // Logout functionality is handled separately
    // by auth.js.
    // =========================================


    // =========================================
    // INITIALIZE PLAYER PROFILE
    // Updates the account area immediately when
    // the page loads.
    // =========================================
    updateProfileUI();


    // =========================================
    // PUBLIC PLAYER SYSTEM FUNCTIONS
    // Makes selected functions available to other
    // JavaScript files, such as comments.js and game.js.
    // =========================================
    return {

        getIdentity,
        getProfile,
        recordRun,
        updateProfileUI,
        showGuestPopup

    };

})();
