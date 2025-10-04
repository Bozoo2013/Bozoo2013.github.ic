// script.js

// ----- بيانات في الذاكرة -----
let tasks = []; // كل مهمة: { id, title, subject, due (ISO), important (bool), reminderMins, done }

// ----- عناصر الواجهة -----
const form = document.getElementById('taskForm');
const titleInput = document.getElementById('title');
const subjectInput = document.getElementById('subject');
const dateInput = document.getElementById('dueDate');
const timeInput = document.getElementById('dueTime');
const importantInput = document.getElementById('important');
const reminderSelect = document.getElementById('reminder');
const tasksContainer = document.getElementById('tasksContainer');
const addBtn = document.getElementById('addBtn');


// ----- تحميل و حفظ (localStorage) -----
function saveTasks() {
  localStorage.setItem('hw_tasks_v1', JSON.stringify(tasks));
}
function loadTasks() {
  const s = localStorage.getItem('hw_tasks_v1');
  if (s) tasks = JSON.parse(s);
  else tasks = [];
}

// ----- إنشاء عنصر HTML لمهمة -----
function createTaskElement(task) {
  const wrap = document.createElement('div');
  wrap.className = 'task' + (task.important ? ' important' : '') + (task.done ? ' done' : '');

  const left = document.createElement('div');
  left.className = 'left';

  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = task.done;
  cb.addEventListener('change', () => toggleDone(task.id));

  const info = document.createElement('div');
  info.innerHTML = `<strong>${escapeHtml(task.title)}</strong><br>
    <small>${escapeHtml(task.subject || '')} — ${formatDateTime(task.due)}</small>`;

  left.appendChild(cb);
  left.appendChild(info);

  const actions = document.createElement('div');
  actions.className = 'actions';

  const editBtn = document.createElement('button');
  editBtn.textContent = 'تعديل';
  editBtn.addEventListener('click', () => startEdit(task.id));

  const delBtn = document.createElement('button');
  delBtn.textContent = 'حذف';
  delBtn.addEventListener('click', () => deleteTask(task.id));

  actions.appendChild(editBtn);
  actions.appendChild(delBtn);

  wrap.appendChild(left);
  wrap.appendChild(actions);

  return wrap;
}

// ----- استدعاء إعادة العرض -----
function renderTasks() {
  tasksContainer.innerHTML = '';
  if (tasks.length === 0) {
    tasksContainer.innerHTML = '<p>لا توجد واجبات</p>';
    return;
  }
  // فرز حسب التاريخ
  tasks.sort((a,b) => new Date(a.due) - new Date(b.due));
  tasks.forEach(t => tasksContainer.appendChild(createTaskElement(t)));
}

// ----- مساعدة تنسيق التاريخ -----
function formatDateTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('ar-EG', { dateStyle:'short', timeStyle:'short' });
}

// ----- إضافة مهمة جديدة -----
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const subject = subjectInput.value.trim();
  const date = dateInput.value;
  const time = timeInput.value;
  if (!title || !date || !time) return alert('اكتب اسم الواجب وحدد التاريخ والوقت');
  const dueIso = new Date(`${date}T${time}`).toISOString();
  const task = {
    id: Date.now().toString(),
    title,
    subject,
    due: dueIso,
    important: importantInput.checked,
    reminderMins: parseInt(reminderSelect.value, 10),
    done: false
  };
  tasks.push(task);
  saveTasks();
  renderTasks();
  scheduleNotification(task);
  form.reset();
});

// ----- حذف -----
function deleteTask(id) {
  if (!confirm('هل تريد حذف هذا الواجب؟')) return;
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
}

// ----- تعديل (مبدأي) -----
let editingId = null;
function startEdit(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  editingId = id;
  titleInput.value = t.title;
  subjectInput.value = t.subject;
  const d = new Date(t.due);
  dateInput.value = d.toISOString().slice(0,10);
  timeInput.value = d.toTimeString().slice(0,5);
  importantInput.checked = !!t.important;
  reminderSelect.value = String(t.reminderMins || 1440);
  addBtn.textContent = 'حفظ التعديل';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function finishEdit() {
  if (!editingId) return;
  const t = tasks.find(x => x.id === editingId);
  if (!t) return;
  t.title = titleInput.value.trim();
  t.subject = subjectInput.value.trim();
  t.due = new Date(`${dateInput.value}T${timeInput.value}`).toISOString();
  t.important = importantInput.checked;
  t.reminderMins = parseInt(reminderSelect.value, 10);
  saveTasks();
  renderTasks();
  scheduleNotification(t);
  editingId = null;
  addBtn.textContent = 'أضف الواجب';
  form.reset();
}

// تعديل عند الضغط على زر الحفظ أثناء التعديل
addBtn.addEventListener('click', (e) => {
  if (editingId) {
    // small delay because form submit prevented earlier
    e.preventDefault();
    finishEdit();
  }
});

// ----- تغيير حالة المنتهى -----
function toggleDone(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  saveTasks();
  renderTasks();
}

// ----- حفظ/تحميل عند بداية الصفحة -----
loadTasks();
renderTasks();

// ----- إشعارات (Notification API) -----
if ('Notification' in window) {
  if (Notification.permission !== 'granted' && Notification.permission !== 'denied') {
    Notification.requestPermission();
  }
}

// جدولة إشعار لمهمة واحدة
function scheduleNotification(task) {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const due = new Date(task.due);
    const notifyAt = new Date(due.getTime() - (task.reminderMins || 1440) * 60 * 1000);
    const delay = notifyAt.getTime() - Date.now();
    // فقط إذا الوقت مستقبلي
    if (delay > 0 && delay < 1000 * 60 * 60 * 24 * 30) { // جدول فقط لمسافة زمنية معقولة (شهر)
      setTimeout(() => {
        if (!task.done) {
          new Notification('تذكير بالواجب', {
            body: `${task.title} — ستسلم بعد ${task.reminderMins} دقيقة/دقائق`,
            tag: task.id
          });
        }
      }, delay);
    }
  } catch (err) {
    console.log('notify err', err);
  }
}

// عند فتح الصفحة نعيد جدولة الاشعارات للمهام القادمة
function scheduleAllOnLoad() {
  if (Notification.permission !== 'granted') return;
  tasks.forEach(t => scheduleNotification(t));
}
scheduleAllOnLoad();
// ----- دالة مساعدة للهروب من HTML -----
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
function printTasks() {
  window.print();
}
async function exportPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(16);
  doc.text("📘 قائمة الواجبات", 10, 15);

  let y = 30;
  tasks.forEach((t, i) => {
    const d = new Date(t.due);
    const line = `${i+1}. ${t.title} (${t.subject}) - ${d.toLocaleString("ar-EG")}`;
    doc.text(line, 10, y);
    y += 10;
  });

  doc.save("homework.pdf");
}
function addStudent(){
  const name = document.getElementById('studentName').value;
  const classId = document.getElementById('studentClass').value;
  const students = JSON.parse(localStorage.getItem('students')||'[]');
  students.push({id:Date.now(), name, classId});
  localStorage.setItem('students', JSON.stringify(students));
  renderStudents();
}

function addTeacher(){
  const name = document.getElementById('teacherName').value;
  const subject = document.getElementById('teacherSubject').value;
  const teachers = JSON.parse(localStorage.getItem('teachers')||'[]');
  teachers.push({id:Date.now(), name, subject});
  localStorage.setItem('teachers', JSON.stringify(teachers));
  renderTeachers();
}

function sendAnnouncement(){
  const text = document.getElementById('announcementText').value;
  const announcements = JSON.parse(localStorage.getItem('announcements')||'[]');
  announcements.push({id:Date.now(), text, date:new Date().toLocaleString()});
  localStorage.setItem('announcements', JSON.stringify(announcements));
  renderAnnouncements();
}

function renderStudents(){
  const students = JSON.parse(localStorage.getItem('students')||'[]');
  document.getElementById('allStudents').innerHTML = "<h4>الطلاب:</h4>" + students.map(s=>`${s.name} - ${s.classId}`).join("<br>");
}

function renderTeachers(){
  const teachers = JSON.parse(localStorage.getItem('teachers')||'[]');
  document.getElementById('allTeachers').innerHTML = "<h4>المعلمين:</h4>" + teachers.map(t=>`${t.name} (${t.subject})`).join("<br>");
}

function renderAnnouncements(){
  const announcements = JSON.parse(localStorage.getItem('announcements')||'[]');
  document.getElementById('announcements').innerHTML = "<h4>الإعلانات:</h4>" + announcements.map(a=>`${a.text} (${a.date})`).join("<br>");
}

renderStudents();
renderTeachers();
renderAnnouncements();
function addStudent(){
  const name = document.getElementById('studentName').value;
  const classId = document.getElementById('studentClass').value;
  const students = JSON.parse(localStorage.getItem('students')||'[]');
  students.push({id:Date.now(), name, classId});
  localStorage.setItem('students', JSON.stringify(students));
  renderStudents();
}

function addTeacher(){
  const name = document.getElementById('teacherName').value;
  const subject = document.getElementById('teacherSubject').value;
  const teachers = JSON.parse(localStorage.getItem('teachers')||'[]');
  teachers.push({id:Date.now(), name, subject});
  localStorage.setItem('teachers', JSON.stringify(teachers));
  renderTeachers();
}

function sendAnnouncement(){
  const text = document.getElementById('announcementText').value;
  const announcements = JSON.parse(localStorage.getItem('announcements')||'[]');
  announcements.push({id:Date.now(), text, date:new Date().toLocaleString()});
  localStorage.setItem('announcements', JSON.stringify(announcements));
  renderAnnouncements();
}

function renderStudents(){
  const students = JSON.parse(localStorage.getItem('students')||'[]');
  document.getElementById('allStudents').innerHTML = "<h4>الطلاب:</h4>" + students.map(s=>`${s.name} - ${s.classId}`).join("<br>");
}

function renderTeachers(){
  const teachers = JSON.parse(localStorage.getItem('teachers')||'[]');
  document.getElementById('allTeachers').innerHTML = "<h4>المعلمين:</h4>" + teachers.map(t=>`${t.name} (${t.subject})`).join("<br>");
}

function renderAnnouncements(){
  const announcements = JSON.parse(localStorage.getItem('announcements')||'[]');
  document.getElementById('announcements').innerHTML = "<h4>الإعلانات:</h4>" + announcements.map(a=>`${a.text} (${a.date})`).join("<br>");
}

renderStudents();
renderTeachers();
renderAnnouncements();


