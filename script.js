const modal = document.querySelector("#orderModal");
const openButtons = document.querySelectorAll("[data-open-order]");
const closeButtons = document.querySelectorAll("[data-close-order]");
const form = document.querySelector("#orderForm");
const status = document.querySelector(".form-status");
const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const settingsKey = "mrclean_settings";
const ordersKey = "mrclean_orders";
const servicesKey = "mrclean_services";
const pricesKey = "mrclean_prices";

const defaultSettings = {
  phone: "+998 (00) 000-00-00",
  phoneLink: "+998000000000",
  email: "info@mrclean.uz",
  address: "Toshkent, O‘zbekiston",
  instagram: "#",
  telegram: "#",
  brandName: "Mr.clean",
  brandImage: ""
};

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function applySettings(remoteSettings = {}) {
  const settings = { ...defaultSettings, ...readStorage(settingsKey, {}), ...remoteSettings };
  document.querySelectorAll("[data-setting]").forEach((element) => {
    const key = element.dataset.setting;
    if (key === "phone") {
      element.textContent = settings.phone;
      element.href = `tel:${settings.phoneLink || settings.phone.replace(/\D/g, "")}`;
    } else if (key === "email") {
      element.textContent = settings.email;
      element.href = `mailto:${settings.email}`;
    } else if (key === "instagram" || key === "telegram") {
      element.href = settings[key] || "#";
    } else if (key === "brandName") {
      element.textContent = settings.brandName || "Mr.clean";
    } else if (key === "brandImage") {
      if (settings.brandImage) {
        element.innerHTML = `<img src="${settings.brandImage}" alt="Mr.clean brand">`;
        element.classList.add("has-image");
      } else {
        element.textContent = "M";
        element.classList.remove("has-image");
      }
    } else {
      element.textContent = settings[key];
    }
  });
}

applySettings();

async function applySupabaseSettings() {
  if (!window.mrcleanSupabase) return;
  const { data } = await window.mrcleanSupabase.from("settings").select("value").eq("key", "site").maybeSingle();
  if (data?.value) {
    const remote = { ...data.value };
    if (remote.brandImage && !remote.brandImage.startsWith("http")) {
      const { data: signed } = await window.mrcleanSupabase.storage.from("mrclean-images").createSignedUrl(remote.brandImage, 3600);
      remote.brandImage = signed?.signedUrl || "";
    }
    applySettings(remote);
  }
}

applySupabaseSettings();

function renderWebsiteData() {
  const serviceGrid = document.querySelector("[data-service-grid]");
  const priceTable = document.querySelector("[data-price-table]");
  const serviceSelect = document.querySelector("#serviceSelect");
  const siteServices = readStorage(servicesKey, []);
  const sitePrices = readStorage(pricesKey, []);

  if (siteServices.length && serviceGrid) {
    serviceGrid.innerHTML = siteServices.map((service, index) => `
      <article class="service-card ${index === 0 ? "featured" : ""}">
        <span class="service-number">${String(index + 1).padStart(2, "0")}</span>
        <div class="service-icon">${index === 0 ? "♕" : index === 1 ? "◈" : "◇"}</div>
        <h3>${service.name}</h3>
        <p>${service.description}</p>
        <button type="button" data-open-order>Buyurtma <span>→</span></button>
      </article>
    `).join("");
    serviceGrid.querySelectorAll("[data-open-order]").forEach((button) => button.addEventListener("click", openModal));
  }

  if (siteServices.length && serviceSelect) {
    serviceSelect.innerHTML = '<option value="">Tanlang</option>' + siteServices.map((service) => `<option>${service.name}</option>`).join("");
  }

  if (sitePrices.length && priceTable) {
    priceTable.innerHTML = sitePrices.map((price) => `<div class="price-row"><span>${price.name}</span><strong>${price.price}</strong></div>`).join("");
  }
}

renderWebsiteData();

async function renderSupabaseWebsiteData() {
  if (!window.mrcleanSupabase) return;
  const [{ data: siteServices }, { data: sitePrices }] = await Promise.all([
    window.mrcleanSupabase.from("services").select("*").eq("active", true).order("created_at"),
    window.mrcleanSupabase.from("prices").select("*").order("created_at")
  ]);
  const serviceGrid = document.querySelector("[data-service-grid]");
  const priceTable = document.querySelector("[data-price-table]");
  const serviceSelect = document.querySelector("#serviceSelect");
  if (siteServices?.length && serviceGrid) {
    serviceGrid.innerHTML = siteServices.map((service, index) => `
      <article class="service-card ${index === 0 ? "featured" : ""}">
        <span class="service-number">${String(index + 1).padStart(2, "0")}</span>
        <div class="service-icon">${index === 0 ? "♕" : index === 1 ? "◈" : "◇"}</div>
        <h3>${service.name}</h3><p>${service.description}</p>
        <button type="button" data-open-order>Buyurtma <span>→</span></button>
      </article>
    `).join("");
    serviceGrid.querySelectorAll("[data-open-order]").forEach((button) => button.addEventListener("click", openModal));
  }
  if (siteServices?.length && serviceSelect) {
    serviceSelect.innerHTML = '<option value="">Tanlang</option>' + siteServices.map((service) => `<option>${service.name}</option>`).join("");
  }
  if (sitePrices?.length && priceTable) {
    priceTable.innerHTML = sitePrices.map((price) => `<div class="price-row"><span>${price.name}</span><strong>${price.price}</strong></div>`).join("");
  }
}

renderSupabaseWebsiteData();

function openModal() {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  setTimeout(() => modal.querySelector("input").focus(), 50);
}

function closeModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

openButtons.forEach((button) => button.addEventListener("click", openModal));
closeButtons.forEach((button) => button.addEventListener("click", closeModal));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modal.classList.contains("open")) closeModal();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  status.textContent = "Buyurtma yuborilmoqda...";
  const payload = {
    name: data.get("name").trim(),
    phone: data.get("phone").trim(),
    service: data.get("service"),
    message: data.get("message").trim()
  };
  if (!window.mrcleanSupabase) {
    status.textContent = "Supabase ulanmagan. Sahifani yangilang.";
    return;
  }
  window.mrcleanSupabase.functions.invoke("create-public-order", { body: payload })
    .then(({ data: result, error }) => {
      if (error) throw error;
      if (!result?.ok) throw new Error("Buyurtma qabul qilinmadi.");
      status.textContent = "Rahmat! Buyurtmangiz admin panelga yuborildi.";
      form.reset();
    })
    .catch((error) => {
      status.textContent = `Buyurtma yuborilmadi: ${error.message || "Server xatosi"}`;
    });
});

menuToggle.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

navLinks.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
});
