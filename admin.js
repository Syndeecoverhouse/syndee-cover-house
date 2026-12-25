(() => {
"use strict";

const $ = id => document.getElementById(id);
const loginPanel = $("loginPanel");
const dashboard = $("dashboard");
const productForm = $("productForm");
let products = [];
let editingId = null;
let currentFilter = "all";

const money = value => "৳" + Number(value || 0).toLocaleString("en-BD");
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const splitList = value => value.split(/[,\n]/).map(x => x.trim()).filter(Boolean);

async function api(url, options = {}) {
  const response = await fetch(url, { credentials:"same-origin", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || "Something went wrong.");
  return data;
}

function showDashboard() {
  loginPanel.classList.add("hidden");
  dashboard.classList.remove("hidden");
  $("logoutButton").classList.remove("hidden");
  $("adminStatus").textContent = "Signed in securely";
  loadProducts();
}

function showLogin() {
  dashboard.classList.add("hidden");
  loginPanel.classList.remove("hidden");
  $("logoutButton").classList.add("hidden");
  $("adminStatus").textContent = "Secure admin area";
}

async function checkSession() {
  try {
    const data = await api("/api/admin/session");
    if (data.authenticated) showDashboard();
    else showLogin();
  } catch (error) {
    showLogin();
    $("loginMessage").textContent = error.message;
  }
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  $("loginMessage").textContent = "Signing in…";
  try {
    await api("/api/admin/login", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({password:$("loginPassword").value})
    });
    $("loginPassword").value = "";
    $("loginMessage").textContent = "";
    showDashboard();
  } catch (error) {
    $("loginMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$("logoutButton").addEventListener("click", async () => {
  try { await api("/api/admin/logout", {method:"POST"}); } catch (_) {}
  showLogin();
});

function resetEditor() {
  editingId = null;
  productForm.reset();
  $("productId").value = "";
  $("productActive").checked = true;
  $("imagePreview").src = "";
  $("imagePreview").classList.add("hidden");
  $("editorTitle").textContent = "Add a product";
  $("saveButton").textContent = "Save product";
  $("formMessage").textContent = "";
  $("productImage").required = false;
}

function openEditor(product = null) {
  resetEditor();
  editingId = product?.id || null;
  if (product) {
    $("editorTitle").textContent = "Edit product";
    $("saveButton").textContent = "Update product";
    $("productId").value = product.id;
    $("productName").value = product.name || "";
    $("productCategory").value = product.category || "Phone Covers";
    $("productBrand").value = product.brand || "";
    $("productModels").value = (product.models || []).join(", ");
    $("productColours").value = (product.colours || []).join(", ");
    $("productPrice").value = product.price ?? "";
    $("productRegularPrice").value = product.regularPrice ?? "";
    $("productTag").value = product.tag || "";
    $("productDescription").value = product.description || "";
    $("productActive").checked = Boolean(product.active);
    if (product.image) {
      $("imagePreview").src = product.image;
      $("imagePreview").classList.remove("hidden");
    }
  }
  $("editor").classList.remove("hidden");
  $("editor").scrollIntoView({behavior:"smooth",block:"start"});
}

$("newProductButton").addEventListener("click", () => openEditor());
$("cancelEdit").addEventListener("click", () => $("editor").classList.add("hidden"));
$("cancelEditBottom").addEventListener("click", () => $("editor").classList.add("hidden"));

$("productImage").addEventListener("change", async () => {
  const file = $("productImage").files[0];
  if (!file) return;
  try {
    const compressed = await compressImage(file);
    $("imagePreview").src = URL.createObjectURL(compressed);
    $("imagePreview").classList.remove("hidden");
    $("productImage").dataset.compressed = "yes";
    $("productImage")._compressedFile = compressed;
  } catch (error) {
    $("formMessage").textContent = "Could not prepare this image. Please choose another file.";
  }
});

async function compressImage(file) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image.");
  const image = await createImageBitmap(file);
  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.82));
  if (!blob || blob.size > 1_200_000) throw new Error("Image is too large after compression.");
  return new File([blob], file.name.replace(/\.[^.]+$/,"") + ".jpg", {type:"image/jpeg"});
}

productForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("saveButton");
  button.disabled = true;
  $("formMessage").textContent = "Saving product…";
  try {
    const form = new FormData();
    form.set("name",$("productName").value.trim());
    form.set("category",$("productCategory").value);
    form.set("brand",$("productBrand").value.trim());
    form.set("models",JSON.stringify(splitList($("productModels").value)));
    form.set("colours",JSON.stringify(splitList($("productColours").value)));
    form.set("price",$("productPrice").value);
    form.set("regularPrice",$("productRegularPrice").value);
    form.set("tag",$("productTag").value.trim());
    form.set("description",$("productDescription").value.trim());
    form.set("active",$("productActive").checked ? "true" : "false");
    const selectedFile = $("productImage")._compressedFile || $("productImage").files[0];
    if (selectedFile) form.set("image",selectedFile,selectedFile.name);

    const endpoint = editingId ? "/api/admin/products/" + encodeURIComponent(editingId) : "/api/admin/products";
    await api(endpoint,{method:editingId ? "PUT" : "POST",body:form});
    $("formMessage").textContent = "Saved successfully.";
    $("productImage")._compressedFile = null;
    $("productImage").value = "";
    await loadProducts();
    setTimeout(() => {
      $("editor").classList.add("hidden");
      resetEditor();
    },500);
  } catch (error) {
    $("formMessage").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function loadProducts() {
  $("productList").innerHTML = '<p class="muted">Loading products…</p>';
  try {
    const data = await api("/api/admin/products");
    products = data.products || [];
    $("totalCount").textContent = products.length;
    $("activeCount").textContent = products.filter(p => p.active).length;
    $("hiddenCount").textContent = products.filter(p => !p.active).length;
    renderProducts();
  } catch (error) {
    $("productList").innerHTML = '<p class="message">' + esc(error.message) + '</p>';
  }
}

function renderProducts() {
  const query = $("productSearch").value.trim().toLowerCase();
  const filtered = products.filter(p => {
    if (currentFilter === "visible" && !p.active) return false;
    if (currentFilter === "hidden" && p.active) return false;
    return true;
  });
  const visible = filtered.filter(p => [p.name,p.brand,p.category,...(p.models||[]),...(p.colours||[])].join(" ").toLowerCase().includes(query));
  if (!visible.length) {
    $("productList").innerHTML = '<p class="muted">No products found in this view.</p>';
    return;
  }
  $("productList").innerHTML = visible.map(p => `
    <article class="product-row">
      ${p.image ? `<img class="product-thumb" src="${esc(p.image)}" alt="">` : '<div class="product-thumb"></div>'}
      <div>
        <div class="product-name">${esc(p.name)} <span class="status ${p.active ? "" : "off"}">${p.active ? "Visible" : "Hidden"}</span></div>
        <div class="product-meta">${esc(p.brand)} · ${esc(p.category)}<br>${esc((p.models||[]).join(", "))}<br>${money(p.price)} ${p.regularPrice ? " · Regular " + money(p.regularPrice) : ""} · ${esc((p.colours||[]).join(", "))}</div>
      </div>
      <div class="product-actions">
        <button type="button" data-edit="${esc(p.id)}">Edit</button>
        <button type="button" data-toggle="${esc(p.id)}">${p.active ? "Hide" : "Show"}</button>
        <button type="button" data-delete="${esc(p.id)}">Delete</button>
      </div>
    </article>
  `).join("");
}

document.querySelector(".stats").addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  currentFilter = button.dataset.filter;
  document.querySelectorAll(".stat[data-filter]").forEach(stat => {
    const selected = stat.dataset.filter === currentFilter;
    stat.classList.toggle("active", selected);
    stat.setAttribute("aria-pressed", selected ? "true" : "false");
  });
  renderProducts();
});

$("productSearch").addEventListener("input",renderProducts);

$("productList").addEventListener("click",async event => {
  const edit = event.target.closest("[data-edit]");
  const toggle = event.target.closest("[data-toggle]");
  const del = event.target.closest("[data-delete]");
  if (edit) {
    const product = products.find(p => p.id === edit.dataset.edit);
    if (product) openEditor(product);
    return;
  }
  if (toggle) {
    const product = products.find(p => p.id === toggle.dataset.toggle);
    if (!product) return;
    const form = new FormData();
    form.set("active",product.active ? "false" : "true");
    try {
      await api("/api/admin/products/" + encodeURIComponent(product.id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({active:!product.active})});
      await loadProducts();
    } catch (error) { alert(error.message); }
    return;
  }
  if (del) {
    const product = products.find(p => p.id === del.dataset.delete);
    if (!product || !confirm("Permanently delete “" + product.name + "”?")) return;
    try {
      await api("/api/admin/products/" + encodeURIComponent(product.id),{method:"DELETE"});
      await loadProducts();
    } catch (error) { alert(error.message); }
  }
});

checkSession();
})();