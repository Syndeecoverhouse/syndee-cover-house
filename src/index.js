const COOKIE_NAME = "syndee_admin";
const SESSION_SECONDS = 60 * 60 * 12;
const MAX_IMAGE_BYTES = 1_200_000;

const LEGACY_PRODUCTS = [
  {id:"vivo-metal-stand-white",name:"Premium Metal Stand Cover",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["White"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-metal-stand-white.jpg"},
  {id:"vivo-metal-stand-gray",name:"Premium Metal Stand Cover",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["Gray"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-metal-stand-gray.jpg"},
  {id:"vivo-metal-stand-black",name:"Premium Metal Stand Cover",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["Black"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-metal-stand-black.jpg"},
  {id:"vivo-leather-magsafe-black",name:"Premium New Leather Cover with MagSafe Support",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["Black"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-new-leather-magsafe-black.jpg.jpeg"},
  {id:"vivo-leather-magsafe-gray",name:"Premium New Leather Cover with MagSafe Support",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["Gray"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-new-leather-magsafe-gray.jpg.jpeg"},
  {id:"vivo-leather-magsafe-white",name:"Premium New Leather Cover with MagSafe Support",category:"Phone Covers",brand:"Vivo",price:850,regularPrice:1150,models:["Vivo X100 Series","Vivo X200 Series","Vivo X300 Series"],colours:["White"],tag:"Special Offer",description:"",active:true,legacyImage:"images/products/vivo/vivo-x100-x200-x300-premium-new-leather-magsafe-white.jpg.jpeg"}
];

const PROVISIONAL_VIVO_MODELS = ["Vivo X300 Pro","Vivo X300","Vivo X200 Pro","Vivo X200","Vivo X100 Pro","Vivo X100"];
const json = (data, status=200, headers={}) => Response.json(data,{status,headers});
const safeEqual = (a,b) => {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i=0;i<x.length;i++) diff |= x[i] ^ y[i];
  return diff === 0;
};
const slug = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");

async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function validSession(request, env) {
  if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return false;
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE_NAME+"="));
  if (!match) return false;
  const token = decodeURIComponent(match.slice(COOKIE_NAME.length+1));
  const [expires, signature] = token.split(".");
  if (!expires || !signature || !/^\d+$/.test(expires) || Number(expires) < Math.floor(Date.now()/1000)) return false;
  return safeEqual(signature,await sign(expires,env.ADMIN_SESSION_SECRET));
}
function cookie(value,maxAge) {
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch (_) { return false; }
}

async function ensureTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_products (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    image BLOB,
    image_type TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_admin_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempted_at INTEGER NOT NULL
  )`).run();

  // New normalized catalogue tables. The old store_products table is retained
  // untouched as the source of truth until the storefront/admin upgrade is complete.
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_product_families (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_product_variants (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES store_product_families(id)
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_store_variants_family ON store_product_variants(family_id)").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_catalogue_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();

  const count = await db.prepare("SELECT COUNT(*) AS total FROM store_products").first();
  if (!count || count.total === 0) {
    for (const product of LEGACY_PRODUCTS) {
      await db.prepare("INSERT OR IGNORE INTO store_products (id,data) VALUES (?,?)").bind(product.id,JSON.stringify(product)).run();
    }
  }

  const migrated = await db.prepare("SELECT version FROM store_catalogue_migrations WHERE version=?").bind("product-families-v1").first();
  if (!migrated) {
    const rows = await db.prepare("SELECT id,data FROM store_products ORDER BY created_at ASC").all();
    const families = new Map();
    const variants = [];
    for (const row of rows.results) {
      const old = JSON.parse(row.data);
      const familyId = "family-" + slug(old.name + "-" + old.brand);
      if (!families.has(familyId)) {
        families.set(familyId,{
          id:familyId,name:old.name,category:old.category,brand:old.brand,
          tag:old.tag || "",description:old.description || "",
          active:old.active !== false,models:[...PROVISIONAL_VIVO_MODELS]
        });
      }
      const colour = (old.colours || ["Standard"])[0];
      for (const model of PROVISIONAL_VIVO_MODELS) {
        const variantId = slug(row.id + "-" + model);
        variants.push({
          id:variantId,familyId,model,colour,
          price:Number(old.price || 0),regularPrice:Number(old.regularPrice || 0),
          sku:("SCH-" + slug(old.name) + "-" + slug(model) + "-" + slug(colour)).toUpperCase(),
          stock:null,active:old.active !== false,
          imageProductId:row.id,legacyImage:old.legacyImage || ""
        });
      }
    }
    // Insert parent families before variants to satisfy the foreign key.
    for (const family of families.values()) {
      await db.prepare("INSERT OR IGNORE INTO store_product_families (id,data) VALUES (?,?)")
        .bind(family.id,JSON.stringify(family)).run();
    }
    for (const variant of variants) {
      await db.prepare("INSERT OR IGNORE INTO store_product_variants (id,family_id,data) VALUES (?,?,?)")
        .bind(variant.id,variant.familyId,JSON.stringify({
          id:variant.id,model:variant.model,colour:variant.colour,
          price:variant.price,regularPrice:variant.regularPrice,sku:variant.sku,
          stock:variant.stock,active:variant.active,
          imageProductId:variant.imageProductId,legacyImage:variant.legacyImage
        })).run();
    }
    await db.prepare("INSERT OR IGNORE INTO store_catalogue_migrations (version) VALUES (?)")
      .bind("product-families-v1").run();
  }
}

function publicProduct(row) {
  const p = JSON.parse(row.data);
  return {...p,image:row.image ? `/api/product-image/${encodeURIComponent(row.id)}` : (p.legacyImage || "")};
}
async function getProductRows(db, activeOnly=false) {
  const result = await db.prepare("SELECT id,data,image FROM store_products ORDER BY created_at DESC").all();
  return result.results.filter(row=>!activeOnly || JSON.parse(row.data).active !== false);
}
async function parseProduct(form, previous=null) {
  const name = String(form.get("name") || "").trim();
  const category = String(form.get("category") || "").trim();
  const brand = String(form.get("brand") || "").trim();
  const price = Number(form.get("price"));
  const regularPrice = Number(form.get("regularPrice") || 0);
  let models, colours;
  try {
    models = JSON.parse(String(form.get("models") || "[]"));
    colours = JSON.parse(String(form.get("colours") || "[]"));
  } catch (_) { throw new Error("Models and colours must be valid lists."); }
  if (!Array.isArray(models) || !Array.isArray(colours) || models.length > 100 || colours.length > 50) throw new Error("Models and colours must be valid lists.");
  if (!name || !category || !brand || !models.length || !Number.isFinite(price) || price <= 0 || !Number.isFinite(regularPrice) || regularPrice < 0) throw new Error("Please complete product name, category, brand, models and valid prices.");
  const active = String(form.get("active") ?? (previous?.active ? "true":"false")) === "true";
  return {
    id: previous?.id || crypto.randomUUID(),
    name,category,brand,price,regularPrice,
    models:models.map(String).map(x=>x.trim()).filter(Boolean),
    colours:colours.map(String).map(x=>x.trim()).filter(Boolean),
    tag:String(form.get("tag") || "").trim(),
    description:String(form.get("description") || "").trim(),
    active
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health") {
        await ensureTables(env.DB);
        const result = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
        const families = await env.DB.prepare("SELECT COUNT(*) AS total FROM store_product_families").first();
        const variants = await env.DB.prepare("SELECT COUNT(*) AS total FROM store_product_variants").first();
        return json({status:"success",database:"connected",tables:result.results,catalogue:{families:families.total,variants:variants.total,migration:"product-families-v1"}});
      }

      if (url.pathname.startsWith("/api/")) {
        await ensureTables(env.DB);

        if (url.pathname === "/api/admin/login" && request.method === "POST") {
          if (!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return json({error:"Admin password is not configured yet. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Worker secrets."},503);
          if (!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const attempts = await env.DB.prepare("SELECT COUNT(*) AS total FROM store_admin_attempts WHERE attempted_at > ?").bind(Math.floor(Date.now()/1000)-900).first();
          if (attempts.total >= 12) return json({error:"Too many attempts. Please wait 15 minutes."},429);
          const body = await request.json();
          await env.DB.prepare("INSERT INTO store_admin_attempts (attempted_at) VALUES (?)").bind(Math.floor(Date.now()/1000)).run();
          if (!safeEqual(String(body.password || ""),env.ADMIN_PASSWORD)) return json({error:"Incorrect password."},401);
          await env.DB.prepare("DELETE FROM store_admin_attempts WHERE attempted_at < ?").bind(Math.floor(Date.now()/1000)-900).run();
          const expires = String(Math.floor(Date.now()/1000)+SESSION_SECONDS);
          const token = expires+"."+await sign(expires,env.ADMIN_SESSION_SECRET);
          return json({ok:true},200,{"Set-Cookie":cookie(token,SESSION_SECONDS),"Cache-Control":"no-store"});
        }

        if (url.pathname === "/api/admin/session" && request.method === "GET") {
          return json({authenticated:await validSession(request,env)},200,{"Cache-Control":"no-store"});
        }

        if (url.pathname === "/api/admin/logout" && request.method === "POST") {
          return json({ok:true},200,{"Set-Cookie":cookie("",0),"Cache-Control":"no-store"});
        }

        if (url.pathname === "/api/products" && request.method === "GET") {
          const rows = await getProductRows(env.DB,true);
          return json({products:rows.map(publicProduct)},200,{"Cache-Control":"no-store"});
        }

        if (url.pathname.startsWith("/api/product-image/") && request.method === "GET") {
          const id = decodeURIComponent(url.pathname.slice("/api/product-image/".length));
          const row = await env.DB.prepare("SELECT image,image_type FROM store_products WHERE id=?").bind(id).first();
          if (!row?.image) return new Response("Not found",{status:404});
          return new Response(row.image,{headers:{"Content-Type":row.image_type || "image/jpeg","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"}});
        }

        if (url.pathname === "/api/admin/products" && request.method === "GET") {
          if (!await validSession(request,env)) return json({error:"Please sign in again."},401);
          const rows = await getProductRows(env.DB,false);
          return json({products:rows.map(publicProduct)},200,{"Cache-Control":"no-store"});
        }

        if (url.pathname === "/api/admin/products" && request.method === "POST") {
          if (!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if (!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const form = await request.formData();
          const product = await parseProduct(form);
          const file = form.get("image");
          let bytes = null, type = null;
          if (file && typeof file.arrayBuffer === "function" && file.size) {
            if (file.size > MAX_IMAGE_BYTES) return json({error:"Image is too large. Please use a compressed image under 1.2 MB."},413);
            if (!["image/jpeg","image/png","image/webp"].includes(file.type)) return json({error:"Use a JPG, PNG or WebP image."},400);
            bytes = new Uint8Array(await file.arrayBuffer()); type=file.type;
          }
          await env.DB.prepare("INSERT INTO store_products (id,data,image,image_type) VALUES (?,?,?,?)").bind(product.id,JSON.stringify(product),bytes,type).run();
          return json({ok:true,id:product.id},201);
        }

        const productRoute = url.pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
        if (productRoute) {
          if (!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if (!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const id = decodeURIComponent(productRoute[1]);
          const row = await env.DB.prepare("SELECT id,data,image,image_type FROM store_products WHERE id=?").bind(id).first();
          if (!row) return json({error:"Product not found."},404);
          if (request.method === "DELETE") {
            await env.DB.prepare("DELETE FROM store_products WHERE id=?").bind(id).run();
            return json({ok:true});
          }
          if (request.method === "PATCH") {
            const body = await request.json();
            const product = JSON.parse(row.data);
            if (typeof body.active === "boolean") product.active = body.active;
            await env.DB.prepare("UPDATE store_products SET data=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(product),id).run();
            return json({ok:true});
          }
          if (request.method === "PUT") {
            const form = await request.formData();
            const previous = JSON.parse(row.data);
            const product = await parseProduct(form,previous);
            let bytes = row.image, type = row.image_type;
            const file = form.get("image");
            if (file && typeof file.arrayBuffer === "function" && file.size) {
              if (file.size > MAX_IMAGE_BYTES) return json({error:"Image is too large. Please use a compressed image under 1.2 MB."},413);
              if (!["image/jpeg","image/png","image/webp"].includes(file.type)) return json({error:"Use a JPG, PNG or WebP image."},400);
              bytes = new Uint8Array(await file.arrayBuffer()); type=file.type;
            }
            await env.DB.prepare("UPDATE store_products SET data=?,image=?,image_type=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(product),bytes,type,id).run();
            return json({ok:true,id});
          }
        }
        return json({error:"API route not found."},404);
      }

      return env.ASSETS.fetch(request);
    } catch (error) {
      return json({error:error.message || "Unexpected server error."},500);
    }
  }
};
