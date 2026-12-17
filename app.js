(() => {
  const cfg = window.EDUPULSE_CONFIG || {};
  const clientLib = window.supabase;
  const $ = id => document.getElementById(id);
  const toast = msg => { const el=$("toast"); el.textContent=msg; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),3000); };
  if (!clientLib || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) { toast("Supabase configuration is missing."); return; }
  const db = clientLib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  let user=null, profile=null, classes=[], students=[], attendanceDraft={};

  const today = new Date().toISOString().slice(0,10);
  $("attendanceDate").value=today;
  $("todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
  $("welcomeDate").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();

  function setAuthMode(register) {
    $("registerFields").classList.toggle("hidden",!register);
    $("authHeading").textContent=register?"Create your account":"Welcome back";
    $("authSub").textContent=register?"Set up your EduPulse account to get started.":"Sign in to continue to your school space.";
    $("authSubmit").innerHTML=register?'Create account <span>→</span>':'Sign in <span>→</span>';
    $("switchText").textContent=register?"Already have an account?":"New to EduPulse?";
    $("switchMode").textContent=register?"Sign in":"Create an account";
    $("password").autocomplete=register?"new-password":"current-password";
  }
  let registering=false;
  $("switchMode").addEventListener("click",()=>{registering=!registering;setAuthMode(registering);});
  $("authForm").addEventListener("submit",async e=>{
    e.preventDefault(); const email=$("email").value.trim(), password=$("password").value;
    $("authSubmit").disabled=true;
    try {
      if(registering){
        const name=$("fullName").value.trim(), role=$("role").value;
        if(!name){toast("Please enter your full name.");return;}
        const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name:name,role}}});
        if(error) throw error;
        if(data.session){toast("Account created!");await boot(data.session.user);}
        else toast("Account created. Check your email to confirm, then sign in.");
      } else {
        const {data,error}=await db.auth.signInWithPassword({email,password}); if(error) throw error;
        await boot(data.user);
      }
    } catch(err){toast(err.message||"Something went wrong.");}
    finally{$("authSubmit").disabled=false;}
  });

  async function boot(u){
    user=u;
    $("authView").classList.add("hidden");$("appView").classList.remove("hidden");
    const {data:p,error}=await db.from("profiles").select("*").eq("id",u.id).maybeSingle();
    if(error) toast("Profile setup issue: "+error.message);
    profile=p||{full_name:u.user_metadata?.full_name||u.email,role:u.user_metadata?.role||"student"};
    const name=profile.full_name||u.email;
    $("welcomeName").textContent=name.split(" ")[0];$("sideName").textContent=name;$("sideRole").textContent=profile.role||"Member";
    $("avatarInitial").textContent=$("topAvatar").textContent=name.charAt(0).toUpperCase();
    await refreshAll();
  }
  $("signOut").addEventListener("click",async()=>{await db.auth.signOut();location.reload();});
  $("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
  document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
  document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.goto)));
  function showPage(page){
    document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
    $("page-"+page)?.classList.add("active");
    document.querySelectorAll(".nav-item").forEach(n=>n.classList.toggle("active",n.dataset.page===page));
    $("pageCrumb").textContent=({overview:"Overview",attendance:"Attendance",classes:"Classes & students",marks:"Marks",notices:"Notices"})[page]||"Overview";
    $("sidebar").classList.remove("open");
    if(page==="attendance") loadAttendance();
  }
  async function refreshAll(){await Promise.all([loadClasses(),loadStudents(),loadNotices(),loadMarks()]);await loadAttendance();updateStats();}
  async function loadClasses(){
    const {data,error}=await db.from("classes").select("*").order("name");
    if(error){toast("Classes: "+error.message);return;}
    classes=data||[];
    ["attendanceClass","studentClass"].forEach(id=>{const el=$(id),old=el.value;el.innerHTML=id==="attendanceClass"?'<option value="">All classes</option>':'<option value="">Choose a class</option>';classes.forEach(c=>el.add(new Option(c.name,c.id)));if(old)el.value=old;});
    $("classCount").textContent=classes.length;
    $("classList").innerHTML=classes.map(c=>`<div class="simple-row"><b>${esc(c.name)}</b><small>Class</small></div>`).join("")||'<p class="muted">No classes added yet.</p>';
  }
  async function loadStudents(){
    const {data,error}=await db.from("students").select("*, classes(name)").order("name");
    if(error){toast("Students: "+error.message);return;}
    students=data||[];
    $("studentCount").textContent=students.length;
    $("studentList").innerHTML=students.map(s=>`<div class="simple-row"><b>${esc(s.name)}</b><small>${esc(s.classes?.name||"No class")}</small></div>`).join("")||'<p class="muted">No students added yet.</p>';
    $("marksStudent").innerHTML='<option value="">Choose student</option>'+students.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("");
  }
  $("classForm").addEventListener("submit",async e=>{
    e.preventDefault();const name=$("className").value.trim();if(!name)return;
    const {error}=await db.from("classes").insert({name,created_by:user.id});if(error){toast(error.message);return;}
    $("className").value="";toast("Class added.");await loadClasses();updateStats();
  });
  $("studentForm").addEventListener("submit",async e=>{
    e.preventDefault();const name=$("studentName").value.trim(),class_id=$("studentClass").value,email=$("studentEmail").value.trim()||null;
    if(!class_id){toast("Choose a class first.");return;}
    const {error}=await db.from("students").insert({name,class_id,email,created_by:user.id});if(error){toast(error.message);return;}
    $("studentName").value="";$("studentEmail").value="";toast("Student added.");await loadStudents();updateStats();
  });
  $("attendanceClass").addEventListener("change",loadAttendance);
  $("attendanceDate").addEventListener("change",loadAttendance);
  $("studentSearch").addEventListener("input",renderAttendance);
  async function loadAttendance(){
    const date=$("attendanceDate").value||today;
    const {data,error}=await db.from("attendance").select("*").eq("attendance_date",date);
    if(error){toast("Attendance: "+error.message);return;}
    attendanceDraft={};(data||[]).forEach(a=>attendanceDraft[a.student_id]=a.status);
    renderAttendance();
  }
  function renderAttendance(){
    const cls=$("attendanceClass").value, query=$("studentSearch").value.toLowerCase();
    const list=students.filter(s=>(!cls||s.class_id===cls)&&s.name.toLowerCase().includes(query));
    $("attendanceRows").innerHTML=list.map(s=>`<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.classes?.name||classes.find(c=>c.id===s.class_id)?.name||"—")}</td><td><select class="status-select" data-student="${s.id}"><option value="present" ${attendanceDraft[s.id]==="present"?"selected":""}>Present</option><option value="absent" ${attendanceDraft[s.id]==="absent"?"selected":""}>Absent</option><option value="unmarked" ${!attendanceDraft[s.id]?"selected":""}>Not marked</option></select></td></tr>`).join("")||'<tr><td colspan="3" class="empty-cell">No students found. Add students in Classes & students.</td></tr>';
    document.querySelectorAll(".status-select").forEach(sel=>sel.addEventListener("change",()=>{attendanceDraft[sel.dataset.student]=sel.value==="unmarked"?null:sel.value;}));
  }
  $("saveAttendance").addEventListener("click",async()=>{
    const date=$("attendanceDate").value;if(!date){toast("Choose a date.");return;}
    const rows=Object.entries(attendanceDraft).filter(([,status])=>status).map(([student_id,status])=>({student_id,status,attendance_date:date,marked_by:user.id}));
    if(!rows.length){toast("Mark at least one student first.");return;}
    const {error}=await db.from("attendance").upsert(rows,{onConflict:"student_id,attendance_date"});
    if(error){toast(error.message);return;}toast("Attendance saved.");await updateStats();
  });
  async function loadMarks(){
    const {data,error}=await db.from("marks").select("*, students(name)").order("created_at",{ascending:false}).limit(100);
    if(error){toast("Marks: "+error.message);return;}
    $("marksRows").innerHTML=(data||[]).map(m=>`<tr><td>${esc(m.students?.name||"Student")}</td><td>${esc(m.subject)}</td><td><b>${m.score}/100</b></td><td>${new Date(m.created_at).toLocaleDateString()}</td></tr>`).join("")||'<tr><td colspan="4" class="empty-cell">No marks recorded yet.</td></tr>';
  }
  $("marksForm").addEventListener("submit",async e=>{
    e.preventDefault();const student_id=$("marksStudent").value,subject=$("subject").value.trim(),score=Number($("score").value);
    if(!student_id){toast("Choose a student.");return;}
    const {error}=await db.from("marks").insert({student_id,subject,score,created_by:user.id});if(error){toast(error.message);return;}
    $("subject").value="";$("score").value="";toast("Mark saved.");loadMarks();
  });
  async function loadNotices(){
    const {data,error}=await db.from("notices").select("*").order("created_at",{ascending:false}).limit(30);
    if(error){toast("Notices: "+error.message);return;}
    const list=data||[];$("noticeCount").textContent=list.length;
    $("noticeFeed").innerHTML=list.map(n=>noticeCard(n)).join("")||'<div class="panel"><p class="muted">No notices yet. Publish the first update.</p></div>';
    $("overviewNotices").innerHTML=list.slice(0,3).map(n=>`<div class="notice-mini"><b>${esc(n.title||"School notice")}</b><p>${esc(n.body)}</p><small>${new Date(n.created_at).toLocaleDateString()}</small></div>`).join("")||'<p class="muted">No notices yet.</p>';
  }
  function noticeCard(n){return `<article class="notice-card"><span class="eyebrow">SCHOOL NOTICE</span><p>${esc(n.body)}</p><small>Posted ${new Date(n.created_at).toLocaleString()}</small></article>`;}
  $("noticeForm").addEventListener("submit",async e=>{
    e.preventDefault();const body=$("noticeText").value.trim();if(!body)return;
    const {error}=await db.from("notices").insert({body,created_by:user.id});if(error){toast(error.message);return;}
    $("noticeText").value="";toast("Notice published.");loadNotices();
  });
  async function updateStats(){
    const {count:present}=await db.from("attendance").select("*",{count:"exact",head:true}).eq("attendance_date",today).eq("status","present");
    $("presentCount").textContent=present??0;
    const total=students.length, pct=total?Math.round(((present||0)/total)*100):0;
    $("attendanceSnapshot").innerHTML=`<div class="empty-icon">✓</div><b>${present||0} of ${total} students present</b><p>${pct}% attendance recorded for today. Keep your class records up to date.</p><button class="btn btn-soft" data-goto="attendance">Open attendance</button>`;
    $("attendanceSnapshot").querySelector("[data-goto]").addEventListener("click",()=>showPage("attendance"));
  }
  function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  db.auth.getSession().then(({data})=>{if(data.session)boot(data.session.user);});
  db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"){location.reload();}});
})();