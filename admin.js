(() => {
"use strict";
const $ = id => document.getElementById(id);
const loginPanel=$("loginPanel"),dashboard=$("dashboard"),productForm=$("productForm");
let products=[],editingId=null,currentFilter="all";
let phoneCatalogue={brands:[],series:[],models:[]};
const money=value=>"৳"+Number(value||0).toLocaleString("en-BD");
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(url,options={}) {
 const response=await fetch(url,{credentials:"same-origin",...options});
 const data=await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(data.error||data.message||"Something went wrong.");
 return data;
}
function showDashboard(){loginPanel.classList.add("hidden");dashboard.classList.remove("hidden");$("logoutButton").classList.remove("hidden");$("adminStatus").textContent="Signed in securely";loadPhoneCatalogue().then(loadProducts).catch(err=>{$("formMessage").textContent=err.message;loadProducts();});}
function showLogin(){dashboard.classList.add("hidden");loginPanel.classList.remove("hidden");$("logoutButton").classList.add("hidden");$("adminStatus").textContent="Secure admin area";}
async function checkSession(){try{const d=await api("/api/admin/session");if(d.authenticated)showDashboard();else showLogin();}catch(e){showLogin();$("loginMessage").textContent=e.message;}}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;$("loginMessage").textContent="Signing in…";try{await api("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("loginPassword").value})});$("loginPassword").value="";$("loginMessage").textContent="";showDashboard();}catch(err){$("loginMessage").textContent=err.message;}finally{b.disabled=false;}});
$("logoutButton").addEventListener("click",async()=>{try{await api("/api/admin/logout",{method:"POST"});}catch(_){}showLogin();});


async function loadPhoneCatalogue(){
 const data=await api("/api/admin/phone-catalogue");
 phoneCatalogue={brands:data.brands||[],series:data.series||[],models:data.models||[]};
 const select=$("productBrand"),current=select.value;
 select.innerHTML='<option value="">Select brand</option>'+phoneCatalogue.brands.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+'</option>').join("");
 if(phoneCatalogue.brands.some(item=>item.id===current))select.value=current;
 [...$("variantRows").children].forEach(group=>populateGroupCatalogue(group,group.querySelector('[data-group-field="series"]').value,group.querySelector('[data-group-field="model"]').value));
}
async function createCatalogueEntry(type,name,brandId="",seriesId=""){
 const result=await api("/api/admin/phone-catalogue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type,name,brandId,seriesId})});
 await loadPhoneCatalogue();
 return result.item;
}
function populateGroupCatalogue(group,seriesId="",modelId=""){
 const brandId=$("productBrand").value,series=group.querySelector('[data-group-field="series"]'),model=group.querySelector('[data-group-field="model"]');
 if(!seriesId&&modelId){const known=phoneCatalogue.models.find(item=>item.id===modelId);if(known)seriesId=known.series_id||"";}
 const seriesOptions=phoneCatalogue.series.filter(item=>item.brand_id===brandId);
 series.innerHTML='<option value="">Unassigned / no series</option>'+seriesOptions.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+'</option>').join("");
 const chosenSeries=seriesOptions.some(item=>item.id===seriesId)?seriesId:"";
 series.value=chosenSeries;
 const models=phoneCatalogue.models.filter(item=>item.brand_id===brandId&&(item.series_id||"")===chosenSeries);
 model.innerHTML='<option value="">Select phone model</option>'+models.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+'</option>').join("");
 if(models.some(item=>item.id===modelId))model.value=modelId;
}
$("productBrand").addEventListener("change",()=>{
 [...$("variantRows").children].forEach(group=>populateGroupCatalogue(group));
});
$("addBrandButton").addEventListener("click",async()=>{
 const name=prompt("Enter the new phone brand name:");
 if(!name||!name.trim())return;
 try{const item=await createCatalogueEntry("brand",name.trim());$("productBrand").value=item.id;[...$("variantRows").children].forEach(group=>populateGroupCatalogue(group));}
 catch(err){alert(err.message);}
});

function needsColour(){return !["Screen Protectors","Camera Protectors"].includes($("productCategory").value);}
let capturedVideoPoster=null;
function clearVideoPosterPreview(){const img=$("familyVideoPosterPreview");img.removeAttribute("src");img.classList.add("hidden");}
function clearFamilyVideoPreview(){const video=$("familyVideoPreview");video.pause();video.removeAttribute("src");video.load();video.classList.add("hidden");$("captureVideoFrame").disabled=true;$("videoSeek").value="0";$("videoSeek").disabled=true;$("videoTime").textContent="0:00 / 0:00";}
function formatVideoTime(seconds){if(!Number.isFinite(seconds)||seconds<0)return "0:00";const whole=Math.floor(seconds),hours=Math.floor(whole/3600),minutes=Math.floor((whole%3600)/60),secs=whole%60;return hours?hours+":"+String(minutes).padStart(2,"0")+":"+String(secs).padStart(2,"0"):minutes+":"+String(secs).padStart(2,"0");}
function updateVideoSeekUI(){const video=$("familyVideoPreview"),seek=$("videoSeek"),duration=video.duration;const valid=Number.isFinite(duration)&&duration>0;seek.disabled=!valid;if(valid)seek.value=String(Math.round((video.currentTime/duration)*1000));$("videoTime").textContent=formatVideoTime(video.currentTime)+" / "+formatVideoTime(duration);}
function enableVideoFrameCapture(){const video=$("familyVideoPreview");$("captureVideoFrame").disabled=!(video.videoWidth&&video.videoHeight);updateVideoSeekUI();}
$("familyVideoPreview").addEventListener("timeupdate",updateVideoSeekUI);
$("familyVideoPreview").addEventListener("durationchange",updateVideoSeekUI);
$("familyVideoPreview").addEventListener("loadeddata",updateVideoSeekUI);
$("videoSeek").addEventListener("input",()=>{const video=$("familyVideoPreview");if(Number.isFinite(video.duration)&&video.duration>0){video.currentTime=(Number($("videoSeek").value)/1000)*video.duration;updateVideoSeekUI();}});
$("familyVideoPreview").addEventListener("loadedmetadata",enableVideoFrameCapture);
$("familyVideoPreview").addEventListener("seeked",enableVideoFrameCapture);
$("familyVideo").addEventListener("change",()=>{const input=$("familyVideo"),file=input.files[0];input._removeVideo=false;capturedVideoPoster=null;clearVideoPosterPreview();if(!file){clearFamilyVideoPreview();return;}if(file.type!=="video/mp4"){ $("formMessage").textContent="Please choose an MP4 video.";input.value="";return;}if(file.size>10*1024*1024){$("formMessage").textContent="Video is too large. Please use an MP4 video no larger than 10 MB.";input.value="";return;}const video=$("familyVideoPreview");video.src=URL.createObjectURL(file);video.classList.remove("hidden");$("videoSeek").value="0";$("videoSeek").disabled=true;$("videoTime").textContent="0:00 / 0:00";$("removeFamilyVideo").classList.add("hidden");$("videoFrameHelp").textContent="Play or scrub the video to the moment you like, pause, then capture that frame.";});
$("captureVideoFrame").addEventListener("click",async()=>{
 const video=$("familyVideoPreview"),button=$("captureVideoFrame");
 button.disabled=true;$("formMessage").textContent="Preparing the selected video frame…";
 try{
  if(!video.videoWidth||!video.videoHeight||video.readyState<2){
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("The video frame is not ready yet. Play the video briefly, pause on the frame you want, and try again.")),10000);
    video.addEventListener("loadeddata",()=>{clearTimeout(timer);resolve();},{once:true});
    video.addEventListener("error",()=>{clearTimeout(timer);reject(new Error("The video could not be decoded. Please choose another MP4 file."));},{once:true});
   });
  }
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!video.videoWidth||!video.videoHeight)throw new Error("No video frame is available yet. Play the video briefly, pause, and try again.");
  const scale=Math.min(1,1280/video.videoWidth),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
  const context=canvas.getContext("2d");
  if(!context)throw new Error("Your browser could not prepare the thumbnail. Please reload the admin page and try again.");
  context.drawImage(video,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.88));
  if(!blob)throw new Error("The browser could not create the thumbnail image. Please try another frame.");
  capturedVideoPoster=new File([blob],"video-thumbnail.jpg",{type:"image/jpeg"});
  const preview=$("familyVideoPosterPreview");
  if(preview._objectUrl)URL.revokeObjectURL(preview._objectUrl);
  preview._objectUrl=URL.createObjectURL(blob);preview.src=preview._objectUrl;preview.classList.remove("hidden");
  $("videoFrameHelp").textContent="Thumbnail selected. You can move to another frame and capture again.";
  $("formMessage").textContent="Video thumbnail frame captured successfully.";
 }catch(error){
  $("formMessage").textContent=error.message||"Could not capture this frame. Please try another moment.";
 }finally{
  button.disabled=!(video.videoWidth&&video.videoHeight);
 }
});
$("removeFamilyVideo").addEventListener("click",()=>{const input=$("familyVideo");input.value="";input._removeVideo=true;capturedVideoPoster=null;clearFamilyVideoPreview();clearVideoPosterPreview();$("removeFamilyVideo").classList.add("hidden");$("formMessage").textContent="Existing video and its thumbnail will be removed when you save this product.";});
$("familyThumbnail").addEventListener("change",async()=>{const input=$("familyThumbnail"),file=input.files[0];if(!file)return;try{const compressed=await compressImage(file);input._compressedFile=compressed;$("familyThumbnailPreview").src=URL.createObjectURL(compressed);$("familyThumbnailPreview").classList.remove("hidden");}catch(err){$("formMessage").textContent=err.message;input.value="";input._compressedFile=null;}});
function updateModelSummary(group){
 const modelSelect=group.querySelector('[data-group-field="model"]');
 const modelName=modelSelect.selectedOptions[0]?.textContent||"Phone model not selected";
 const rows=[...group.querySelector("[data-colour-rows]").children];
 const prices=rows.map(row=>Number(row.querySelector('[data-field="price"]').value)||0).filter(Boolean);
 const stockValues=rows.map(row=>row.querySelector('[data-field="stock"]').value);
 const stock=stockValues.every(value=>value==="")?"Not set":stockValues.reduce((sum,value)=>sum+(value===""?0:Number(value)),0);
 group.querySelector("[data-model-summary]").textContent=rows.length?(modelName+" · From "+money(Math.min(...prices))+" · Stock "+stock):modelName;
}
function updateVariantCategoryUI(){
 const colourRequired=needsColour();
 $("variantHeadingTitle").textContent="Compatible phone models";
 $("variantHeadingHelp").textContent=colourRequired?"Add each compatible model once. Manage its colours, prices, stock and photos separately.":"Add each compatible phone model once. Set its price, stock and photos; colours are not needed for protectors.";
 $("addVariantButton").textContent="＋ Add phone model";
 [...$("variantRows").children].forEach(group=>{
  group.querySelector("[data-add-colour]").classList.toggle("hidden",!colourRequired);
  const rows=[...group.querySelector("[data-colour-rows]").children];
  if(!colourRequired)rows.slice(1).forEach(row=>row.remove());
  rows.slice(0,1).forEach(row=>{
   const label=row.querySelector("[data-colour-label]"),input=row.querySelector('[data-field="colour"]');
   label.classList.toggle("hidden",!colourRequired);input.required=colourRequired;
   if(!colourRequired)input.value="";
   row.querySelector("[data-remove-variant]").textContent=colourRequired?"Remove colour":"Remove model details";
  });
  updateModelSummary(group);
 });
}
function attachVariantRowEvents(row,group){
 row.querySelector("[data-remove-variant]").addEventListener("click",()=>{
  row.remove();if(!group.querySelector("[data-colour-rows]").children.length)addVariantRow(group);updateModelSummary(group);
 });
 row.querySelectorAll('[data-field="price"],[data-field="stock"]').forEach(input=>input.addEventListener("input",()=>updateModelSummary(group)));
 const extraFiles=row.querySelector('[data-field="images"]');
 extraFiles.addEventListener("change",()=>{
  const gallery=row.querySelector('[data-field="gallery"]');gallery.querySelectorAll(".gallery-new").forEach(el=>el.remove());
  extraFiles._compressionPromise=(async()=>{
   try{extraFiles._compressedFiles=[];for(const photo of [...extraFiles.files]){const compressed=await compressImage(photo);extraFiles._compressedFiles.push(compressed);const item=document.createElement("span");item.className="gallery-new";item.textContent=photo.name+" ✓";gallery.appendChild(item);}}
   catch(err){$("formMessage").textContent=err.message;extraFiles.value="";extraFiles._compressedFiles=[];}
  })();
 });
 const file=row.querySelector('[data-field="image"]');
 file.addEventListener("change",async()=>{
  const selected=file.files[0];if(!selected)return;
  try{const compressed=await compressImage(selected);file._compressedFile=compressed;const preview=row.querySelector('[data-field="preview"]');preview.src=URL.createObjectURL(compressed);preview.classList.remove("hidden");}
  catch(err){$("formMessage").textContent=err.message;file.value="";}
 });
}
function addVariantRow(group,v={}){
 const row=$("variantTemplate").content.firstElementChild.cloneNode(true);
 row.dataset.imageProductId=v.imageProductId||"";row.dataset.legacyImage=v.legacyImage||"";
 const set=(field,value)=>{const el=row.querySelector('[data-field="'+field+'"]');if(el&&value!==undefined&&value!==null)el.value=value;};
 set("id",v.id||"");set("colour",v.colour||"");set("price",v.price??850);set("regularPrice",v.regularPrice??1150);set("stock",v.stock);set("sku",v.sku||"");
 row.querySelector('[data-field="active"]').checked=v.active!==false;
 const preview=row.querySelector('[data-field="preview"]');if(v.image){preview.src=v.image;preview.classList.remove("hidden");}
 const gallery=row.querySelector('[data-field="gallery"]');
 (v.gallery||[]).filter(photo=>!photo.primary).forEach(photo=>{const item=document.createElement("label");item.className="gallery-existing";item.innerHTML='<img src="'+esc(photo.url)+'" alt="Additional product photo"><span><input type="checkbox" data-remove-gallery="'+esc(photo.id)+'"> Remove</span>';gallery.appendChild(item);});
 attachVariantRowEvents(row,group);group.querySelector("[data-colour-rows]").appendChild(row);updateVariantCategoryUI();
}
function addModelGroup(modelId="",seriesId="",variants=[]){
 const group=$("modelGroupTemplate").content.firstElementChild.cloneNode(true);
 populateGroupCatalogue(group,seriesId,modelId);
 group.querySelector("[data-group-field='series']").addEventListener("change",()=>populateGroupCatalogue(group,group.querySelector("[data-group-field='series']").value,""));
 group.querySelector("[data-group-field='model']").addEventListener("change",()=>updateModelSummary(group));
 group.querySelector("[data-add-series]").addEventListener("click",async()=>{
  const brandId=$("productBrand").value;if(!brandId){alert("Select a brand first.");return;}
  const name=prompt("Enter the new series name:");if(!name||!name.trim())return;
  try{const item=await createCatalogueEntry("series",name.trim(),brandId);populateGroupCatalogue(group,item.id,"");group.querySelector("[data-group-field='series']").value=item.id;}catch(err){alert(err.message);}
 });
 group.querySelector("[data-add-model]").addEventListener("click",async()=>{
  const brandId=$("productBrand").value,seriesId=group.querySelector("[data-group-field='series']").value||"";
  if(!brandId){alert("Select a brand first.");return;}
  const name=prompt("Enter the exact phone model name:");if(!name||!name.trim())return;
  try{const item=await createCatalogueEntry("model",name.trim(),brandId,seriesId);populateGroupCatalogue(group,seriesId,item.id);}catch(err){alert(err.message);}
 });
 group.querySelector("[data-toggle-details]").addEventListener("click",event=>{
  const details=group.querySelector("[data-colour-rows]");
  details.classList.toggle("hidden");
  event.currentTarget.textContent=details.classList.contains("hidden")?"Manage details":"Hide details";
 });
 group.querySelector("[data-add-colour]").addEventListener("click",()=>addVariantRow(group));
 group.querySelector("[data-remove-model]").addEventListener("click",()=>{group.remove();if(!$("variantRows").children.length)addModelGroup();});
 $("variantRows").appendChild(group);
 if(variants.length)variants.forEach(v=>addVariantRow(group,v));else addVariantRow(group);
 const details=group.querySelector("[data-colour-rows]");
 details.classList.add("hidden");
 group.querySelector("[data-toggle-details]").textContent="Manage details";
 updateVariantCategoryUI();return group;
}
function resetEditor(){
 editingId=null;productForm.reset();$("productId").value="";$("productActive").checked=true;
 $("editorTitle").textContent="Add a product family";$("saveButton").textContent="Save product family";$("formMessage").textContent="";
 $("variantRows").innerHTML="";$("familyThumbnail").value="";$("familyThumbnail")._compressedFile=null;
 $("familyThumbnailPreview").removeAttribute("src");$("familyThumbnailPreview").classList.add("hidden");
 $("familyVideo").value="";$("familyVideo")._removeVideo=false;capturedVideoPoster=null;clearFamilyVideoPreview();clearVideoPosterPreview();
 $("removeFamilyVideo").classList.add("hidden");$("videoFrameHelp").textContent="Choose a video, move its timeline to your favourite moment, then capture that frame.";
 addModelGroup();updateVariantCategoryUI();
}
function openEditor(p=null){
 resetEditor();editingId=p?.id||null;
 if(p){
  $("editorTitle").textContent="Edit product family";$("saveButton").textContent="Update product family";
  $("productId").value=p.id;$("productName").value=p.name||"";$("productCategory").value=p.category||"Phone Covers";
  $("productBrand").value=p.brandId||"";$("productTag").value=p.tag||"";$("productDescription").value=p.description||"";
  $("productActive").checked=p.active!==false;$("variantRows").innerHTML="";
  const existingThumbnail=p.thumbnail||(p.variants||[]).find(v=>v.thumbnail)?.thumbnail;
  if(existingThumbnail){$("familyThumbnailPreview").src=existingThumbnail;$("familyThumbnailPreview").classList.remove("hidden");}
  if(p.video){
   $("familyVideoPreview").src=p.video;$("familyVideoPreview").classList.remove("hidden");$("videoSeek").value="0";$("videoSeek").disabled=true;
   $("videoTime").textContent="Loading video duration…";$("removeFamilyVideo").classList.remove("hidden");
   if(p.videoPoster){$("familyVideoPosterPreview").src=p.videoPoster;$("familyVideoPosterPreview").classList.remove("hidden");}
   $("videoFrameHelp").textContent="To change the thumbnail, scrub to another moment and capture that frame.";
  }
  const grouped=new Map();
  (p.variants||[]).forEach(v=>{const key=v.modelId||v.model;if(!grouped.has(key))grouped.set(key,{modelId:v.modelId||"",seriesId:v.seriesId||"",variants:[]});grouped.get(key).variants.push(v);});
  grouped.forEach(group=>addModelGroup(group.modelId,group.seriesId,group.variants));
 }
 $("editor").classList.remove("hidden");$("editor").scrollIntoView({behavior:"smooth",block:"start"});
}
$("productCategory").addEventListener("change",updateVariantCategoryUI);
$("newProductButton").addEventListener("click",()=>openEditor());
$("addVariantButton").addEventListener("click",()=>addModelGroup());
$("cancelEdit").addEventListener("click",()=>$("editor").classList.add("hidden"));
$("cancelEditBottom").addEventListener("click",()=>$("editor").classList.add("hidden"));

async function uploadVideoToImageKit(file){
 const auth=await api("/api/admin/imagekit-auth");
 const body=new FormData();
 body.set("file",file,file.name);
 body.set("fileName","syndee-product-video-"+Date.now()+".mp4");
 body.set("publicKey",auth.publicKey);
 body.set("token",auth.token);
 body.set("expire",String(auth.expire));
 body.set("signature",auth.signature);
 body.set("useUniqueFileName","true");
 body.set("folder","syndee-cover-house/videos");
 const response=await fetch("https://upload.imagekit.io/api/v1/files/upload",{method:"POST",body});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.url||!result.fileId)throw new Error(result.message||result.help||"ImageKit could not upload the product video. Please try again.");
 return {url:result.url,fileId:result.fileId};
}
async function compressImage(file){
 if(!file.type.startsWith("image/"))throw new Error("Please choose an image.");
 const image=await createImageBitmap(file),maxSide=1400,scale=Math.min(1,maxSide/Math.max(image.width,image.height));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 const context=canvas.getContext("2d");context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);image.close();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.82));
 if(!blob||blob.size>1200000)throw new Error("Image is too large after compression.");
 return new File([blob],file.name.replace(/\.[^.]+$/,"")+".jpg",{type:"image/jpeg"});
}

productForm.addEventListener("submit",async e=>{
 e.preventDefault();const button=$("saveButton");button.disabled=true;$("formMessage").textContent="Saving product family and variants…";
 try{
  const groups=[...$("variantRows").children],variants=[];
  if(!groups.length)throw new Error("Add at least one compatible phone model.");
  const form=new FormData();
  form.set("name",$("productName").value.trim());form.set("category",$("productCategory").value);form.set("brandId",$("productBrand").value);
  form.set("tag",$("productTag").value.trim());form.set("description",$("productDescription").value.trim());form.set("active",$("productActive").checked?"true":"false");
  let variantIndex=0;
  for(const group of groups){
   const modelId=group.querySelector('[data-group-field="model"]').value;
   if(!modelId)throw new Error("Select a phone model for every model row.");
   const rows=[...group.querySelector("[data-colour-rows]").children];
   if(!rows.length)throw new Error("Add at least one colour or model detail row.");
   for(const row of rows){
    const get=field=>row.querySelector('[data-field="'+field+'"]');
    const stock=get("stock").value,colour=needsColour()?get("colour").value.trim():"";
    const imageInput=get("image"),file=imageInput._compressedFile||imageInput.files[0];
    await get("images")._compressionPromise;
    const extraFiles=get("images")._compressedFiles||[...get("images").files];
    const removeGallery=[...row.querySelectorAll("[data-remove-gallery]:checked")].map(el=>el.dataset.removeGallery);
    const variant={id:get("id").value||undefined,modelId,colour,price:get("price").value,regularPrice:get("regularPrice").value,
     stock:stock===""?null:Number(stock),sku:get("sku").value.trim(),active:get("active").checked,
     imageProductId:row.dataset.imageProductId||null,legacyImage:row.dataset.legacyImage||"",imageExpected:Boolean(file)};
    if(needsColour()&&!variant.colour)throw new Error("Every phone cover colour row needs a colour.");
    variants.push(variant);
    if(file)form.set("variantImage_"+variantIndex,file,file.name);
    extraFiles.forEach(photo=>form.append("variantImages_"+variantIndex,photo,photo.name));
    form.set("removeGallery_"+variantIndex,JSON.stringify(removeGallery));
    variantIndex++;
   }
  }
  const familyThumbnailInput=$("familyThumbnail");
  const familyThumbnailFile=familyThumbnailInput._compressedFile||familyThumbnailInput.files[0];
  if(familyThumbnailFile)form.set("familyThumbnail",familyThumbnailFile,familyThumbnailFile.name);
  form.set("familyThumbnailExpected",familyThumbnailFile?"true":"false");
  const familyVideoInput=$("familyVideo"),familyVideoFile=familyVideoInput.files[0];
  form.set("familyVideoExpected",familyVideoFile?"true":"false");
  form.set("familyVideoRemove",familyVideoInput._removeVideo?"true":"false");
  if(capturedVideoPoster)form.set("familyVideoPoster",capturedVideoPoster,capturedVideoPoster.name);
  form.set("familyVideoPosterExpected",capturedVideoPoster?"true":"false");
  if(familyVideoFile){
   if(!capturedVideoPoster)throw new Error("Please capture a frame for the video thumbnail before saving.");
   $("formMessage").textContent="Uploading product video securely to ImageKit…";
   const uploaded=await uploadVideoToImageKit(familyVideoFile);
   form.set("familyVideoUrl",uploaded.url);
   form.set("familyVideoFileId",uploaded.fileId);
  }
  form.set("variants",JSON.stringify(variants));
  const endpoint=editingId?"/api/admin/products/"+encodeURIComponent(editingId):"/api/admin/products";
  const selectedImageCount=Number(Boolean(familyThumbnailFile))+variants.reduce((n,v)=>n+Number(v.imageExpected),0)+groups.reduce((n,group)=>n+[...group.querySelector("[data-colour-rows]").children].reduce((m,row)=>m+(row.querySelector('[data-field="images"]')._compressedFiles||[...row.querySelector('[data-field="images"]').files]).length,0),0);
  const saved=await api(endpoint,{method:editingId?"PUT":"POST",body:form});
  if(Number(saved.imagesSaved||0)!==selectedImageCount)throw new Error("Product details were saved, but the server could not confirm every selected photo. Please edit the product and retry the photo upload.");
  if(Number(saved.videosSaved||0)!==Number(Boolean(familyVideoFile)))throw new Error("Product details were saved, but the server could not confirm the selected video. Please edit the product and retry the video upload.");
  if(Number(saved.videoPostersSaved||0)!==Number(Boolean(capturedVideoPoster)))throw new Error("Product details were saved, but the server could not confirm the video thumbnail. Please capture the frame again.");
  $("formMessage").textContent=selectedImageCount||familyVideoFile?"Product, photos and video saved successfully.":"Product saved successfully.";await loadProducts();
  setTimeout(()=>{$("editor").classList.add("hidden");resetEditor();},500);
 }catch(err){$("formMessage").textContent=err.message;}finally{button.disabled=false;}
});

async function loadProducts(){
 $("productList").innerHTML='<p class="muted">Loading product families…</p>';
 try{const d=await api("/api/admin/products");products=d.products||[];
 $("totalCount").textContent=products.length;$("activeCount").textContent=products.filter(p=>p.active!==false).length;
 $("hiddenCount").textContent=products.filter(p=>p.active===false).length;renderProducts();}
 catch(err){$("productList").innerHTML='<p class="message">'+esc(err.message)+'</p>';}
}
function renderProducts(){
 const query=$("productSearch").value.trim().toLowerCase();
 const filtered=products.filter(p=>(currentFilter!=="visible"||p.active!==false)&&(currentFilter!=="hidden"||p.active===false));
 const list=filtered.filter(p=>[p.name,p.brand,p.category,...(p.models||[]),...(p.variants||[]).flatMap(v=>[v.model,v.colour,v.sku])].join(" ").toLowerCase().includes(query));
 if(!list.length){$("productList").innerHTML='<p class="muted">No product families found in this view.</p>';return;}
 $("productList").innerHTML=list.map(p=>{
  const count=(p.variants||[]).length,models=[...new Set((p.variants||[]).map(v=>v.model))];
  const min=Math.min(...(p.variants||[]).map(v=>Number(v.price)||0));
  const stock=(p.variants||[]).filter(v=>v.stock!==null&&v.stock!==undefined).length;
  const thumb=p.thumbnail||(p.variants||[]).find(v=>v.thumbnail||v.image)?.thumbnail||(p.variants||[]).find(v=>v.image)?.image;
  return `<article class="product-row">${thumb?'<img class="product-thumb" src="'+esc(thumb)+'" alt="">':'<div class="product-thumb"></div>'}
   <div><div class="product-name">${esc(p.name)} <span class="status ${p.active===false?"off":""}">${p.active===false?"Hidden":"Visible"}</span></div>
   <div class="product-meta">${esc(p.brand)} · ${esc(p.category)}<br>${models.length} phone models · ${count} ${["Screen Protectors","Camera Protectors"].includes(p.category)?"model variants":"model/colour combinations"}<br>From ${money(min)} · Stock entered for ${stock}/${count} combinations</div></div>
   <div class="product-actions"><button type="button" data-edit="${esc(p.id)}">Edit</button><button type="button" data-toggle="${esc(p.id)}">${p.active===false?"Show":"Hide"}</button><button type="button" data-delete="${esc(p.id)}">Delete</button></div></article>`;
 }).join("");
}
document.querySelector(".stats").addEventListener("click",e=>{
 const b=e.target.closest("[data-filter]");if(!b)return;currentFilter=b.dataset.filter;
 document.querySelectorAll(".stat[data-filter]").forEach(x=>{const on=x.dataset.filter===currentFilter;x.classList.toggle("active",on);x.setAttribute("aria-pressed",String(on));});renderProducts();
});
$("productSearch").addEventListener("input",renderProducts);
$("productList").addEventListener("click",async e=>{
 const edit=e.target.closest("[data-edit]"),toggle=e.target.closest("[data-toggle]"),del=e.target.closest("[data-delete]");
 if(edit){const p=products.find(x=>x.id===edit.dataset.edit);if(p)openEditor(p);return;}
 if(toggle){const p=products.find(x=>x.id===toggle.dataset.toggle);if(!p)return;try{await api("/api/admin/products/"+encodeURIComponent(p.id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({active:p.active===false})});await loadProducts();}catch(err){alert(err.message);}return;}
 if(del){const p=products.find(x=>x.id===del.dataset.delete);if(!p||!confirm("Permanently delete “"+p.name+"” and all its variants?"))return;try{await api("/api/admin/products/"+encodeURIComponent(p.id),{method:"DELETE"});await loadProducts();}catch(err){alert(err.message);}}
});
checkSession();
})();