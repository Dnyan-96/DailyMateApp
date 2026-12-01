// ==========================================
    // 1. INDEXEDDB OFFLINE STORAGE ENGINE
    // ==========================================
    const DB_NAME = 'DailyMatePWA_DB';
    const DB_VERSION = 1;
    let db = null;

    const DEFAULT_STATE = {
      profile: { name: 'J.Snow', progress: 80, scratchPad: '' },
      notes: [
        {
          id: 'n1',
          icon: '✨',
          title: 'Sketch One UIScreen..',
          body: 'Four app project unfinished.. Review mobile viewport spacing and card elevation.',
          date: '12 Jan 2027',
          tag: 'High Priority',
          color: 'lavender',
          shared: true,
          updatedAt: 1799712000000
        },
        {
          id: 'n2',
          icon: '🧠',
          title: "Review yesterday's designs..",
          body: 'There are many question about component states, dark pill nav contrast, and typography hierarchy.',
          date: '11 Jan 2027',
          tag: 'Productive',
          color: 'sky',
          shared: true,
          updatedAt: 1799625600000
        },
        {
          id: 'n3',
          icon: '📖',
          title: 'Read 10 mins a design artic..',
          body: 'Focus on micro-interactions, gesture thresholds, and offline-first local database caching.',
          date: '10 Jan 2027',
          tag: 'Design',
          color: 'peach',
          shared: false,
          updatedAt: 1799539200000
        },
        {
          id: 'n4',
          icon: '🚀',
          title: 'GitHub Pages PWA Checklist',
          body: 'Verify relative service worker scope, manifest icons, and IndexedDB persistence.',
          date: '09 Jan 2027',
          tag: 'Productive',
          color: 'mint',
          shared: true,
          updatedAt: 1799452800000
        }
      ],
      tasks: [
        { id: 't1', title: 'Finalize DailyMate mobile layouts', priority: 'High Priority', done: false },
        { id: 't2', title: 'Test offline mode in Chrome DevTools', priority: 'Productive', done: true },
        { id: 't3', title: 'Prepare client presentation deck', priority: 'Routine', done: false }
      ],
      selectedDay: 17,
      events: [
        {
          id: 'e1',
          day: 17,
          slot: '08:30 AM',
          title: '60min Push-up & Stretching Exercise..',
          range: '08:30 AM - 9:30 AM',
          theme: 'pink'
        },
        {
          id: 'e2',
          day: 17,
          slot: '11:31 AM',
          title: 'Schedule Client Meeting..',
          range: '11:31 AM - 1:00 PM',
          theme: 'blue',
          hasBreakAfter: true
        },
        {
          id: 'e3',
          day: 17,
          slot: '02:30 PM',
          title: 'Share Concepts with Dev..',
          range: '02:30 PM - 4:30 PM',
          theme: 'purple'
        }
      ]
    };

    let appState = JSON.parse(JSON.stringify(DEFAULT_STATE));
    let currentTab = 'home';
    let currentNoteFilter = 'all';
    let searchQuery = '';
    let pendingAttachment = null;

    function openDatabase() {
      return new Promise((resolve) => {
        if (!window.indexedDB) {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const database = e.target.result;
          if (!database.objectStoreNames.contains('state')) {
            database.createObjectStore('state');
          }
        };
        req.onsuccess = (e) => {
          db = e.target.result;
          resolve(db);
        };
        req.onerror = () => resolve(null);
      });
    }

    async function loadState() {
      await openDatabase();
      if (db) {
        return new Promise((resolve) => {
          const tx = db.transaction('state', 'readonly');
          const store = tx.objectStore('state');
          const req = store.get('appState');
          req.onsuccess = () => {
            if (req.result) {
              appState = { ...DEFAULT_STATE, ...req.result };
            } else {
              persistState();
            }
            resolve();
          };
          req.onerror = () => resolve();
        });
      } else {
        const saved = localStorage.getItem(DB_NAME);
        if (saved) appState = { ...DEFAULT_STATE, ...JSON.parse(saved) };
      }
    }

    function persistState() {
      try {
        localStorage.setItem(DB_NAME, JSON.stringify(appState));
      } catch (e) {}
      if (db) {
        const tx = db.transaction('state', 'readwrite');
        tx.objectStore('state').put(appState, 'appState');
      }
    }

    // ==========================================
    // 2. UI RENDERING & NAVIGATION
    // ==========================================
    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }

    function switchTab(tab) {
      currentTab = tab;
      document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
      document.getElementById(`screen-${tab}`).classList.add('active');

      document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
      });

      const bell = document.getElementById('bellIcon');
      const dots = document.getElementById('dotsIcon');
      const fab = document.getElementById('floatingAddBtn');

      if (tab === 'home') {
        bell.style.display = 'block';
        dots.style.display = 'none';
        fab.classList.remove('visible');
      } else {
        bell.style.display = 'none';
        dots.style.display = 'block';
        fab.classList.toggle('visible', tab === 'notes' || tab === 'calendar');
      }

      renderAll();
    }

    function renderProfile() {
      const name = appState.profile.name || 'J.Snow';
      document.getElementById('headerGreeting').innerHTML = `Hi, ${escapeHtml(name)} <span>👋</span>`;
      const initials = name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'JS';
      document.getElementById('headerAvatar').textContent = initials;
      document.getElementById('profileNameInput').value = name;

      const pct = appState.profile.progress ?? 80;
      document.getElementById('profileProgressFill').style.width = `${pct}%`;
      document.getElementById('profileProgressPct').textContent = `${pct}% Done`;
      document.getElementById('profileSubText').textContent = pct >= 100 ? 'All Set & Synced' : 'Profile Setup';
      document.getElementById('scratchPadInput').value = appState.profile.scratchPad || '';
    }

    function renderNotes() {
      const container = document.getElementById('notesListContainer');
      let list = [...appState.notes];

      if (currentNoteFilter === 'High Priority') {
        list = list.filter(n => n.tag === 'High Priority');
      } else if (currentNoteFilter === 'recent') {
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      } else if (currentNoteFilter === 'shared') {
        list = list.filter(n => n.shared);
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(n => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tag.toLowerCase().includes(q));
      }

      document.getElementById('notesCountLabel').textContent = `${list.length} Note${list.length === 1 ? '' : 's'}`;

      if (!list.length) {
        container.innerHTML = `<div class="scratch-card" style="text-align:center;color:var(--text-secondary);padding:28px;">No notes match this filter yet. Tap + to create one.</div>`;
        return;
      }

      container.innerHTML = list.map((n, idx) => {
        const datePillClass = idx % 2 === 0 ? 'date-purple' : 'date-blue';
        const prioPillClass = n.tag === 'High Priority' ? 'prio-pink' : 'prio-amber';
        return `
          <div class="note-card ${n.color || 'lavender'}" onclick="openNoteModal('${n.id}')">
            <div class="note-title"><span>${n.icon || '📝'}</span> ${escapeHtml(n.title)}</div>
            <div class="note-excerpt">${escapeHtml(n.body)}</div>
            ${n.image ? `<img src="${n.image}" alt="Attachment" class="attachment-preview" style="margin-bottom:12px;" />` : ''}
            <div class="note-footer">
              <div class="pill-row">
                <span class="pill ${datePillClass}">📅 ${escapeHtml(n.date)}</span>
                <span class="pill ${prioPillClass}">🏷️ ${escapeHtml(n.tag)}</span>
              </div>
              <div class="avatar-stack">
                <div class="mini-av" style="background:#8A68F8;">JS</div>
                <div class="mini-av" style="background:#F062A6;">AK</div>
                <div class="mini-av" style="background:#F2B035;">MR</div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    function renderTasks() {
      const container = document.getElementById('tasksListContainer');
      let list = [...appState.tasks];
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(t => t.title.toLowerCase().includes(q));
      }
      const remaining = list.filter(t => !t.done).length;
      document.getElementById('tasksCountLabel').textContent = `${remaining} pending · ${list.length} total`;

      container.innerHTML = list.map(t => `
        <div class="task-card ${t.done ? 'done' : ''}" onclick="toggleTask('${t.id}')">
          <div class="task-check">${t.done ? '✓' : ''}</div>
          <div style="flex:1;">
            <div class="task-text" style="font-size:14px;font-weight:700;">${escapeHtml(t.title)}</div>
            <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(t.priority)}</div>
          </div>
        </div>
      `).join('');
    }

    function renderCalendar() {
      const days = [
        { label: 'M', num: 13 },
        { label: 'T', num: 14 },
        { label: 'W', num: 15 },
        { label: 'T', num: 16 },
        { label: 'F', num: 17 },
        { label: 'S', num: 18 },
        { label: 'S', num: 19 }
      ];

      document.getElementById('calendarSelectedDate').textContent = `January ${appState.selectedDay}, 2027`;

      document.getElementById('weekStrip').innerHTML = days.map(d => `
        <div class="day-cell ${appState.selectedDay === d.num ? 'active' : ''}" onclick="selectCalendarDay(${d.num})">
          <span class="day-name">${d.label}</span>
          <span class="day-num">${d.num}</span>
        </div>
      `).join('');

      const timeline = document.getElementById('calendarTimeline');
      let dayEvents = appState.events.filter(e => e.day === appState.selectedDay);
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        dayEvents = dayEvents.filter(e => e.title.toLowerCase().includes(q));
      }

      if (!dayEvents.length) {
        timeline.innerHTML = `<div class="scratch-card" style="text-align:center;color:var(--text-secondary);padding:28px;">No events scheduled for Jan ${appState.selectedDay}. Tap + Event to schedule one.</div>`;
        return;
      }

      timeline.innerHTML = dayEvents.map(ev => `
        <div class="time-slot">
          <div class="time-label">${escapeHtml(ev.slot)}</div>
          <div class="event-card ${ev.theme || 'purple'}" onclick="removeEventPrompt('${ev.id}')">
            <div>
              <div class="event-title">${escapeHtml(ev.title)}</div>
              <span class="event-badge">${escapeHtml(ev.range)}</span>
            </div>
            <div class="avatar-stack">
              <div class="mini-av" style="background:#8A68F8;">JS</div>
              <div class="mini-av" style="background:#3B9EFF;">DL</div>
              <div class="mini-av" style="background:#F062A6;">MK</div>
            </div>
          </div>
        </div>
        ${ev.hasBreakAfter ? `
          <div class="break-divider">
            <span class="break-pill">Break Time</span>
            <div class="break-line"></div>
            <span class="break-time">01:00 PM - 2:00 PM</span>
          </div>
        ` : ''}
      `).join('');
    }

    function renderAll() {
      renderProfile();
      renderNotes();
      renderTasks();
      renderCalendar();
    }

    // ==========================================
    // 3. INTERACTIONS & CRUD OPERATIONS
    // ==========================================
    let scratchTimer = null;
    function saveScratchPad(val) {
      document.getElementById('scratchStatus').textContent = 'Saving...';
      clearTimeout(scratchTimer);
      scratchTimer = setTimeout(() => {
        appState.profile.scratchPad = val;
        persistState();
        document.getElementById('scratchStatus').textContent = 'Saved offline';
      }, 300);
    }

    function advanceProfileProgress() {
      appState.profile.progress = appState.profile.progress >= 100 ? 80 : 100;
      persistState();
      renderProfile();
      showToast(appState.profile.progress === 100 ? 'Profile setup 100% complete!' : 'Progress reset to 80%');
    }

    function setNoteFilter(filter, el) {
      currentNoteFilter = filter;
      document.querySelectorAll('.browse-item').forEach(b => b.classList.remove('active'));
      if (el) el.classList.add('active');
      renderNotes();
    }

    function toggleSearch() {
      const box = document.getElementById('searchBarBox');
      box.classList.toggle('open');
      if (box.classList.contains('open')) {
        document.getElementById('globalSearchInput').focus();
      } else {
        searchQuery = '';
        document.getElementById('globalSearchInput').value = '';
        renderAll();
      }
    }

    function handleSearch(val) {
      searchQuery = val;
      renderNotes();
      renderTasks();
      renderCalendar();
    }

    function handleRightHeaderClick() {
      if (currentTab === 'home') {
        showToast('All reminders & offline storage up to date');
      } else {
        openProfileModal();
      }
    }

    function handleFabClick() {
      if (currentTab === 'calendar') openEventModal();
      else openNoteModal();
    }

    // Note Modal
    function openNoteModal(noteId = null) {
      pendingAttachment = null;
      const mediaHolder = document.getElementById('noteMediaHolder');
      mediaHolder.innerHTML = '';

      if (noteId) {
        const note = appState.notes.find(n => n.id === noteId);
        if (!note) return;
        document.getElementById('noteModalTitle').textContent = 'Edit Note';
        document.getElementById('editNoteId').value = note.id;
        document.getElementById('noteTitleInput').value = note.title;
        document.getElementById('noteBodyInput').value = note.body;
        document.getElementById('noteTagInput').value = note.tag;
        document.getElementById('noteColorInput').value = note.color || 'lavender';
        document.getElementById('deleteNoteBtn').style.display = 'block';
        if (note.image) {
          pendingAttachment = note.image;
          mediaHolder.innerHTML = `<img src="${note.image}" class="attachment-preview" />`;
        }
      } else {
        document.getElementById('noteModalTitle').textContent = 'Create New Note';
        document.getElementById('editNoteId').value = '';
        document.getElementById('noteTitleInput').value = '';
        document.getElementById('noteBodyInput').value = '';
        document.getElementById('noteTagInput').value = 'High Priority';
        document.getElementById('noteColorInput').value = 'lavender';
        document.getElementById('deleteNoteBtn').style.display = 'none';
      }
      document.getElementById('noteModal').classList.add('open');
    }

    function saveNoteFromModal() {
      const id = document.getElementById('editNoteId').value;
      const title = document.getElementById('noteTitleInput').value.trim() || 'Untitled Note';
      const body = document.getElementById('noteBodyInput').value.trim() || 'Quick offline note.';
      const tag = document.getElementById('noteTagInput').value;
      const color = document.getElementById('noteColorInput').value;

      if (id) {
        const idx = appState.notes.findIndex(n => n.id === id);
        if (idx > -1) {
          appState.notes[idx] = {
            ...appState.notes[idx],
            title,
            body,
            tag,
            color,
            image: pendingAttachment || appState.notes[idx].image,
            updatedAt: Date.now()
          };
        }
      } else {
        appState.notes.unshift({
          id: 'n_' + Date.now(),
          icon: '✨',
          title,
          body,
          date: '11 Jan 2027',
          tag,
          color,
          shared: true,
          image: pendingAttachment,
          updatedAt: Date.now()
        });
      }

      persistState();
      closeModal('noteModal');
      switchTab('notes');
      showToast('Note saved offline');
    }

    function deleteCurrentNote() {
      const id = document.getElementById('editNoteId').value;
      appState.notes = appState.notes.filter(n => n.id !== id);
      persistState();
      closeModal('noteModal');
      renderNotes();
      showToast('Note deleted');
    }

    // Camera & Audio Quick Actions
    function triggerCameraCapture() {
      document.getElementById('cameraInput').click();
    }

    function handleImageSelected(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        openNoteModal();
        pendingAttachment = e.target.result;
        document.getElementById('noteTitleInput').value = 'Camera Snapshot Note';
        document.getElementById('noteMediaHolder').innerHTML = `<img src="${pendingAttachment}" class="attachment-preview" />`;
      };
      reader.readAsDataURL(file);
    }

    function triggerAudioMemo() {
      openNoteModal();
      document.getElementById('noteTitleInput').value = '🎙️ Voice Memo Note';
      document.getElementById('noteBodyInput').value = `Recorded offline voice note at ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}.`;
      document.getElementById('noteColorInput').value = 'sky';
    }

    // Tasks
    function openTaskModal() {
      document.getElementById('taskTitleInput').value = '';
      document.getElementById('taskModal').classList.add('open');
    }

    function saveTaskFromModal() {
      const title = document.getElementById('taskTitleInput').value.trim();
      if (!title) return;
      const priority = document.getElementById('taskPriorityInput').value;
      appState.tasks.unshift({
        id: 't_' + Date.now(),
        title,
        priority,
        done: false
      });
      persistState();
      closeModal('taskModal');
      switchTab('tasks');
      showToast('Task added offline');
    }

    function toggleTask(id) {
      const task = appState.tasks.find(t => t.id === id);
      if (task) {
        task.done = !task.done;
        persistState();
        renderTasks();
      }
    }

    // Calendar Events
    function selectCalendarDay(dayNum) {
      appState.selectedDay = dayNum;
      persistState();
      renderCalendar();
    }

    function openEventModal() {
      document.getElementById('eventTitleInput').value = '';
      document.getElementById('eventModal').classList.add('open');
    }

    function saveEventFromModal() {
      const title = document.getElementById('eventTitleInput').value.trim();
      if (!title) return;
      const start = document.getElementById('eventStartInput').value.trim() || '10:00 AM';
      const end = document.getElementById('eventEndInput').value.trim() || '11:00 AM';
      const theme = document.getElementById('eventThemeInput').value;

      appState.events.push({
        id: 'e_' + Date.now(),
        day: appState.selectedDay,
        slot: start,
        title,
        range: `${start} - ${end}`,
        theme
      });
      persistState();
      closeModal('eventModal');
      switchTab('calendar');
      showToast('Event scheduled');
    }

    function removeEventPrompt(id) {
      if (confirm('Remove this event from your schedule?')) {
        appState.events = appState.events.filter(e => e.id !== id);
        persistState();
        renderCalendar();
        showToast('Event removed');
      }
    }

    // Profile & Backup
    function openProfileModal() {
      document.getElementById('profileModal').classList.add('open');
    }

    function saveProfileName() {
      const name = document.getElementById('profileNameInput').value.trim();
      if (name) {
        appState.profile.name = name;
        persistState();
        renderProfile();
        closeModal('profileModal');
        showToast('Profile updated');
      }
    }

    function exportBackup() {
      const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dailymate-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup exported');
    }

    function importBackup(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const imported = JSON.parse(e.target.result);
          appState = { ...DEFAULT_STATE, ...imported };
          persistState();
          renderAll();
          closeModal('profileModal');
          showToast('Backup restored!');
        } catch (err) {
          showToast('Invalid backup file');
        }
      };
      reader.readAsText(file);
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove('open');
    }

    function closeModalOnBackdrop(e, id) {
      if (e.target.id === id) closeModal(id);
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    // ==========================================
    // 4. PWA SERVICE WORKER REGISTRATION
    // ==========================================
    function registerPWA() {
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
          navigator.serviceWorker.register('./sw.js').catch(() => {});
        });
      }
    }

    // Initialize App
    (async function init() {
      registerPWA();
      await loadState();
      renderAll();
    })();

    // ==========================================
    // 5. IN-APP PWA INSTALL PROMPT CONTROLLER
    // ==========================================
    let deferredInstallPrompt = null;

    function isAppInstalled() {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
      );
    }

    function showInstallUI() {
      if (isAppInstalled()) return;
      const headerBtn = document.getElementById('headerInstallBtn');
      const banner = document.getElementById('pwaInstallBanner');
      if (headerBtn) headerBtn.style.display = 'inline-flex';
      if (banner && !sessionStorage.getItem('dm_install_dismissed')) {
        banner.classList.add('show');
      }
    }

    function hideInstallUI() {
      const headerBtn = document.getElementById('headerInstallBtn');
      const banner = document.getElementById('pwaInstallBanner');
      if (headerBtn) headerBtn.style.display = 'none';
      if (banner) banner.classList.remove('show');
    }

    function dismissInstallBanner() {
      sessionStorage.setItem('dm_install_dismissed', '1');
      const banner = document.getElementById('pwaInstallBanner');
      if (banner) banner.classList.remove('show');
    }

    async function triggerPwaInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('Installing DailyMate...');
          hideInstallUI();
        }
        deferredInstallPrompt = null;
      } else {
        document.getElementById('iosInstallModal').classList.add('open');
      }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      showInstallUI();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      hideInstallUI();
      showToast('DailyMate installed!');
    });

    window.addEventListener('load', () => {
      if (isAppInstalled()) {
        hideInstallUI();
        return;
      }
      setTimeout(() => {
        if (!isAppInstalled()) {
          showInstallUI();
        }
      }, 900);
    });

    // ==========================================
    // 6. OPENING SPLASH ANIMATION CONTROLLER
    // ==========================================
    function playOpeningAnimation(isReplay = false) {
      const overlay = document.getElementById('splashOverlay');
      if (!overlay) return;

      if (isReplay) {
        const clone = overlay.cloneNode(true);
        clone.classList.remove('exit', 'hidden');
        overlay.parentNode.replaceChild(clone, overlay);
      }

      const activeOverlay = document.getElementById('splashOverlay');
      clearTimeout(window._splashExitTimer);
      clearTimeout(window._splashHideTimer);

      window._splashExitTimer = setTimeout(() => {
        activeOverlay.classList.add('exit');
        window._splashHideTimer = setTimeout(() => {
          activeOverlay.classList.add('hidden');
        }, 620);
      }, 2050);
    }

    document.addEventListener('DOMContentLoaded', () => {
      playOpeningAnimation(false);
    });
