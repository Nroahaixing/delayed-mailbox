const STORAGE_KEY = "delayed_mailbox_demo_v1";

const STAMPS = [
  { id: "kiss", label: "Kiss", sub: "WITH LOVE" },
  { id: "hug", label: "Hug", sub: "HOLD CLOSE" },
  { id: "miss", label: "Miss You", sub: "ALWAYS" },
  { id: "yours", label: "Yours", sub: "FOREVER" }
];

function fmtDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayStr() { return fmtDate(0); }

function defaultLetters() {
  return [
    {
      id: "demo_today",
      title: "写给此刻推开信箱的你",
      content: "如果你正点开这枚干枯玫瑰火漆，说明今天刚好是我们约定好拆信的日子。\n\n平时好多藏在心底、不好意思随时挂在嘴边的话，我都偷偷叠进了棉纸里，压上火漆，替你留到这一刻才打开。\n\n谢谢你一直这么认真地听我说话、陪我一起折腾发光的小玩意儿。不管外面是晴天还是下雪，这一封永远只寄给你。",
      sealName: "An",
      sealColor: "rose",
      sealSym: "✦",
      unlockDate: todayStr(),
      peekNote: "这封信今天就能拆开啦。",
      opened: false,
      stamp: "",
      reply: ""
    },
    {
      id: "demo_future",
      title: "五天后的秘密",
      content: "嘘，这是留给五天后的惊喜信。",
      sealName: "An",
      sealColor: "slate",
      sealSym: "☾",
      unlockDate: fmtDate(5),
      peekNote: "还差 5 天才到约定日期哦，不许偷偷撕火漆，先乖乖等几天。",
      opened: false,
      stamp: "",
      reply: ""
    }
  ];
}

let letters = loadLetters();
let activeId = null;
let audioCtx = null;
let musicTimer = null;
let musicOn = false;

function loadLetters() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {}
  return defaultLetters();
}

function saveLetters() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(letters)); } catch {}
}

function isUnlocked(letter) {
  return !letter.unlockDate || letter.unlockDate <= todayStr();
}

function daysLeft(dateStr) {
  const a = new Date(todayStr() + "T00:00:00");
  const b = new Date(dateStr + "T00:00:00");
  return Math.max(0, Math.round((b - a) / 86400000));
}

function playMusicBox(toggleOnly) {
  if (toggleOnly && musicOn) { stopMusicBox(); return; }
  if (musicOn) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") audioCtx.resume();
  const notes = [523.25, 659.25, 783.99, 987.77, 880.0, 783.99, 659.25, 587.33];
  let step = 0;
  musicOn = true;
  updateMusicBtn();
  const tick = () => {
    if (!musicOn || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = notes[step % notes.length];
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 1.15);
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 680);
}

function stopMusicBox() {
  musicOn = false;
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  updateMusicBtn();
}

function updateMusicBtn() {
  const el = document.getElementById("musicBtn");
  if (el) el.textContent = musicOn ? "八音盒：开" : "八音盒：关";
}

function render() {
  const readyList = document.getElementById("readyList");
  const lockedList = document.getElementById("lockedList");
  readyList.innerHTML = "";
  lockedList.innerHTML = "";

  letters.forEach(item => {
    const unlocked = isUnlocked(item);
    const card = document.createElement("div");
    card.className = "envelope-card";
    const colorCls = item.sealColor === "slate" ? "slate" : (item.sealColor === "olive" ? "olive" : "");
    const badgeText = unlocked ? (item.opened ? "已珍藏" : "今日可拆") : `还有 ${daysLeft(item.unlockDate)} 天`;
    const titleText = unlocked ? item.title : "保密中的未来信";
    const subText = unlocked
      ? (item.stamp ? `已落印 ${item.stamp.toUpperCase()} · 点击重读` : "轻触火漆拆封")
      : `将于 ${item.unlockDate} 解锁`;

    card.innerHTML = `
      <div class="env-flap"></div>
      <div class="env-meta">
        <span>${item.unlockDate}</span>
        <span class="badge ${unlocked ? "ready" : "locked"}">${badgeText}</span>
      </div>
      <div class="seal-wrap">
        <div class="wax-seal ${colorCls}">
          <span class="sym">${item.sealSym || "✦"}</span>
          <span class="name">${escapeHtml(item.sealName || "An")}</span>
        </div>
      </div>
      <h3 class="env-title">${escapeHtml(titleText)}</h3>
      <p class="env-sub">${escapeHtml(subText)}</p>
      <div class="peek-toast">${escapeHtml(item.peekNote || "还没到时间哦，先乖乖等几天。")}</div>
    `;

    card.addEventListener("click", () => {
      if (!unlocked) {
        card.classList.remove("shake");
        void card.offsetWidth;
        card.classList.add("shake");
        const toast = card.querySelector(".peek-toast");
        toast.classList.add("show");
        setTimeout(() => toast.classList.remove("show"), 2600);
        return;
      }
      openLetter(item.id);
    });

    (unlocked ? readyList : lockedList).appendChild(card);
  });
}

function openLetter(id) {
  const item = letters.find(x => x.id === id);
  if (!item) return;
  activeId = id;
  item.opened = true;
  saveLetters();
  document.getElementById("modalTitle").textContent = item.title;
  document.getElementById("modalDate").textContent = `${item.unlockDate} · 封存自 ${item.sealName || "An"}`;
  document.getElementById("modalBody").textContent = item.content;
  document.getElementById("modalSign").textContent = `— ${item.sealName || "An"}`;
  document.getElementById("replyInput").value = item.reply || "";
  renderStamps(item.stamp);
  document.getElementById("letterModal").classList.add("open");
  playMusicBox(false);
  render();
}

function renderStamps(selected) {
  const box = document.getElementById("stampGrid");
  box.innerHTML = "";
  STAMPS.forEach(s => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stamp-btn" + (selected === s.id ? " active" : "");
    btn.innerHTML = `<strong>${s.label}</strong><span>${s.sub}</span>`;
    btn.addEventListener("click", () => {
      const item = letters.find(x => x.id === activeId);
      if (!item) return;
      item.stamp = s.id;
      saveLetters();
      renderStamps(s.id);
      render();
    });
    box.appendChild(btn);
  });
}

function closeLetter() {
  document.getElementById("letterModal").classList.remove("open");
  stopMusicBox();
}

function saveReply() {
  const item = letters.find(x => x.id === activeId);
  if (!item) return;
  item.reply = document.getElementById("replyInput").value.trim();
  saveLetters();
  render();
  closeLetter();
}

function openCompose() {
  document.getElementById("fTitle").value = "";
  document.getElementById("fContent").value = "";
  document.getElementById("fDate").value = todayStr();
  document.getElementById("fPeek").value = "还没到日子哦，先把这份心意替你藏好。";
  document.getElementById("composeModal").classList.add("open");
}

function closeCompose() {
  document.getElementById("composeModal").classList.remove("open");
}

function submitCompose(e) {
  e.preventDefault();
  const title = document.getElementById("fTitle").value.trim() || "一封未署标题的信";
  const content = document.getElementById("fContent").value.trim() || "把今天的喜欢折进棉纸里。";
  const unlockDate = document.getElementById("fDate").value || todayStr();
  const sealName = document.getElementById("fSeal").value.trim() || "An";
  const sealColor = document.getElementById("fColor").value;
  const peekNote = document.getElementById("fPeek").value.trim();
  letters.unshift({
    id: "u_" + Date.now(),
    title, content, unlockDate, sealName, sealColor, sealSym: "✦",
    peekNote, opened: false, stamp: "", reply: ""
  });
  saveLetters();
  closeCompose();
  render();
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"\u0027]/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "\u0027": "&#39;"
  }[c]));
}

document.addEventListener("DOMContentLoaded", () => {
  render();
  document.getElementById("composeBtn").addEventListener("click", openCompose);
  document.getElementById("resetBtn").addEventListener("click", () => {
    letters = defaultLetters(); saveLetters(); render();
  });
  document.getElementById("themeBtn").addEventListener("click", () => {
    document.body.classList.toggle("night");
  });
  document.getElementById("musicBtn").addEventListener("click", () => playMusicBox(true));
  document.getElementById("closeLetterBtn").addEventListener("click", closeLetter);
  document.getElementById("saveReplyBtn").addEventListener("click", saveReply);
  document.getElementById("closeComposeBtn").addEventListener("click", closeCompose);
  document.getElementById("composeForm").addEventListener("submit", submitCompose);
});
