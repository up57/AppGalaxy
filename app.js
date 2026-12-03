/* AppGalaxy vanilla JavaScript + Supabase client */
(() => {
  const cfg = window.APPGALAXY_CONFIG || {};
  const configured = cfg.SUPABASE_URL?.startsWith("https://") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const db = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  let apps = [], user = null, isAdmin = false, authMode = "login", selectedCategory = "All";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const toast = msg => { $("toast").textContent=msg; $("toast").classList.remove("hidden"); setTimeout(()=>$("toast").classList.add("hidden"),2800); };
  const iconHTML = (url,name) => url ? `<img class="app-icon" src="${esc(url)}" alt="">` : `<div class="app-icon fallback">${esc((name||"A").slice(0,1).toUpperCase())}</div>`;
  const setAuthUI = () => { $("loginBtn").classList.toggle("hidden",!!user); $("signupBtn").classList.toggle("hidden",!!user); $("profileBtn").classList.toggle("hidden",!user); if(user){$("profileBtn").textContent=(user.email||"U").slice(0,1).toUpperCase();$("profileBtn").title=user.email;} };
  const showModal = id => $(id).classList.remove("hidden");
  const hideModal = id => $(id).classList.add("hidden");
  const fmtDownloads = n => n>=1e6?(n/1e6).toFixed(1)+"M":n>=1e3?(n/1e3).toFixed(1)+"K":String(n||0);

  async function loadApps() {
    if(!db){ apps=[]; renderApps(); $("resultCount").textContent="Connect Supabase to publish listings"; return; }
    const {data,error}=await db.from("apps").select("*").eq("published",true).order("created_at",{ascending:false});
    if(error){console.error(error);toast("Could not load apps: "+error.message);apps=[];} else apps=data||[];
    renderApps();
  }
  function card(a) {
    return `<article class="app-card">
      <div class="app-card-top">${iconHTML(a.icon_url,a.name)}<div class="app-info"><h3>${esc(a.name)}</h3><p>${esc(a.developer)}</p></div></div>
      <p class="app-desc">${esc(a.short_description||a.description||"Discover this app on AppGalaxy.")}</p>
      <div class="app-meta"><span>★ ${Number(a.rating||0).toFixed(1)}</span><span>⬇ ${fmtDownloads(a.downloads)}</span><span>${esc(a.apk_size||a.category||"App")}</span></div>
      <div class="card-actions"><button class="details-btn" data-detail="${a.id}">Details</button><button class="download-btn" data-download="${a.id}">Download</button></div>
    </article>`;
  }
  function renderApps() {
    const q=$("searchInput").value.trim().toLowerCase();
    let filtered=apps.filter(a=>(selectedCategory==="All" || a.category===selectedCategory || (selectedCategory==="Games"&&a.kind==="Games")) &&
      (!q || [a.name,a.developer,a.category,a.short_description].join(" ").toLowerCase().includes(q)));
    $("appGrid").innerHTML=filtered.filter(a=>a.kind!=="Games").slice(0,12).map(card).join("");
    $("gameGrid").innerHTML=filtered.filter(a=>a.kind==="Games").slice(0,4).map(card).join("");
    $("resultCount").textContent=filtered.length+" listed";
    $("emptyState").classList.toggle("hidden",filtered.length>0);
    if(!filtered.length){$("appGrid").innerHTML="";$("gameGrid").innerHTML="";}
    document.querySelectorAll("[data-detail]").forEach(b=>b.addEventListener("click",()=>showDetails(b.dataset.detail)));
    document.querySelectorAll("[data-download]").forEach(b=>b.addEventListener("click",()=>downloadApp(b.dataset.download)));
  }
  async function showDetails(id) {
    const a=apps.find(x=>x.id===id); if(!a)return;
    $("detailContent").innerHTML=`<div class="detail-hero">${iconHTML(a.icon_url,a.name)}<div><h2>${esc(a.name)}</h2><p>${esc(a.developer)} · ${esc(a.category)}</p></div></div>
      <div class="detail-stats"><div><b>★ ${Number(a.rating||0).toFixed(1)}</b>Rating</div><div><b>${fmtDownloads(a.downloads)}</b>Downloads</div><div><b>${esc(a.version||"—")}</b>Version</div><div><b>${esc(a.apk_size||"—")}</b>Size</div></div>
      <h3>About this ${a.kind==="Games"?"game":"app"}</h3><p class="detail-copy">${esc(a.description||a.short_description||"No description available.")}</p>
      <h3>What's new</h3><p class="detail-copy">${esc(a.release_notes||"No release notes provided.")}</p>
      <p class="detail-copy">Android requirement: ${esc(a.android_requirement||"Not specified")}</p>
      <div class="detail-actions"><button class="primary-btn" id="detailDownload">⬇ Download APK</button><button class="outline-btn" id="wishBtn">♡ Wishlist</button></div>
      <p class="form-message">Only install APK files from developers and sources you trust. AppGalaxy does not independently certify uploaded files.</p>`;
    $("detailDownload").onclick=()=>downloadApp(id); $("wishBtn").onclick=()=>toggleWishlist(id); showModal("detailModal");
  }
  async function downloadApp(id) {
    if(!db){toast("Connect Supabase first.");return;}
    const a=apps.find(x=>x.id===id); if(!a)return;
    const {data,error}=await db.storage.from("apks").createSignedUrl(a.apk_path,60,{download:true});
    if(error){toast("Download unavailable: "+error.message);return;}
    if(user) await db.from("download_history").insert({user_id:user.id,app_id:id});
    await db.rpc("increment_app_downloads",{app_id:id});
    const link=document.createElement("a");link.href=data.signedUrl;link.download="";document.body.appendChild(link);link.click();link.remove();
    toast("Your APK download is starting."); loadApps();
  }
  async function toggleWishlist(id) {
    if(!user){toast("Log in to save favorites.");showAuth("login");return;}
    const {data}=await db.from("wishlists").select("app_id").eq("user_id",user.id).eq("app_id",id).maybeSingle();
    if(data){await db.from("wishlists").delete().eq("user_id",user.id).eq("app_id",id);toast("Removed from wishlist.");}
    else {const {error}=await db.from("wishlists").insert({user_id:user.id,app_id:id});toast(error?error.message:"Added to wishlist.");}
  }
  function showAuth(mode) { authMode=mode; $("authTitle").textContent=mode==="login"?"Welcome back":"Create your account"; $("authSubtitle").textContent=mode==="login"?"Sign in to save your favorite apps.":"Join AppGalaxy and keep your discoveries close."; $("nameField").classList.toggle("hidden",mode==="login"); $("authSubmit").textContent=mode==="login"?"Log in":"Create account"; $("switchAuth").innerHTML=mode==="login"?'New to AppGalaxy? <button type="button" class="text-btn" id="switchAuthBtn">Create account</button>':'Already have an account? <button type="button" class="text-btn" id="switchAuthBtn">Log in</button>'; $("switchAuthBtn").onclick=()=>showAuth(mode==="login"?"signup":"login"); $("authMessage").textContent=""; showModal("authModal"); }
  async function onAuth(e) {
    e.preventDefault(); if(!db){$("authMessage").textContent="Add Supabase URL and anon key in config.js first.";return;}
    const email=$("authEmail").value,password=$("authPassword").value;
    const result=authMode==="login"?await db.auth.signInWithPassword({email,password}):await db.auth.signUp({email,password,options:{data:{full_name:$("authName").value}}});
    $("authMessage").textContent=result.error?.message || (authMode==="signup"?"Account created. Check your email if confirmation is enabled.":"Signed in.");
    if(!result.error){await refreshSession(); if(user)hideModal("authModal");}
  }
  async function refreshSession() {
    if(!db)return; const {data}=await db.auth.getSession();user=data.session?.user||null;isAdmin=false;
    if(user){const {data:r}=await db.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();isAdmin=r?.role==="admin";}
    setAuthUI();
  }
  async function openAdmin() {
    if(!user){showAuth("login");toast("Sign in with your owner account.");return;}
    if(!isAdmin){toast("This account does not have owner access.");return;}
    showModal("adminModal");await loadAdminList();
  }
  async function uploadFile(bucket,file,path) {
    if(!file)return null;
    const {error}=await db.storage.from(bucket).upload(path,file,{upsert:true,contentType:file.type||"application/octet-stream"});
    if(error)throw error;
    if(bucket==="app-assets"){const {data}=db.storage.from(bucket).getPublicUrl(path);return data.publicUrl;}
    return path;
  }
  async function saveApp(e) {
    e.preventDefault(); if(!db||!isAdmin){$("adminMessage").textContent="Admin access required.";return;}
    $("saveAppBtn").disabled=true;$("adminMessage").textContent="Uploading and saving...";
    try{
      const id=$("editId").value||crypto.randomUUID(),name=$("appName").value.trim(),old=apps.find(a=>a.id===id);
      let icon_url=old?.icon_url||null,apk_path=old?.apk_path||null;
      const icon=$("iconFile").files[0],apk=$("apkFile").files[0];
      if(icon)icon_url=await uploadFile("app-assets",icon,`icons/${id}-${icon.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`);
      if(apk)apk_path=await uploadFile("apks",apk,`${id}/${apk.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`);
      if(!apk_path)throw new Error("Please select an APK file for a new listing.");
      const row={id,name,developer:$("developer").value.trim(),kind:$("kind").value,category:$("category").value,version:$("version").value,apk_size:$("apkSize").value,android_requirement:$("androidReq").value,short_description:$("shortDesc").value,description:$("description").value,release_notes:$("releaseNotes").value,icon_url,apk_path,published:old?.published||false};
      const {error}=await db.from("apps").upsert(row);if(error)throw error;
      $("adminMessage").textContent="Saved as draft. Publish it from the listing below."; $("appForm").reset();$("editId").value="";await loadAdminList();await loadApps();
    }catch(err){$("adminMessage").textContent=err.message||"Could not save listing.";}
    finally{$("saveAppBtn").disabled=false;}
  }
  async function loadAdminList() {
    const {data,error}=await db.from("apps").select("*").order("created_at",{ascending:false});
    if(error){$("adminList").textContent=error.message;return;}
    $("adminList").innerHTML=(data||[]).map(a=>`<div class="admin-row">${iconHTML(a.icon_url,a.name)}<div class="admin-row-info"><b>${esc(a.name)}</b><small>${a.published?"Published":"Draft"} · ${fmtDownloads(a.downloads)} downloads</small></div><button data-edit="${a.id}">Edit</button><button data-publish="${a.id}" data-state="${a.published}">${a.published?"Unpublish":"Publish"}</button><button data-delete="${a.id}">Delete</button></div>`).join("")||"No listings yet.";
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editApp(data.find(a=>a.id===b.dataset.edit)));
    document.querySelectorAll("[data-publish]").forEach(b=>b.onclick=async()=>{const {error}=await db.from("apps").update({published:b.dataset.state!=="true"}).eq("id",b.dataset.publish);if(error)toast(error.message);else{toast("Listing updated.");await loadAdminList();await loadApps();}});
    document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("Delete this listing?"))return;const {error}=await db.from("apps").delete().eq("id",b.dataset.delete);toast(error?.message||"Listing deleted.");await loadAdminList();await loadApps();});
  }
  function editApp(a) {
    if(!a)return;$("editId").value=a.id;$("appName").value=a.name;$("developer").value=a.developer;$("kind").value=a.kind;$("category").value=a.category;$("version").value=a.version||"";$("apkSize").value=a.apk_size||"";$("androidReq").value=a.android_requirement||"";$("shortDesc").value=a.short_description||"";$("description").value=a.description||"";$("releaseNotes").value=a.release_notes||"";$("adminMessage").textContent="Editing "+a.name+". Choose a new APK or icon only if you want to replace it.";window.scrollTo({top:0,behavior:"smooth"});
  }
  function setup() {
    $("year").textContent=new Date().getFullYear();
    $("loginBtn").onclick=()=>showAuth("login");$("signupBtn").onclick=()=>showAuth("signup");$("profileBtn").onclick=()=>isAdmin?openAdmin():toast("Signed in as "+user.email+" · Admin access not enabled.");
    $("authForm").onsubmit=onAuth;$("searchInput").oninput=renderApps;
    $("themeBtn").onclick=()=>{document.body.classList.toggle("light");localStorage.setItem("ag-theme",document.body.classList.contains("light")?"light":"dark");};
    if(localStorage.getItem("ag-theme")==="light")document.body.classList.add("light");
    document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>hideModal(b.dataset.close));
    document.querySelectorAll(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)hideModal(m.id);}));
    $("categoryGrid").querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{selectedCategory=b.dataset.category;$("categoryGrid").querySelectorAll("button").forEach(x=>x.classList.toggle("selected",x===b));renderApps();});
    $("clearFilter").onclick=()=>{selectedCategory="All";$("searchInput").value="";$("categoryGrid").querySelectorAll("button").forEach(x=>x.classList.toggle("selected",x.dataset.category==="All"));renderApps();};
    $("appForm").onsubmit=saveApp;$("resetAppForm").onclick=()=>{$("appForm").reset();$("editId").value="";$("adminMessage").textContent="";};$("refreshAdmin").onclick=loadAdminList;
    $("menuBtn").onclick=()=>toast("Use the category and section links by scrolling.");
    document.addEventListener("keydown",e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();$("searchInput").focus();}});
  }
  setup();
  if(db){refreshSession().then(loadApps);db.auth.onAuthStateChange(()=>refreshSession());}else{renderApps();$("resultCount").textContent="Supabase setup required";}
  window.AppGalaxy={openAdmin,loadApps};
})();