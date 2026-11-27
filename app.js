const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
let currentAction = "sale";
let language = "hi-IN";
let recognition = null;
let listenTarget = "main";
const savedEntries = JSON.parse(localStorage.getItem("dukaan-dost-entries") || "[]");
const actionInfo = {
  sale: ["Record a sale", "Tell me what happened, or type it below.", "e.g. Ravi took two tea packets for ₹40 on udhaar", "↗"],
  stock: ["Update stock", "Tell me what came in or what is running low.", "e.g. Add 12 bottles of sunflower oil to stock", "▦"],
  credit: ["Customer udhaar", "Record a customer payment or credit purchase.", "e.g. Meena paid ₹200 towards her udhaar", "♙"],
  summary: ["Daily summary", "Ask Dost about how your shop is doing.", "e.g. How much did I sell today?", "◷"],
};
const toast = (message) => { const el = $("#toast"); el.textContent = message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2600); };
function speak(message) { if (!window.speechSynthesis) return; speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(message); utterance.lang = language; utterance.rate = .94; speechSynthesis.speak(utterance); }
function openModal(action) {
  currentAction = actionInfo[action] ? action : "sale";
  const [title, help, placeholder, icon] = actionInfo[currentAction];
  $("#modalTitle").textContent = title; $("#modalHelp").textContent = help; $("#entryInput").placeholder = placeholder; $("#entryInput").value = ""; $("#modalIcon").textContent = icon;
  $("#reviewBox").hidden = true; $("#confirmButtons").hidden = true; $("#modalStatus").textContent = ""; $("#reviewEntry").closest(".modal-buttons").hidden = false;
  $("#modalBackdrop").hidden = false; setTimeout(() => $("#entryInput").focus(), 80);
}
function closeModal() { $("#modalBackdrop").hidden = true; if (recognition) { recognition.stop(); recognition = null; } }
function parseAmount(text) { const m = text.match(/(?:₹|rs\.?\s?|rupees?\s*)([\d,]+)|([\d,]+)\s*(?:rupees?|rs\.?)/i); return m ? Number((m[1] || m[2]).replaceAll(",", "")) : 0; }
function review() {
  const text = $("#entryInput").value.trim(); if (!text) { $("#modalStatus").textContent = "Please say or type an update first."; return; }
  $("#modalStatus").textContent = ""; $("#reviewText").textContent = text; $("#reviewBox").hidden = false; $("#confirmButtons").hidden = false; $("#reviewEntry").closest(".modal-buttons").hidden = true;
  const translatedPrefix = language === "hi-IN" ? "मैंने यह सुना: " : "I heard: "; speak(translatedPrefix + text + (language === "hi-IN" ? ". सही है?" : ". Is that correct?"));
}
function saveEntry() {
  const text = $("#entryInput").value.trim(); const entry = { text, action: currentAction, createdAt: new Date().toISOString(), amount: parseAmount(text) };
  savedEntries.unshift(entry); localStorage.setItem("dukaan-dost-entries", JSON.stringify(savedEntries));
  if (entry.amount && currentAction === "sale") { const total = Number(localStorage.getItem("dukaan-dost-sales") || 8450) + entry.amount; localStorage.setItem("dukaan-dost-sales", String(total)); $("#salesTotal").textContent = "₹" + total.toLocaleString("en-IN"); }
  closeModal(); toast("Saved after your confirmation. Shabash!");
}
function beginListen(target = "main") {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { if (target === "modal") $("#modalStatus").textContent = "Voice input isn’t available in this browser. Type your update instead."; else toast("Voice input isn’t supported here. You can type an update using a quick action."); return; }
  if (recognition) { recognition.stop(); recognition = null; }
  listenTarget = target; recognition = new SpeechRecognition(); recognition.lang = language; recognition.interimResults = true; recognition.continuous = false;
  if (target === "main") { $("#micButton").classList.add("listening"); $("#micLabel").textContent = "I’m listening…"; $("#micSub").textContent = "Go ahead, tell me about your shop"; $("#transcript").textContent = ""; }
  else { $("#modalSpeak").textContent = "● Listening…"; $("#modalStatus").textContent = "I’m listening. Go ahead."; }
  recognition.onresult = (event) => { let words = ""; for (let i = event.resultIndex; i < event.results.length; i++) words += event.results[i][0].transcript; if (listenTarget === "main") $("#transcript").textContent = words; else $("#entryInput").value = words; if (event.results[event.results.length - 1].isFinal) { if (listenTarget === "main") { openModal("sale"); $("#entryInput").value = words; } else { $("#modalStatus").textContent = "Got it. Review before saving."; $("#modalSpeak").textContent = "🎙 Speak"; } } };
  recognition.onerror = (event) => { const msg = event.error === "not-allowed" ? "Please allow microphone access, or type your update." : "I didn’t catch that clearly. Please try again or type it."; if (listenTarget === "main") { $("#transcript").textContent = msg; $("#micLabel").textContent = "Didn’t catch that"; } else { $("#modalStatus").textContent = msg; $("#modalSpeak").textContent = "🎙 Speak"; } };
  recognition.onend = () => { $("#micButton").classList.remove("listening"); if (listenTarget === "main") { $("#micLabel").textContent = "Tap to talk to Dost"; $("#micSub").textContent = "I’m listening in Hindi & English"; } else { $("#modalSpeak").textContent = "🎙 Speak"; } recognition = null; };
  try { recognition.start(); } catch { toast("Please wait a moment and try again."); }
}
function showSummary() {
  const sales = Number(localStorage.getItem("dukaan-dost-sales") || 8450);
  const summary = `Today, you have recorded ₹${sales.toLocaleString("en-IN")} in sales. Basmati rice and sunflower oil are running low. Keep it up!`;
  openModal("summary"); $("#entryInput").value = summary; $("#entryInput").readOnly = true; $("#modalHelp").textContent = "Here’s a quick view of your shop. Your records stay on this device."; $("#reviewEntry").closest(".modal-buttons").hidden = true; $("#reviewBox").hidden = false; $("#reviewText").textContent = summary; $("#confirmButtons").hidden = true; speak(summary);
  $("#entryInput").readOnly = false;
}
$$("[data-action]").forEach(button => button.addEventListener("click", () => { const action = button.dataset.action; if (action === "summary") showSummary(); else openModal(action); }));
$("#micButton").addEventListener("click", () => beginListen("main")); $("#modalSpeak").addEventListener("click", () => beginListen("modal")); $("#reviewEntry").addEventListener("click", review); $("#confirmEntry").addEventListener("click", saveEntry); $("#editEntry").addEventListener("click", () => { $("#reviewBox").hidden = true; $("#confirmButtons").hidden = true; $("#reviewEntry").closest(".modal-buttons").hidden = false; $("#entryInput").focus(); }); $("#closeModal").addEventListener("click", closeModal); $("#modalBackdrop").addEventListener("click", e => { if (e.target === $("#modalBackdrop")) closeModal(); });
$("#languageButton").addEventListener("click", () => { language = language === "hi-IN" ? "en-IN" : "hi-IN"; $("#languageLabel").textContent = language === "hi-IN" ? "हिन्दी" : "English"; $("#micSub").textContent = language === "hi-IN" ? "I’m listening in Hindi & English" : "Listening in English & Hindi"; toast(language === "hi-IN" ? "Voice language: Hindi & English" : "Voice language: English & Hindi"); });
$$(".suggestion").forEach(button => button.addEventListener("click", () => { const question = button.dataset.say; if (/sale/i.test(question)) { showSummary(); } else { openModal("stock"); $("#entryInput").value = question; } }));
$("#askDost").addEventListener("click", () => openModal("summary")); $$(".nav-item").forEach(button => button.addEventListener("click", () => { $$(".nav-item").forEach(item => item.classList.remove("active")); button.classList.add("active"); const view = button.dataset.view; if (view !== "home") { const mapping = { sales: "sale", stock: "stock", customers: "credit" }; openModal(mapping[view]); } }));
$(".mobile-menu").addEventListener("click", () => $(".sidebar").classList.toggle("open")); document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !$("#modalBackdrop").hidden) review(); });
const initialSales = localStorage.getItem("dukaan-dost-sales"); if (initialSales) $("#salesTotal").textContent = "₹" + Number(initialSales).toLocaleString("en-IN");
