/* EduPulse add-on features 1-4. Keep existing app.js and config.js unchanged. */
(() => {
  const cfg = window.EDUPULSE_CONFIG || {};
  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = msg => { const el=$('toast'); if(el){el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2800);} };
  let user=null, role='student', classes=[], students=[], channel=null, activePage='overview';
  const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const dateKey = new Date().toISOString().slice(0,10);

  function addNavigationAndPages(){
    const nav=document.querySelector('.main-nav'); const content=document.querySelector('.page-content');
    if(!nav||!content||$('ep-nav-analytics')) return;
    const items=[['analytics','▥','Analytics'],['reports','▤','Student reports'],['timetable','▦','Timetable'],['notifications','◉','Notifications']];
    items.forEach(([id,icon,label])=>{const b=document.createElement('button');b.className='feature-nav-item';b.id='ep-nav-'+id;b.dataset.epPage=id;b.innerHTML=`<span>${icon}</span>${label}`;nav.appendChild(b);b.addEventListener('click',()=>showPage(id));});
    const sections={
      analytics:`<div class="page-heading"><div><span class="eyebrow">SCHOOL INSIGHTS</span><h1>Smart analytics</h1><p class="muted">A live summary of attendance and academic performance.</p></div><button class="btn btn-soft" id="ep-refresh-analytics">Refresh</button></div><div class="ep-feature-grid"><article class="ep-feature-card"><small>Total students</small><strong id="ep-total-students">—</strong><small>In the student directory</small></article><article class="ep-feature-card"><small>Today's attendance</small><strong id="ep-today-rate">—</strong><small id="ep-today-detail">Present / marked</small></article><article class="ep-feature-card"><small>Average marks</small><strong id="ep-average-marks">—</strong><small>Across recorded scores</small></article></div><div class="ep-feature-grid"><article class="ep-feature-card"><small>Present today</small><strong id="ep-present">—</strong></article><article class="ep-feature-card"><small>Absent today</small><strong id="ep-absent">—</strong></article><article class="ep-feature-card"><small>Marks recorded</small><strong id="ep-marks-count">—</strong></article></div><article class="ep-feature-card"><b>Attendance by class</b><div id="ep-class-analytics" class="ep-feature-muted" style="margin-top:12px">Loading…</div></article>`,
      reports:`<div class="page-heading"><div><span class="eyebrow">ACADEMIC RECORDS</span><h1>Student reports</h1><p class="muted">Choose a student to build a printable performance report.</p></div></div><div class="ep-feature-toolbar"><select id="ep-report-student"><option value="">Choose a student</option></select><button class="btn btn-primary" id="ep-build-report">Generate report</button><button class="btn btn-soft" id="ep-print-report" disabled>Print / Save PDF</button></div><div id="ep-report-output" class="ep-feature-muted">Select a student to generate their report.</div>`,
      timetable:`<div class="page-heading"><div><span class="eyebrow">WEEKLY PLANNER</span><h1>Digital timetable</h1><p class="muted">View the weekly class schedule.</p></div></div><div id="ep-timetable-form-wrap" class="ep-feature-card" style="margin-bottom:16px"><form id="ep-timetable-form" class="ep-feature-form"><select id="ep-class" required><option value="">Choose class</option></select><select id="ep-day" required>${days.map((d,i)=>`<option value="${i}">${d}</option>`).join('')}</select><input id="ep-subject" placeholder="Subject" required><input id="ep-start" type="time" required><input id="ep-end" type="time" required><input id="ep-room" placeholder="Room (optional)"><button class="btn btn-primary" type="submit">Add lesson</button></form><small class="ep-feature-muted">Only authorised teachers can add lessons.</small></div><div class="ep-feature-toolbar"><select id="ep-filter-day"><option value="">All days</option>${days.map((d,i)=>`<option value="${i}">${d}</option>`).join('')}</select></div><div class="ep-feature-card"><div class="table-wrap"><table class="ep-feature-table"><thead><tr><th>DAY</th><th>TIME</th><th>CLASS</th><th>SUBJECT</th><th>ROOM</th><th></th></tr></thead><tbody id="ep-timetable-rows"><tr><td colspan="6">Loading…</td></tr></tbody></table></div></div>`,
      notifications:`<div class="page-heading"><div><span class="eyebrow">SCHOOL UPDATES</span><h1>Live notifications</h1><p class="muted">New school notices appear here automatically when realtime is enabled.</p></div><button class="btn btn-soft" id="ep-refresh-notices">Refresh</button></div><div class="ep-feature-card"><div id="ep-notification-feed">Loading notices…</div></div>`
    };
    Object.entries(sections).forEach(([id,html])=>{const s=document.createElement('section');s.id='ep-page-'+id;s.className='ep-feature-page';s.innerHTML=html;content.appendChild(s);});
    document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.page==='overview')showPage('overview');}));
    $('ep-refresh-analytics').addEventListener('click',loadAnalytics);
    $('ep-build-report').addEventListener('click',buildReport);
    $('ep-print-report').addEventListener('click',()=>window.print());
    $('ep-filter-day').addEventListener('change',loadTimetable);
    $('ep-timetable-form').addEventListener('submit',saveLesson);
    $('ep-refresh-notices').addEventListener('click',loadNotifications);
  }
  function showPage(id){
    activePage=id;
    document.querySelectorAll('.page,.ep-feature-page').forEach(p=>p.classList.remove('active'));
    if(id==='overview') $('page-overview')?.classList.add('active'); else $('ep-page-'+id)?.classList.add('active');
    document.querySelectorAll('.nav-item,.feature-nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===id||b.dataset.epPage===id));
    const names={overview:'Overview',analytics:'Analytics',reports:'Student reports',timetable:'Timetable',notifications:'Notifications'};
    if($('pageCrumb')) $('pageCrumb').textContent=names[id]||id;
    $('sidebar')?.classList.remove('open');
    if(id==='analytics')loadAnalytics(); if(id==='reports')loadReportStudents(); if(id==='timetable')loadTimetable(); if(id==='notifications')loadNotifications();
  }
  async function loadBase(){
    const [c,s]=await Promise.all([db.from('classes').select('id,name').order('name'),db.from('students').select('id,name,class_id,classes(name)').order('name')]);
    if(!c.error)classes=c.data||[]; if(!s.error)students=s.data||[];
    const cls=$('ep-class'); if(cls)cls.innerHTML='<option value="">Choose class</option>'+classes.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
    const sel=$('ep-report-student'); if(sel)sel.innerHTML='<option value="">Choose a student</option>'+students.map(x=>`<option value="${esc(x.id)}">${esc(x.name)} — ${esc(x.classes?.name||'No class')}</option>`).join('');
    $('ep-timetable-form-wrap')?.classList.toggle('hidden',role!=='teacher');
  }
  async function loadAnalytics(){
    const [a,m]=await Promise.all([db.from('attendance').select('student_id,status,attendance_date').eq('attendance_date',dateKey),db.from('marks').select('score')]);
    if(a.error||m.error){toast('Analytics could not load. Check your Supabase read permissions.');return;}
    const rows=a.data||[],present=rows.filter(x=>x.status==='present').length,absent=rows.filter(x=>x.status==='absent').length,marked=present+absent;
    $('ep-total-students').textContent=students.length;$('ep-present').textContent=present;$('ep-absent').textContent=absent;
    $('ep-today-rate').textContent=marked?Math.round(present/marked*100)+'%':'—';$('ep-today-detail').textContent=`${present} present of ${marked} marked`;
    const scores=(m.data||[]).map(x=>Number(x.score)).filter(Number.isFinite);$('ep-marks-count').textContent=scores.length;$('ep-average-marks').textContent=scores.length?(scores.reduce((x,y)=>x+y,0)/scores.length).toFixed(1)+'/100':'—';
    const byClass=classes.map(c=>{const ids=new Set(students.filter(s=>s.class_id===c.id).map(s=>s.id));const ar=rows.filter(x=>ids.has(x.student_id));const p=ar.filter(x=>x.status==='present').length;return `<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #eee8dc"><b>${esc(c.name)}</b><span>${p}/${ar.length} present${ar.length?' · '+Math.round(p/ar.length*100)+'%':''}</span></div>`;}).join('');
    $('ep-class-analytics').innerHTML=byClass||'No class records yet.';
  }
  async function loadReportStudents(){if(role!=='teacher'){$('ep-report-output').textContent='Student reports are available to teachers only.';$('ep-report-student').disabled=true;return;}await loadBase();}
  async function buildReport(){
    if(role!=='teacher'){toast('Only teachers can generate student reports.');return;}
    const id=$('ep-report-student').value;if(!id){toast('Choose a student first.');return;}
    const student=students.find(s=>s.id===id);if(!student)return;
    const [a,m]=await Promise.all([db.from('attendance').select('status,attendance_date').eq('student_id',id).order('attendance_date',{ascending:false}),db.from('marks').select('subject,score,created_at').eq('student_id',id).order('created_at',{ascending:false})]);
    if(a.error||m.error){toast('Could not load this student report.');return;}
    const ar=a.data||[],mr=m.data||[],p=ar.filter(x=>x.status==='present').length,rate=ar.length?Math.round(p/ar.length*100):0,avg=mr.length?mr.reduce((sum,x)=>sum+Number(x.score),0)/mr.length:null;
    $('ep-report-output').innerHTML=`<article class="ep-feature-report"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><span class="eyebrow">EDUPULSE · STUDENT REPORT</span><h2>${esc(student.name)}</h2><p class="ep-feature-muted">${esc(student.classes?.name||classes.find(c=>c.id===student.class_id)?.name||'Class not assigned')} · Generated ${new Date().toLocaleDateString()}</p></div><span class="ep-feature-pill">Academic summary</span></div><div style="margin:22px 0"><span class="report-stat"><strong>${rate}%</strong><small>Attendance</small></span><span class="report-stat"><strong>${avg===null?'—':avg.toFixed(1)+'/100'}</strong><small>Average marks</small></span><span class="report-stat"><strong>${ar.length}</strong><small>Days marked</small></span></div><h3>Marks</h3><div class="table-wrap"><table class="ep-feature-table"><thead><tr><th>SUBJECT</th><th>SCORE</th><th>DATE</th></tr></thead><tbody>${mr.map(x=>`<tr><td>${esc(x.subject)}</td><td>${esc(x.score)}/100</td><td>${x.created_at?new Date(x.created_at).toLocaleDateString():'—'}</td></tr>`).join('')||'<tr><td colspan="3">No marks recorded.</td></tr>'}</tbody></table></div><h3 style="margin-top:22px">Attendance history</h3><div class="table-wrap"><table class="ep-feature-table"><thead><tr><th>DATE</th><th>STATUS</th></tr></thead><tbody>${ar.map(x=>`<tr><td>${esc(x.attendance_date)}</td><td>${esc(x.status)}</td></tr>`).join('')||'<tr><td colspan="2">No attendance recorded.</td></tr>'}</tbody></table></div></article>`;
    $('ep-print-report').disabled=false;
  }
  async function loadTimetable(){
    const {data,error}=await db.from('timetable').select('*,classes(name)').order('weekday').order('starts_at');
    if(error){$('ep-timetable-rows').innerHTML='<tr><td colspan="6">Timetable is not available yet. Run timetable-setup.sql in Supabase.</td></tr>';return;}
    const filter=$('ep-filter-day').value;const list=(data||[]).filter(x=>filter===''||String(x.weekday)===filter);
    $('ep-timetable-rows').innerHTML=list.map(x=>`<tr><td>${days[x.weekday]||'—'}</td><td>${esc(String(x.starts_at).slice(0,5))}–${esc(String(x.ends_at).slice(0,5))}</td><td>${esc(x.classes?.name||'—')}</td><td><b>${esc(x.subject)}</b></td><td>${esc(x.room||'—')}</td><td>${role==='teacher'?`<button class="text-btn ep-delete-lesson" data-id="${esc(x.id)}">Delete</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6">No lessons added yet.</td></tr>';
    document.querySelectorAll('.ep-delete-lesson').forEach(b=>b.addEventListener('click',()=>deleteLesson(b.dataset.id)));
  }
  async function saveLesson(e){e.preventDefault();if(role!=='teacher'){toast('Only teachers can edit the timetable.');return;}const payload={class_id:$('ep-class').value,weekday:Number($('ep-day').value),subject:$('ep-subject').value.trim(),starts_at:$('ep-start').value,ends_at:$('ep-end').value,room:$('ep-room').value.trim()||null,created_by:user.id};if(!payload.class_id||!payload.subject||!payload.starts_at||!payload.ends_at||payload.ends_at<=payload.starts_at){toast('Check class, subject and lesson times.');return;}const {error}=await db.from('timetable').insert(payload);if(error){toast(error.message);return;}$('ep-timetable-form').reset();toast('Lesson added.');loadTimetable();}
  async function deleteLesson(id){if(role!=='teacher'||!confirm('Delete this timetable lesson?'))return;const {error}=await db.from('timetable').delete().eq('id',id);if(error){toast(error.message);return;}toast('Lesson deleted.');loadTimetable();}
  async function loadNotifications(){const {data,error}=await db.from('notices').select('*').order('created_at',{ascending:false}).limit(60);if(error){$('ep-notification-feed').textContent='Could not load notices.';return;}renderNotifications(data||[]);}
  function renderNotifications(list){$('ep-notification-feed').innerHTML=list.map(n=>`<article class="ep-feature-notice"><b>${esc(n.title||'School notice')}</b><p>${esc(n.body)}</p><small>${n.created_at?new Date(n.created_at).toLocaleString():''}</small></article>`).join('')||'<p class="ep-feature-muted">No notifications yet.</p>';}
  function setupRealtime(){if(channel)db.removeChannel(channel);channel=db.channel('edupulse-live-notices').on('postgres_changes',{event:'*',schema:'public',table:'notices'},()=>{loadNotifications();toast('New school notice received.');}).subscribe();}
  async function start(session){if(!session?.user||user?.id===session.user.id)return;user=session.user;const {data,error}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();role=error?'student':(data?.role||'student');addNavigationAndPages();await loadBase();setupRealtime();}
  db.auth.getSession().then(({data})=>start(data.session));
  db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_IN'&&session)start(session);if(event==='SIGNED_OUT'){user=null;role='student';if(channel)db.removeChannel(channel);}});
  // Existing app uses buttons with data-page; preserve its navigation and add feature pages.
})();
