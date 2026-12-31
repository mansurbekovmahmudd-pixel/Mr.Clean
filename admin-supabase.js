const mrcleanClient = window.mrcleanSupabase;
const loginFormSupabase = document.querySelector("#loginForm");
const loginErrorSupabase = document.querySelector("#loginError");
const loginScreenSupabase = document.querySelector("#loginScreen");
const adminAppSupabase = document.querySelector("#adminApp");
let currentChatOrder = null;
let realtimeChannel = null;

function showApp() {
  loginScreenSupabase.classList.add("exit");
  adminAppSupabase.hidden = false;
  adminAppSupabase.classList.add("enter");
  setTimeout(() => {
    loginScreenSupabase.hidden = true;
    renderAll();
  }, 450);
}

loginFormSupabase.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginErrorSupabase.textContent = "";
  const login = document.querySelector("#loginName").value.trim();
  const password = document.querySelector("#loginPassword").value;
  const email = login === "mrclean" ? "mrclean@mrclean.local" : login;
  const { data, error } = await mrcleanClient.auth.signInWithPassword({ email, password });
  if (error) {
    loginErrorSupabase.textContent = "Login yoki parol noto‘g‘ri.";
    return;
  }
  const { data: profile } = await mrcleanClient.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profile?.role !== "admin") {
    await mrcleanClient.auth.signOut();
    loginErrorSupabase.textContent = "Admin huquqi yo‘q.";
    return;
  }
  showApp();
});

document.querySelector("#logoutBtn").addEventListener("click", async () => {
  await mrcleanClient.auth.signOut();
  location.reload();
});

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}

function statusText(value) {
  return ({
    waiting_admin:"Kutilmoqda",
    waiting_customer:"Mijoz tashlab ketgan",
    washing:"Yuvish jarayonida",
    ready:"Tayyor",
    picked_up:"Olib ketildi"
  }[value] || value);
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString("uz-UZ", { day:"2-digit", month:"short", year:"numeric" }) : "-";
}

async function signedUrl(path) {
  if (!path) return "";
  const { data } = await mrcleanClient.storage.from("mrclean-images").createSignedUrl(path, 3600);
  return data?.signedUrl || "";
}

async function renderAll() {
  const [{ data: orders }, { data: services }, { data: prices }, { data: settings }, { data: profiles }] = await Promise.all([
    mrcleanClient.from("orders").select("*").order("created_at", { ascending:false }),
    mrcleanClient.from("services").select("*").order("created_at"),
    mrcleanClient.from("prices").select("*").order("created_at"),
    mrcleanClient.from("settings").select("*").eq("key", "site").maybeSingle(),
    mrcleanClient.from("profiles").select("id,email,full_name,google_sub")
  ]);
  renderDashboard(orders || [], services || []);
  renderOrders(orders || []);
  renderCustomers(orders || [], profiles || []);
  renderServices(services || []);
  renderPrices(prices || []);
  renderWorkflow(orders || []);
  renderReports();
  renderChat(orders || []);
  loadSettings(settings?.value || {});
}

function renderDashboard(orders, services) {
  const newCount = orders.filter((o) => o.status === "waiting_admin").length;
  document.querySelector("#totalOrders").textContent = orders.length;
  document.querySelector("#newOrders").textContent = newCount;
  document.querySelector("#totalCustomers").textContent = new Set(orders.map((o) => o.customer_id)).size;
  document.querySelector("#totalServices").textContent = services.length;
  document.querySelector("#orderBadge").textContent = newCount;
  document.querySelector("#recentOrders").innerHTML = orders.slice(0,5).map((o) => `<div class="recent-row"><strong>${escapeHtml(o.service)}</strong><span>${formatDate(o.created_at)}</span><span class="status">${statusText(o.status)}</span></div>`).join("") || "<small>Hali buyurtmalar yo‘q.</small>";
}

function renderOrders(orders) {
  document.querySelector("#ordersTable").innerHTML = orders.map((o,i) => `
    <tr><td>${i+1}</td><td><strong>${escapeHtml(o.phone || "-")}</strong></td><td>${escapeHtml(o.phone || "-")}</td><td>${escapeHtml(o.service)}</td><td><small>${escapeHtml(o.customer_note)}</small></td><td><select class="status-select" data-id="${o.id}">${["waiting_admin","waiting_customer","washing","ready","picked_up"].map((s) => `<option value="${s}" ${o.status===s?"selected":""}>${statusText(s)}</option>`).join("")}</select></td><td>${formatDate(o.created_at)}</td><td><button class="table-action danger" data-delete-order="${o.id}">O‘chirish</button></td></tr>
  `).join("") || '<tr><td colspan="8">Buyurtmalar yo‘q.</td></tr>';
  document.querySelectorAll(".status-select").forEach((select) => select.addEventListener("change", async () => {
    await mrcleanClient.from("orders").update({ status: select.value, updated_at:new Date().toISOString() }).eq("id", select.dataset.id);
    renderAll();
  }));
  document.querySelectorAll("[data-delete-order]").forEach((button) => button.addEventListener("click", async () => {
    if (confirm("Buyurtmani o‘chirish?")) {
      await mrcleanClient.from("orders").delete().eq("id", button.dataset.deleteOrder);
      renderAll();
    }
  }));
}

function renderCustomers(orders, profiles) {
  const grouped = {};
  orders.forEach((o) => {
    if (!grouped[o.customer_id]) grouped[o.customer_id] = { id:o.customer_id, phone:o.phone, count:0, last:o.created_at };
    grouped[o.customer_id].count++;
    if (o.created_at > grouped[o.customer_id].last) grouped[o.customer_id].last = o.created_at;
  });
  document.querySelector("#customersTable").innerHTML = Object.values(grouped).map((c,i) => {
    const profile = profiles.find((p) => p.id === c.id);
    return `<tr><td>${i+1}</td><td>${escapeHtml(profile?.full_name || c.phone || "-")}</td><td>${escapeHtml(profile?.email || "-")}</td><td>${escapeHtml(profile?.google_sub || "-")}</td><td>${c.count}</td><td>${formatDate(c.last)}</td></tr>`;
  }).join("") || '<tr><td colspan="6">Mijozlar yo‘q.</td></tr>';
}

function renderServices(services) {
  document.querySelector("#servicesTable").innerHTML = services.map((s,i) => `<tr><td>${i+1}</td><td><strong>${escapeHtml(s.name)}</strong></td><td>${escapeHtml(s.description)}</td><td><button class="table-action danger" data-delete-service="${s.id}">O‘chirish</button></td></tr>`).join("") || '<tr><td colspan="4">Xizmatlar yo‘q.</td></tr>';
  document.querySelectorAll("[data-delete-service]").forEach((b) => b.addEventListener("click", async () => { await mrcleanClient.from("services").delete().eq("id", b.dataset.deleteService); renderAll(); }));
}

function renderPrices(prices) {
  document.querySelector("#pricesTable").innerHTML = prices.map((p,i) => `<tr><td>${i+1}</td><td><strong>${escapeHtml(p.name)}</strong></td><td>${escapeHtml(p.price)}</td><td><button class="table-action danger" data-delete-price="${p.id}">O‘chirish</button></td></tr>`).join("") || '<tr><td colspan="4">Narxlar yo‘q.</td></tr>';
  document.querySelectorAll("[data-delete-price]").forEach((b) => b.addEventListener("click", async () => { await mrcleanClient.from("prices").delete().eq("id", b.dataset.deletePrice); renderAll(); }));
}

async function renderWorkflow(orders) {
  const waiting = orders.filter((o) => o.status === "waiting_admin");
  const washing = orders.filter((o) => o.status === "washing");
  const ready = orders.filter((o) => o.status === "ready");
  const waitingRows = await Promise.all(waiting.map(async (o,i) => {
    const { data: images } = await mrcleanClient.from("order_images").select("storage_path").eq("order_id", o.id);
    const urls = await Promise.all((images || []).map((x) => signedUrl(x.storage_path)));
    return `<tr><td>${i+1}</td><td>${escapeHtml(o.phone || "-")}</td><td>${escapeHtml(o.service)}</td><td>${escapeHtml(o.customer_note)}</td><td>${urls.map((u) => u ? `<img class="image-thumb" src="${u}" alt="Rasm">` : "").join("")}</td><td><button class="table-action status-action" data-drop="${o.id}">Kiyim tashlab ketdi</button></td></tr>`;
  }));
  document.querySelector("#waitingOrdersTable").innerHTML = waitingRows.join("") || '<tr><td colspan="6">Kutayotgan mijozlar yo‘q.</td></tr>';
  document.querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", async () => {
    await mrcleanClient.from("orders").update({ status:"washing", updated_at:new Date().toISOString() }).eq("id", b.dataset.drop);
    renderAll();
  }));
  document.querySelector("#washingOrdersTable").innerHTML = washing.map((o,i) => `<tr><td>${i+1}</td><td>${escapeHtml(o.phone || "-")}</td><td>${escapeHtml(o.service)}</td><td>${escapeHtml(o.phone || "-")}</td><td><button class="table-action status-action" data-ready="${o.id}">Tayyor</button></td></tr>`).join("") || '<tr><td colspan="5">Yuvish jarayonida buyurtmalar yo‘q.</td></tr>';
  document.querySelectorAll("[data-ready]").forEach((b) => b.addEventListener("click", async () => {
    await mrcleanClient.from("orders").update({ status:"ready", updated_at:new Date().toISOString() }).eq("id", b.dataset.ready);
    renderAll();
  }));
  document.querySelector("#readyOrdersTable").innerHTML = ready.map((o,i) => `<tr><td>${i+1}</td><td>${escapeHtml(o.phone || "-")}</td><td>${escapeHtml(o.service)}</td><td>${o.price ? escapeHtml(o.price) : "-"}</td><td><button class="table-action status-action" data-price="${o.id}">Narx belgilash</button><button class="table-action" data-picked="${o.id}">Olib ketildi</button></td></tr>`).join("") || '<tr><td colspan="5">Tayyor buyurtmalar yo‘q.</td></tr>';
  document.querySelectorAll("[data-price]").forEach((b) => b.addEventListener("click", async () => {
    const price = prompt("Narxni kiriting (so‘m):");
    if (!price) return;
    const order = ready.find((x) => x.id === b.dataset.price);
    await mrcleanClient.from("orders").update({ price:Number(price), updated_at:new Date().toISOString() }).eq("id", order.id);
    await mrcleanClient.from("messages").insert({ order_id:order.id, sender_id:(await mrcleanClient.auth.getUser()).data.user.id, sender_role:"admin", body:`Kiyimingizni ${price} so‘mga yuvishni taklif qilaman.` });
    renderAll();
  }));
  document.querySelectorAll("[data-picked]").forEach((b) => b.addEventListener("click", async () => {
    const order = ready.find((x) => x.id === b.dataset.picked);
    await mrcleanClient.from("orders").update({ status:"picked_up", updated_at:new Date().toISOString() }).eq("id", order.id);
    if (order.price) await mrcleanClient.from("payments").insert({ order_id:order.id, amount:order.price, status:"paid" });
    renderAll();
  }));
}

async function renderChat(orders) {
  document.querySelector("#chatOrdersList").innerHTML = orders.map((o) => `<button class="order-item" data-chat-order="${o.id}"><strong>${escapeHtml(o.service)}</strong><small>${statusText(o.status)}</small></button>`).join("") || "<small>Buyurtmalar yo‘q.</small>";
  document.querySelectorAll("[data-chat-order]").forEach((b) => b.addEventListener("click", () => loadChat(orders.find((o) => o.id === b.dataset.chatOrder))));
  if (orders.length && !currentChatOrder) loadChat(orders[0]);
}

async function loadChat(order) {
  currentChatOrder = order;
  const { data } = await mrcleanClient.from("messages").select("*").eq("order_id", order.id).order("created_at");
  document.querySelector("#chatMessages").innerHTML = (data || []).map((m) => `<div class="message ${m.sender_role==="admin"?"me":""}">${escapeHtml(m.body || "")}${m.image_path?`<br><small>Rasm yuborilgan</small>`:""}</div>`).join("");
}

document.querySelector("#chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#chatInput");
  if (!currentChatOrder || !input.value.trim()) return;
  const user = (await mrcleanClient.auth.getUser()).data.user;
  await mrcleanClient.from("messages").insert({ order_id:currentChatOrder.id, sender_id:user.id, sender_role:"admin", body:input.value.trim() });
  input.value = "";
  loadChat(currentChatOrder);
});

async function renderReports() {
  const { data } = await mrcleanClient.from("payments").select("amount,created_at").eq("status","paid");
  const now = Date.now();
  const sums = [7,30,180,365].map((days) => (data || []).filter((p) => new Date(p.created_at).getTime() >= now-days*86400000).reduce((sum,p) => sum+Number(p.amount),0));
  ["#reportWeek","#reportMonth","#report6Month","#reportYear"].forEach((id,i) => document.querySelector(id).textContent = sums[i].toLocaleString("uz-UZ"));
  const max = Math.max(...sums,1);
  document.querySelector("#reportChart").innerHTML = sums.map((sum) => `<i style="height:${Math.max(8,(sum/max)*100)}%"></i>`).join("");
}

function loadSettings(value) {
  Object.keys(value).forEach((key) => {
    const input = document.querySelector(`#settingsForm [name="${key}"]`);
    if (input && input.type !== "file") input.value = value[key] || "";
  });
}

document.querySelector("#settingsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const value = {};
  for (const [key,v] of data) if (key !== "brandImage") value[key] = String(v).trim();
  const file = event.target.brandImage.files[0];
  if (file) {
    const path = `branding/brand-${Date.now()}-${file.name}`;
    const { error } = await mrcleanClient.storage.from("mrclean-images").upload(path, file);
    if (!error) value.brandImage = path;
  }
  await mrcleanClient.from("settings").upsert({ key:"site", value, updated_at:new Date().toISOString() });
  document.querySelector("#settingsStatus").textContent = "Sozlamalar saqlandi.";
});

document.querySelector("#addService").addEventListener("click", async () => {
  const name = prompt("Xizmat nomi:");
  if (!name) return;
  const description = prompt("Xizmat tavsifi:");
  await mrcleanClient.from("services").insert({ name, description });
  renderAll();
});

document.querySelector("#addPrice").addEventListener("click", async () => {
  const name = prompt("Xizmat nomi:");
  if (!name) return;
  const price = prompt("Narx:");
  await mrcleanClient.from("prices").insert({ name, price });
  renderAll();
});

document.querySelector("#clearOrders").addEventListener("click", async () => {
  if (!confirm("Barcha buyurtmalarni o‘chirish?")) return;
  await mrcleanClient.from("orders").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  renderAll();
});

async function init() {
  if (!mrcleanClient) return;
  const { data } = await mrcleanClient.auth.getSession();
  if (data.session) {
    const { data: profile } = await mrcleanClient.from("profiles").select("role").eq("id", data.session.user.id).maybeSingle();
    if (profile?.role === "admin") showApp();
  }
  mrcleanClient.auth.onAuthStateChange(async (_, session) => {
    if (session) {
      const { data: profile } = await mrcleanClient.from("profiles").select("role").eq("id", session.user.id).maybeSingle();
      if (profile?.role === "admin") showApp();
    }
  });
  realtimeChannel = mrcleanClient.channel("admin-realtime")
    .on("postgres_changes", { event:"*", schema:"public", table:"orders" }, () => renderAll())
    .on("postgres_changes", { event:"INSERT", schema:"public", table:"messages" }, () => {
      renderAll();
      if (currentChatOrder) loadChat(currentChatOrder);
    })
    .subscribe();
}

init();
