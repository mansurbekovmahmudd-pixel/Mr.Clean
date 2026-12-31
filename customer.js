const mrcleanClient = window.mrcleanSupabase;
const loginScreen = document.querySelector("#loginScreen");
const customerApp = document.querySelector("#customerApp");
const loginError = document.querySelector("#loginError");
const ordersList = document.querySelector("#ordersList");
const messagesEl = document.querySelector("#messages");
const orderDialog = document.querySelector("#orderDialog");
const orderForm = document.querySelector("#orderForm");
let profile = null;
let selectedOrder = null;
let messageChannel = null;

function showCustomer() {
  loginScreen.hidden = true;
  customerApp.hidden = false;
}

document.querySelector("#googleLogin").addEventListener("click", async () => {
  loginError.textContent = "";
  if (!mrcleanClient) {
    loginError.textContent = "Supabase config ulanmagan.";
    return;
  }
  const { error } = await mrcleanClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.href }
  });
  if (error) loginError.textContent = error.message;
});

document.querySelector("#logoutBtn").addEventListener("click", async () => {
  await mrcleanClient.auth.signOut();
  location.reload();
});

async function loadProfile(user) {
  const { data } = await mrcleanClient.from("profiles").select("*").eq("id", user.id).maybeSingle();
  profile = data || { id: user.id, email: user.email, full_name: user.user_metadata?.full_name || user.email };
  if (profile.role === "admin") {
    await mrcleanClient.auth.signOut();
    profile = null;
    loginScreen.hidden = false;
    customerApp.hidden = true;
    loginError.textContent = "Admin akkaunti mijoz paneliga kirishi mumkin emas.";
    return false;
  }
  if (!profile.phone) {
    const phone = window.prompt("Telefon raqamingizni kiriting (+998...):");
    if (phone?.trim()) {
      profile.phone = phone.trim();
      await mrcleanClient.from("profiles").update({ phone: profile.phone, updated_at: new Date().toISOString() }).eq("id", user.id);
    }
  }
  if (profile.phone) {
    await mrcleanClient.functions.invoke("claim-public-order", { body: { phone: profile.phone } });
  }
  document.querySelector("#customerName").textContent = profile.full_name || profile.email;
  document.querySelector("#welcomeName").textContent = (profile.full_name || profile.email).split(" ")[0];
  document.querySelector("#customerEmail").textContent = profile.email || user.email;
  document.querySelector("#avatar").src = profile.avatar_url || "";
  return true;
}

async function loadOrders() {
  const { data, error } = await mrcleanClient.from("orders").select("*").order("created_at", { ascending: false });
  if (error) {
    ordersList.innerHTML = `<small>${error.message}</small>`;
    return;
  }
  ordersList.innerHTML = data.map((order) => `
    <article class="order-item ${selectedOrder?.id === order.id ? "active" : ""}" data-order-id="${order.id}">
      <strong>${escapeHtml(order.service)}</strong>
      <small>${statusText(order.status)} · ${formatDate(order.created_at)}</small>
    </article>
  `).join("") || "<small>Hali buyurtmalar yo‘q.</small>";
  ordersList.querySelectorAll("[data-order-id]").forEach((item) => item.addEventListener("click", () => selectOrder(data.find((o) => o.id === item.dataset.orderId))));
}

async function selectOrder(order) {
  selectedOrder = order;
  document.querySelector("#emptyState").hidden = true;
  document.querySelector("#orderWorkspace").hidden = false;
  document.querySelector("#orderService").textContent = order.service;
  document.querySelector("#orderTitle").textContent = `Buyurtma #${order.id.slice(0, 8).toUpperCase()}`;
  document.querySelector("#orderStatus").textContent = statusText(order.status);
  await loadMessages();
  await loadImages();
  loadOrders();
  subscribeMessages();
}

async function loadMessages() {
  const { data } = await mrcleanClient.from("messages").select("*").eq("order_id", selectedOrder.id).order("created_at");
  await renderMessages(data || []);
}

async function renderMessages(data) {
  const html = await Promise.all(data.map(async (message) => {
    const imageUrl = message.image_path ? await awaitImageUrl(message.image_path) : "";
    return `
      <div class="message ${message.sender_id === profile.id ? "me" : ""}">
        ${escapeHtml(message.body || "")}
        ${imageUrl ? `<img src="${imageUrl}" alt="Yuborilgan rasm">` : ""}
      </div>
    `;
  }));
  messagesEl.innerHTML = html.join("");
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function awaitImageUrl(path) {
  const { data } = await mrcleanClient.storage.from("mrclean-images").createSignedUrl(path, 3600);
  return data?.signedUrl || "";
}

function subscribeMessages() {
  if (messageChannel) mrcleanClient.removeChannel(messageChannel);
  messageChannel = mrcleanClient.channel(`messages-${selectedOrder.id}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `order_id=eq.${selectedOrder.id}` }, () => loadMessages())
    .subscribe();
}

document.querySelector("#chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#chatInput");
  const body = input.value.trim();
  if (!body || !selectedOrder) return;
  await mrcleanClient.from("messages").insert({ order_id: selectedOrder.id, sender_id: profile.id, sender_role: "customer", body });
  input.value = "";
});

document.querySelector("#chatImage").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file || !selectedOrder) return;
  const path = `${profile.id}/${selectedOrder.id}/chat-${Date.now()}-${file.name}`;
  const { error } = await mrcleanClient.storage.from("mrclean-images").upload(path, file);
  if (!error) await mrcleanClient.from("messages").insert({ order_id: selectedOrder.id, sender_id: profile.id, sender_role: "customer", image_path: path });
  event.target.value = "";
});

async function loadImages() {
  const { data } = await mrcleanClient.from("order_images").select("*").eq("order_id", selectedOrder.id).order("created_at");
  const grid = document.querySelector("#imageGrid");
  grid.innerHTML = "";
  for (const image of data || []) {
    const url = await awaitImageUrl(image.storage_path);
    const img = document.createElement("img");
    img.src = url;
    img.alt = "Kiyim rasmi";
    grid.appendChild(img);
  }
}

document.querySelector("#orderImages").addEventListener("change", async (event) => {
  if (!selectedOrder) return;
  const files = [...event.target.files].slice(0, 5);
  const { count } = await mrcleanClient.from("order_images").select("*", { count: "exact", head: true }).eq("order_id", selectedOrder.id);
  const available = Math.max(0, 5 - (count || 0));
  for (const file of files.slice(0, available)) {
    const path = `${profile.id}/${selectedOrder.id}/${Date.now()}-${file.name}`;
    const { error } = await mrcleanClient.storage.from("mrclean-images").upload(path, file);
    if (!error) await mrcleanClient.from("order_images").insert({ order_id: selectedOrder.id, customer_id: profile.id, storage_path: path, kind: "customer" });
  }
  await loadImages();
  event.target.value = "";
});

document.querySelector("#newOrderBtn").addEventListener("click", () => orderDialog.hidden = false);
document.querySelectorAll("[data-close-order]").forEach((button) => button.addEventListener("click", () => orderDialog.hidden = true));
orderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(orderForm);
  const { error } = await mrcleanClient.from("orders").insert({
    customer_id: profile.id,
    phone: data.get("phone").trim(),
    service: data.get("service"),
    customer_note: data.get("note").trim(),
    status: "waiting_admin"
  });
  document.querySelector("#orderStatusText").textContent = error ? error.message : "Buyurtma yaratildi.";
  if (!error) {
    orderForm.reset();
    setTimeout(() => { orderDialog.hidden = true; loadOrders(); }, 700);
  }
});

function escapeHtml(value) { return String(value || "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }
function formatDate(value) { return new Date(value).toLocaleDateString("uz-UZ", { day:"2-digit", month:"short" }); }
function statusText(value) { return ({ waiting_admin:"Admin tasdiqlashini kutmoqda", waiting_customer:"Admin javobini kutmoqda", washing:"Yuvilish jarayonida", ready:"Tayyor", picked_up:"Olib ketildi" }[value] || value); }

async function init() {
  if (!mrcleanClient) {
    loginError.textContent = "Supabase config ulanmagan.";
    return;
  }
  const { data } = await mrcleanClient.auth.getSession();
  if (data.session) {
    const allowed = await loadProfile(data.session.user);
    if (allowed) {
      showCustomer();
      loadOrders();
    }
  }
  mrcleanClient.auth.onAuthStateChange(async (_, session) => {
    if (session) {
      const allowed = await loadProfile(session.user);
      if (allowed) {
        showCustomer();
        loadOrders();
      }
    }
  });
}

init();
