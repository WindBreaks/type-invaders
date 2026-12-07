
"use strict";

const COMMENT_KEY = "type-invaders-comments";
const COMMENT_SESSION_KEY = "type-invaders-session";

const commentForm = document.getElementById("commentForm");
const commentInput = document.getElementById("commentInput");
const commentList = document.getElementById("commentList");
const commentStatus = document.getElementById("commentStatus");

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

    if (!commentList) return;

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
if (commentForm && commentInput) commentForm.addEventListener("submit", function(event) {

    event.preventDefault();

    const message = commentInput.value.trim();

    // Prevent empty comments
    if (!message) {
        if (commentStatus) commentStatus.textContent = "Write a comment first.";
        return;
    }

    // Limit comment length
    if (message.length > 300) {
        if (commentStatus) commentStatus.textContent = "Comment must not exceed 300 characters.";
        return;
    }

    // NEW: Require a registered login before accepting a comment.
    const username = sessionStorage.getItem(COMMENT_SESSION_KEY);
    if (!username) {
        window.alert("You need to register first to post a comment.");
        return;
    }

    const comments = getComments();

    // Add new comment
    comments.push({
        username,
        message: message
    });

    // Save comments
    try {
        localStorage.setItem(
            COMMENT_KEY,
            JSON.stringify(comments)
        );
    } catch {
        if (commentStatus) commentStatus.textContent = "Unable to save comment on this device.";
        return;
    }

    // Clear input
    commentInput.value = "";
    if (commentStatus) commentStatus.textContent = "Comment posted.";

    // Refresh comment list
    renderComments();

});

// Display saved comments on page load
renderComments();
