const COOKIE_NAME = "syndee_admin";
const SESSION_SECONDS = 60 * 60 * 12;
const MAX_IMAGE_BYTES = 1_200_000;
const MAX_VIDEO_BYTES = 10 * 1024 * 1024;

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
async function imageKitSignature(value, secret) {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));
  return [...signature].map(byte=>byte.toString(16).padStart(2,"0")).join("");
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
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN thumbnail BLOB").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN thumbnail_type TEXT").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video BLOB").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video_url TEXT").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video_file_id TEXT").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video_type TEXT").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video_poster BLOB").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_families ADD COLUMN video_poster_type TEXT").run(); } catch (_) {}
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_store_variants_family ON store_product_variants(family_id)").run();
  try { await db.prepare("ALTER TABLE store_product_variants ADD COLUMN image BLOB").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_variants ADD COLUMN image_type TEXT").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_variants ADD COLUMN thumbnail BLOB").run(); } catch (_) {}
  try { await db.prepare("ALTER TABLE store_product_variants ADD COLUMN thumbnail_type TEXT").run(); } catch (_) {}
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_variant_gallery_images (
    id TEXT PRIMARY KEY, variant_id TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0,
    image BLOB NOT NULL, image_type TEXT NOT NULL DEFAULT 'image/jpeg',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (variant_id) REFERENCES store_product_variants(id)
  )`).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_variant_gallery_variant ON store_variant_gallery_images(variant_id,sort_order)").run();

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
  await ensurePhoneCatalogue(db);

async function ensurePhoneCatalogue(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_phone_brands (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_phone_series (
    id TEXT PRIMARY KEY, brand_id TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(brand_id,name_key), FOREIGN KEY(brand_id) REFERENCES store_phone_brands(id)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_phone_models (
    id TEXT PRIMARY KEY, brand_id TEXT NOT NULL, series_id TEXT, name TEXT NOT NULL, name_key TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(brand_id,name_key), FOREIGN KEY(brand_id) REFERENCES store_phone_brands(id),
    FOREIGN KEY(series_id) REFERENCES store_phone_series(id)
  )`).run();
  const families=await db.prepare("SELECT data FROM store_product_families").all();
  const variants=await db.prepare("SELECT family_id,data FROM store_product_variants").all();
  const brandIds=new Map();
  for(const row of families.results){
    const family=JSON.parse(row.data),name=String(family.brand||"").trim();
    if(!name)continue;
    const key=name.toLowerCase().replace(/[^a-z0-9]/g,"");
    const id="brand-"+slug(name);
    await db.prepare("INSERT OR IGNORE INTO store_phone_brands (id,name,name_key) VALUES (?,?,?)").bind(id,name,key).run();
    const saved=await db.prepare("SELECT id,name FROM store_phone_brands WHERE name_key=?").bind(key).first();
    if(saved)brandIds.set(name,saved);
  }
  const familyBrand=new Map();
  for(const row of families.results){const f=JSON.parse(row.data);if(f.brand)familyBrand.set(row.id,f.brand);}
  for(const row of variants.results){
    const v=JSON.parse(row.data),brandName=familyBrand.get(row.family_id),brand=brandIds.get(brandName);
    if(!brand||!String(v.model||"").trim())continue;
    const modelName=String(v.model).trim(),key=modelName.toLowerCase().replace(/[^a-z0-9]/g,"");
    const id="model-"+slug(brand.name+"-"+modelName);
    await db.prepare("INSERT OR IGNORE INTO store_phone_models (id,brand_id,series_id,name,name_key) VALUES (?,?,NULL,?,?)").bind(id,brand.id,modelName,key).run();
  }
}

}


async function readFamilies(db, activeOnly=false) {
  const [familyRows,variantRows,legacyImageRows,galleryRows,brandRows,modelRows,seriesRows] = await Promise.all([
    db.prepare("SELECT id,data,thumbnail,thumbnail_type,video,video_url,video_poster FROM store_product_families ORDER BY created_at DESC").all(),
    db.prepare("SELECT id,family_id,data,image,thumbnail FROM store_product_variants ORDER BY created_at ASC").all(),
    db.prepare("SELECT id FROM store_products WHERE image IS NOT NULL").all(),
    db.prepare("SELECT id,variant_id,sort_order FROM store_variant_gallery_images ORDER BY sort_order ASC,created_at ASC").all(),
    db.prepare("SELECT id,name,name_key FROM store_phone_brands").all(),
    db.prepare("SELECT id,brand_id,series_id,name,name_key FROM store_phone_models").all(),
    db.prepare("SELECT id,name FROM store_phone_series").all()
  ]);
  const legacyImageIds = new Set(legacyImageRows.results.map(row=>row.id));
  const brandByKey=new Map(brandRows.results.map(row=>[row.name_key,row]));
  const modelByBrandAndKey=new Map(modelRows.results.map(row=>[row.brand_id+"|"+row.name_key,row]));
  const seriesById=new Map(seriesRows.results.map(row=>[row.id,row]));
  const galleryByVariant = new Map();
  for (const image of galleryRows.results) {
    if (!galleryByVariant.has(image.variant_id)) galleryByVariant.set(image.variant_id,[]);
    galleryByVariant.get(image.variant_id).push({id:image.id,url:"/api/variant-gallery-image/"+encodeURIComponent(image.id),primary:false});
  }
  const byFamily = new Map();
  for (const row of variantRows.results) {
    const v = JSON.parse(row.data);
    v.image = v.legacyImage ? v.legacyImage : "";
    if (row.image) v.image = "/api/variant-image/" + encodeURIComponent(row.id);
    else if (v.imageProductId && legacyImageIds.has(v.imageProductId)) v.image = "/api/product-image/" + encodeURIComponent(v.imageProductId);
    v.thumbnail = row.thumbnail ? "/api/variant-thumbnail-image/" + encodeURIComponent(row.id) : v.image;
    v.gallery = [...(row.thumbnail?[{id:"thumbnail",url:v.thumbnail,primary:true}]:[]),...(v.image&&(!row.thumbnail||v.image!==v.thumbnail)?[{id:"primary",url:v.image,primary:false}]:[]),...(galleryByVariant.get(row.id)||[])];
    if (!byFamily.has(row.family_id)) byFamily.set(row.family_id,[]);
    byFamily.get(row.family_id).push(v);
  }
  return familyRows.results.map(row => {
    const family = JSON.parse(row.data);
    const brandKey=String(family.brand||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    const brand=brandByKey.get(brandKey);
    if(brand)family.brandId=brand.id;
    const variants = byFamily.get(row.id) || [];
    for(const variant of variants){
      const modelKey=String(variant.model||"").toLowerCase().replace(/[^a-z0-9]/g,"");
      const model=brand?modelByBrandAndKey.get(brand.id+"|"+modelKey):null;
      if(model){variant.modelId=model.id;variant.seriesId=model.series_id||null;variant.seriesName=model.series_id?(seriesById.get(model.series_id)?.name||""):"";variant.model=model.name;}
    }
    const models = [...new Set(variants.map(v=>v.model))];
    const thumbnail=row.thumbnail?"/api/family-thumbnail-image/"+encodeURIComponent(row.id):"";
    const video=(row.video_url||row.video)?"/api/family-video/"+encodeURIComponent(row.id):"";
    const videoPoster=row.video_poster?"/api/family-video-poster/"+encodeURIComponent(row.id):"";
    return {...family,thumbnail,video,videoPoster,models,variants};
  }).filter(f=>!activeOnly || f.active !== false);
}

async function parseVariants(value, category, db, brandId) {
  let variants;
  try { variants = JSON.parse(String(value || "[]")); } catch (_) { throw new Error("Product variants are not valid."); }
  if (!Array.isArray(variants) || !variants.length || variants.length > 500) throw new Error("Add at least one model and colour combination.");
  const brand=await db.prepare("SELECT id,name FROM store_phone_brands WHERE id=?").bind(brandId).first();
  if(!brand)throw new Error("Please select a valid phone brand.");
  const seen = new Set();
  const colourRequired = !["Screen Protectors","Camera Protectors"].includes(category);
  const output=[];
  for(const v of variants){
    const modelId=String(v.modelId||"");
    const modelRow=await db.prepare("SELECT id,brand_id,series_id,name FROM store_phone_models WHERE id=?").bind(modelId).first();
    if(!modelRow||modelRow.brand_id!==brand.id)throw new Error("Select a phone model from the chosen brand catalogue.");
    const model=modelRow.name,colour=String(v.colour||"").trim();
    const price=Number(v.price),regularPrice=Number(v.regularPrice||0);
    const stock=v.stock===""||v.stock===null||v.stock===undefined?null:Number(v.stock);
    if((colourRequired&&!colour)||!Number.isFinite(price)||price<=0||!Number.isFinite(regularPrice)||regularPrice<0||(stock!==null&&(!Number.isInteger(stock)||stock<0)))throw new Error(colourRequired?"Each phone cover variant needs a model, colour, valid prices and a non-negative stock quantity.":"Each protector variant needs a phone model, valid prices and a non-negative stock quantity.");
    const key=modelId+"|"+colour.toLowerCase();
    if(seen.has(key))throw new Error("A model and colour combination is duplicated.");
    seen.add(key);
    output.push({id:String(v.id||crypto.randomUUID()),modelId,model,seriesId:modelRow.series_id||null,colour,price,regularPrice,
      sku:String(v.sku||("SCH-"+slug(model)+(colour?"-"+slug(colour):"")+"-"+Math.random().toString(36).slice(2,7))).toUpperCase(),
      stock,active:v.active!==false,imageProductId:v.imageProductId||null,legacyImage:v.legacyImage||"",imageExpected:v.imageExpected===true,thumbnailExpected:v.thumbnailExpected===true});
  }
  return output;
}

async function saveFamily(db, form, existingId=null) {
  const name=String(form.get("name")||"").trim();
  const category=String(form.get("category")||"").trim();
  const brandId=String(form.get("brandId")||"").trim();
  const brandRow=await db.prepare("SELECT id,name FROM store_phone_brands WHERE id=?").bind(brandId).first();
  const brand=brandRow?.name||"";
  if(!name||!category||!brand) throw new Error("Product name, category and a catalogue brand are required.");
  const familyId=existingId || "family-"+crypto.randomUUID();
  const existing=existingId ? await db.prepare("SELECT data,video,video_type,video_url,video_file_id,video_poster,video_poster_type FROM store_product_families WHERE id=?").bind(existingId).first() : null;
  if(existingId && !existing) throw new Error("Product family not found.");
  const previous=existing ? JSON.parse(existing.data) : {};
  const active=String(form.get("active") ?? (previous.active===false?"false":"true"))==="true";
  const family={id:familyId,name,category,brand,brandId,tag:String(form.get("tag")||"").trim(),description:String(form.get("description")||"").trim(),active};
  const variants=await parseVariants(form.get("variants"),category,db,brandId);
  const thumbnailFile=form.get("familyThumbnail");
  const thumbnailExpected=String(form.get("familyThumbnailExpected")||"false")==="true";
  if(thumbnailExpected&&(!thumbnailFile||typeof thumbnailFile.arrayBuffer!=="function"||!thumbnailFile.size)) throw new Error("The selected product thumbnail did not reach the server. Please choose it again and retry.");
  let thumbnailBytes=null,thumbnailType=null;
  if(thumbnailFile&&typeof thumbnailFile.arrayBuffer==="function"&&thumbnailFile.size){
    if(thumbnailFile.size>MAX_IMAGE_BYTES) throw new Error("Product thumbnail is too large. Please use an image under 1.2 MB.");
    if(!["image/jpeg","image/png","image/webp"].includes(thumbnailFile.type)) throw new Error("Use JPG, PNG or WebP for the product thumbnail.");
    thumbnailBytes=await thumbnailFile.arrayBuffer();thumbnailType=thumbnailFile.type;
  }
  const oldFamilyImage=await db.prepare("SELECT thumbnail,thumbnail_type,video,video_type,video_url,video_file_id,video_poster,video_poster_type FROM store_product_families WHERE id=?").bind(familyId).first();
  if(!thumbnailBytes&&oldFamilyImage?.thumbnail){thumbnailBytes=oldFamilyImage.thumbnail;thumbnailType=oldFamilyImage.thumbnail_type;}
  const videoExpected=String(form.get("familyVideoExpected")||"false")==="true";
  const removeVideo=String(form.get("familyVideoRemove")||"false")==="true";
  const videoUrl=String(form.get("familyVideoUrl")||"").trim();
  const videoFileId=String(form.get("familyVideoFileId")||"").trim();
  const posterFile=form.get("familyVideoPoster");
  const posterExpected=String(form.get("familyVideoPosterExpected")||"false")==="true";
  if(videoExpected){
    if(!videoUrl||!videoFileId) throw new Error("The product video was not uploaded to ImageKit. Please upload it again.");
    let parsed;try{parsed=new URL(videoUrl);}catch(_){throw new Error("The ImageKit video URL is invalid.");}
    if(parsed.protocol!=="https:"||(parsed.hostname!=="imagekit.io"&&!parsed.hostname.endsWith(".imagekit.io"))) throw new Error("The product video must be hosted securely on ImageKit.");
  }
  if(posterExpected&&(!posterFile||typeof posterFile.arrayBuffer!=="function"||!posterFile.size)) throw new Error("The selected video thumbnail did not reach the server. Please capture the frame again and retry.");
  let videoBytes=null,videoType=null;
  if(!videoExpected&&!removeVideo&&!oldFamilyImage?.video_url&&oldFamilyImage?.video){videoBytes=oldFamilyImage.video;videoType=oldFamilyImage.video_type;}
  const savedVideoUrl=videoExpected?videoUrl:(removeVideo?null:(oldFamilyImage?.video_url||null));
  const savedVideoFileId=videoExpected?videoFileId:(removeVideo?null:(oldFamilyImage?.video_file_id||null));
  let posterBytes=null,posterType=null;
  if(posterFile&&typeof posterFile.arrayBuffer==="function"&&posterFile.size){
    if(posterFile.size>MAX_IMAGE_BYTES) throw new Error("Video thumbnail is too large. Please capture a smaller frame.");
    if(!["image/jpeg","image/png","image/webp"].includes(posterFile.type)) throw new Error("Video thumbnail must be JPG, PNG or WebP.");
    posterBytes=await posterFile.arrayBuffer();posterType=posterFile.type;
  } else if(!videoExpected&&!removeVideo&&oldFamilyImage?.video_poster){posterBytes=oldFamilyImage.video_poster;posterType=oldFamilyImage.video_poster_type;}
  if((videoExpected||videoBytes)&&!posterBytes) throw new Error("Please scrub to a good moment in the video and click Capture this frame for the video thumbnail.");
  await db.prepare("INSERT INTO store_product_families (id,data,thumbnail,thumbnail_type,video,video_type,video_url,video_file_id,video_poster,video_poster_type,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET data=excluded.data,thumbnail=COALESCE(excluded.thumbnail,store_product_families.thumbnail),thumbnail_type=COALESCE(excluded.thumbnail_type,store_product_families.thumbnail_type),video=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video,store_product_families.video) END,video_type=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video_type,store_product_families.video_type) END,video_url=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video_url,store_product_families.video_url) END,video_file_id=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video_file_id,store_product_families.video_file_id) END,video_poster=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video_poster,store_product_families.video_poster) END,video_poster_type=CASE WHEN ?=1 THEN NULL ELSE COALESCE(excluded.video_poster_type,store_product_families.video_poster_type) END,updated_at=CURRENT_TIMESTAMP").bind(familyId,JSON.stringify(family),thumbnailBytes,thumbnailType,videoBytes,videoType,savedVideoUrl,savedVideoFileId,posterBytes,posterType,(removeVideo||videoExpected)?1:0,(removeVideo||videoExpected)?1:0,removeVideo?1:0,removeVideo?1:0,removeVideo?1:0,removeVideo?1:0).run();
  const keep=[];
  let imagesSaved=thumbnailFile&&typeof thumbnailFile.arrayBuffer==="function"&&thumbnailFile.size?1:0;
  let videosSaved=videoExpected?1:0;
  let videoPostersSaved=posterFile&&typeof posterFile.arrayBuffer==="function"&&posterFile.size?1:0;
  if(videoExpected){const saved=await db.prepare("SELECT video_url,video_file_id FROM store_product_families WHERE id=?").bind(familyId).first();if(saved?.video_url!==videoUrl||saved?.video_file_id!==videoFileId)throw new Error("The ImageKit video reference could not be confirmed in the catalogue. Please try again.");}
  if(posterBytes){const saved=await db.prepare("SELECT length(video_poster) AS poster_bytes FROM store_product_families WHERE id=?").bind(familyId).first();if(!saved||Number(saved.poster_bytes)!==posterBytes.byteLength)throw new Error("The video thumbnail could not be confirmed in storage. Please try again.");}
  if(thumbnailBytes){const saved=await db.prepare("SELECT length(thumbnail) AS image_bytes FROM store_product_families WHERE id=?").bind(familyId).first();if(!saved||Number(saved.image_bytes)!==thumbnailBytes.byteLength)throw new Error("The product thumbnail could not be confirmed in storage. Please try again.");}
  for(let i=0;i<variants.length;i++){
    const v=variants[i];
    const file=form.get("variantImage_"+i);
    const thumbnailFile=form.get("variantThumbnail_"+i);
    let bytes=null,type=null,thumbnailBytes=null,thumbnailType=null;
    if(v.thumbnailExpected && (!thumbnailFile || typeof thumbnailFile.arrayBuffer!=="function" || !thumbnailFile.size)) throw new Error("The selected thumbnail did not reach the server. Please choose it again and retry.");
    if(thumbnailFile && typeof thumbnailFile.arrayBuffer==="function" && thumbnailFile.size){
      if(thumbnailFile.size>MAX_IMAGE_BYTES) throw new Error("Thumbnail is too large. Please use an image under 1.2 MB.");
      if(!["image/jpeg","image/png","image/webp"].includes(thumbnailFile.type)) throw new Error("Use JPG, PNG or WebP thumbnails.");
      thumbnailBytes=await thumbnailFile.arrayBuffer();thumbnailType=thumbnailFile.type;
    }
    if(v.imageExpected && (!file || typeof file.arrayBuffer!=="function" || !file.size)) throw new Error("The selected photo did not reach the server. Please choose the photo again and retry.");
    if(file && typeof file.arrayBuffer==="function" && file.size){
      if(file.size>MAX_IMAGE_BYTES) throw new Error("Variant image is too large. Please use an image under 1.2 MB.");
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Use JPG, PNG or WebP images.");
      bytes=await file.arrayBuffer(); type=file.type;
    }
    const old=await db.prepare("SELECT image,image_type,thumbnail,thumbnail_type FROM store_product_variants WHERE id=?").bind(v.id).first();
    if(!bytes && old?.image){bytes=old.image;type=old.image_type;}
    if(!thumbnailBytes && old?.thumbnail){thumbnailBytes=old.thumbnail;thumbnailType=old.thumbnail_type;}
    await db.prepare("INSERT INTO store_product_variants (id,family_id,data,image,image_type,thumbnail,thumbnail_type,updated_at) VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET family_id=excluded.family_id,data=excluded.data,image=COALESCE(excluded.image,store_product_variants.image),image_type=COALESCE(excluded.image_type,store_product_variants.image_type),thumbnail=COALESCE(excluded.thumbnail,store_product_variants.thumbnail),thumbnail_type=COALESCE(excluded.thumbnail_type,store_product_variants.thumbnail_type),updated_at=CURRENT_TIMESTAMP")
      .bind(v.id,familyId,JSON.stringify(v),bytes,type,thumbnailBytes,thumbnailType).run();
    if(bytes){
      const saved=await db.prepare("SELECT length(image) AS image_bytes FROM store_product_variants WHERE id=?").bind(v.id).first();
      if(!saved || Number(saved.image_bytes)!==bytes.byteLength) throw new Error("The product details were received, but the photo could not be confirmed in storage. Please try a smaller JPG image.");
      if(file && typeof file.arrayBuffer==="function" && file.size) imagesSaved++;
    }
    if(thumbnailBytes){
      const savedThumbnail=await db.prepare("SELECT length(thumbnail) AS image_bytes FROM store_product_variants WHERE id=?").bind(v.id).first();
      if(!savedThumbnail || Number(savedThumbnail.image_bytes)!==thumbnailBytes.byteLength) throw new Error("The thumbnail could not be confirmed in storage. Please try again.");
      if(thumbnailFile && typeof thumbnailFile.arrayBuffer==="function" && thumbnailFile.size) imagesSaved++;
    }
    const removeIds=JSON.parse(String(form.get("removeGallery_"+i)||"[]"));
    if(!Array.isArray(removeIds)) throw new Error("Gallery photo selection is invalid.");
    for(const imageId of removeIds) await db.prepare("DELETE FROM store_variant_gallery_images WHERE id=? AND variant_id=?").bind(String(imageId),v.id).run();
    const extraFiles=form.getAll("variantImages_"+i).filter(file=>file && typeof file.arrayBuffer==="function" && file.size);
    const sortRow=await db.prepare("SELECT COALESCE(MAX(sort_order),0) AS max_order FROM store_variant_gallery_images WHERE variant_id=?").bind(v.id).first();
    let sortOrder=Number(sortRow?.max_order||0);
    for(const photo of extraFiles) {
      if(photo.size>MAX_IMAGE_BYTES) throw new Error("A gallery photo is too large. Please use images under 1.2 MB each.");
      if(!["image/jpeg","image/png","image/webp"].includes(photo.type)) throw new Error("Use JPG, PNG or WebP gallery photos.");
      const photoBytes=await photo.arrayBuffer(),photoId=crypto.randomUUID();
      await db.prepare("INSERT INTO store_variant_gallery_images (id,variant_id,sort_order,image,image_type) VALUES (?,?,?,?,?)").bind(photoId,v.id,++sortOrder,photoBytes,photo.type).run();
      const check=await db.prepare("SELECT length(image) AS image_bytes FROM store_variant_gallery_images WHERE id=?").bind(photoId).first();
      if(!check || Number(check.image_bytes)!==photoBytes.byteLength) throw new Error("A gallery photo could not be confirmed in storage. Please retry.");
      imagesSaved++;
    }
    keep.push(v.id);
  }
  const all=await db.prepare("SELECT id FROM store_product_variants WHERE family_id=?").bind(familyId).all();
  for(const row of all.results) if(!keep.includes(row.id)) {
    await db.prepare("DELETE FROM store_variant_gallery_images WHERE variant_id=?").bind(row.id).run();
    await db.prepare("DELETE FROM store_product_variants WHERE id=?").bind(row.id).run();
  }
  return {id:familyId,imagesSaved,videosSaved,videoPostersSaved};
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

        if (url.pathname === "/api/admin/imagekit-auth" && request.method === "GET") {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if(!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          if(!env.IMAGEKIT_PRIVATE_KEY||!env.IMAGEKIT_PUBLIC_KEY) return json({error:"ImageKit keys are not configured. Add IMAGEKIT_PRIVATE_KEY and IMAGEKIT_PUBLIC_KEY to Production secrets."},503);
          const token=crypto.randomUUID();
          const expire=Math.floor(Date.now()/1000)+30*60;
          const signature=await imageKitSignature(token+expire,env.IMAGEKIT_PRIVATE_KEY);
          return json({token,expire,signature,publicKey:env.IMAGEKIT_PUBLIC_KEY},200,{"Cache-Control":"no-store"});
        }


        if (url.pathname === "/api/admin/phone-catalogue" && request.method === "GET") {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          const [brands,series,models]=await Promise.all([
            env.DB.prepare("SELECT id,name FROM store_phone_brands ORDER BY name COLLATE NOCASE").all(),
            env.DB.prepare("SELECT id,brand_id,name FROM store_phone_series ORDER BY name COLLATE NOCASE").all(),
            env.DB.prepare("SELECT id,brand_id,series_id,name FROM store_phone_models ORDER BY name COLLATE NOCASE").all()
          ]);
          return json({brands:brands.results,series:series.results,models:models.results},200,{"Cache-Control":"no-store"});
        }
        if (url.pathname === "/api/admin/phone-catalogue" && request.method === "POST") {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if(!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const body=await request.json(),type=String(body.type||""),name=String(body.name||"").trim();
          if(!name||name.length>80) return json({error:"Enter a name up to 80 characters."},400);
          const key=name.toLowerCase().replace(/[^a-z0-9]/g,"");
          if(!key) return json({error:"Enter a valid name."},400);
          if(type==="brand"){
            const id="brand-"+slug(name);
            await env.DB.prepare("INSERT OR IGNORE INTO store_phone_brands (id,name,name_key) VALUES (?,?,?)").bind(id,name,key).run();
            const row=await env.DB.prepare("SELECT id,name FROM store_phone_brands WHERE name_key=?").bind(key).first();
            return json({ok:true,item:row,duplicate:row?.name!==name});
          }
          if(type==="series"){
            const brandId=String(body.brandId||"");
            const brand=await env.DB.prepare("SELECT id FROM store_phone_brands WHERE id=?").bind(brandId).first();
            if(!brand)return json({error:"Select a valid brand first."},400);
            const id="series-"+slug(brandId+"-"+name);
            await env.DB.prepare("INSERT OR IGNORE INTO store_phone_series (id,brand_id,name,name_key) VALUES (?,?,?,?)").bind(id,brandId,name,key).run();
            const row=await env.DB.prepare("SELECT id,brand_id,name FROM store_phone_series WHERE brand_id=? AND name_key=?").bind(brandId,key).first();
            return json({ok:true,item:row});
          }
          if(type==="model"){
            const brandId=String(body.brandId||""),seriesId=String(body.seriesId||"")||null;
            const brand=await env.DB.prepare("SELECT id FROM store_phone_brands WHERE id=?").bind(brandId).first();
            if(!brand)return json({error:"Select a valid brand first."},400);
            if(seriesId){const series=await env.DB.prepare("SELECT id,brand_id FROM store_phone_series WHERE id=?").bind(seriesId).first();if(!series||series.brand_id!==brandId)return json({error:"Select a series belonging to this brand."},400);}
            let row=await env.DB.prepare("SELECT id,brand_id,series_id,name FROM store_phone_models WHERE brand_id=? AND name_key=?").bind(brandId,key).first();
            if(row){
              if(seriesId&&!row.series_id){
                await env.DB.prepare("UPDATE store_phone_models SET series_id=? WHERE id=? AND series_id IS NULL").bind(seriesId,row.id).run();
                row=await env.DB.prepare("SELECT id,brand_id,series_id,name FROM store_phone_models WHERE id=?").bind(row.id).first();
              } else if(seriesId&&row.series_id!==seriesId) {
                return json({error:"This phone model is already assigned to another series. Select it under its existing series instead."},409);
              } else if(!seriesId&&row.series_id) {
                return json({error:"This phone model is already assigned to a series. Select that series to use it."},409);
              }
              return json({ok:true,item:row,existing:true});
            }
            const id="model-"+slug(brandId+"-"+name);
            await env.DB.prepare("INSERT INTO store_phone_models (id,brand_id,series_id,name,name_key) VALUES (?,?,?,?,?)").bind(id,brandId,seriesId,name,key).run();
            row=await env.DB.prepare("SELECT id,brand_id,series_id,name FROM store_phone_models WHERE id=?").bind(id).first();
            return json({ok:true,item:row});
          }
          return json({error:"Unknown catalogue entry type."},400);
        }

        // New family-and-variant catalogue API.
        if (url.pathname === "/api/products" && request.method === "GET") {
          return json({products:await readFamilies(env.DB,true)},200,{"Cache-Control":"no-store"});
        }
        if (url.pathname.startsWith("/api/variant-gallery-image/") && request.method === "GET") {
          const id=decodeURIComponent(url.pathname.slice("/api/variant-gallery-image/".length));
          const row=await env.DB.prepare("SELECT image,image_type FROM store_variant_gallery_images WHERE id=?").bind(id).first();
          if(!row?.image) return new Response("Not found",{status:404});
          return new Response(new Uint8Array(row.image),{headers:{"Content-Type":row.image_type||"image/jpeg","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"}});
        }
        if (url.pathname.startsWith("/api/family-video/") && (request.method === "GET" || request.method === "HEAD")) {
          const id=decodeURIComponent(url.pathname.slice("/api/family-video/".length));
          const row=await env.DB.prepare("SELECT video,video_type,video_url FROM store_product_families WHERE id=?").bind(id).first();
          if(!row || (!row.video && !row.video_url)) return new Response("Not found",{status:404});
          // Route every video through this endpoint so old D1 videos and newer ImageKit videos
          // share one seek-capable URL. Forward byte-range requests to ImageKit when applicable.
          if(row.video_url){
            const upstreamHeaders=new Headers();
            const range=request.headers.get("Range");
            const ifRange=request.headers.get("If-Range");
            if(range)upstreamHeaders.set("Range",range);
            if(ifRange)upstreamHeaders.set("If-Range",ifRange);
            const upstream=await fetch(row.video_url,{method:request.method,headers:upstreamHeaders,redirect:"follow"});
            const headers=new Headers();
            for(const name of ["content-type","content-length","content-range","accept-ranges","etag","last-modified"]) {
              const value=upstream.headers.get(name);
              if(value)headers.set(name,value);
            }
            headers.set("Content-Type",headers.get("Content-Type")||"video/mp4");
            headers.set("Accept-Ranges","bytes");
            headers.set("Cache-Control","no-store");
            headers.set("X-Content-Type-Options","nosniff");
            return new Response(request.method==="HEAD"?null:upstream.body,{status:upstream.status,statusText:upstream.statusText,headers});
          }
          const bytes=new Uint8Array(row.video);
          const total=bytes.byteLength;
          const headers={"Content-Type":row.video_type||"video/mp4","Accept-Ranges":"bytes","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
          if(request.method==="HEAD"){
            headers["Content-Length"]=String(total);
            return new Response(null,{status:200,headers});
          }
          const range=request.headers.get("Range");
          if(!range){
            headers["Content-Length"]=String(total);
            return new Response(bytes,{status:200,headers});
          }
          const match=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
          if(!match || (!match[1]&&!match[2])){
            headers["Content-Range"]=`bytes */${total}`;
            return new Response(null,{status:416,headers});
          }
          let start,end;
          if(!match[1]){
            const suffix=Number(match[2]);
            if(!Number.isSafeInteger(suffix)||suffix<=0){headers["Content-Range"]=`bytes */${total}`;return new Response(null,{status:416,headers});}
            start=Math.max(0,total-suffix);end=total-1;
          }else{
            start=Number(match[1]);end=match[2]?Number(match[2]):total-1;
            if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=total||end<start){headers["Content-Range"]=`bytes */${total}`;return new Response(null,{status:416,headers});}
            end=Math.min(end,total-1);
          }
          const chunk=bytes.subarray(start,end+1);
          headers["Content-Range"]=`bytes ${start}-${end}/${total}`;
          headers["Content-Length"]=String(chunk.byteLength);
          return new Response(chunk,{status:206,headers});
        }
        if (url.pathname.startsWith("/api/family-video-poster/") && request.method === "GET") {
          const id=decodeURIComponent(url.pathname.slice("/api/family-video-poster/".length));
          const row=await env.DB.prepare("SELECT video_poster,video_poster_type FROM store_product_families WHERE id=?").bind(id).first();
          if(!row?.video_poster) return new Response("Not found",{status:404});
          return new Response(new Uint8Array(row.video_poster),{headers:{"Content-Type":row.video_poster_type||"image/jpeg","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
        }
        if (url.pathname.startsWith("/api/family-thumbnail-image/") && request.method === "GET") {
          const id=decodeURIComponent(url.pathname.slice("/api/family-thumbnail-image/".length));
          const row=await env.DB.prepare("SELECT thumbnail,thumbnail_type FROM store_product_families WHERE id=?").bind(id).first();
          if(!row?.thumbnail) return new Response("Not found",{status:404});
          return new Response(new Uint8Array(row.thumbnail),{headers:{"Content-Type":row.thumbnail_type||"image/jpeg","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
        }
        if (url.pathname.startsWith("/api/variant-thumbnail-image/") && request.method === "GET") {
          const id=decodeURIComponent(url.pathname.slice("/api/variant-thumbnail-image/".length));
          const row=await env.DB.prepare("SELECT thumbnail,thumbnail_type FROM store_product_variants WHERE id=?").bind(id).first();
          if(!row?.thumbnail) return new Response("Not found",{status:404});
          return new Response(new Uint8Array(row.thumbnail),{headers:{"Content-Type":row.thumbnail_type||"image/jpeg","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
        }
        if (url.pathname.startsWith("/api/variant-image/") && request.method === "GET") {
          const id=decodeURIComponent(url.pathname.slice("/api/variant-image/".length));
          const row=await env.DB.prepare("SELECT image,image_type FROM store_product_variants WHERE id=?").bind(id).first();
          if(!row?.image) return new Response("Not found",{status:404});
          const imageBytes = new Uint8Array(row.image);
          return new Response(imageBytes,{headers:{"Content-Type":row.image_type||"image/jpeg","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
        }
        if (url.pathname === "/api/admin/products" && request.method === "GET") {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          return json({products:await readFamilies(env.DB,false)},200,{"Cache-Control":"no-store"});
        }
        if (url.pathname === "/api/admin/products" && request.method === "POST") {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if(!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const form=await request.formData();
          const saved=await saveFamily(env.DB,form);
          return json({ok:true,...saved},201);
        }
        const familyRoute=url.pathname.match(/^\/api\/admin\/products\/([^/]+)$/);
        if(familyRoute) {
          if(!await validSession(request,env)) return json({error:"Please sign in again."},401);
          if(!sameOrigin(request)) return json({error:"Request origin rejected."},403);
          const id=decodeURIComponent(familyRoute[1]);
          const existing=await env.DB.prepare("SELECT id,data FROM store_product_families WHERE id=?").bind(id).first();
          if(!existing) return json({error:"Product family not found."},404);
          if(request.method==="DELETE") {
            await env.DB.prepare("DELETE FROM store_variant_gallery_images WHERE variant_id IN (SELECT id FROM store_product_variants WHERE family_id=?)").bind(id).run();
            await env.DB.prepare("DELETE FROM store_product_variants WHERE family_id=?").bind(id).run();
            await env.DB.prepare("DELETE FROM store_product_families WHERE id=?").bind(id).run();
            return json({ok:true});
          }
          if(request.method==="PATCH") {
            const body=await request.json();
            const family=JSON.parse(existing.data);
            if(typeof body.active==="boolean") family.active=body.active;
            await env.DB.prepare("UPDATE store_product_families SET data=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(family),id).run();
            return json({ok:true});
          }
          if(request.method==="PUT") {
            const form=await request.formData();
            const saved=await saveFamily(env.DB,form,id);
            return json({ok:true,...saved});
          }
        }

        if (url.pathname === "/api/products" && request.method === "GET") {
          const rows = await getProductRows(env.DB,true);
          return json({products:rows.map(publicProduct)},200,{"Cache-Control":"no-store"});
        }

        if (url.pathname.startsWith("/api/product-image/") && request.method === "GET") {
          const id = decodeURIComponent(url.pathname.slice("/api/product-image/".length));
          const row = await env.DB.prepare("SELECT image,image_type FROM store_products WHERE id=?").bind(id).first();
          if (!row?.image) return new Response("Not found",{status:404});
          const imageBytes = new Uint8Array(row.image);
          return new Response(imageBytes,{headers:{"Content-Type":row.image_type || "image/jpeg","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"}});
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
