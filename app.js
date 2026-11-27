const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
let currentAction = "sale";
const LANGUAGES = [
  ["as-IN", "অসমীয়া", "Assamese"], ["bn-IN", "বাংলা", "Bengali"], ["brx-IN", "बड़ो", "Bodo"], ["doi-IN", "डोगरी", "Dogri"], ["gu-IN", "ગુજરાતી", "Gujarati"], ["hi-IN", "हिन्दी", "Hindi"], ["kn-IN", "ಕನ್ನಡ", "Kannada"], ["ks-IN", "कॉशुर", "Kashmiri"], ["kok-IN", "कोंकणी", "Konkani"], ["mai-IN", "मैथिली", "Maithili"], ["ml-IN", "മലയാളം", "Malayalam"], ["mni-IN", "মেইতেই", "Manipuri"], ["mr-IN", "मराठी", "Marathi"], ["ne-IN", "नेपाली", "Nepali"], ["or-IN", "ଓଡ଼ିଆ", "Odia"], ["pa-IN", "ਪੰਜਾਬੀ", "Punjabi"], ["sa-IN", "संस्कृतम्", "Sanskrit"], ["sat-IN", "ᱥᱟᱱᱛᱟᱲᱤ", "Santali"], ["sd-IN", "سنڌي", "Sindhi"], ["ta-IN", "தமிழ்", "Tamil"], ["te-IN", "తెలుగు", "Telugu"], ["ur-IN", "اردو", "Urdu"], ["en-IN", "English", "English"]
];
let language = localStorage.getItem("dukaan-dost-language") || "hi-IN";
let recognition = null;
let listenTarget = "main";
const savedEntries = JSON.parse(localStorage.getItem("dukaan-dost-entries") || "[]");
const appConfig = window.DUKAAN_CONFIG || {};
const hasSupabaseConfig = Boolean(appConfig.supabaseUrl && appConfig.supabaseAnonKey);
let supabaseClient = null;
let userSession = null;
let demoMode = false;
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
  const confirmations = {"hi-IN":"मैंने यह सुना: {text}. क्या यह सही है?","ta-IN":"நான் கேட்டது: {text}. இது சரியா?","te-IN":"నేను విన్నది: {text}. ఇది సరైనదేనా?","kn-IN":"ನಾನು ಕೇಳಿದ್ದು: {text}. ಇದು ಸರಿಯೇ?","ml-IN":"ഞാൻ കേട്ടത്: {text}. ഇത് ശരിയാണോ?","bn-IN":"আমি শুনেছি: {text}. এটা কি ঠিক?","mr-IN":"मी ऐकलं: {text}. हे बरोबर आहे का?","gu-IN":"મેં આ સાંભળ્યું: {text}. શું આ સાચું છે?","pa-IN":"ਮੈਂ ਇਹ ਸੁਣਿਆ: {text}. ਕੀ ਇਹ ਸਹੀ ਹੈ?","ur-IN":"میں نے یہ سنا: {text}. کیا یہ درست ہے؟","or-IN":"ମୁଁ ଏହା ଶୁଣିଲି: {text}. ଏହା ଠିକ୍ କି?","as-IN":"মই এইটো শুনিলোঁ: {text}. এইটো শুদ্ধ নে?","ne-IN":"मैले यस्तो सुनेँ: {text}. के यो सही हो?","en-IN":"I heard: {text}. Is that correct?"};
  speak((confirmations[language] || "I heard: {text}. Is that correct?").replace("{text}", text));
}
async function saveEntry() {
  const text = $("#entryInput").value.trim(); const entry = { text, action: currentAction, createdAt: new Date().toISOString(), amount: parseAmount(text) };
  if (userSession && supabaseClient) {
    $("#modalStatus").textContent = "Saving securely to your shop…";
    const { error } = await supabaseClient.from("shop_entries").insert({ user_id: userSession.user.id, action: entry.action, transcript: entry.text, amount: entry.amount });
    if (error) { $("#modalStatus").textContent = `Couldn’t save to your database: ${error.message}`; return; }
    await loadCloudEntries();
  } else {
    savedEntries.unshift(entry); localStorage.setItem("dukaan-dost-entries", JSON.stringify(savedEntries));
  }
  if (!userSession && entry.amount && currentAction === "sale") { const total = Number(localStorage.getItem("dukaan-dost-sales") || 8450) + entry.amount; localStorage.setItem("dukaan-dost-sales", String(total)); $("#salesTotal").textContent = "₹" + total.toLocaleString("en-IN"); }
  closeModal(); toast(userSession ? "Saved securely to your shop." : "Saved to this device’s demo shop.");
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
const languageSelect = $("#languageSelect");
LANGUAGES.forEach(([code, nativeName, englishName]) => { const option = document.createElement("option"); option.value = code; option.textContent = `${nativeName} · ${englishName}`; languageSelect.append(option); });
if (!LANGUAGES.some(([code]) => code === language)) language = "hi-IN";
languageSelect.value = language;
languageSelect.addEventListener("change", () => { language = languageSelect.value; localStorage.setItem("dukaan-dost-language", language); const selected = LANGUAGES.find(([code]) => code === language); $("#micSub").textContent = `Voice input selected: ${selected?.[1] || "Hindi"}`; toast(`Voice language: ${selected?.[2] || "Hindi"}. Browser speech support may vary.`); });
$$(".suggestion").forEach(button => button.addEventListener("click", () => { const question = button.dataset.say; if (/sale/i.test(question)) { showSummary(); } else { openModal("stock"); $("#entryInput").value = question; } }));
$("#askDost").addEventListener("click", () => openModal("summary")); $$(".nav-item").forEach(button => button.addEventListener("click", () => { $$(".nav-item").forEach(item => item.classList.remove("active")); button.classList.add("active"); const view = button.dataset.view; if (view !== "home") { const mapping = { sales: "sale", stock: "stock", customers: "credit" }; openModal(mapping[view]); } }));
$(".mobile-menu").addEventListener("click", () => $(".sidebar").classList.toggle("open")); document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !$("#modalBackdrop").hidden) review(); });
const initialSales = localStorage.getItem("dukaan-dost-sales"); if (initialSales) $("#salesTotal").textContent = "₹" + Number(initialSales).toLocaleString("en-IN");

function enterApp(session = null, asDemo = false) {
  userSession = session;
  demoMode = asDemo;
  $("#authScreen").hidden = true;
  $(".app-shell").classList.add("authenticated");
  if (session?.user) {
    const name = session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split("@")[0] || "Shop owner";
    $("#profileName").textContent = name;
    $("#profileEmail").textContent = session.user.email || "Signed in with Google";
    $("#profileAvatar").textContent = name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
    $("#welcomeName").textContent = name.split(/\s+/)[0];
    void loadCloudEntries();
  } else {
    $("#profileName").textContent = "Rajesh Sharma";
    $("#profileEmail").textContent = "Demo shop · this device";
    $("#profileAvatar").textContent = "RS";
    $("#welcomeName").textContent = "Rajesh";
  }
}

async function loadCloudEntries() {
  if (!supabaseClient || !userSession) return;
  const { data, error } = await supabaseClient.from("shop_entries").select("action,amount,created_at").order("created_at", { ascending: false }).limit(1000);
  if (error) { toast("Couldn’t load shop records. Check your database setup."); return; }
  const today = new Date();
  const total = (data || []).filter(row => row.action === "sale" && new Date(row.created_at).toDateString() === today.toDateString()).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  $("#salesTotal").textContent = "₹" + total.toLocaleString("en-IN");
}

$("#googleSignIn").addEventListener("click", async () => {
  const message = $("#authMessage");
  if (!hasSupabaseConfig) { message.textContent = "Google sign-in isn’t connected yet. Add your Supabase URL and public anon key in config.js, then configure Google OAuth."; return; }
  if (!supabaseClient) { message.textContent = "Connecting to your sign-in service. Please try again in a moment."; return; }
  message.textContent = "Connecting to Google…";
  const { error } = await supabaseClient.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  if (error) message.textContent = `Couldn’t start Google sign-in: ${error.message}`;
});
$("#demoSignIn").addEventListener("click", () => { localStorage.setItem("dukaan-dost-demo-session", "true"); enterApp(null, true); });
$("#signOutButton").addEventListener("click", async () => {
  if (userSession && supabaseClient) await supabaseClient.auth.signOut();
  localStorage.removeItem("dukaan-dost-demo-session"); userSession = null; demoMode = false; $(".app-shell").classList.remove("authenticated"); $("#authScreen").hidden = false;
});

async function initializeAuth() {
  if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    if (data.session) enterApp(data.session, false);
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session) enterApp(session, false);
      else if (event === "SIGNED_OUT") { $(".app-shell").classList.remove("authenticated"); $("#authScreen").hidden = false; }
    });
    $("#authCopy").textContent = "Sign in with Google to keep your shop records private and available across devices.";
  } else {
    $("#authCopy").textContent = "Sign in with Google to keep your shop records private and available across devices. The owner must connect the database once; you can explore the demo now.";
    if (localStorage.getItem("dukaan-dost-demo-session") === "true") enterApp(null, true);
  }
}
function startAuth() {
  if (!hasSupabaseConfig) { void initializeAuth(); return; }
  $("#googleSignIn").disabled = true;
  const script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  script.onload = () => {
    if (window.supabase?.createClient) { supabaseClient = window.supabase.createClient(appConfig.supabaseUrl, appConfig.supabaseAnonKey); $("#googleSignIn").disabled = false; }
    else { $("#authMessage").textContent = "Could not load the sign-in service. Check your connection and reload."; }
    void initializeAuth();
  };
  script.onerror = () => { $("#authMessage").textContent = "Could not load the sign-in service. Check your connection and reload."; void initializeAuth(); };
  document.head.append(script);
}
startAuth();
