const firebaseConfig = {
  apiKey: "AIzaSyBiIpFyyxbnyka6SYrVqNbD6lNGyKS7kHI",
  authDomain: "tonis-acdaf.firebaseapp.com",
  projectId: "tonis-acdaf",
  storageBucket: "tonis-acdaf.firebasestorage.app",
  messagingSenderId: "995999614012",
  appId: "1:995999614012:web:7daa46b306d0055772ef39",
  measurementId: "G-169DSL4YGW"
};

let db = null;
if (window.firebase) {
  if (!window.firebase.apps.length) window.firebase.initializeApp(firebaseConfig);
  db = window.firebase.firestore();
}

const storageKey = "mybiatRequests";
function getRecords() {
  try { return JSON.parse(localStorage.getItem(storageKey) || "[]"); }
  catch { return []; }
}
function saveLocal(record) {
  const records = getRecords();
  const index = records.findIndex((item) => item.id === record.id);
  if (index >= 0) records[index] = { ...records[index], ...record };
  else records.unshift(record);
  localStorage.setItem(storageKey, JSON.stringify(records));
}
async function saveRecord(record) {
  saveLocal(record);
  if (!db) return;
  try { await db.collection("requests").doc(record.id).set(record, { merge: true }); }
  catch (error) { console.error("تعذر حفظ الطلب في Firestore:", error); }
}
function currentId() {
  const queryId = new URLSearchParams(location.search).get("req");
  const id = queryId || localStorage.getItem("mybiatCurrentRequest");
  if (id) localStorage.setItem("mybiatCurrentRequest", id);
  return id || "";
}
function escapeHtml(value) {
  return String(value || "—").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

const contactForm = document.querySelector("#contact-form");
if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.querySelector("#full-name").value.trim();
    const email = document.querySelector("#email").value.trim();
    const status = document.querySelector("#contact-status");
    if (name.length < 2) { status.textContent = "يرجى إدخال الاسم."; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = "يرجى إدخال بريد إلكتروني صحيح."; return; }

    const id = "REQ-" + Date.now().toString(36).toUpperCase();
    const record = { id, fullName: name, email, requestNumber: "", status: "pending", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    localStorage.setItem("mybiatCurrentRequest", id);
    // Local save is synchronous; don't make navigation wait on Firestore.
    saveLocal(record);
    if (db) {
      db.collection("requests").doc(record.id).set(record, { merge: true })
        .catch((error) => console.error("تعذر مزامنة الطلب مع Firestore:", error));
    }
    location.href = `request.html?req=${encodeURIComponent(id)}`;
  });
}

const requestForm = document.querySelector("#request-form");
if (requestForm) {
  const input = document.querySelector("#request-number");
  const status = document.querySelector("#request-status");
  const id = currentId();
  const existing = getRecords().find((item) => item.id === id);
  if (!id || !existing?.email || !existing?.fullName) {
    location.replace("index.html");
  }
  input.addEventListener("input", () => { status.textContent = ""; });
  requestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const requestNumber = input.value.trim();
    if (requestNumber.length < 3) { status.textContent = "يرجى إدخال رقم مرجعي صحيح."; input.focus(); return; }
    const updated = { ...existing, requestNumber, status: "completed", completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await saveRecord(updated);
    status.style.color = "#198754";
    status.textContent = "تم إرسال الطلب بنجاح.";
    requestForm.reset();
  });
}

const cards = document.querySelector("#request-cards");
if (cards) {
  let cloudRecords = [];
  const render = () => {
    const map = new Map(cloudRecords.map((record) => [record.id, record]));
    getRecords().forEach((record) => map.set(record.id, { ...map.get(record.id), ...record }));
    const records = [...map.values()].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    document.querySelector("#total-count").textContent = records.length;
    document.querySelector("#pending-count").textContent = records.filter((item) => item.status === "pending").length;
    document.querySelector("#approved-count").textContent = records.filter((item) => item.status === "completed").length;
    cards.innerHTML = records.length ? records.map((record) => `
      <article class="request-card">
        <div class="request-card-head"><span class="status-badge">${record.status === "completed" ? "مكتمل" : "قيد المراجعة"}</span><strong>${escapeHtml(record.id)}</strong></div>
        <dl class="request-details">
          <div><dt>الاسم</dt><dd>${escapeHtml(record.fullName)}</dd></div>
          <div><dt>البريد الإلكتروني</dt><dd>${escapeHtml(record.email)}</dd></div>
          <div><dt>الرقم المرجعي</dt><dd>${escapeHtml(record.requestNumber)}</dd></div>
          <div><dt>تاريخ الإنشاء</dt><dd>${escapeHtml(record.createdAt)}</dd></div>
        </dl>
      </article>`).join("") : '<div class="empty-state">لا توجد طلبات حتى الآن.</div>';
  };
  render();
  if (db) db.collection("requests").onSnapshot((snapshot) => { cloudRecords = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })); render(); }, (error) => console.error("تعذر تحميل الطلبات:", error));
  document.querySelector("#admin-refresh")?.addEventListener("click", render);
}
