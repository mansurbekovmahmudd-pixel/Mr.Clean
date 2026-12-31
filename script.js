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
  telegram: "#"
};

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function applySettings() {
  const settings = { ...defaultSettings, ...readStorage(settingsKey, {}) };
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
    } else {
      element.textContent = settings[key];
    }
  });
}

applySettings();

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
  const orders = readStorage(ordersKey, []);
  orders.unshift({
    id: Date.now(),
    name: data.get("name").trim(),
    phone: data.get("phone").trim(),
    service: data.get("service"),
    message: data.get("message").trim(),
    status: "Yangi",
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(ordersKey, JSON.stringify(orders));
  status.textContent = "Rahmat! Buyurtmangiz admin panelga yuborildi.";
  form.reset();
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
