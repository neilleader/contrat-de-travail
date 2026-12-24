const $ = id => document.getElementById(id);
const store = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem("jarvis_"+key)) ?? fallback; } catch { return fallback; } },
  write(key, value) { localStorage.setItem("jarvis_"+key, JSON.stringify(value)); }
};
let tasks = store.read("tasks", []);
let notes = store.read("notes", []);
let history = store.read("history", []);
let busy = false;
const status = (label, mode="") => {
  $("systemStatus").textContent = label;
  $("reactorLabel").textContent = label;
  document.body.classList.toggle("listening", mode==="listen");
};
function addMessage(text, role="assistant") {
  const article = document.createElement("article"); article.className = "message "+role;
  if (role === "assistant") { const avatar=document.createElement("span"); avatar.className="avatar"; avatar.textContent="J"; article.append(avatar); }
  const wrap=document.createElement("div"); const small=document.createElement("small"); small.textContent=role==="assistant"?"J.A.R.V.I.S. Â· SYSTÃME":"VOUS";
  const p=document.createElement("p"); p.textContent=text; wrap.append(small,p); article.append(wrap); $("conversation").append(article); $("conversation").scrollTop=$("conversation").scrollHeight; return p;
}
function renderTasks() {
  $("taskCount").textContent=tasks.filter(t=>!t.done).length;
  $("taskList").replaceChildren(...tasks.map(t=>{
    const li=document.createElement("li"), label=document.createElement("span"); label.textContent=t.text; if(t.done)label.className="done";
    const actions=document.createElement("span");
    const done=document.createElement("button"); done.textContent=t.done?"RÃTABLIR":"FAIT"; done.onclick=()=>{t.done=!t.done;persist();};
    const del=document.createElement("button"); del.textContent="â"; del.onclick=()=>{tasks=tasks.filter(x=>x.id!==t.id);persist();};
    actions.append(done,del);li.append(label,actions);return li;
  }));
}
function persist(){store.write("tasks",tasks);renderTasks();}
function renderNotes(){
  $("noteCount").textContent=notes.length;
  $("noteList").replaceChildren(...notes.map((n,i)=>{const li=document.createElement("li"),s=document.createElement("span");s.textContent=n;const b=document.createElement("button");b.textContent="OUBLIER";b.onclick=()=>{notes.splice(i,1);store.write("notes",notes);renderNotes();};li.append(s,b);return li;}));
}
function addTask(text){tasks.unshift({id:crypto.randomUUID(),text,done:false,createdAt:new Date().toISOString()});persist();}
function addNote(text){notes.unshift(text);store.write("notes",notes);renderNotes();}
$("taskForm").addEventListener("submit",e=>{e.preventDefault();const v=$("taskInput").value.trim();if(v){addTask(v);$("taskInput").value="";}});
$("noteForm").addEventListener("submit",e=>{e.preventDefault();const v=$("noteInput").value.trim();if(v){addNote(v);$("noteInput").value="";}});
renderTasks();renderNotes();

async function ask(text){
  if(busy||!text.trim())return;busy=true;addMessage(text,"user");$("messageInput").value="";status("ANALYSE EN COURS");
  const loading=addMessage("Je traite votre demandeâ¦");
  try{
    const context={tasks:tasks.slice(0,40),notes:notes.slice(0,40)};
    const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:text,history,context})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Erreur du service.");
    loading.textContent=data.answer;
    history.push({role:"user",text},{role:"model",text:data.answer});history=history.slice(-12);store.write("history",history);
    if($("speakReplies").checked)speak(data.answer);
    status("SYSTÃMES OPÃRATIONNELS");
  }catch(err){loading.textContent="Incident : "+err.message;status("SERVICE INDISPONIBLE");}
  finally{busy=false;}
}
$("chatForm").addEventListener("submit",e=>{e.preventDefault();ask($("messageInput").value);});
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>ask(b.dataset.prompt)));

function voices(){const all=window.speechSynthesis?.getVoices()||[];const fr=all.filter(v=>v.lang.toLowerCase().startsWith("fr"));const select=$("voiceSelect");const previous=localStorage.getItem("jarvis_voice")||"";select.replaceChildren(new Option("Voix systÃ¨me par dÃ©faut",""),...fr.map(v=>new Option(v.name+" Â· "+v.lang,v.name)));select.value=previous;}
function speak(text){
  if(!window.speechSynthesis)return;
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text.replace(/[*#`_]/g,""));u.lang="fr-FR";u.rate=Number($("voiceRate").value);u.pitch=Number($("voicePitch").value);
  const selected=$("voiceSelect").value;const available=speechSynthesis.getVoices();u.voice=available.find(v=>v.name===selected)||available.find(v=>v.lang==="fr-FR")||available.find(v=>v.lang.startsWith("fr"))||null;
  u.onstart=()=>status("RÃPONSE VOCALE");u.onend=()=>status("SYSTÃMES OPÃRATIONNELS");u.onerror=()=>status("SYSTÃMES OPÃRATIONNELS");speechSynthesis.speak(u);
}
voices();if(window.speechSynthesis)speechSynthesis.onvoiceschanged=voices;
$("voiceSelect").onchange=()=>localStorage.setItem("jarvis_voice",$("voiceSelect").value);
$("settingsOpen").onclick=$("settingsNav").onclick=()=>$("settingsDialog").showModal();
$("testVoice").onclick=()=>speak("Tous les systÃ¨mes sont opÃ©rationnels, Monsieur. Je suis Ã  votre disposition.");
$("voiceButton").onclick=()=>{
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition){addMessage("La reconnaissance vocale directe n'est pas prise en charge par ce navigateur. Sur iPhone, utilisez le micro du clavier pour dicter votre demande.");return;}
  const rec=new Recognition();rec.lang="fr-FR";rec.interimResults=false;rec.maxAlternatives=1;
  rec.onstart=()=>{$("voiceButtonText").textContent="JE VOUS ÃCOUTEâ¦";status("ÃCOUTE ACTIVE","listen");};
  rec.onresult=e=>ask(e.results[0][0].transcript);
  rec.onerror=()=>addMessage("Micro indisponible. VÃ©rifiez les autorisations ou utilisez la dictÃ©e du clavier.");
  rec.onend=()=>{$("voiceButtonText").textContent="ACTIVER LE MICRO";document.body.classList.remove("listening");if(!busy)status("SYSTÃMES OPÃRATIONNELS");};
  try{rec.start();}catch{addMessage("Impossible de dÃ©marrer le micro. Essayez la dictÃ©e du clavier.");}
};
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));["tasks","notes","tools"].forEach(t=>$(t+"Panel").hidden=t!==b.dataset.tab);});
document.querySelectorAll("[data-open-tab]").forEach(b=>b.onclick=()=>{document.querySelector('[data-tab="tasks"]').click();});
$("exportData").onclick=()=>{const blob=new Blob([JSON.stringify({tasks,notes,history},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="jarvis-backup.json";a.click();URL.revokeObjectURL(a.href);};
$("clearChat").onclick=()=>{history=[];store.write("history",history);$("conversation").replaceChildren();addMessage("Historique effacÃ©. Je suis prÃªt, Monsieur.");};
$("greeting").textContent=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
fetch("/api/health").then(r=>r.json()).then(d=>status(d.configured?"SYSTÃMES OPÃRATIONNELS":"CLÃ API Ã CONFIGURER")).catch(()=>status("HORS LIGNE"));
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
