const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
let currentAction = "sale";
const LANGUAGES = [
  ["as-IN", "অসমীয়া", "Assamese"], ["bn-IN", "বাংলা", "Bengali"], ["brx-IN", "बड़ो", "Bodo"], ["doi-IN", "डोगरी", "Dogri"], ["gu-IN", "ગુજરાતી", "Gujarati"], ["hi-IN", "हिन्दी", "Hindi"], ["kn-IN", "ಕನ್ನಡ", "Kannada"], ["ks-IN", "कॉशुर", "Kashmiri"], ["kok-IN", "कोंकणी", "Konkani"], ["mai-IN", "मैथिली", "Maithili"], ["ml-IN", "മലയാളം", "Malayalam"], ["mni-IN", "মেইতেই", "Manipuri"], ["mr-IN", "मराठी", "Marathi"], ["ne-IN", "नेपाली", "Nepali"], ["or-IN", "ଓଡ଼ିଆ", "Odia"], ["pa-IN", "ਪੰਜਾਬੀ", "Punjabi"], ["sa-IN", "संस्कृतम्", "Sanskrit"], ["sat-IN", "ᱥᱟᱱᱛᱟᱲᱤ", "Santali"], ["sd-IN", "سنڌي", "Sindhi"], ["ta-IN", "தமிழ்", "Tamil"], ["te-IN", "తెలుగు", "Telugu"], ["ur-IN", "اردو", "Urdu"], ["en-IN", "English", "English"]
];
let language = localStorage.getItem("dukaan-dost-voice-language") || localStorage.getItem("dukaan-dost-language") || "hi-IN";
let interfaceLanguage = localStorage.getItem("dukaan-dost-interface-language") || "en-IN";
let recognitionSession = null;
const savedEntries = JSON.parse(localStorage.getItem("dukaan-dost-entries") || "[]");
const appConfig = window.DUKAAN_CONFIG || {};
const hasSupabaseConfig = Boolean(appConfig.supabaseUrl && appConfig.supabaseAnonKey);
let supabaseClient = null;
let userSession = null;
let demoMode = false;
let cloudEntries = [];
let reviewedDetails = null;
const actionInfo = {
  sale: ["Record a sale", "Tell me what happened, or type it below.", "e.g. Ravi took two tea packets for ₹40 on udhaar", "↗"],
  stock: ["Update stock", "Tell me what came in or what is running low.", "e.g. Add 12 bottles of sunflower oil to stock", "▦"],
  credit: ["Customer udhaar", "Record a customer payment or credit purchase.", "e.g. Meena paid ₹200 towards her udhaar", "♙"],
  customer_payment: ["Collect customer payment", "Record money received from a customer.", "e.g. Ravi paid ₹300 towards his balance", "₹"],
  supplier_payment: ["Pay supplier", "Record a payment made to a supplier.", "e.g. Paid Sharma Wholesale ₹2,500 by UPI", "↙"],
  expense: ["Add an expense", "Record a shop cost.", "e.g. Paid ₹800 for electricity", "−"],
  summary: ["Daily summary", "Ask Dost about how your shop is doing.", "e.g. How much did I sell today?", "◷"],
};
const actionTranslationKey = { sale: "sale", stock: "update", credit: "credit", customer_payment: "collect", supplier_payment: "supplier", expense: "expense", summary: "summary" };
function translate(key) { return window.DUKAAN_UI?.[interfaceLanguage]?.[key] || window.DUKAAN_UI?.["en-IN"]?.[key] || key; }
function applyTranslations() { document.querySelectorAll("[data-i18n]").forEach(node => { node.textContent = translate(node.dataset.i18n); }); }
function inferAction(text) { const value = text.toLowerCase(); if (/expense|electricity|rent|delivery|kharcha|खर्च|செலவு|ఖర్చు/.test(value)) return "expense"; if (/supplier|wholesale|vendor|suppl[iy]|distributor/.test(value)) return "supplier_payment"; if (/paid|payment|received|collected|jama|भुगतान|पैसे मिले/.test(value)) return "customer_payment"; if (/udhaar|credit|उधार|बाकी/.test(value)) return "credit"; if (/stock|restock|delivery|add .*item|माल|स्टॉक/.test(value)) return "stock"; if (/summary|today.*sale|how much.*sold/.test(value)) return "summary"; return "sale"; }
const toast = (message) => { const el = $("#toast"); el.textContent = message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2600); };
function speak(message) {
  if (!window.speechSynthesis || !message) return false;
  const engine = window.speechSynthesis;
  engine.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = language;
  utterance.rate = .94;
  const voiceList = engine.getVoices?.() || [];
  const voice = voiceList.find(item => item.lang?.toLowerCase() === language.toLowerCase())
    || voiceList.find(item => item.lang?.toLowerCase().startsWith(language.split("-")[0].toLowerCase()));
  if (voice) utterance.voice = voice;
  utterance.onerror = event => {
    if (!["canceled", "interrupted"].includes(event.error)) console.warn("Spoken reply unavailable.", event.error);
  };
  try { engine.speak(utterance); return true; }
  catch (error) { console.warn("Spoken reply unavailable.", error?.message || error); return false; }
}
function openModal(action) {
  currentAction = actionInfo[action] ? action : "sale";
  const [title, help, placeholder, icon] = actionInfo[currentAction];
  $("#modalTitle").textContent = translate(actionTranslationKey[currentAction]) || title; $("#modalHelp").textContent = help; $("#entryInput").placeholder = placeholder; $("#entryInput").value = ""; $("#modalIcon").textContent = icon;
  reviewedDetails = null; $("#reviewBox").hidden = true; $("#confirmButtons").hidden = true; $("#modalStatus").textContent = ""; $("#reviewEntry").closest(".modal-buttons").hidden = false;
  $("#modalBackdrop").hidden = false; setTimeout(() => $("#entryInput").focus(), 80);
}
function closeModal() { $("#modalBackdrop").hidden = true; stopRecognition({ discard: true }); }
function parseAmount(text) { const m = text.match(/(?:₹|rs\.?\s?|rupees?\s*)([\d,]+)|([\d,]+)\s*(?:rupees?|rs\.?)/i); return m ? Number((m[1] || m[2]).replaceAll(",", "")) : 0; }
function extractDetails(text) {
  const quantityMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(kg|g|packets?|bottles?|pieces?|pcs|litres?|liters?)?\b/i);
  const paymentMatch = text.match(/\b(upi|cash|card|online|udhaar|credit)\b/i);
  const partyMatch = text.match(/(?:from|to|paid by|paid|customer)\s+([\p{L}][\p{L} .'-]{1,30}?)(?=\s+(?:for|₹|rs\.?|rupees?|by|on)\b|[,.;]|$)/iu) || text.match(/^([\p{Lu}][\p{L}.'-]{1,24})\s+(?:paid|took|owes|gave|bought)\b/u);
  return { amount: parseAmount(text), quantity: quantityMatch ? Number(quantityMatch[1]) : null, quantity_unit: quantityMatch?.[2] || null, counterparty: partyMatch?.[1]?.trim() || null, payment_status: /udhaar|credit/i.test(text) ? "credit" : paymentMatch ? paymentMatch[1].toLowerCase() : null };
}
async function review() {
  const text = $("#entryInput").value.trim(); if (!text) { $("#modalStatus").textContent = "Please say or type an update first."; return; }
  let details = extractDetails(text);
  if (userSession && supabaseClient) {
    $("#modalStatus").textContent = "Dost is understanding your entry…";
    try {
      const { data, error } = await supabaseClient.functions.invoke("dukaan-assistant", { body: { task: "parse", text, action: currentAction, language } });
      if (error) throw error;
      if (data?.result && typeof data.result === "object") {
        for (const [key, value] of Object.entries(data.result)) if (value !== null && value !== undefined && value !== "") details[key] = value;
      }
    } catch (error) {
      console.warn("AI parsing unavailable; using local entry assistance.", error?.message || error);
    }
  }
  let prompt = "";
  if (details.clarification) prompt = String(details.clarification).slice(0, 220);
  else if (["sale", "credit", "customer_payment", "supplier_payment", "expense"].includes(currentAction) && !details.amount) prompt = language === "hi-IN" ? "कितनी राशि दर्ज करूँ?" : language === "ta-IN" ? "எவ்வளவு தொகையைப் பதிவு செய்ய வேண்டும்?" : language === "bn-IN" ? "কত টাকা লিখব?" : language === "te-IN" ? "ఎంత మొత్తాన్ని నమోదు చేయాలి?" : "What amount should I record?";
  else if (["credit", "customer_payment"].includes(currentAction) && !details.counterparty) prompt = "Which customer is this for?";
  else if (currentAction === "supplier_payment" && !details.counterparty) prompt = "Which supplier is this payment for?";
  else if (currentAction === "stock" && !details.quantity) prompt = "What quantity should I add or remove?";
  if (prompt) { reviewedDetails = null; $("#modalStatus").textContent = prompt; speak(prompt); return; }
  reviewedDetails = details;
  $("#modalStatus").textContent = ""; $("#reviewText").textContent = text; $("#reviewBox").hidden = false; $("#confirmButtons").hidden = false; $("#reviewEntry").closest(".modal-buttons").hidden = true;
  const confirmations = {"hi-IN":"मैंने यह सुना: {text}. क्या यह सही है?","ta-IN":"நான் கேட்டது: {text}. இது சரியா?","te-IN":"నేను విన్నది: {text}. ఇది సరైనదేనా?","kn-IN":"ನಾನು ಕೇಳಿದ್ದು: {text}. ಇದು ಸರಿಯೇ?","ml-IN":"ഞാൻ കേട്ടത്: {text}. ഇത് ശരിയാണോ?","bn-IN":"আমি শুনেছি: {text}. এটা কি ঠিক?","mr-IN":"मी ऐकलं: {text}. हे बरोबर आहे का?","gu-IN":"મેં આ સાંભળ્યું: {text}. શું આ સાચું છે?","pa-IN":"ਮੈਂ ਇਹ ਸੁਣਿਆ: {text}. ਕੀ ਇਹ ਸਹੀ ਹੈ?","ur-IN":"میں نے یہ سنا: {text}. کیا یہ درست ہے؟","or-IN":"ମୁଁ ଏହା ଶୁଣିଲି: {text}. ଏହା ଠିକ୍ କି?","as-IN":"মই এইটো শুনিলোঁ: {text}. এইটো শুদ্ধ নে?","ne-IN":"मैले यस्तो सुनेँ: {text}. के यो सही हो?","en-IN":"I heard: {text}. Is that correct?"};
  speak((confirmations[language] || "I heard: {text}. Is that correct?").replace("{text}", details.readback || text));
}
async function saveEntry() {
  const text = $("#entryInput").value.trim(); const details = reviewedDetails || extractDetails(text); const entry = { text, action: currentAction, createdAt: new Date().toISOString(), amount: Number(details.amount ?? parseAmount(text)), details };
  if (userSession && supabaseClient) {
    $("#modalStatus").textContent = "Saving securely to your shop…";
    const { error } = await supabaseClient.from("shop_entries").insert({ user_id: userSession.user.id, action: entry.action, transcript: entry.text, amount: entry.amount, details });
    if (error) { $("#modalStatus").textContent = `Couldn’t save to your database: ${error.message}`; return; }
    await loadCloudEntries();
  } else {
    savedEntries.unshift(entry); localStorage.setItem("dukaan-dost-entries", JSON.stringify(savedEntries));
  }
  if (!userSession && entry.amount && currentAction === "sale") { const total = Number(localStorage.getItem("dukaan-dost-sales") || 0) + entry.amount; localStorage.setItem("dukaan-dost-sales", String(total)); $("#salesTotal").textContent = "₹" + total.toLocaleString("en-IN"); }
  reviewedDetails = null;
  closeModal(); toast(userSession ? "Saved securely to your shop." : "Saved to this device’s demo shop.");
}
function setListeningUi(target, active, message = "") {
  if (target === "main") {
    $("#micButton").classList.toggle("listening", active);
    $("#micButton").setAttribute("aria-pressed", String(active));
    $("#micLabel").textContent = active ? "I’m listening…" : message ? "Voice input needs attention" : "Tap to talk to Dost";
    $("#micSub").textContent = active ? "Go ahead, tell me about your shop" : message || `Voice language: ${LANGUAGES.find(([code]) => code === language)?.[1] || "Hindi"} · Type anytime`;
  } else {
    $("#modalSpeak").textContent = active ? "● Listening… tap to finish" : "🎙 Speak";
    if (message) $("#modalStatus").textContent = message;
  }
}
function stopRecognition({ discard = false } = {}) {
  const session = recognitionSession;
  if (!session) return;
  session.discard ||= discard;
  clearTimeout(session.timeout);
  try {
    if (session.discard) session.recognizer.abort();
    else session.recognizer.stop();
  } catch { finishRecognition(session); }
}
function recognitionErrorMessage(code) {
  return ({
    "not-allowed": "Microphone access is blocked. Allow it in your browser settings, or type your update.",
    "service-not-allowed": "This browser does not allow speech recognition. Type your update instead.",
    "audio-capture": "I can’t find a working microphone. Check your device or type your update.",
    "no-speech": "I didn’t hear speech. Tap the microphone and try again, or type your update.",
    network: "Speech recognition needs an internet connection in this browser. Check your connection or type your update.",
    aborted: "Voice input stopped. Tap the microphone to try again.",
  })[code] || "I couldn’t catch that. Tap the microphone to try again, or type your update.";
}
function finishRecognition(session, errorMessage = "") {
  if (recognitionSession !== session) return;
  clearTimeout(session.timeout);
  recognitionSession = null;
  setListeningUi(session.target, false, errorMessage);
  const words = session.finalText.trim();
  if (session.discard || errorMessage || !words) {
    if (!errorMessage && !session.discard) setListeningUi(session.target, false, "I didn’t hear anything. Tap to try again or type your update.");
    return;
  }
  if (session.target === "main") {
    const action = inferAction(words);
    if (action === "summary") { showSummary(); return; }
    openModal(action);
    $("#entryInput").value = words;
    $("#modalStatus").textContent = "Voice entry captured. Review it before saving.";
    void review();
  } else {
    $("#entryInput").value = words;
    $("#modalStatus").textContent = "Voice entry captured. Review it before saving.";
  }
}
function beginListen(target = "main") {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    const message = "Voice input isn’t available in this browser. Type your update instead.";
    if (target === "modal") $("#modalStatus").textContent = message; else toast(message);
    return;
  }
  if (recognitionSession) {
    if (recognitionSession.target === target) { stopRecognition(); return; }
    stopRecognition({ discard: true });
  }
  let recognizer;
  try { recognizer = new SpeechRecognition(); }
  catch { const message = "Voice input couldn’t start. Check your microphone or type your update."; setListeningUi(target, false, message); return; }
  const session = { recognizer, target, finalText: "", interimText: "", discard: false, failed: false, timeout: null };
  recognitionSession = session;
  recognizer.lang = language;
  recognizer.interimResults = true;
  recognizer.continuous = false;
  recognizer.maxAlternatives = 1;
  setListeningUi(target, true);
  if (target === "main") $("#transcript").textContent = "";
  else $("#modalStatus").textContent = "I’m listening. Speak now; tap the button to finish.";
  session.timeout = setTimeout(() => {
    if (recognitionSession !== session) return;
    session.timedOut = true;
    try { recognizer.stop(); } catch { finishRecognition(session, "I didn’t hear anything. Tap to try again or type your update."); }
  }, 20000);
  recognizer.onresult = (event) => {
    if (recognitionSession !== session) return;
    session.finalText = "";
    session.interimText = "";
    for (let index = 0; index < event.results.length; index++) {
      const result = event.results[index];
      const transcript = result[0]?.transcript || "";
      if (result.isFinal) session.finalText += `${transcript} `;
      else session.interimText += `${transcript} `;
    }
    const displayed = `${session.finalText}${session.interimText}`.trim();
    if (target === "main") $("#transcript").textContent = displayed;
    else if (displayed) $("#entryInput").value = displayed;
  };
  recognizer.onerror = (event) => {
    if (recognitionSession !== session) return;
    if (session.discard && event.error === "aborted") return;
    session.failed = true;
    session.errorMessage = recognitionErrorMessage(event.error);
    clearTimeout(session.timeout);
    setListeningUi(target, false, session.errorMessage);
    try { recognizer.abort(); } catch { finishRecognition(session, session.errorMessage); }
  };
  recognizer.onend = () => {
    const message = session.timedOut && !session.finalText.trim() ? "I didn’t hear anything. Tap to try again or type your update." : "";
    finishRecognition(session, session.failed ? session.errorMessage : message);
  };
  try { recognizer.start(); }
  catch {
    clearTimeout(session.timeout);
    finishRecognition(session, "Voice input couldn’t start. Check microphone access or type your update.");
  }
}
function showSummary() {
  const today = new Date().toDateString();
  const rows = userSession ? cloudEntries.filter(entry => new Date(entry.created_at).toDateString() === today) : savedEntries.filter(entry => new Date(entry.createdAt).toDateString() === today);
  const sales = userSession ? rows.filter(entry => entry.action === "sale").reduce((sum, entry) => sum + Number(entry.amount || 0), 0) : Number(localStorage.getItem("dukaan-dost-sales") || 0);
  const expenses = rows.filter(entry => entry.action === "expense").reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const summary = `Today, recorded sales are ₹${sales.toLocaleString("en-IN")} and recorded expenses are ₹${expenses.toLocaleString("en-IN")}. Stock examples on this screen are sample content.`;
  openModal("summary"); $("#entryInput").value = summary; $("#entryInput").readOnly = true; $("#modalHelp").textContent = "Here’s a quick view of your shop. Your records stay on this device."; $("#reviewEntry").closest(".modal-buttons").hidden = true; $("#reviewBox").hidden = false; $("#reviewText").textContent = summary; $("#confirmButtons").hidden = true; speak(summary);
  $("#entryInput").readOnly = false;
  if (userSession && supabaseClient) void requestAiSummary({ sales, expenses, entries: rows.length });
}
async function requestAiSummary(totals) {
  try {
    const { data, error } = await supabaseClient.functions.invoke("dukaan-assistant", { body: { task: "summary", totals, language } });
    if (error || !data?.summary) return;
    $("#reviewText").textContent = data.summary;
    $("#entryInput").value = data.summary;
    speak(data.summary);
  } catch (error) { console.warn("AI summary unavailable.", error?.message || error); }
}
$$("[data-action]").forEach(button => button.addEventListener("click", () => { const action = button.dataset.action; if (action === "summary") showSummary(); else openModal(action); }));
$("#micButton").addEventListener("click", () => beginListen("main")); $("#modalSpeak").addEventListener("click", () => beginListen("modal")); $("#reviewEntry").addEventListener("click", review); $("#confirmEntry").addEventListener("click", saveEntry); $("#editEntry").addEventListener("click", () => { $("#reviewBox").hidden = true; $("#confirmButtons").hidden = true; $("#reviewEntry").closest(".modal-buttons").hidden = false; $("#entryInput").focus(); }); $("#closeModal").addEventListener("click", closeModal); $("#modalBackdrop").addEventListener("click", e => { if (e.target === $("#modalBackdrop")) closeModal(); });
const languageSelect = $("#languageSelect");
LANGUAGES.forEach(([code, nativeName, englishName]) => { const option = document.createElement("option"); option.value = code; option.textContent = `${nativeName} · ${englishName}`; languageSelect.append(option); });
if (!LANGUAGES.some(([code]) => code === language)) language = "hi-IN";
languageSelect.value = language;
languageSelect.addEventListener("change", () => { language = languageSelect.value; localStorage.setItem("dukaan-dost-voice-language", language); localStorage.setItem("dukaan-dost-language", language); const selected = LANGUAGES.find(([code]) => code === language); $("#micSub").textContent = `Voice input selected: ${selected?.[1] || "Hindi"}`; toast(`Voice language: ${selected?.[2] || "Hindi"}. Browser speech support may vary.`); persistLanguageSettings(); });
const interfaceLanguageSelect = $("#interfaceLanguageSelect");
LANGUAGES.forEach(([code, nativeName, englishName]) => { const option = document.createElement("option"); option.value = code; option.textContent = `${nativeName} · ${englishName}`; interfaceLanguageSelect.append(option); });
if (!LANGUAGES.some(([code]) => code === interfaceLanguage)) interfaceLanguage = "en-IN";
interfaceLanguageSelect.value = interfaceLanguage;
interfaceLanguageSelect.addEventListener("change", () => { interfaceLanguage = interfaceLanguageSelect.value; localStorage.setItem("dukaan-dost-interface-language", interfaceLanguage); document.documentElement.lang = interfaceLanguage.split("-")[0]; document.documentElement.dir = ["ur-IN", "ks-IN", "sd-IN"].includes(interfaceLanguage) ? "rtl" : "ltr"; applyTranslations(); persistLanguageSettings(); });
function persistLanguageSettings() { if (supabaseClient && userSession) void supabaseClient.auth.updateUser({ data: { interface_language: interfaceLanguage, voice_language: language } }); }
$$(".suggestion").forEach(button => button.addEventListener("click", () => { const question = button.dataset.say; if (/sale/i.test(question)) { showSummary(); } else { openModal("stock"); $("#entryInput").value = question; } }));
$("#askDost").addEventListener("click", showSummary); $$(".nav-item").forEach(button => button.addEventListener("click", () => { $$(".nav-item").forEach(item => item.classList.remove("active")); button.classList.add("active"); const view = button.dataset.view; if (view !== "home") { const mapping = { sales: "sale", stock: "stock", customers: "credit" }; openModal(mapping[view]); } }));
$(".mobile-menu").addEventListener("click", () => $(".sidebar").classList.toggle("open")); document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !$("#modalBackdrop").hidden) review(); });
const initialSales = localStorage.getItem("dukaan-dost-sales"); $("#salesTotal").textContent = "₹" + Number(initialSales || 0).toLocaleString("en-IN");

function enterApp(session = null, asDemo = false) {
  userSession = session;
  demoMode = asDemo;
  $("#authScreen").hidden = true;
  $(".app-shell").classList.add("authenticated");
  document.documentElement.lang = interfaceLanguage.split("-")[0];
  document.documentElement.dir = ["ur-IN", "ks-IN", "sd-IN"].includes(interfaceLanguage) ? "rtl" : "ltr";
  applyTranslations();
  if (session?.user) {
    interfaceLanguage = session.user.user_metadata?.interface_language || interfaceLanguage;
    language = session.user.user_metadata?.voice_language || language;
    interfaceLanguageSelect.value = interfaceLanguage; languageSelect.value = language;
    document.documentElement.lang = interfaceLanguage.split("-")[0]; document.documentElement.dir = ["ur-IN", "ks-IN", "sd-IN"].includes(interfaceLanguage) ? "rtl" : "ltr";
    applyTranslations();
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

$("#homeEntrySubmit").addEventListener("click", () => { const text = $("#homeEntryInput").value.trim(); if (!text) return; const action = inferAction(text); if (action === "summary") { showSummary(); $("#homeEntryInput").value = ""; return; } openModal(action); $("#entryInput").value = text; $("#homeEntryInput").value = ""; review(); });
$("#homeEntryInput").addEventListener("keydown", event => { if (event.key === "Enter") $("#homeEntrySubmit").click(); });

async function loadCloudEntries() {
  if (!supabaseClient || !userSession) return;
  const { data, error } = await supabaseClient.from("shop_entries").select("action,amount,created_at,transcript,details").order("created_at", { ascending: false }).limit(1000);
  if (error) { toast("Couldn’t load shop records. Check your database setup."); return; }
  cloudEntries = data || [];
  const today = new Date();
  const todaysRows = cloudEntries.filter(row => new Date(row.created_at).toDateString() === today.toDateString());
  const total = todaysRows.filter(row => row.action === "sale").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const collected = todaysRows.filter(row => row.action === "customer_payment").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  $("#salesTotal").textContent = "₹" + total.toLocaleString("en-IN");
  $("#collectedTotal").textContent = "₹" + collected.toLocaleString("en-IN");
}

function googleSetupMessage() {
  if (interfaceLanguage === "ta-IN") return "Google sign-in இன்னும் Supabase-ல் இயக்கப்படவில்லை. Supabase Dashboard → Authentication → Sign-in / Providers → Google-ல் Google OAuth Web Client ID மற்றும் Client Secret சேர்த்து Enable செய்து Save செய்யுங்கள். Secret-ஐ app அல்லது chat-ல் பகிர வேண்டாம்.";
  return "Google sign-in is not enabled in Supabase yet. In Supabase Dashboard → Authentication → Sign-in / Providers → Google, add your Google OAuth Web Client ID and Client Secret, then enable and save Google. Enter the secret only in Supabase—never in this app or chat.";
}
async function showGoogleProviderStatus() {
  try {
    const response = await fetch(`${appConfig.supabaseUrl}/auth/v1/settings`, { headers: { apikey: appConfig.supabaseAnonKey } });
    if (!response.ok) return;
    const settings = await response.json();
    if (settings.external && settings.external.google === false) {
      $("#authCopy").textContent = interfaceLanguage === "ta-IN" ? "உங்கள் Google கணக்கில் உள்நுழைய, ஒருமுறை Supabase OAuth அமைப்பு முடிக்க வேண்டும்." : "One-time Supabase Google OAuth setup is required before you can sign in with your Google account.";
      $("#authMessage").textContent = googleSetupMessage();
    }
  } catch { /* Keep sign-in available if the status check is temporarily unavailable. */ }
}
$("#googleSignIn").addEventListener("click", async () => {
  const message = $("#authMessage");
  if (!hasSupabaseConfig) { message.textContent = "This app is missing its Supabase URL and public key. Add them to the local environment or deployment settings, then configure Google OAuth in Supabase."; return; }
  if (!supabaseClient) { message.textContent = "Connecting to your sign-in service. Please try again in a moment."; return; }
  message.textContent = "Connecting to Google…";
  const { error } = await supabaseClient.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  if (error) {
    const reason = error.message || "";
    message.textContent = /provider.*not enabled|unsupported provider/i.test(reason) ? googleSetupMessage()
      : /redirect|url.*not allowed/i.test(reason) ? (interfaceLanguage === "ta-IN" ? "இந்த முகவரி Supabase-ல் அனுமதிக்கப்படவில்லை. Authentication → URL Configuration-ல் இந்த app-ன் முகவரியை Redirect URLs-ல் சேர்க்கவும்." : "This app URL is not allowed yet. Add its origin under Supabase Authentication → URL Configuration → Redirect URLs.")
      : `Couldn’t start Google sign-in: ${reason}`;
  }
});
$("#demoSignIn").addEventListener("click", () => { localStorage.setItem("dukaan-dost-demo-session", "true"); enterApp(null, true); });
$("#signOutButton").addEventListener("click", async () => {
  if (userSession && supabaseClient) await supabaseClient.auth.signOut();
  localStorage.removeItem("dukaan-dost-demo-session"); userSession = null; demoMode = false; $(".app-shell").classList.remove("authenticated"); $("#authScreen").hidden = false;
});

async function initializeAuth() {
  if (supabaseClient) {
    $("#authCopy").textContent = "Sign in with Google to keep your shop records private and available across devices.";
    const { data } = await supabaseClient.auth.getSession();
    if (data.session) enterApp(data.session, false);
    else await showGoogleProviderStatus();
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session) enterApp(session, false);
      else if (event === "SIGNED_OUT") { $(".app-shell").classList.remove("authenticated"); $("#authScreen").hidden = false; }
    });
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
