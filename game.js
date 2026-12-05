
"use strict";

// =========================================
// BASIC HTML ELEMENT REFERENCES
// Gets HTML elements by their IDs so the
// JavaScript can interact with the game UI.
// =========================================

const byId = id => document.getElementById(id);

const canvas = byId("field");
const context = canvas.getContext("2d");

const typing = byId("typing");
const action = byId("action");


// =========================================
// WORD DATABASE
// Contains different word difficulty levels.
// Each group represents a different difficulty
// tier that becomes available as waves increase.
// =========================================

const words = [
    "arc ash bit cry dot fly gas ion jet key log map net orb pod ray sun urn vex zap",

    "atom bolt core drift echo flare glow haze iris jolt kilo lunar mist nova orbit pulse quark rune solar tide ultra vapor warp zenith",

    "asteroid beacon cipher comet cosmic eclipse flux fusion galaxy gravity meteor nebula photon plasma quantum rocket saturn signal spectrum stellar vortex",

    "afterglow andromeda antimatter blackhole chronicle constellation equilibrium hyperspace interstellar luminance magnetosphere microgravity supernova trajectory ultraviolet"

].map(group => group.split(" "));


// =========================================
// GAME COLORS
// Defines the colors used for the background,
// text, and highlighted objects.
// =========================================

const background = "#090e18";
const ink = "#e2edea";
const green = "#a5f28e";


// =========================================
// PIXEL ART SPRITES
// Each string represents one row of pixels.
// "1" means a visible pixel.
// "0" means an empty pixel.
// These patterns create the spaceship and enemies.
// =========================================

const sprites = {

    // Player spaceship
    ship: [
        "0001000",
        "0001000",
        "0011100",
        "1011101",
        "1111111",
        "1101011",
        "0100010"
    ],

    // Normal invader
    invader: [
        "0100010",
        "0010100",
        "0111110",
        "1101011",
        "1111111",
        "1011101",
        "1010101"
    ],

    // Drone enemy
    drone: [
        "0011100",
        "0111110",
        "1111111",
        "1101011",
        "1111111",
        "0100010",
        "1000001"
    ]

};


// Font used to display enemy words.
const wordFont = "16px monospace";


// =========================================
// LEADERBOARD STORAGE
// Loads the top five scores from localStorage.
// Supports both the old numeric scoreboard
// and the newer scoreboard with player names.
// =========================================

const storageKey = "type-invaders-high-scores";

let scores = [];

try {

    // Retrieve previously saved leaderboard data.
    const saved = JSON.parse(
        localStorage.getItem(storageKey) || "[]"
    );

    if (Array.isArray(saved)) {

        scores = saved.map(item => {

            // Convert old numeric scores into objects.
            // This keeps older leaderboard data compatible.
            if (Number.isSafeInteger(item)) {

                return {
                    name: "Guest",
                    score: item
                };
            }

            return item;

        }).filter(item =>

            // Remove invalid leaderboard entries.
            item &&
            typeof item.name === "string" &&
            Number.isSafeInteger(item.score) &&
            item.score >= 0

        ).sort((a, b) => b.score - a.score)

         // Keep only the five highest scores.
         .slice(0, 5);
    }

} catch {

    // Use an empty leaderboard if saved data is invalid.
    scores = [];
}


// =========================================
// GAME STATE
// Stores all information about the current game.
// Includes score, wave, lives, enemies, effects,
// player position, and current game mode.
// =========================================

const game = {

    mode: "ready",
    score: 0,
    wave: 1,
    lives: 3,
    kills: 0,
    elapsed: 0,
    spawn: 0,
    ship: .5,
    enemies: [],
    effects: [],
    target: null

};


// =========================================
// GLOBAL GAME VARIABLES
// Stores the canvas dimensions, animation timing,
// sound settings, and audio context.
// =========================================

let width;
let height;

let previous = 0;
let sound = false;
let audio;


// =========================================
// HELPER FUNCTIONS
// Small reusable functions used throughout
// the game to calculate positions and values.
// =========================================

// Adds leading zeros to a number.
// Example: 25 becomes "00025".
const pad = (value, length = 5) =>
    String(value).padStart(length, "0");


// Calculates the vertical position of the defense line.
const defenseY = () => height - 106;


// Calculates the vertical position of the player spaceship.
const shipY = () => height - 65;


// =========================================
// RENDER LEADERBOARD
// Displays the five highest scores in the HTML
// leaderboard, including each player's username.
// Empty positions display a dash.
// =========================================

function renderScores() {

    const list = byId("scores");

    // Clear the previous leaderboard entries.
    list.replaceChildren();

    // Always display five leaderboard positions.
    for (let i = 0; i < 5; i++) {

        const row = document.createElement("li");

        if (scores[i]) {

            // Create an element for the player's name and score.
            const player = document.createElement("strong");

            player.textContent =
                scores[i].name + " — " + pad(scores[i].score);

            row.append(player);

        } else {

            // Display a dash when no score exists.
            row.textContent = "—";
        }

        // Add the leaderboard position to the list.
        list.append(row);
    }
}


// =========================================
// RENDER HUD
// Updates the game's Heads-Up Display (HUD).
// Shows the current score, wave, and remaining lives.
// =========================================

function renderHud() {

    // Display the current score.
    byId("score").textContent = pad(game.score);

    // Display the current wave.
    byId("wave").textContent = pad(game.wave, 2);

    // Display hearts representing the player's remaining lives.
    byId("hull").textContent = Array.from(
        { length: 3 },
        (_, i) => i < game.lives ? "♥" : "♡"
    ).join(" ");

    // Update accessibility information for screen readers.
    byId("hull").setAttribute(
        "aria-label",
        game.lives + " lives"
    );
}


// =========================================
// PLAY SOUND EFFECT
// Generates a short sound using the Web Audio API.
// The sound changes from one frequency to another
// over the specified duration.
// =========================================

function playTone(start, end, duration) {

    // Stop if sound is disabled or audio is unavailable.
    if (!sound || !audio) return;

    const now = audio.currentTime;

    // Create an oscillator to generate the sound.
    const oscillator = audio.createOscillator();

    // Create a gain node to control sound volume.
    const volume = audio.createGain();

    oscillator.type = "triangle";

    // Set the starting and ending frequencies.
    oscillator.frequency.setValueAtTime(start, now);

    oscillator.frequency.exponentialRampToValueAtTime(
        end,
        now + duration
    );

    // Set the starting volume and gradually reduce it.
    volume.gain.setValueAtTime(.10, now);

    volume.gain.exponentialRampToValueAtTime(
        .001,
        now + duration
    );

    // Connect the oscillator to the volume controller.
    oscillator.connect(volume).connect(audio.destination);

    // Play the generated sound.
    oscillator.start(now);

    // Stop the sound after the specified duration.
    oscillator.stop(now + duration);
}


// =========================================
// SOUND BUTTON EVENT
// Toggles sound effects on and off.
// Creates an AudioContext when sound is enabled.
// =========================================

byId("sound").addEventListener("click", () => {

    // Stop if the browser does not support AudioContext.
    if (!window.AudioContext) return;

    sound = !sound;

    if (sound) {

        // Create the audio context if it does not exist.
        audio ??= new AudioContext();

        // Resume audio playback.
        audio.resume().catch(() => {});

        // Play a short sound when enabling audio.
        playTone(390, 680, .12);
    }

    // Update the button's displayed text.
    byId("sound").textContent =
        sound ? "Sound on" : "Sound off";

    // Update the accessibility state.
    byId("sound").setAttribute(
        "aria-pressed",
        String(sound)
    );

});


// =========================================
// RESIZE GAME
// Adjusts the canvas dimensions when the browser
// window changes size.
// Also updates the SVG game field and typing input.
// =========================================

function resize() {

    // Set the game width based on the browser width.
    width = Math.min(
        560,
        document.documentElement.clientWidth - 16
    );

    const oldHeight = height;
    const oldDefense = defenseY();

    // Use a smaller game height on narrow screens.
    height = width < 400 ? 350 : 420;

    // Update the canvas dimensions.
    canvas.width = width;
    canvas.height = height;

    // Update the SVG and canvas container dimensions.
    for (const id of ["playfield", "canvasFrame"]) {

        byId(id).setAttribute("width", width);
        byId(id).setAttribute("height", height);
    }

    // Center the typing input horizontally.
    byId("wordSlot").setAttribute(
        "x",
        Math.round((width - typing.offsetWidth) / 2)
    );

    // Position the typing input near the bottom.
    byId("wordSlot").setAttribute(
        "y",
        height - 39
    );

    // Adjust enemy positions if the game height changes.
    if (oldHeight && oldHeight !== height) {

        for (const enemy of game.enemies) {

            enemy.y *= defenseY() / oldDefense;
        }
    }
}


// =========================================
// SPAWN ENEMY
// Selects a random word from the current difficulty
// tier and creates a new enemy in a random lane.
// Enemy speed increases as the wave increases.
// =========================================

function spawnEnemy() {

    // Determine the difficulty tier based on the wave.
    const tier = Math.min(
        words.length - 1,
        Math.floor((game.wave - 1) / 2)
    );

    // Avoid spawning enemies with the same first letter.
    const pool = words[tier].filter(word =>
        game.enemies.every(enemy => enemy.word[0] !== word[0])
    );

    // Stop if no available words remain.
    if (!pool.length) return;

    // Select a random word from the current difficulty pool.
    const word = pool[
        Math.floor(Math.random() * pool.length)
    ];

    // Create the enemy and add it to the game.
    game.enemies.push({

        word,
        matched: 0,
        lane: Math.random(),
        y: 42,

        // Increase enemy speed according to the current wave.
        speed: 18 + Math.min(54, game.wave * 4) + Math.random() * 5,

        // Randomly determine whether this enemy is a drone.
        drone: Math.random() > .45

    });

    // Update the hidden enemy target information.
    describeEnemies();
}


// =========================================
// CALCULATE ENEMY X POSITION
// Calculates the horizontal position of an enemy
// using its assigned lane and word width.
// This keeps enemy words inside the game field.
// =========================================

function enemyX(enemy) {

    context.font = wordFont;

    // Calculate the required horizontal margin.
    const margin = Math.min(
        width / 2,
        Math.max(
            44,
            context.measureText(enemy.word).width / 2 + 18
        )
    );

    // Calculate the enemy's horizontal position.
    return margin + enemy.lane * (width - margin * 2);
}


// =========================================
// REMOVE ENEMY
// Removes the selected enemy from the game
// and updates the hidden target information.
// =========================================

function removeEnemy(enemy) {

    // Remove the enemy from the enemies array.
    game.enemies.splice(
        game.enemies.indexOf(enemy),
        1
    );

    // Update the remaining enemy information.
    describeEnemies();
}


// =========================================
// DESCRIBE ENEMIES
// Updates the hidden HTML element with all
// currently active enemy words.
// Used for accessibility information.
// =========================================

function describeEnemies() {

    byId("targets").textContent =
        game.enemies.map(enemy => enemy.word).join(", ");
}


// =========================================
// SET GAME MODE
// Changes the current game state.
// Controls the Start, Resume, and Play Again buttons.
// Also enables or disables the typing input.
// =========================================

function setMode(mode) {

    game.mode = mode;

    const running = mode === "running";

    // Hide the action button while the game is running.
    action.hidden = running;

    // Enable typing only while the game is running.
    typing.disabled = !running;

    if (running) {

        // Display the normal game instruction.
        byId("detail").textContent =
            "Type an invader’s word to fire.";

        // Automatically focus the typing input.
        typing.focus({ preventScroll: true });

        return;
    }

    // Display the appropriate message for each game mode.
    byId("detail").textContent = mode === "paused"
        ? "Paused. Press Esc to resume."
        : "Game over. Score " + pad(game.score) +
          " · Wave " + pad(game.wave, 2);

    // Change the action button text depending on game mode.
    action.textContent = mode === "paused"
        ? "Resume"
        : "Play again";

    action.focus({ preventScroll: true });
}


// =========================================
// RESET INPUT
// Clears the typing input and updates the
// currently selected enemy.
// =========================================

function resetInput() {

    typing.value = "";

    updateTarget();
}


// =========================================
// START GAME
// Resets all game variables and prepares a new run.
// Spawns the first enemy, updates the HUD,
// and switches the game mode to running.
// =========================================

function start() {

    // Reset the game state to its initial values.
    Object.assign(game, {

        score: 0,
        wave: 1,
        lives: 3,
        kills: 0,
        elapsed: 0,
        spawn: 2.5,
        ship: .5,
        enemies: [],
        effects: [],
        target: null

    });

    // Clear the typing input.
    resetInput();

    // Refresh the score, wave, and lives display.
    renderHud();

    // Spawn the first enemy.
    spawnEnemy();

    // Start the game.
    setMode("running");
}


// =========================================
// END GAME
// Called when the player loses all lives.
// Saves the final score to the leaderboard,
// updates the player's personal statistics,
// and displays the Guest registration popup
// when appropriate.
// =========================================

function end() {

    // Get the current player's identity.
    const identity = PlayerSystem.getIdentity();

    // Add the completed game's score to the leaderboard.
    scores.push({

        name: identity.name,
        score: game.score

    });

    // Sort the leaderboard from highest to lowest score.
    scores.sort((a, b) => b.score - a.score);

    // Keep only the five highest scores.
    scores = scores.slice(0, 5);

    // Save the updated leaderboard in localStorage.
    try {

        localStorage.setItem(
            storageKey,
            JSON.stringify(scores)
        );

    } catch {

        // Keep the scores in memory if storage fails.
    }

    // Refresh the leaderboard display.
    renderScores();

    // Update the player's personal highest score and wave.
    const showPopup = PlayerSystem.recordRun(
        game.score,
        game.wave
    );

    // Show the Guest registration popup only when requested.
    if (showPopup) {

        PlayerSystem.showGuestPopup();
    }

    // Switch the game to the Game Over state.
    setMode("over");
}


// =========================================
// ACTIVATE GAME
// Starts a new game if the game is ready or over.
// Resumes the game if it is currently paused.
// =========================================

function activate() {

    if (game.mode === "paused") {

        setMode("running");

    } else if (game.mode !== "running") {

        start();
    }
}


// =========================================
// UPDATE TARGET
// Checks the player's typed characters against
// the active enemy words.
// Highlights matching characters and identifies
// which enemy the player is currently targeting.
// =========================================

function updateTarget() {

    // Convert the input into lowercase text.
    const input = typing.value.toLowerCase();

    // Find an enemy whose word starts with the first typed letter.
    game.target = input &&
        game.enemies.find(enemy =>
            enemy.word.startsWith(input[0])
        ) || null;

    // Update the number of correctly matched characters.
    for (const enemy of game.enemies) {

        const selected = enemy === game.target;

        let count = 0;

        while (
            selected &&
            count < input.length &&
            enemy.word[count] === input[count]
        ) {

            count++;
        }

        enemy.matched = count;
    }

    // Check whether the input matches the selected enemy word.
    const match = game.target?.word.startsWith(input);

    // Mark invalid input for accessibility.
    typing.setAttribute(
        "aria-invalid",
        String(Boolean(input && !match))
    );

    return match;
}


// =========================================
// SHOOT ENEMY
// Fires at the currently selected enemy.
// Adds score, increases kill count, updates
// the wave, creates shooting effects, and
// removes the defeated enemy.
// =========================================

function shoot() {

    const enemy = game.target;

    // Calculate the enemy's horizontal position.
    const x = enemyX(enemy);

    // Create a shooting effect.
    game.effects.push({

        x,
        y: enemy.y,
        from: game.ship * (width - 38) + 19,
        time: .36,
        hit: true

    });

    // Calculate the score gained from defeating the enemy.
    game.score += enemy.word.length * 10 + game.wave * 5;

    // Increase the number of defeated enemies.
    game.kills++;

    // Increase the wave every six defeated enemies.
    game.wave = 1 + Math.floor(game.kills / 6);

    // Remove the defeated enemy.
    removeEnemy(enemy);

    // Clear the typing input.
    resetInput();

    // Update the HUD.
    renderHud();

    // Play the shooting sound.
    playTone(690, 250, .13);
}


// =========================================
// TYPING INPUT EVENTS
// Prevents players from pasting or dragging text
// into the typing input.
// Checks each typed character against enemy words.
// Automatically shoots when a complete word matches.
// =========================================

// Prevent pasting or dropping text into the input.
typing.addEventListener("beforeinput", event => {

    if (
        ["insertFromPaste", "insertFromDrop"].includes(event.inputType)
    ) {

        event.preventDefault();
    }

});


// Handle normal typing input.
typing.addEventListener("input", event => {

    // Ignore input when the game is not running
    // or when the player is using an input method editor.
    if (game.mode !== "running" || event.isComposing) return;

    // Allow lowercase English letters only.
    typing.value = typing.value
        .toLowerCase()
        .replace(/[^a-z]/g, "");

    // Check whether the typed word matches an enemy.
    if (
        updateTarget() &&
        typing.value === game.target.word
    ) {

        // Shoot when the complete enemy word is typed.
        shoot();
    }

});


// =========================================
// ACTION BUTTON EVENT
// Starts the game or resumes it when clicked.
// =========================================

action.addEventListener("click", activate);


// =========================================
// KEYBOARD CONTROLS
// Enter: Start or restart the game.
// Escape: Pause or resume the game.
// Letter keys: Type directly into the game input.
// =========================================

document.addEventListener("keydown", event => {

    // Pause or resume the game using Escape.
    if (
        event.key === "Escape" &&
        ["running", "paused"].includes(game.mode)
    ) {

        event.preventDefault();

        setMode(
            game.mode === "running"
                ? "paused"
                : "running"
        );

    }

    // Start or restart the game using Enter.
    else if (
        event.key === "Enter" &&
        game.mode !== "running" &&
        (!event.target.closest("button") || event.target === action)
    ) {

        event.preventDefault();

        activate();

    }

    // Allow players to type using the keyboard
    // even when the typing input is not focused.
    else if (
        game.mode === "running" &&
        event.target !== typing &&
        /^[a-z]$/i.test(event.key) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
    ) {

        event.preventDefault();

        // Focus the typing input.
        typing.focus({ preventScroll: true });

        // Add the typed character.
        typing.value += event.key.toLowerCase();

        // Check whether the complete word matches an enemy.
        if (
            updateTarget() &&
            typing.value === game.target.word
        ) {

            shoot();
        }
    }

});


// =========================================
// CANVAS CLICK EVENT
// Allows the player to focus the typing input
// by clicking anywhere on the game canvas.
// =========================================

canvas.addEventListener("click", () => {

    if (game.mode === "running") {

        typing.focus({ preventScroll: true });
    }

});


// =========================================
// VISIBILITY CHANGE EVENT
// Automatically pauses the game when the player
// switches tabs or minimizes the browser.
// =========================================

document.addEventListener("visibilitychange", () => {

    if (
        document.hidden &&
        game.mode === "running"
    ) {

        setMode("paused");
    }

});


// =========================================
// UPDATE GAME
// Updates enemy movement, enemy spawning,
// collisions with the defense line, player lives,
// and spaceship movement.
// This function runs continuously while playing.
// =========================================

function update(dt) {

    // Increase the total elapsed game time.
    game.elapsed += dt;

    // Decrease the enemy spawn countdown.
    game.spawn -= dt;

    // Spawn a new enemy when the countdown reaches zero.
    // Maximum number of active enemies is five.
    if (
        game.spawn <= 0 &&
        game.enemies.length < 5
    ) {

        spawnEnemy();

        // Reduce the spawn delay as the wave increases.
        game.spawn = Math.max(
            .92,
            2.8 - game.wave * .19
        );
    }

    // Update the position of every active enemy.
    for (const enemy of [...game.enemies]) {

        enemy.y += enemy.speed * dt;

        // Check whether the enemy reaches the defense line.
        if (enemy.y >= defenseY() - 12) {

            // Create an enemy impact effect.
            game.effects.push({

                x: enemyX(enemy),
                y: defenseY(),
                time: .36,
                hit: false

            });

            // Check whether the enemy was the current target.
            const wasTarget = enemy === game.target;

            // Remove the enemy.
            removeEnemy(enemy);

            // Clear the input if the targeted enemy escaped.
            if (wasTarget) resetInput();

            // Reduce the player's remaining lives.
            game.lives--;

            // Update the HUD.
            renderHud();

            // Play the damage sound.
            playTone(190, 65, .26);

            // End the game when all lives are lost.
            if (game.lives === 0) {

                end();

                break;
            }
        }
    }

    // Determine the spaceship's target position.
    const aim = game.target
        ? enemyX(game.target) / width
        : .5;

    // Smoothly move the spaceship toward its target.
    game.ship += (aim - game.ship) * Math.min(1, dt * 8);
}


// =========================================
// DRAW PATH
// Draws connected lines between multiple points
// using the canvas drawing context.
// Used for defense lines and shooting effects.
// =========================================

function path(points) {

    context.beginPath();

    points.forEach(([x, y], index) => {

        // Move to the first point.
        if (index === 0) {

            context.moveTo(x, y);

        } else {

            // Draw a line to the next point.
            context.lineTo(x, y);
        }

    });

    context.stroke();
}


// =========================================
// DRAW SPRITE
// Draws pixel art using the sprite patterns.
// Each "1" character represents a visible pixel.
// The size parameter controls the pixel dimensions.
// =========================================

function drawSprite(sprite, x, y, color, size) {

    // Set the sprite color.
    context.fillStyle = color;

    // Loop through each row of the sprite.
    for (const [row, pixels] of sprite.entries()) {

        // Loop through each pixel in the row.
        for (let column = 0; column < pixels.length; column++) {

            // Draw only pixels marked with "1".
            if (pixels[column] === "1") {

                context.fillRect(

                    Math.round(x + (column - 3.5) * size),
                    Math.round(y + (row - 3.5) * size),
                    size,
                    size

                );
            }
        }
    }
}


// =========================================
// DRAW INVADER
// Draws an enemy sprite and its associated word.
// Highlights the enemy when it is selected.
// Also highlights correctly typed characters.
// =========================================

function drawInvader(enemy) {

    const x = enemyX(enemy);
    const y = enemy.y;

    // Check whether this enemy is currently selected.
    const selected = enemy === game.target;

    // Select the appropriate enemy sprite.
    const sprite = enemy.drone
        ? sprites.drone
        : sprites.invader;

    // Draw the enemy sprite.
    drawSprite(
        sprite,
        x,
        y,
        selected
            ? green
            : enemy.drone
                ? "#8cbbf1"
                : "#c4a1e9",
        3
    );

    // Prepare the word display.
    context.strokeStyle = green;
    context.font = wordFont;

    const textWidth = context.measureText(enemy.word).width;
    const left = x - textWidth / 2;

    context.textAlign = "left";

    // Draw the background behind the enemy word.
    context.fillStyle = background;

    context.fillRect(
        left - 4,
        y + 12,
        textWidth + 8,
        22
    );

    // Draw the complete enemy word.
    context.fillStyle = ink;

    context.fillText(
        enemy.word,
        left,
        y + 28
    );

    // Highlight the selected enemy and matched characters.
    if (selected) {

        // Draw a border around the selected word.
        context.strokeRect(
            left - 4,
            y + 12,
            textWidth + 8,
            22
        );

        // Get the correctly typed characters.
        const accepted = enemy.word.slice(0, enemy.matched);

        // Draw the matched characters in green.
        context.fillStyle = green;

        context.fillText(
            accepted,
            left,
            y + 28
        );

        // Calculate the width of the matched characters.
        const matchedWidth = context.measureText(accepted).width;

        // Draw an underline beneath the matched characters.
        path([
            [left, y + 30],
            [left + matchedWidth, y + 30]
        ]);
    }
}


// =========================================
// DRAW GAME
// Renders the entire game scene on the canvas.
// Includes the background, stars, border,
// defense line, enemies, spaceship, and effects.
// =========================================

function draw(dt) {

    // Clear the canvas using the background color.
    context.fillStyle = background;

    context.fillRect(
        0,
        0,
        width,
        height
    );

    // Draw background stars.
    context.fillStyle = "#35455c";

    for (let i = 0; i < 46; i++) {

        context.fillRect(
            8 + (i * 137) % (width - 16),
            8 + (i * 79) % (height - 16),
            1,
            1
        );
    }

    // Draw the border around the game field.
    context.strokeStyle = "#52647d";

    context.strokeRect(
        4.5,
        4.5,
        width - 9,
        height - 9
    );

    // Draw the defense line using a dashed pattern.
    context.setLineDash([4, 5]);

    path([
        [5, defenseY()],
        [width - 5, defenseY()]
    ]);

    // Reset the line pattern.
    context.setLineDash([]);

    // Draw enemies while the game is running.
    if (game.mode === "running") {

        game.enemies.forEach(drawInvader);

    } else {

        // Display the appropriate screen when the game is not running.
        const center = width / 2;
        const middle = defenseY() / 2;

        // Display an enemy sprite on the ready screen.
        if (game.mode === "ready") {

            drawSprite(
                sprites.invader,
                center,
                middle - 29,
                "#c4a1e9",
                5
            );
        }

        context.textAlign = "center";
        context.fillStyle = ink;
        context.font = "bold 22px monospace";

        // Select the title based on the current game mode.
        const titles = {

            ready: "PRESS START",
            paused: "PAUSED",
            over: "GAME OVER"

        };

        // Display the current game state.
        context.fillText(
            titles[game.mode],
            center,
            middle + 13
        );
    }

    // Draw the player spaceship if the player has lives remaining.
    if (game.lives > 0) {

        drawSprite(
            sprites.ship,
            game.ship * (width - 38) + 19,
            shipY(),
            green,
            4
        );
    }

    // Draw shooting and impact effects.
    for (const effect of game.effects) {

        // Decrease the remaining effect duration.
        effect.time -= dt;

        // Calculate the animation progress.
        const progress = 1 - Math.max(0, effect.time) / .36;

        // Gradually fade the effect.
        context.globalAlpha = 1 - progress;

        // Use different colors for hits and misses.
        context.strokeStyle = effect.hit
            ? green
            : "#f18787";

        context.lineWidth = 2;

        context.beginPath();

        // Draw the shooting beam during the initial animation.
        if (effect.hit && progress < .45) {

            context.moveTo(
                effect.from,
                shipY() - 12
            );

            context.lineTo(
                effect.x,
                effect.y
            );
        }

        // Calculate the expanding impact radius.
        const radius = 4 + progress * 33;

        // Draw the impact circle.
        context.moveTo(
            effect.x + radius,
            effect.y
        );

        context.arc(
            effect.x,
            effect.y,
            radius,
            0,
            Math.PI * 2
        );

        context.stroke();

        // Reset the drawing settings.
        context.lineWidth = 1;
        context.globalAlpha = 1;
    }

    // Remove effects that have finished animating.
    game.effects = game.effects.filter(
        effect => effect.time > 0
    );
}


// =========================================
// GAME ANIMATION LOOP
// Runs continuously using requestAnimationFrame.
// Calculates the time between frames, updates
// the game when running, and redraws the canvas.
// =========================================

function frame(now) {

    // Calculate elapsed time in seconds.
    // Limit dt to prevent large movement jumps.
    const dt = Math.min(
        .05,
        (now - (previous || now)) / 1000
    );

    previous = now;

    // Update game logic only while playing.
    if (game.mode === "running") {

        update(dt);
    }

    // Draw the game scene.
    // Paused games do not advance visual effects.
    draw(
        game.mode === "paused"
            ? 0
            : dt
    );

    // Request the next animation frame.
    requestAnimationFrame(frame);
}


// =========================================
// INITIALIZE GAME
// Prepares the game when the page loads.
// Renders the leaderboard and HUD, adjusts
// the canvas size, and starts the animation loop.
// =========================================

// Display the saved leaderboard.
renderScores();

// Display the initial score, wave, and lives.
renderHud();

// Set the initial canvas dimensions.
resize();

// Resize the game whenever the browser window changes.
window.addEventListener("resize", resize);

// Start the animation loop.
requestAnimationFrame(frame);

