const keys = { orders:"mrclean_orders", services:"mrclean_services", prices:"mrclean_prices", settings:"mrclean_settings" };
const defaults = {
  services:[
    {name:"Oyoq kiyimlarni tozalash",description:"Krossovka, botinka, tufli va zamsh oyoq kiyimlarni chuqur tozalash."},
    {name:"Kiyimlarni kimyoviy tozalash",description:"Ko‘ylak, kostyum, palto, kurtka va boshqa kiyimlarni xavfsiz tozalash."},
    {name:"Sumka va aksessuarlar",description:"Charm, mato va zamsh sumkalar va aksessuarlarni yangilash."}
  ],
  prices:[
    {name:"Krossovka / sport oyoq kiyim",price:"40 000 so‘mdan"},
    {name:"Botinka / tufli",price:"50 000 so‘mdan"},
    {name:"Ko‘ylak / shim",price:"35 000 so‘mdan"},
    {name:"Kurtka / palto",price:"75 000 so‘mdan"},
    {name:"Sumka / aksessuar",price:"45 000 so‘mdan"}
  ],
  settings:{phone:"+998 (00) 000-00-00",phoneLink:"+998000000000",email:"info@mrclean.uz",address:"Toshkent, O‘zbekiston",instagram:"#",telegram:"#"}
};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}};
const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
const orders=()=>read(keys.orders,[]);
const services=()=>read(keys.services,defaults.services);
const prices=()=>read(keys.prices,defaults.prices);
const settings=()=>({...defaults.settings,...read(keys.settings,{})});
const loginScreen=document.querySelector("#loginScreen"),adminApp=document.querySelector("#adminApp");
const loginForm=document.querySelector("#loginForm"),loginError=document.querySelector("#loginError");
const views=[...document.querySelectorAll(".view")],navItems=[...document.querySelectorAll(".nav-item")];
const pageTitle=document.querySelector("#pageTitle"),sidebar=document.querySelector(".sidebar");
const dialog=document.querySelector("#dialog"),dialogForm=document.querySelector("#dialogForm"),dialogFields=document.querySelector("#dialogFields");
let dialogMode="",dialogIndex=-1;

function showApp(){
  loginScreen.classList.add("exit");
  adminApp.hidden=false;
  adminApp.classList.add("enter");
  setTimeout(()=>{loginScreen.hidden=true;renderAll()},450);
}
loginForm.addEventListener("submit",e=>{e.preventDefault();if(document.querySelector("#loginName").value==="mrclean"&&document.querySelector("#loginPassword").value==="mrclean"){showApp()}else loginError.textContent="Login yoki parol noto‘g‘ri.";});
document.querySelector("#logoutBtn").addEventListener("click",()=>location.reload());
document.querySelector("#mobileMenu").addEventListener("click",()=>sidebar.classList.toggle("open"));

function switchView(id){views.forEach(v=>v.classList.toggle("active",v.id===id));navItems.forEach(n=>n.classList.toggle("active",n.dataset.view===id));pageTitle.textContent=navItems.find(n=>n.dataset.view===id)?.textContent.trim().replace(/^[^\w]+/,"")||id;sidebar.classList.remove("open");}
navItems.forEach(n=>n.addEventListener("click",()=>switchView(n.dataset.view)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.go)));

function escapeHtml(value){return String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);}
function formatDate(value){return value?new Date(value).toLocaleDateString("uz-UZ",{day:"2-digit",month:"short",year:"numeric"}):"-";}
function renderDashboard(){
  const o=orders(),s=services(),newCount=o.filter(x=>x.status==="Yangi").length;
  document.querySelector("#totalOrders").textContent=o.length;document.querySelector("#newOrders").textContent=newCount;document.querySelector("#totalCustomers").textContent=new Set(o.map(x=>x.phone)).size;document.querySelector("#totalServices").textContent=s.length;
  document.querySelector("#orderBadge").textContent=newCount;document.querySelector("#todayDate").textContent=new Date().toLocaleDateString("uz-UZ",{weekday:"long",day:"numeric",month:"long"});
  document.querySelector("#recentOrders").innerHTML=o.slice(0,5).map(x=>`<div class="recent-row"><strong>${escapeHtml(x.name)}</strong><span>${escapeHtml(x.service)}</span><span class="status ${x.status}">${escapeHtml(x.status)}</span></div>`).join("")||"<small>Hali buyurtmalar yo‘q.</small>";
}
function renderOrders(){
  const o=orders();document.querySelector("#ordersTable").innerHTML=o.map((x,i)=>`<tr><td>${i+1}</td><td><strong>${escapeHtml(x.name)}</strong></td><td>${escapeHtml(x.phone)}</td><td>${escapeHtml(x.service)}</td><td><small>${escapeHtml(x.message)||"-"}</small></td><td><select class="status-select" data-id="${x.id}" aria-label="Holat"><option ${x.status==="Yangi"?"selected":""}>Yangi</option><option ${x.status==="Jarayonda"?"selected":""}>Jarayonda</option><option ${x.status==="Tayyor"?"selected":""}>Tayyor</option><option ${x.status==="Teskarlandi"?"selected":""}>Teskarlandi</option></select></td><td>${formatDate(x.createdAt)}</td><td><button class="table-action danger" data-delete-order="${x.id}">O‘chirish</button></td></tr>`).join("")||'<tr><td colspan="8">Buyurtmalar yo‘q.</td></tr>';
  document.querySelectorAll(".status-select").forEach(el=>el.addEventListener("change",()=>{const list=orders(),item=list.find(x=>String(x.id)===el.dataset.id);if(item){item.status=el.value;write(keys.orders,list);renderAll()}}));
  document.querySelectorAll("[data-delete-order]").forEach(b=>b.addEventListener("click",()=>{if(confirm("Buyurtmani o‘chirish?"))write(keys.orders,orders().filter(x=>String(x.id)!==b.dataset.deleteOrder));renderAll()}));
}
function renderCustomers(){
  const grouped={};orders().forEach(x=>{if(!grouped[x.phone])grouped[x.phone]={name:x.name,phone:x.phone,count:0,last:x.createdAt};grouped[x.phone].count++;if(x.createdAt>grouped[x.phone].last)grouped[x.phone].last=x.createdAt});
  const list=Object.values(grouped);document.querySelector("#customersTable").innerHTML=list.map((x,i)=>`<tr><td>${i+1}</td><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.phone)}</td><td>${x.count}</td><td>${formatDate(x.last)}</td></tr>`).join("")||'<tr><td colspan="5">Mijozlar yo‘q.</td></tr>';
}
function renderServices(){document.querySelector("#servicesTable").innerHTML=services().map((x,i)=>`<tr><td>${i+1}</td><td><strong>${escapeHtml(x.name)}</strong></td><td>${escapeHtml(x.description)}</td><td><button class="table-action" data-edit-service="${i}">Tahrirlash</button><button class="table-action danger" data-delete-service="${i}">O‘chirish</button></td></tr>`).join("")||'<tr><td colspan="4">Xizmatlar yo‘q.</td></tr>';bindCrud("service");}
function renderPrices(){document.querySelector("#pricesTable").innerHTML=prices().map((x,i)=>`<tr><td>${i+1}</td><td><strong>${escapeHtml(x.name)}</strong></td><td>${escapeHtml(x.price)}</td><td><button class="table-action" data-edit-price="${i}">Tahrirlash</button><button class="table-action danger" data-delete-price="${i}">O‘chirish</button></td></tr>`).join("")||'<tr><td colspan="4">Narxlar yo‘q.</td></tr>';bindCrud("price");}
function bindCrud(type){document.querySelectorAll(`[data-edit-${type}]`).forEach(b=>b.addEventListener("click",()=>openDialog(type,Number(b.dataset[`edit${type[0].toUpperCase()+type.slice(1)}`] ))));document.querySelectorAll(`[data-delete-${type}]`).forEach(b=>b.addEventListener("click",()=>{const i=Number(b.dataset[`delete${type[0].toUpperCase()+type.slice(1)}`]);if(confirm("O‘chirish?")){const list=type==="service"?services():prices();list.splice(i,1);write(type==="service"?keys.services:keys.prices,list);renderAll()}}));}
function openDialog(type,index=-1){dialogMode=type;dialogIndex=index;const item=index>=0?(type==="service"?services():prices())[index]:null;document.querySelector("#dialogTitle").textContent=index>=0?"Tahrirlash":"Qo‘shish";dialogFields.innerHTML=type==="service"?`<label>Xizmat nomi<input name="name" value="${escapeHtml(item?.name||"")}" required></label><label>Tavsif<textarea name="description" rows="3" required>${escapeHtml(item?.description||"")}</textarea></label>`:`<label>Xizmat nomi<input name="name" value="${escapeHtml(item?.name||"")}" required></label><label>Narx<input name="price" value="${escapeHtml(item?.price||"")}" required></label>`;dialog.hidden=false;}
dialogForm.addEventListener("submit",e=>{e.preventDefault();const data=new FormData(dialogForm),item={name:data.get("name").trim()};if(dialogMode==="service")item.description=data.get("description").trim();else item.price=data.get("price").trim();const list=dialogMode==="service"?services():prices();if(dialogIndex>=0)list[dialogIndex]=item;else list.push(item);write(dialogMode==="service"?keys.services:keys.prices,list);dialog.hidden=true;renderAll();});
document.querySelector("#dialogCancel").addEventListener("click",()=>dialog.hidden=true);document.querySelector(".dialog-backdrop").addEventListener("click",()=>dialog.hidden=true);
document.querySelector("#addService").addEventListener("click",()=>openDialog("service"));document.querySelector("#addPrice").addEventListener("click",()=>openDialog("price"));
document.querySelector("#clearOrders").addEventListener("click",()=>{if(confirm("Barcha buyurtmalarni o‘chirish?")){write(keys.orders,[]);renderAll()}});
function loadSettings(){const s=settings();Object.keys(s).forEach(k=>{const el=document.querySelector(`#settingsForm [name="${k}"]`);if(el)el.value=s[k]});}
document.querySelector("#settingsForm").addEventListener("submit",e=>{e.preventDefault();const data=new FormData(e.target),value={};for(const [k,v]of data)value[k]=v.trim();write(keys.settings,value);document.querySelector("#settingsStatus").textContent="Sozlamalar saqlandi.";});
function renderAll(){renderDashboard();renderOrders();renderCustomers();renderServices();renderPrices();loadSettings();}
document.querySelector("#todayDate").textContent=new Date().toLocaleDateString("uz-UZ",{weekday:"long",day:"numeric",month:"long"});
renderAll();
