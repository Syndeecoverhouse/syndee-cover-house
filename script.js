
const WA = "8801581607240";
let products = window.SYNDEE_PRODUCTS || [];

let cart = [];
let category = "All";

const $ = id => document.getElementById(id);

const money = n => "৳" + Number(n).toLocaleString("en-BD");

const esc = s => String(s).replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

function render() {
  const q = $("search").value.toLowerCase();

  const list = products.filter(p =>
    (category === "All" || p.category === category) &&
    (p.name + " " + p.category + " " +
      (p.models || []).join(" ") + " " +
      (p.colours || []).join(" ")
    ).toLowerCase().includes(q)
  );

  $("products").innerHTML = list.length
    ? list.map(p => `
      <article class="card">
        <div class="photo">
          ${p.image
            ? `<img src="${esc(p.image)}" alt="${esc(p.name)} - ${esc((p.colours || []).join(", "))}">`
            : '<div class="placeholder">S / C</div>'}
          <span class="tag">${esc(p.tag || p.category)}</span>
          <button class="add" data-add="${esc(p.id)}">Add to bag +</button>
        </div>

        <h3>${esc(p.name)}</h3>
        <p>${esc((p.colours || []).join(", "))}</p>
        <p>${esc((p.models || []).join(", "))}</p>

        <div class="price">
          <strong>${money(p.price)}</strong>
          ${p.regularPrice
            ? `<del>${money(p.regularPrice)}</del>`
            : ""}
        </div>
      </article>
    `).join("")
    : "<p>No products found.</p>";

  renderCart();
}

function renderCart() {
  const count = cart.reduce((n, x) => n + x.qty, 0);

  const total = cart.reduce((n, x) => {
    const p = products.find(p => p.id === x.id);
    return n + (p ? p.price * x.qty : 0);
  }, 0);

  $("cartCount").textContent = count;
  $("drawerCount").textContent = `(${count})`;
  $("subtotal").textContent = money(total);

  $("cartItems").innerHTML = cart.length
    ? cart.map(x => {
        const p = products.find(p => p.id === x.id);

        return `
          <div class="line">
            <div>
              <b>${esc(p.name)}</b>
              <small>${money(p.price)} each</small>
              <small>Colour: ${esc((p.colours || []).join(", "))}</small>
              <button data-change="${x.id}" data-d="-1">−</button>
              ${x.qty}
              <button data-change="${x.id}" data-d="1">+</button>
              <button data-remove="${x.id}">Remove</button>
            </div>
            <b>${money(p.price * x.qty)}</b>
          </div>
        `;
      }).join("")
    : '<div class="empty">Your bag is currently empty.</div>';
}

function showCart() {
  document.body.classList.add("cartopen");
}

function hideCart() {
  document.body.classList.remove("cartopen");
}

$("products").addEventListener("click", e => {
  const b = e.target.closest("[data-add]");
  if (!b) return;

  const x = cart.find(x => x.id === b.dataset.add);

  if (x) {
    x.qty++;
  } else {
    cart.push({ id: b.dataset.add, qty: 1 });
  }

  render();

  $("toast").textContent = "Added to your bag";
  $("toast").classList.add("show");

  setTimeout(() => $("toast").classList.remove("show"), 1400);
});

$("filters").addEventListener("click", e => {
  const b = e.target.closest("[data-cat]");
  if (!b) return;

  category = b.dataset.cat;

  document.querySelectorAll("#filters button").forEach(x =>
    x.classList.toggle("active", x === b)
  );

  render();
});

$("search").addEventListener("input", render);

$("openCart").onclick = showCart;
$("closeCart").onclick = hideCart;
$("shade").onclick = hideCart;

$("cartItems").addEventListener("click", e => {
  const b = e.target.closest("[data-change]");
  const r = e.target.closest("[data-remove]");

  if (b) {
    const x = cart.find(x => x.id === b.dataset.change);
    x.qty += Number(b.dataset.d);

    if (x.qty < 1) {
      cart = cart.filter(y => y !== x);
    }
  }

  if (r) {
    cart = cart.filter(x => x.id !== r.dataset.remove);
  }

  render();
});

$("checkout").addEventListener("submit", e => {
  e.preventDefault();
  if (!cart.length) return;

  const f = new FormData(e.target);

  const items = cart.map(x => {
    const p = products.find(p => p.id === x.id);

    return `• ${p.name}
  Colour: ${(p.colours || []).join(", ")}
  Quantity: ${x.qty}
  Price: ${money(p.price)}
  Total: ${money(x.qty * p.price)}
  Please confirm phone model.`;
  }).join("\n\n");

  const total = cart.reduce((n, x) => {
    const p = products.find(p => p.id === x.id);
    return n + p.price * x.qty;
  }, 0);

  const msg = `Hello Syndee Cover House, I want to place an order.

${items}

Subtotal: ${money(total)}
Name: ${f.get("name")}
Phone: ${f.get("phone")}
Address: ${f.get("address")}

Please confirm availability and delivery charge.`;

  window.open(
    `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`,
    "_blank",
    "noopener"
  );
});

$("year").textContent = new Date().getFullYear();

async function loadStoreProducts() {
  try {
    const response = await fetch("/api/products", {cache:"no-store"});
    if (!response.ok) throw new Error("Could not load the latest product catalogue.");
    const data = await response.json();
    products = Array.isArray(data.products) ? data.products : [];
    window.SYNDEE_PRODUCTS = products;
    window.dispatchEvent(new CustomEvent("syndee-products-updated", {detail:products}));
  } catch (error) {
    console.error("Syndee product catalogue:", error);
  }
  render();
}

loadStoreProducts();
