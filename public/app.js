// Same-origin connection works locally and on Render HTTPS/WSS automatically
const socket = io();

let currentUser = "";
let currentRoom = "";
let typingTimeout = null;
let isTyping = false;
const typingUsers = new Set();

const joinScreen = document.getElementById("join-screen");
const chatScreen = document.getElementById("chat-screen");
const joinForm = document.getElementById("join-form");
const usernameInput = document.getElementById("username");
const roomInput = document.getElementById("room");
const roomTitle = document.getElementById("room-title");
const mobileRoomTitle = document.getElementById("mobile-room-title");
const onlineCount = document.getElementById("online-count");
const usersList = document.getElementById("users-list");
const messagesEl = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const typingEl = document.getElementById("typing-indicator");
const leaveBtn = document.getElementById("leave-btn");
const mobileLeaveBtn = document.getElementById("mobile-leave-btn");

function setConnectionStatus(connected, label) {
  ["join", "chat"].forEach((prefix) => {
    const dot = document.getElementById(`${prefix}-status-dot`);
    const text = document.getElementById(`${prefix}-status-text`);
    dot.className = `status-dot ${connected ? "online" : "offline"}`;
    text.textContent = label;
  });
}

function showToast(message, isError = false) {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast ${isError ? "error" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function formatTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function appendMessage({ sender, message, createdAt }) {
  const isOwn = sender === currentUser;
  const wrapper = document.createElement("div");
  wrapper.className = `msg ${isOwn ? "own" : ""}`;

  const meta = document.createElement("div");
  meta.className = "msg-meta";

  const senderEl = document.createElement("strong");
  senderEl.textContent = isOwn ? "You" : sender;

  const timeEl = document.createElement("span");
  timeEl.textContent = formatTime(createdAt);

  meta.append(senderEl, timeEl);

  const body = document.createElement("div");
  body.className = "msg-text";
  body.textContent = message;

  wrapper.append(meta, body);
  messagesEl.appendChild(wrapper);
  scrollToBottom();
}

function appendSystem(text, timestamp) {
  const el = document.createElement("div");
  el.className = "msg-system";
  const time = formatTime(timestamp);
  el.textContent = time ? `${text} · ${time}` : text;
  messagesEl.appendChild(el);
  scrollToBottom();
}

function updateTypingText() {
  const list = Array.from(typingUsers);
  if (list.length === 0) {
    typingEl.textContent = "";
  } else if (list.length === 1) {
    typingEl.textContent = `${list[0]} is typing...`;
  } else {
    typingEl.textContent = `${list.slice(0, 2).join(", ")} are typing...`;
  }
}

function stopTypingNow() {
  if (!isTyping || !currentRoom) return;
  isTyping = false;
  clearTimeout(typingTimeout);
  socket.emit("stopTyping", { room: currentRoom });
}

function leaveRoom() {
  if (!currentRoom) return;
  stopTypingNow();
  socket.emit("leaveRoom", currentRoom);
  currentRoom = "";
  typingUsers.clear();
  updateTypingText();
  messagesEl.innerHTML = "";
  chatScreen.classList.add("hidden");
  joinScreen.classList.remove("hidden");
}

// Quick-join chips
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    roomInput.value = chip.dataset.room;
  });
});

// Join form submit
joinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const username = usernameInput.value.trim();
  const room = roomInput.value.trim();
  if (!username || !room) return;

  currentUser = username;
  currentRoom = room;
  messagesEl.innerHTML = "";
  typingUsers.clear();
  updateTypingText();

  roomTitle.textContent = `#${room}`;
  mobileRoomTitle.textContent = `#${room}`;

  socket.emit("joinRoom", { room, username });

  joinScreen.classList.add("hidden");
  chatScreen.classList.remove("hidden");
  messageInput.focus();
});

// Message form submit
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const message = messageInput.value.trim();
  if (!message || !currentRoom) return;

  socket.emit("sendMessage", { room: currentRoom, message });
  messageInput.value = "";
  stopTypingNow();
});

// Debounced typing indicator
messageInput.addEventListener("input", () => {
  if (!currentRoom) return;
  if (!isTyping) {
    isTyping = true;
    socket.emit("typing", { room: currentRoom });
  }
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(stopTypingNow, 1500);
});

leaveBtn.addEventListener("click", leaveRoom);
mobileLeaveBtn.addEventListener("click", leaveRoom);

// Socket events
socket.on("connect", () => setConnectionStatus(true, "Connected"));
socket.on("disconnect", () => setConnectionStatus(false, "Disconnected — reconnecting..."));

socket.on("previousMessages", (messages) => {
  messagesEl.innerHTML = "";
  (messages || []).forEach(appendMessage);
});

socket.on("newMessage", appendMessage);

socket.on("roomUpdate", (data) => {
  const users = data?.users || [];
  onlineCount.textContent = users.length;
  usersList.innerHTML = "";
  users.forEach((user) => {
    const li = document.createElement("li");
    li.textContent = user.username === currentUser ? `${user.username} (You)` : user.username;
    usersList.appendChild(li);
  });
});

socket.on("user-joined", (data) => appendSystem(data.message, data.timestamp));
socket.on("user-left", (data) => appendSystem(data.message, data.timestamp));

socket.on("userTyping", ({ username }) => {
  if (username && username !== currentUser) {
    typingUsers.add(username);
    updateTypingText();
  }
});

socket.on("userStopTyping", ({ username }) => {
  typingUsers.delete(username);
  updateTypingText();
});

socket.on("error", (data) => showToast(data?.message || "Something went wrong", true));