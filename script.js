const WA="8801581607240";
let products=window.SYNDEE_PRODUCTS||[];
let cart=[];
let category="All";
const $=id=>document.getElementById(id);
const money=n=>"৳"+Number(n||0).toLocaleString("en-BD");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const variants=p=>(p.variants||[]).filter(v=>v.active!==false&&(v.stock===null||v.stock===undefined||Number(v.stock)>0));
const findFamily=id=>products.find(p=>p.id===id);
const findVariant=id=>{for(const p of products){const v=(p.variants||[]).find(x=>x.id===id);if(v)return {family:p,variant:v};}return null;};
function render(){
 const q=$("search").value.toLowerCase();
 const list=products.filter(p=>(category==="All"||p.category===category)&&
  (p.name+" "+p.category+" "+p.brand+" "+(p.models||[]).join(" ")+" "+variants(p).map(v=>v.colour+" "+v.model+" "+(v.seriesName||"")).join(" ")).toLowerCase().includes(q));
 $("products").innerHTML=list.length?list.map(p=>{
  const available=variants(p),first=available[0]||((p.variants||[])[0]),prices=available.map(v=>Number(v.price)||0);
  const min=prices.length?Math.min(...prices):0,regular=available.find(v=>v.regularPrice>v.price)?.regularPrice;
  const image=p.thumbnail||first?.thumbnail||first?.image||"";
  const models=[...new Set(available.map(v=>v.model))],colours=[...new Set(available.map(v=>v.colour))];
  return `<article class="card" data-family="${esc(p.id)}">
   <div class="photo">
    <button class="product-photo-link" type="button" data-open="${esc(p.id)}" aria-label="View ${esc(p.name)} and choose phone model and colour">
     ${image?'<img src="'+esc(image)+'" alt="'+esc(p.name)+'" loading="lazy">':'<div class="placeholder">S / C</div>'}
    </button>
    <span class="tag">${esc(p.tag||p.category)}</span>
   </div>
   <h3>${esc(p.name)}</h3>
   <p>${esc(colours.join(", "))}</p>
   <p>${esc(models.join(", "))}</p>
   <div class="price"><strong>${prices.length?"From "+money(min):"Out of stock"}</strong>${regular?'<del>'+money(regular)+'</del>':""}</div>
  </article>`;
 }).join(""):"<p>No products found.</p>";
 renderCart();
}
function renderCart(){
 const count=cart.reduce((n,x)=>n+x.qty,0);
 const total=cart.reduce((n,x)=>{const found=findVariant(x.id);return n+(found?Number(found.variant.price)*x.qty:0);},0);
 $("cartCount").textContent=count;$("drawerCount").textContent="("+count+")";$("subtotal").textContent=money(total);
 $("cartItems").innerHTML=cart.length?cart.map(x=>{
  const found=findVariant(x.id);if(!found)return "";
  const {family:p,variant:v}=found;
  return `<div class="line"><div><b>${esc(p.name)}</b>
   <small>${esc(v.model)}${v.colour?" · "+esc(v.colour):""}</small><small>${money(v.price)} each</small>
   <button data-change="${esc(v.id)}" data-d="-1">−</button> ${x.qty} <button data-change="${esc(v.id)}" data-d="1">+</button>
   <button data-remove="${esc(v.id)}">Remove</button></div><b>${money(v.price*x.qty)}</b></div>`;
 }).join(""):'<div class="empty">Your bag is currently empty.</div>';
}
function showCart(){document.body.classList.add("cartopen");}
function hideCart(){document.body.classList.remove("cartopen");}
$("products").addEventListener("click",e=>{
 const b=e.target.closest("[data-open]");if(!b)return;
 const p=findFamily(b.dataset.open);if(p)window.dispatchEvent(new CustomEvent("syndee-open-product",{detail:p}));
});
window.addEventListener("syndee-add-variant",e=>{
 const {family,variant}=e.detail||{};if(!family||!variant)return;
 const found=cart.find(x=>x.id===variant.id),nextQty=(found?.qty||0)+1;
 if(variant.stock!==null&&variant.stock!==undefined&&nextQty>Number(variant.stock)){
  $("toast").textContent="Sorry, only "+Number(variant.stock)+" available."; $("toast").classList.add("show");
  setTimeout(()=>$("toast").classList.remove("show"),1800);return;
 }
 if(found)found.qty++;else cart.push({id:variant.id,qty:1});
 renderCart();$("toast").textContent="Added to your bag";$("toast").classList.add("show");
 setTimeout(()=>$("toast").classList.remove("show"),1400);
});
$("filters").addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(!b)return;category=b.dataset.cat;document.querySelectorAll("#filters button").forEach(x=>x.classList.toggle("active",x===b));render();});
$("search").addEventListener("input",render);
$("openCart").onclick=showCart;$("closeCart").onclick=hideCart;$("shade").onclick=hideCart;
$("cartItems").addEventListener("click",e=>{
 const b=e.target.closest("[data-change]"),r=e.target.closest("[data-remove]");
 if(b){const x=cart.find(x=>x.id===b.dataset.change);if(x){const found=findVariant(x.id),next=x.qty+Number(b.dataset.d);if(next<1)cart=cart.filter(y=>y!==x);else if(found&&found.variant.stock!==null&&found.variant.stock!==undefined&&next>Number(found.variant.stock)){ $("toast").textContent="Only "+Number(found.variant.stock)+" available."; $("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),1800);}else x.qty=next;}}
 if(r)cart=cart.filter(x=>x.id!==r.dataset.remove);
 renderCart();
});
$("checkout").addEventListener("submit",e=>{
 e.preventDefault();if(!cart.length)return;const f=new FormData(e.target);
 const items=cart.map(x=>{const found=findVariant(x.id);if(!found)return "";const {family:p,variant:v}=found;
 return `• ${p.name}
  Phone model: ${v.model}
  ${v.colour?`Colour: ${v.colour}\n  `:""}SKU: ${v.sku||"N/A"}
  Quantity: ${x.qty}
  Price: ${money(v.price)}
  Total: ${money(x.qty*v.price)}`;}).filter(Boolean).join("\n\n");
 const total=cart.reduce((n,x)=>{const found=findVariant(x.id);return n+(found?found.variant.price*x.qty:0);},0);
 const msg=`Hello Syndee Cover House, I want to place an order.\n\n${items}\n\nSubtotal: ${money(total)}\nName: ${f.get("name")}\nPhone: ${f.get("phone")}\nAddress: ${f.get("address")}\n\nPlease confirm availability and delivery charge.`;
 window.open(`https://wa.me/${WA}?text=${encodeURIComponent(msg)}`,"_blank","noopener");
});
$("year").textContent=new Date().getFullYear();
async function loadStoreProducts(){
 try{const response=await fetch("/api/products",{cache:"no-store"});if(!response.ok)throw new Error("Could not load latest catalogue.");const data=await response.json();products=Array.isArray(data.products)?data.products:[];window.SYNDEE_PRODUCTS=products;window.dispatchEvent(new CustomEvent("syndee-products-updated",{detail:products}));}
 catch(error){console.error("Syndee catalogue:",error);}
 render();
}
loadStoreProducts();