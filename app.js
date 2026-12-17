
(() => {
  const cfg = window.EDUPULSE_CONFIG || {};
  const clientLib = window.supabase;
  const $ = id => document.getElementById(id);

  const toast = msg => {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 3000);
  };

  if (!clientLib || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    toast("Supabase configuration is missing.");
    return;
  }

  const db = clientLib.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  let user = null;
  let profile = null;
  let classes = [];
  let students = [];
  let attendanceDraft = {};

  const today = new Date().toISOString().slice(0, 10);

  $("attendanceDate").value = today;
  $("todayLabel").textContent = new Date().toLocaleDateString(
    undefined,
    { weekday: "short", month: "short", day: "numeric" }
  );

  $("welcomeDate").textContent = new Date().toLocaleDateString(
    undefined,
    { weekday: "long", month: "long", day: "numeric" }
  ).toUpperCase();

  function isTeacher() {
    return profile?.role === "teacher";
  }

  function setAuthMode(register) {
    $("registerFields").classList.toggle("hidden", !register);
    $("authHeading").textContent = register
      ? "Create your account"
      : "Welcome back";

    $("authSub").textContent = register
      ? "Set up your EduPulse account to get started."
      : "Sign in to continue to your school space.";

    $("authSubmit").innerHTML = register
      ? 'Create account <span>→</span>'
      : 'Sign in <span>→</span>';

    $("switchText").textContent = register
      ? "Already have an account?"
      : "New to EduPulse?";

    $("switchMode").textContent = register
      ? "Sign in"
      : "Create an account";

    $("password").autocomplete = register
      ? "new-password"
      : "current-password";
  }

  let registering = false;

  $("switchMode").addEventListener("click", () => {
    registering = !registering;
    setAuthMode(registering);
  });

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    $("authSubmit").disabled = true;

    try {
      if (registering) {
        const name = $("fullName").value.trim();
        const role = $("role").value;
        const teacherCode = $("teacherCode")?.value.trim() || "";

        if (!name) {
          toast("Please enter your full name.");
          return;
        }

        if (role === "teacher" && !teacherCode) {
          toast("Enter the teacher verification key.");
          return;
        }

        const { data, error } = await db.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: name,
              role,
              teacher_code: role === "teacher" ? teacherCode : ""
            }
          }
        });

        if (error) throw error;

        if (data.session) {
          await boot(data.session.user);

          if (role === "teacher" && !isTeacher()) {
            toast("Incorrect teacher key. Your account was created as a student.");
          } else {
            toast("Account created successfully!");
          }
        } else {
          toast("Account created. Check your email to confirm, then sign in.");
        }
      } else {
        const { data, error } = await db.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        await boot(data.user);
        toast("Welcome back!");
      }
    } catch (err) {
      toast(err.message || "Something went wrong.");
    } finally {
      $("authSubmit").disabled = false;
    }
  });

  async function boot(u) {
    user = u;

    const { data: p, error } = await db
      .from("profiles")
      .select("*")
      .eq("id", u.id)
      .maybeSingle();

    if (error) {
      toast("Profile setup issue: " + error.message);
    }

    // Never trust signup metadata for permissions.
    // The role must come from the secured profiles table.
    profile = p || {
      full_name: u.user_metadata?.full_name || u.email,
      role: "student"
    };

    if (!["teacher", "student", "parent"].includes(profile.role)) {
      profile.role = "student";
    }

    $("authView").classList.add("hidden");
    $("appView").classList.remove("hidden");

    const name = profile.full_name || u.email;

    $("welcomeName").textContent = name.split(" ")[0];
    $("sideName").textContent = name;
    $("sideRole").textContent =
      profile.role.charAt(0).toUpperCase() + profile.role.slice(1);

    $("avatarInitial").textContent = name.charAt(0).toUpperCase();
    $("topAvatar").textContent = name.charAt(0).toUpperCase();

    applyRolePermissions();
    await refreshAll();
  }

  function applyRolePermissions() {
    const teacher = isTeacher();

    // Only teachers can open the classes and students directory.
    document.querySelectorAll('.nav-item[data-page="classes"]')
      .forEach(el => el.classList.toggle("hidden", !teacher));

    $("page-classes").classList.toggle("hidden", !teacher);

    // Hide all management forms from students and parents.
    [
      "classForm",
      "studentForm",
      "marksForm",
      "noticeForm"
    ].forEach(id => {
      const el = $(id);
      if (el) el.classList.toggle("hidden", !teacher);
    });

    // Hide the attendance save button and class filter.
    $("saveAttendance").classList.toggle("hidden", !teacher);
    $("attendanceClass").classList.toggle("hidden", !teacher);

    // Hide the teacher-only dashboard button.
    document.querySelectorAll(".welcome-row [data-goto='attendance']")
      .forEach(el => el.classList.toggle("hidden", !teacher));

    if (teacher) {
      $("page-attendance").querySelector("p.muted").textContent =
        "Mark students present or absent for each day.";

      $("page-marks").querySelector("p.muted").textContent =
        "Record and review student scores.";

      $("page-notices").querySelector("p.muted").textContent =
        "Share important updates with your school community.";
    } else {
      $("page-attendance").querySelector("p.muted").textContent =
        "View your attendance records.";

      $("page-marks").querySelector("p.muted").textContent =
        "View your marks and academic records.";

      $("page-notices").querySelector("p.muted").textContent =
        "Read school announcements.";
    }

    // Parents need a child-link relationship before child records
    // can be displayed. Until then, the database returns no child data.
  }

  $("signOut").addEventListener("click", async () => {
    await db.auth.signOut();
    location.reload();
  });

  $("mobileMenu").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });

  document.querySelectorAll(".nav-item").forEach(b => {
    b.addEventListener("click", () => showPage(b.dataset.page));
  });

  document.querySelectorAll("[data-goto]").forEach(b => {
    b.addEventListener("click", () => showPage(b.dataset.goto));
  });

  function showPage(page) {
    if (page === "classes" && !isTeacher()) {
      page = "overview";
      toast("Only teachers can access Classes & students.");
    }

    document.querySelectorAll(".page").forEach(p => {
      p.classList.remove("active");
    });

    $("page-" + page)?.classList.add("active");

    document.querySelectorAll(".nav-item").forEach(n => {
      n.classList.toggle("active", n.dataset.page === page);
    });

    $("pageCrumb").textContent = ({
      overview: "Overview",
      attendance: "Attendance",
      classes: "Classes & students",
      marks: "Marks",
      notices: "Notices"
    })[page] || "Overview";

    $("sidebar").classList.remove("open");

    if (page === "attendance") loadAttendance();
  }

  async function refreshAll() {
    await Promise.all([
      loadClasses(),
      loadStudents(),
      loadNotices(),
      loadMarks()
    ]);

    await loadAttendance();
    await updateStats();
  }

  async function loadClasses() {
    const { data, error } = await db
      .from("classes")
      .select("*")
      .order("name");

    if (error) {
      toast("Classes: " + error.message);
      return;
    }

    classes = data || [];

    ["attendanceClass", "studentClass"].forEach(id => {
      const el = $(id);
      const old = el.value;

      el.innerHTML = id === "attendanceClass"
        ? '<option value="">All classes</option>'
        : '<option value="">Choose a class</option>';

      classes.forEach(c => {
        el.add(new Option(c.name, c.id));
      });

      if (old) el.value = old;
    });

    $("classCount").textContent = classes.length;

    $("classList").innerHTML = classes.map(c => `
      <div class="simple-row">
        <b>${esc(c.name)}</b>
        <small>Class</small>
      </div>
    `).join("") || '<p class="muted">No classes added yet.</p>';
  }

  async function loadStudents() {
    const { data, error } = await db
      .from("students")
      .select("*, classes(name)")
      .order("name");

    if (error) {
      toast("Students: " + error.message);
      return;
    }

    students = data || [];

    $("studentCount").textContent = students.length;

    $("studentList").innerHTML = students.map(s => `
      <div class="simple-row">
        <b>${esc(s.name)}</b>
        <small>${esc(s.classes?.name || "No class")}</small>
      </div>
    `).join("") || '<p class="muted">No student records available.</p>';

    $("marksStudent").innerHTML =
      '<option value="">Choose student</option>' +
      students.map(s => `
        <option value="${esc(s.id)}">${esc(s.name)}</option>
      `).join("");
  }

  $("classForm").addEventListener("submit", async e => {
    e.preventDefault();

    if (!isTeacher()) {
      toast("Only teachers can add classes.");
      return;
    }

    const name = $("className").value.trim();
    if (!name) return;

    const { error } = await db.from("classes").insert({
      name,
      created_by: user.id
    });

    if (error) {
      toast(error.message);
      return;
    }

    $("className").value = "";
    toast("Class added.");
    await loadClasses();
    await updateStats();
  });

  $("studentForm").addEventListener("submit", async e => {
    e.preventDefault();

    if (!isTeacher()) {
      toast("Only teachers can add students.");
      return;
    }

    const name = $("studentName").value.trim();
    const class_id = $("studentClass").value;
    const email = $("studentEmail").value.trim() || null;

    if (!class_id) {
      toast("Choose a class first.");
      return;
    }

    const { error } = await db.from("students").insert({
      name,
      class_id,
      email,
      created_by: user.id
    });

    if (error) {
      toast(error.message);
      return;
    }

    $("studentName").value = "";
    $("studentEmail").value = "";
    toast("Student added.");

    await loadStudents();
    await updateStats();
  });

  $("attendanceClass").addEventListener("change", loadAttendance);
  $("attendanceDate").addEventListener("change", loadAttendance);
  $("studentSearch").addEventListener("input", renderAttendance);

  async function loadAttendance() {
    const date = $("attendanceDate").value || today;

    const { data, error } = await db
      .from("attendance")
      .select("*")
      .eq("attendance_date", date);

    if (error) {
      toast("Attendance: " + error.message);
      return;
    }

    attendanceDraft = {};

    (data || []).forEach(a => {
      attendanceDraft[a.student_id] = a.status;
    });

    renderAttendance();
  }

  function renderAttendance() {
    const cls = $("attendanceClass").value;
    const query = $("studentSearch").value.toLowerCase();

    const list = students.filter(s =>
      (!isTeacher() || !cls || s.class_id === cls) &&
      s.name.toLowerCase().includes(query)
    );

    $("attendanceRows").innerHTML = list.map(s => {
      const status = attendanceDraft[s.id];

      const statusCell = isTeacher()
        ? `
          <select class="status-select" data-student="${esc(s.id)}">
            <option value="present" ${status === "present" ? "selected" : ""}>Present</option>
            <option value="absent" ${status === "absent" ? "selected" : ""}>Absent</option>
            <option value="unmarked" ${!status ? "selected" : ""}>Not marked</option>
          </select>
        `
        : `<span>${status ? esc(status.charAt(0).toUpperCase() + status.slice(1)) : "Not marked"}</span>`;

      return `
        <tr>
          <td><b>${esc(s.name)}</b></td>
          <td>${esc(s.classes?.name || classes.find(c => c.id === s.class_id)?.name || "—")}</td>
          <td>${statusCell}</td>
        </tr>
      `;
    }).join("") || `
      <tr>
        <td colspan="3" class="empty-cell">
          No attendance records found for this date.
        </td>
      </tr>
    `;

    document.querySelectorAll(".status-select").forEach(sel => {
      sel.addEventListener("change", () => {
        if (!isTeacher()) return;

        attendanceDraft[sel.dataset.student] =
          sel.value === "unmarked" ? null : sel.value;
      });
    });
  }

  $("saveAttendance").addEventListener("click", async () => {
    if (!isTeacher()) {
      toast("Only teachers can save attendance.");
      return;
    }

    const date = $("attendanceDate").value;

    if (!date) {
      toast("Choose a date.");
      return;
    }

    const rows = Object.entries(attendanceDraft)
      .filter(([, status]) => status)
      .map(([student_id, status]) => ({
        student_id,
        status,
        attendance_date: date,
        marked_by: user.id
      }));

    if (!rows.length) {
      toast("Mark at least one student first.");
      return;
    }

    const { error } = await db
      .from("attendance")
      .upsert(rows, {
        onConflict: "student_id,attendance_date"
      });

    if (error) {
      toast(error.message);
      return;
    }

    toast("Attendance saved.");
    await loadAttendance();
    await updateStats();
  });

  async function loadMarks() {
    const { data, error } = await db
      .from("marks")
      .select("*, students(name)")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      toast("Marks: " + error.message);
      return;
    }

    $("marksRows").innerHTML = (data || []).map(m => `
      <tr>
        <td>${esc(m.students?.name || "Student")}</td>
        <td>${esc(m.subject)}</td>
        <td><b>${esc(m.score)}/100</b></td>
        <td>${m.created_at ? new Date(m.created_at).toLocaleDateString() : "—"}</td>
      </tr>
    `).join("") || `
      <tr>
        <td colspan="4" class="empty-cell">No marks recorded yet.</td>
      </tr>
    `;
  }

  $("marksForm").addEventListener("submit", async e => {
    e.preventDefault();

    if (!isTeacher()) {
      toast("Only teachers can add marks.");
      return;
    }

    const student_id = $("marksStudent").value;
    const subject = $("subject").value.trim();
    const score = Number($("score").value);

    if (!student_id) {
      toast("Choose a student.");
      return;
    }

    if (!subject || !Number.isFinite(score) || score < 0 || score > 100) {
      toast("Enter a valid subject and score from 0 to 100.");
      return;
    }

    const { error } = await db.from("marks").insert({
      student_id,
      subject,
      score,
      created_by: user.id
    });

    if (error) {
      toast(error.message);
      return;
    }

    $("subject").value = "";
    $("score").value = "";

    toast("Mark saved.");
    await loadMarks();
  });

  async function loadNotices() {
    const { data, error } = await db
      .from("notices")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      toast("Notices: " + error.message);
      return;
    }

    const list = data || [];

    $("noticeCount").textContent = list.length;

    $("noticeFeed").innerHTML = list.map(n => noticeCard(n)).join("") ||
      '<div class="panel"><p class="muted">No notices yet.</p></div>';

    $("overviewNotices").innerHTML = list.slice(0, 3).map(n => `
      <div class="notice-mini">
        <b>${esc(n.title || "School notice")}</b>
        <p>${esc(n.body)}</p>
        <small>${n.created_at ? new Date(n.created_at).toLocaleDateString() : ""}</small>
      </div>
    `).join("") || '<p class="muted">No notices yet.</p>';
  }

  function noticeCard(n) {
    return `
      <article class="notice-card">
        <span class="eyebrow">SCHOOL NOTICE</span>
        <p>${esc(n.body)}</p>
        <small>Posted ${n.created_at ? new Date(n.created_at).toLocaleString() : ""}</small>
      </article>
    `;
  }

  $("noticeForm").addEventListener("submit", async e => {
    e.preventDefault();

    if (!isTeacher()) {
      toast("Only teachers can publish notices.");
      return;
    }

    const body = $("noticeText").value.trim();
    if (!body) return;

    const { error } = await db.from("notices").insert({
      body,
      created_by: user.id
    });

    if (error) {
      toast(error.message);
      return;
    }

    $("noticeText").value = "";
    toast("Notice published.");
    await loadNotices();
  });

  async function updateStats() {
    const { count: present, error } = await db
      .from("attendance")
      .select("*", { count: "exact", head: true })
      .eq("attendance_date", today)
      .eq("status", "present");

    if (error) {
      toast("Statistics: " + error.message);
    }

    $("presentCount").textContent = present ?? 0;

    const total = students.length;
    const pct = total
      ? Math.round(((present || 0) / total) * 100)
      : 0;

    $("attendanceSnapshot").innerHTML = `
      <div class="empty-icon">✓</div>
      <b>${present || 0} of ${total} students present</b>
      <p>${pct}% attendance recorded for today.</p>
      <button class="btn btn-soft" data-goto="attendance">
        View attendance
      </button>
    `;

    $("attendanceSnapshot")
      .querySelector("[data-goto]")
      .addEventListener("click", () => showPage("attendance"));
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  db.auth.getSession().then(({ data, error }) => {
    if (error) {
      toast(error.message);
      return;
    }

    if (data.session) {
      boot(data.session.user).catch(err => {
        toast(err.message || "Could not load your account.");
      });
    }
  });

  db.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") {
      location.reload();
    }
  });
})();
