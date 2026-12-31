(()=>{
"use strict";
const root=document.getElementById("waterlink-preview");
const $=id=>root.querySelector("#"+id);
const areas=["Khan Younis","Deir al-Balah","Al Bureij","Al Nuseirat"],statuses=["Scheduled","Available","Completed","Delayed","Cancelled"],kinds=["Water truck","Water tank"];
const translations={"North Gaza":"شمال غزة","Gaza":"غزة","Deir al-Balah":"دير البلح","Khan Younis":"خانيونس","Al Bureij":"البريج","Al Nuseirat":"النصيرات","Rafah":"رفح","Scheduled":"مجدول","Available":"متاح","Delayed":"متأخر","Completed":"مكتمل","Cancelled":"ملغى","Water truck":"صهريج متنقل","Water tank":"خزان مياه"};
const tr=value=>translations[value]||value;
const monthsAr=["كانون الثاني","شباط","آذار","نيسان","أيار","حزيران","تموز","آب","أيلول","تشرين الأول","تشرين الثاني","كانون الأول"];
const adminPages={overview:["نظرة عامة","إحصائيات توزيع المياه لجميع السجلات."],records:["سجلات التوزيع","إضافة سجلات نقاط توزيع المياه وتعديلها ومتابعة مواعيدها."],settings:["الإعدادات","إدارة كلمة مرور المشرف."]};
let adminPage="overview";
const ui={pointsToday:"نقاط توزيع المياه اليوم",pointsHistory:"سجل نقاط توزيع المياه",noToday:"لا توجد سجلات لتوزيع المياه اليوم.",no:"لا توجد سجلات مطابقة لمعايير البحث.",dateRangeError:"يجب ألا يكون تاريخ البداية بعد تاريخ النهاية.",legacy:"سجل بقيم سابقة — يرجى تحديثه",live:"آخر تحديث",localSaved:"البيانات مشتركة عبر الخادم المحلي",addTitle:"إضافة سجل توزيع",editTitle:"تعديل سجل التوزيع",added:"تم حفظ السجل بنجاح.",removed:"تم حذف السجل.",confirm:"هل تريد حذف هذا السجل من سجلات المياه؟",invalid:"تحقق من الحقول المطلوبة.",notFound:"السجل غير موجود.",auth:"سجل الدخول أولاً.",badPassword:"كلمة المرور غير صحيحة.",storage:"تعذر حفظ التعديلات في هذا المتصفح."};
let data=[],token="",page=1,editing=null,retrieved="",toastTimer;
function readStorage(key){try{return localStorage.getItem(key)}catch{return null}}
function writeStorage(key,value){try{localStorage.setItem(key,value);return true}catch{return false}}
let publicView=readStorage("wl-mobile-public-view")==="list"?"list":"cards";
function setPublicView(view){
  if(token||!['cards','list'].includes(view))return;
  publicView=view;writeStorage("wl-mobile-public-view",view);render();
}
const formatNum=value=>Number(value).toLocaleString("ar-PS-u-nu-latn");
function gazaDate(now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Gaza",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(x=>[x.type,x.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
}
function formatDay(iso,full=false){
  const d=new Date(iso+"T12:00:00Z");
  if(!Number.isFinite(d.getTime()))return iso;
  return d.toLocaleDateString("ar-PS-u-nu-latn",{timeZone:"Asia/Gaza",day:"numeric",month:"long",year:"numeric",...(full?{weekday:"long"}:{})});
}
function formatTime(time){
  const m=/^(\d\d):(\d\d)$/.exec(time||"");
  if(!m)return time;
  const hour=Number(m[1]);return (hour%12||12)+":"+m[2]+" "+(hour>=12?"م":"ص");
}
function displayName(r){
  const m=/^Demo Point .+ (\d{2})$/.exec(r.name||"");
  return m?"نقطة "+tr(r.area)+" "+m[1]:r.name;
}
function displayLocation(r){
  const m=/^Illustrative zone ([A-E])-(\d+)$/.exec(r.location||"");
  return m?"موقع توضيحي "+({"A":"أ","B":"ب","C":"ج","D":"د","E":"هـ"}[m[1]])+"-"+m[2]:r.location;
}
function displayNotes(r){
  if(r.notes==="Fictional schedule for the course prototype."||r.notes==="Demonstration record only.")return "بيانات افتراضية لمشروع المقرر الدراسي.";
  if(r.notes==="Synthetic schedule — confirm with operator.")return "موعد افتراضي لأغراض الاختبار.";
  return r.notes||"";
}
function validOptions(r){return areas.includes(r.area)&&statuses.includes(r.status)}
function getDateScope(items,isAdmin,today,from="",to="",month="",year=""){
  return items.filter(r=>isAdmin?(!from||r.date>=from)&&(!to||r.date<=to)&&(!month||r.date.slice(5,7)===month)&&(!year||r.date.slice(0,4)===year):validOptions(r)&&r.date===today);
}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function option(value,label){const e=node("option","",label);e.value=value;return e}
function opts(select,values,all){const old=select.value;select.replaceChildren();if(all)select.append(option("",all));for(const v of values)select.append(option(v,tr(v)));if([...select.options].some(o=>o.value===old))select.value=old;}
function initOptions(){
  opts($("area"),areas,"جميع المناطق");opts($("status"),statuses,"جميع الحالات");
  opts($("editForm").elements.area,areas);opts($("editForm").elements.kind,kinds);opts($("editForm").elements.status,statuses);
  $("month").replaceChildren(option("","جميع الأشهر"),...monthsAr.map((label,i)=>option(String(i+1).padStart(2,"0"),label)));
}
function syncYearOptions(){
  const select=$("year"),old=select.value;
  const years=[...new Set([gazaDate().slice(0,4),...data.map(r=>r.date.slice(0,4))])].filter(y=>/^\d{4}$/.test(y)).sort((a,b)=>b.localeCompare(a));
  if(old&&!years.includes(old))years.unshift(old);
  const key=years.join(",");if(select.dataset.years===key)return;
  select.replaceChildren(option("","جميع السنوات"),...years.map(y=>option(y,y)));select.value=old;select.dataset.years=key;
}
function syncDateDisplays(){for(const id of ["fromDate","toDate"]){const value=$(id).value;$(id+"Display").textContent=value?formatDay(value):"يوم / شهر / سنة";}}
function resetDates(){for(const id of ["fromDate","toDate","month","year"])$(id).value="";page=1;syncDateDisplays();}
function resetPublicFilters(){for(const id of ["query","area","status"])$(id).value="";page=1;}
function setAdminPage(next){
  if(!token||!Object.hasOwn(adminPages,next))return;
  if(adminPage==="settings"&&next!=="settings"){$("passwordForm").reset();$("passwordError").textContent="";$("passwordSuccess").textContent="";}
  adminPage=next;page=1;render();window.scrollTo(0,0);
}
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),3500)}
let pendingDelete=null,offline=false,loading=true,refreshInFlight=null;
const cacheKey="waterlink-cloud-public-cache-v1";
try{const cached=JSON.parse(readStorage(cacheKey)||"null");if(Array.isArray(cached?.items)&&typeof cached.retrievedAt==="string"){data=cached.items;retrieved=cached.retrievedAt;offline=true;}}catch{}
function clearAdmin(){
 token="";adminPage="overview";resetDates();resetPublicFilters();
 for(const id of ["editDialog","deleteDialog"])if($(id).open)$(id).close();
}
async function api(path,method="GET",obj){
 const headers={Accept:"application/json"};
 const options={method,headers,credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(90000)};
 if(method!=="GET"){headers["Content-Type"]="application/json";options.body=JSON.stringify(obj??{});}
 let response;
 try{response=await fetch(path,options);}catch{throw Error("تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.");}
 const body=await response.json().catch(()=>({}));
 if(!response.ok){
   if(response.status===401&&token){clearAdmin();render();}
   throw Error(body.error||"تعذر تنفيذ العملية.");
 }
 return body;
}
function refresh(){
 if(refreshInFlight)return refreshInFlight;
 $("refresh").disabled=true;loading=true;render();
 refreshInFlight=(async()=>{
  try{
   const r=await api("/api/points");
   if(!Array.isArray(r.items)||typeof r.retrievedAt!=="string")throw Error("استجابة غير صالحة.");
   data=r.items;retrieved=r.retrievedAt;offline=false;
   writeStorage(cacheKey,JSON.stringify({items:data,retrievedAt:retrieved}));
   return true;
  }catch(e){offline=true;toast(e.message);return false;}
  finally{loading=false;refreshInFlight=null;$("refresh").disabled=false;render();}
 })();
 return refreshInFlight;
}
function detail(label,value){const el=node("div","detail-item");el.append(node("span","",label),node("strong","",value));return el}
function makePill(r){return node("span","pill "+String(r.status).toLowerCase(),tr(r.status))}
function publicCard(r){
  const card=node("article","point-card"),top=node("div","point-card-top");
  top.append(node("h3","",displayName(r)),makePill(r));
  card.append(top,node("p","place-text",tr(r.area)+" · "+displayLocation(r)));
  const details=node("div","point-details");
  details.append(detail("الموعد",formatTime(r.time)),detail("الكمية",formatNum(r.litres)+" لتر"),detail("نوع التوزيع",tr(r.kind)),detail("التاريخ",formatDay(r.date)));
  card.append(details);return card;
}
function publicListRow(r){
  const row=node("article","public-list-row"),identity=node("div","list-identity");
  identity.append(node("h3","",displayName(r)),node("p","place-text",tr(r.area)+" · "+displayLocation(r)));
  const details=node("div","list-details");
  details.append(detail("الموعد",formatTime(r.time)),detail("الكمية",formatNum(r.litres)+" لتر"),detail("نوع التوزيع",tr(r.kind)),detail("التاريخ",formatDay(r.date)));
  row.append(identity,details,makePill(r));return row;
}
function adminRow(r){
  const row=node("div","row"),a=node("div","point");
  a.append(node("div","name",displayName(r)),node("small","",tr(r.area)+" · "+displayLocation(r)));
  const b=node("div","cell",formatDay(r.date));b.dataset.label="الموعد";b.append(node("small","",formatTime(r.time)));
  const c=node("div","cell",tr(r.kind));c.dataset.label="نوع التوزيع";
  const d=node("div","cell",formatNum(r.litres)+" لتر");d.dataset.label="الكمية";
  const e=node("div","cell");e.dataset.label="الحالة";e.append(makePill(r));
  if(r.updatedAt){const date=new Date(r.updatedAt);if(Number.isFinite(date.getTime()))e.append(node("small","",date.toLocaleDateString("ar-PS-u-nu-latn",{timeZone:"Asia/Gaza"})))}
  if(!validOptions(r))e.append(node("small","legacy-note",ui.legacy));
  const f=node("div","cell actions-cell");f.dataset.label="الإجراءات";
  const actions=node("div","admin-actions"),edit=node("button","outline","تعديل"),del=node("button","danger","حذف");
  edit.type=del.type="button";edit.setAttribute("aria-label","تعديل "+displayName(r));del.setAttribute("aria-label","حذف "+displayName(r));
  edit.onclick=()=>openEdit(r);del.onclick=()=>remove(r);actions.append(edit,del);f.append(actions);
  row.append(a,b,c,d,e,f);return row;
}
function overviewBar(label,count,total,cls=""){
  const row=node("div","overview-bar"),top=node("div","overview-bar-label");top.append(node("span","",label),node("strong","",formatNum(count)));
  const track=node("div","overview-track"),fill=node("div","overview-fill "+cls);fill.style.width=(total?Math.round(count/total*100):0)+"%";track.setAttribute("aria-hidden","true");track.append(fill);row.append(top,track);return row;
}
function renderOverview(today){
  const todayRows=getDateScope(data,false,today);$("overviewDate").textContent=formatDay(today,true);
  $("todayTotal").textContent=formatNum(todayRows.length);$("todayLitres").textContent=formatNum(todayRows.reduce((sum,r)=>sum+(Number(r.litres)||0),0))+" لتر";
  $("todayStatus").replaceChildren(...statuses.map(st=>overviewBar(tr(st),todayRows.filter(r=>r.status===st).length,todayRows.length,st.toLowerCase())));
  $("regionStats").replaceChildren(...areas.map(area=>overviewBar(tr(area),data.filter(r=>r.area===area).length,data.length)));
}
function render(){
  const today=gazaDate(),isAdmin=!!token;
  root.classList.toggle("is-admin",isAdmin);
  $("publicHeader").hidden=isAdmin;$("publicHero").hidden=isAdmin;
  $("adminSidebar").hidden=!isAdmin;$("adminHero").hidden=!isAdmin;
  $("todayLabel").textContent=formatDay(today,true);$("adminDate").textContent=formatDay(today,true);
  const overview=isAdmin&&adminPage==="overview",showRecords=isAdmin&&adminPage==="records",settings=isAdmin&&adminPage==="settings";
  $("adminPageTitle").textContent=adminPages[adminPage][0];$("adminPageDescription").textContent=adminPages[adminPage][1];
  $("overviewPanel").hidden=!overview;$("settingsPanel").hidden=!settings;$("pointsPanel").hidden=isAdmin&&!showRecords;$("stats").hidden=isAdmin&&!overview;$("utilityRow").hidden=settings;
  for(const [id,name] of [["overviewNav","overview"],["recordsNav","records"],["settingsNav","settings"]])$(id).setAttribute("aria-current",name===adminPage?"page":"false");
  $("pointsTitle").textContent=isAdmin?ui.pointsHistory:ui.pointsToday;
  $("dateFilters").hidden=!showRecords;$("addBtn").hidden=!showRecords;
  $("viewSwitcher").hidden=isAdmin;
  $("cardsView").setAttribute("aria-pressed",String(publicView==="cards"));
  $("listView").setAttribute("aria-pressed",String(publicView==="list"));
  syncYearOptions();syncDateDisplays();
  const allScope=getDateScope(data,isAdmin,today);
  $("statTotal").textContent=formatNum(allScope.length);
  for(const [id,st] of [["statAvailable","Available"],["statScheduled","Scheduled"],["statCompleted","Completed"]])$(id).textContent=formatNum(allScope.filter(r=>r.status===st).length);
  $("connection").textContent=(loading?"جارٍ جلب البيانات… ":offline?"غير متصل — ":"متصل بالخادم — ")+(retrieved?(offline?"آخر نسخة محفوظة: ":"آخر جلب: ")+new Date(retrieved).toLocaleString("ar-PS-u-nu-latn",{timeZone:"Asia/Gaza"}):"لا توجد بيانات محفوظة");
  $("connection").classList.toggle("stale",offline);
  if(overview)renderOverview(today);
  if(isAdmin&&!showRecords){$("rows").replaceChildren();return;}
  const from=showRecords?$("fromDate").value:"",to=showRecords?$("toDate").value:"",month=showRecords?$("month").value:"",year=showRecords?$("year").value:"";
  const invalidRange=showRecords&&from&&to&&from>to;
  $("dateError").hidden=!invalidRange;$("dateError").textContent=invalidRange?ui.dateRangeError:"";
  const scoped=invalidRange?[]:getDateScope(data,isAdmin,today,from,to,month,year);
  const q=$("query").value.trim().toLowerCase(),area=$("area").value,st=$("status").value;
  const rows=scoped.filter(r=>(!area||r.area===area)&&(!st||r.status===st)&&(!q||[displayName(r),displayLocation(r),tr(r.area),r.name,r.location].join(" ").toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date)||a.time.localeCompare(b.time)||displayName(a).localeCompare(displayName(b),"ar"));
  const pageSize=isAdmin?(window.innerWidth<=730?5:10):(window.innerWidth<=500?5:window.innerWidth<=1120?6:9);
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.max(1,Math.min(page,pages));
  $("count").textContent=formatNum(rows.length)+(rows.length===1?" سجل":" سجل");$("pageLabel").textContent="صفحة "+formatNum(page)+" من "+formatNum(pages);$("prev").disabled=page<=1;$("next").disabled=page>=pages;
  const wrap=$("rows");wrap.className=isAdmin?"rows admin-table":publicView==="list"?"rows public-list":"rows public-cards";wrap.replaceChildren();
  if(isAdmin&&rows.length){const head=node("div","row head");for(const label of ["النقطة","الموعد","النوع","الكمية","الحالة","الإجراءات"])head.append(node("div","",label));wrap.append(head)}
  if(!rows.length)wrap.append(node("div","empty",loading&&!retrieved?"جارٍ تحميل البيانات من الخادم…":offline&&!retrieved?"تعذر جلب البيانات ولا توجد نسخة محفوظة.":!isAdmin&&!scoped.length?ui.noToday:ui.no));
  for(const r of rows.slice((page-1)*pageSize,page*pageSize))wrap.append(isAdmin?adminRow(r):publicView==="list"?publicListRow(r):publicCard(r));
}
function openEdit(r){
  if(!token||offline){toast("يلزم الاتصال بالخادم لإجراء التعديلات.");return;}
  editing=r?.id||null;const f=$("editForm");f.reset();$("editTitle").textContent=r?ui.editTitle:ui.addTitle;$("editError").textContent="";
  if(r){
    for(const k of ["area","kind","date","time","litres","status"])if(f.elements[k])f.elements[k].value=r[k];
    f.elements.name.value=displayName(r);f.elements.location.value=displayLocation(r);f.elements.notes.value=displayNotes(r);
  }else{f.elements.date.value=gazaDate();f.elements.time.value="09:00"}
  $("editDialog").showModal();
}
function remove(r){if(!token||offline){toast("يلزم الاتصال بالخادم لإجراء التعديلات.");return;}pendingDelete=r;$("deletePrompt").textContent=ui.confirm+" "+displayName(r);$("deleteDialog").showModal()}
$("deleteConfirm").onclick=async()=>{if(!pendingDelete||!token)return;try{await api("/api/points/"+pendingDelete.id,"DELETE");$("deleteDialog").close();pendingDelete=null;await refresh();toast(ui.removed)}catch(e){toast(e.message)}};
$("loginBtn").onclick=()=>{$("loginForm").reset();$("loginError").textContent="";$("loginDialog").showModal()};
$("logoutBtn").onclick=async()=>{try{await api("/api/logout","POST");clearAdmin();$("passwordForm").reset();$("passwordError").textContent="";$("passwordSuccess").textContent="";render();window.scrollTo(0,0)}catch(e){toast(e.message)}};
$("overviewNav").onclick=()=>setAdminPage("overview");$("recordsNav").onclick=()=>setAdminPage("records");$("settingsNav").onclick=()=>setAdminPage("settings");
$("cardsView").onclick=()=>setPublicView("cards");$("listView").onclick=()=>setPublicView("list");
$("refresh").onclick=refresh;$("addBtn").onclick=()=>openEdit(null);$("sidebarAdd").onclick=()=>{setAdminPage("records");openEdit(null)};
for(const id of ["query","area","status","fromDate","toDate","month","year"])$(id).addEventListener(id==="query"?"input":"change",()=>{page=1;render()});
$("clearDates").onclick=()=>{resetDates();render()};
$("todayFilter").onclick=()=>{resetDates();const today=gazaDate();$("fromDate").value=today;$("toDate").value=today;render()};
for(const id of ["fromDate","toDate"])$(id).addEventListener("input",()=>{page=1;render()});
$("prev").onclick=()=>{page--;render();$("pointsPanel").scrollIntoView({block:"start",behavior:"smooth"})};
$("next").onclick=()=>{page++;render();$("pointsPanel").scrollIntoView({block:"start",behavior:"smooth"})};
root.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$("loginForm").onsubmit=async e=>{
  e.preventDefault();const button=e.target.querySelector("[type=submit]");button.disabled=true;
  try{let j=await api("/api/login","POST",{password:e.target.elements.password.value});token=j.authenticated?"admin":"";adminPage="overview";resetDates();resetPublicFilters();$("loginDialog").close();e.target.reset();render();window.scrollTo(0,0)}
  catch(err){$("loginError").textContent=err.message}finally{button.disabled=false}
};
$("passwordForm").onsubmit=async e=>{
  e.preventDefault();const form=e.target,button=form.querySelector("[type=submit]");button.disabled=true;$("passwordError").textContent="";$("passwordSuccess").textContent="";
  try{await api("/api/change-password","POST",{current:form.elements.current.value,newPassword:form.elements.newPassword.value,confirmation:form.elements.confirmation.value});form.reset();$("passwordSuccess").textContent="تم تغيير كلمة المرور بنجاح.";toast("تم تغيير كلمة المرور بنجاح.")}
  catch(err){$("passwordError").textContent=err.message}finally{button.disabled=false}
};
$("editForm").onsubmit=async e=>{
  e.preventDefault();const obj=Object.fromEntries(new FormData(e.target));obj.litres=Number(obj.litres);const button=e.target.querySelector("[type=submit]");button.disabled=true;
  try{await api(editing?"/api/points/"+editing:"/api/points",editing?"PUT":"POST",obj);$("editDialog").close();await refresh();toast(ui.added)}
  catch(err){$("editError").textContent=err.message}finally{button.disabled=false}
};
initOptions();render();refresh();window.addEventListener("resize",render);
api("/api/me").then(j=>{if(j.authenticated){token="admin";render()}}).catch(()=>{});
window.addEventListener("online",refresh);
window.addEventListener("offline",()=>{offline=true;render()});
if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
let observedDay=gazaDate();
function checkDay(){const next=gazaDate();if(next!==observedDay){observedDay=next;page=1;render();refresh()}}
setInterval(checkDay,30000);setInterval(()=>{if(!document.hidden&&navigator.onLine)refresh()},120000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkDay()});

})();
