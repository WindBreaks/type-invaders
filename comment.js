"use strict";

const commentForm = document.getElementById("commentForm");
const commentInput = document.getElementById("commentInput");
const commentList = document.getElementById("commentList");
const commentStatus = document.getElementById("commentStatus");
let latestMessageId;
let refreshingComments = false;
let commentRefreshPending = false;
const reconnecting = "Chat connection lost. Reconnecting…";

async function refreshComments() {
  if (refreshingComments) {
    commentRefreshPending = true;
    return;
  }
  refreshingComments = true;
  try {
    const { messages } = await TypeInvaders.request("chat");
    if (commentStatus.textContent === reconnecting) commentStatus.textContent = "";
    const id = messages.at(-1)?.id ?? 0;
    if (id === latestMessageId) return;
    latestMessageId = id;
    const follow = commentList.scrollHeight - commentList.scrollTop - commentList.clientHeight < 25;
    commentList.replaceChildren(...messages.map(message => {
      const item = document.createElement("li");
      const author = document.createElement("strong");
      author.textContent = message.username + " : ";
      item.append(author, message.body);
      return item;
    }));
    if (follow) commentList.scrollTop = commentList.scrollHeight;
  } catch {
    if (!commentStatus.textContent) commentStatus.textContent = reconnecting;
  } finally {
    refreshingComments = false;
    if (commentRefreshPending) {
      commentRefreshPending = false;
      void refreshComments();
    }
  }
}

commentForm.addEventListener("submit", async event => {
  event.preventDefault();
  const original = commentInput.value;
  const message = original.trim();
  if (!message) {
    commentStatus.textContent = "Write a message first.";
    return;
  }
  const button = commentForm.querySelector("button");
  button.disabled = true;
  try {
    await TypeInvaders.request("chat", "POST", { message });
    if (commentInput.value === original) commentInput.value = "";
    commentStatus.textContent = "";
    commentList.scrollTop = commentList.scrollHeight;
    void refreshComments();
  } catch (error) {
    commentStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

void refreshComments();
TypeInvaders.watch("chat", refreshComments);
