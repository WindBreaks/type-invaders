
"use strict";

const COMMENT_KEY = "type-invaders-comments";

const commentForm = document.getElementById("commentForm");
const commentInput = document.getElementById("commentInput");
const commentList = document.getElementById("commentList");

// Load saved comments
function getComments() {
    try {
        const comments = JSON.parse(
            localStorage.getItem(COMMENT_KEY) || "[]"
        );

        return Array.isArray(comments) ? comments : [];
    } catch {
        return [];
    }
}

// Display comments
function renderComments() {

    commentList.replaceChildren();

    const comments = getComments();

    comments.forEach(comment => {

        const item = document.createElement("li");

        const username = document.createElement("strong");
        username.textContent = comment.username + " : ";

        const message = document.createElement("span");
        message.textContent = comment.message;

        item.append(username, message);

        commentList.append(item);
    });
}

// Submit comment
commentForm.addEventListener("submit", function(event) {

    event.preventDefault();

    const message = commentInput.value.trim();

    // Prevent empty comments
    if (!message) {
        return;
    }

    // Limit comment length
    if (message.length > 300) {
        alert("Comment must not exceed 300 characters.");
        return;
    }

    // Get current player
    const player = PlayerSystem.getIdentity();

    const comments = getComments();

    // Add new comment
    comments.push({
        username: player.name,
        message: message
    });

    // Save comments
    try {
        localStorage.setItem(
            COMMENT_KEY,
            JSON.stringify(comments)
        );
    } catch {
        alert("Unable to save comment.");
        return;
    }

    // Clear input
    commentInput.value = "";

    // Refresh comment list
    renderComments();

});

// Display saved comments on page load
renderComments();
