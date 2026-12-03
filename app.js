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
      selectedDate: '2027-01-17',
      events: [
        {
          id: 'e1',
          dateStr: '2027-01-17',
          day: 17,
          slot: '08:30 AM',
          title: '60min Push-up & Stretching Exercise..',
          range: '08:30 AM - 09:30 AM',
          theme: 'pink'
        },
        {
          id: 'e2',
          dateStr: '2027-01-17',
          day: 17,
          slot: '11:31 AM',
          title: 'Schedule Client Meeting..',
          range: '11:31 AM - 01:00 PM',
          theme: 'blue',
          hasBreakAfter: true
        },
        {
          id: 'e3',
          dateStr: '2027-01-17',
          day: 17,
          slot: '02:30 PM',
          title: 'Share Concepts with Dev..',
          range: '02:30 PM - 04:30 PM',
          theme: 'purple'
        }
      ]
    };

    let appState = JSON.parse(JSON.stringify(DEFAULT_STATE));
    let currentTab = 'home';
    let currentNoteFilter = 'all';
    let searchQuery = '';
    let pendingAttachment = null;
    let pendingAudioData = null;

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
            migrateEventDates();
            resolve();
          };
          req.onerror = () => resolve();
        });
      } else {
        const saved = localStorage.getItem(DB_NAME);
        if (saved) appState = { ...DEFAULT_STATE, ...JSON.parse(saved) };
        migrateEventDates();
      }
    }

    function migrateEventDates() {
      if (!appState.selectedDate) {
        const d = String(appState.selectedDay || 17).padStart(2, '0');
        appState.selectedDate = `2027-01-${d}`;
      }
      appState.events = (appState.events || []).map(ev => {
        if (!ev.dateStr) {
          const d = String(ev.day || 17).padStart(2, '0');
          return { ...ev, dateStr: `2027-01-${d}` };
        }
        return ev;
      });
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
            ${n.audio ? `
              <div class="note-audio-strip" onclick="event.stopPropagation()">
                <div style="font-size:11px; font-weight:700; color:#1B1438;">🎙️ Voice Recording (${escapeHtml(n.audioDuration || '00:05')})</div>
                <audio controls src="${n.audio}" style="width:100%; height:32px;"></audio>
              </div>
            ` : ''}
            <div class="note-footer">
              <div class="pill-row">
                <span class="pill ${datePillClass}">📅 ${escapeHtml(n.date)}</span>
                <span class="pill ${prioPillClass}">🏷️ ${escapeHtml(n.tag)}</span>
                ${n.audio ? `<span class="pill audio-badge">🎙️ Audio</span>` : ''}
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

    // ==========================================
    // CALENDAR HELPERS & RENDERER
    // ==========================================
    function parseISODate(iso) {
      const [y, m, d] = (iso || '2027-01-17').split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 17);
    }

    function toISODate(dateObj) {
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function formatDisplayDate(iso) {
      const dt = parseISODate(iso);
      return dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    }

    function format12Hour(time24) {
      if (!time24 || !time24.includes(':')) return time24 || '09:00 AM';
      let [h, m] = time24.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
    }

    function renderCalendar() {
      const selISO = appState.selectedDate || '2027-01-17';
      const selDate = parseISODate(selISO);
      document.getElementById('calendarSelectedDate').textContent = formatDisplayDate(selISO);
      const jumpInput = document.getElementById('calendarJumpDate');
      if (jumpInput) jumpInput.value = selISO;

      // Compute Monday-to-Sunday week around selectedDate
      const dayOfWeek = selDate.getDay(); // 0=Sun, 1=Mon...
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(selDate);
      monday.setDate(selDate.getDate() + diffToMonday);

      const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      const eventDatesSet = new Set(appState.events.map(e => e.dateStr));

      const weekDays = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const iso = toISODate(d);
        weekDays.push({
          label: dayLabels[i],
          num: d.getDate(),
          iso,
          hasEvents: eventDatesSet.has(iso)
        });
      }

      document.getElementById('weekStrip').innerHTML = weekDays.map(d => `
        <div class="day-cell ${selISO === d.iso ? 'active' : ''} ${d.hasEvents ? 'has-events' : ''}" onclick="selectCalendarDate('${d.iso}')">
          <span class="day-name">${d.label}</span>
          <span class="day-num">${d.num}</span>
          <span class="day-dot"></span>
        </div>
      `).join('');

      const timeline = document.getElementById('calendarTimeline');
      let dayEvents = appState.events.filter(e => e.dateStr === selISO);
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        dayEvents = dayEvents.filter(e => e.title.toLowerCase().includes(q));
      }

      if (!dayEvents.length) {
        timeline.innerHTML = `<div class="scratch-card" style="text-align:center;color:var(--text-secondary);padding:28px;">No events scheduled for ${formatDisplayDate(selISO)}. Tap + Event to schedule one.</div>`;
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
            <span class="break-time">01:00 PM - 02:00 PM</span>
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
      pendingAudioData = null;
      const mediaHolder = document.getElementById('noteMediaHolder');
      const audioHolder = document.getElementById('noteAudioHolder');
      mediaHolder.innerHTML = '';
      audioHolder.innerHTML = '';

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
        if (note.audio) {
          pendingAudioData = { dataUrl: note.audio, duration: note.audioDuration || '00:05' };
          renderNoteModalAudioPreview();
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

    function renderNoteModalAudioPreview() {
      const audioHolder = document.getElementById('noteAudioHolder');
      if (!pendingAudioData) {
        audioHolder.innerHTML = '';
        return;
      }
      audioHolder.innerHTML = `
        <div class="audio-player-card">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
            <span style="font-size:12px; font-weight:700; color:var(--purple-main);">🎙️ Attached Voice Note (${escapeHtml(pendingAudioData.duration)})</span>
            <button type="button" onclick="removeNoteAudioAttachment()" style="border:none; background:none; color:#E11D48; font-size:11px; font-weight:700; cursor:pointer;">Remove</button>
          </div>
          <audio controls src="${pendingAudioData.dataUrl}" style="width:100%; height:34px;"></audio>
        </div>
      `;
    }

    function removeNoteAudioAttachment() {
      pendingAudioData = null;
      renderNoteModalAudioPreview();
    }

    function saveNoteFromModal() {
      const id = document.getElementById('editNoteId').value;
      const title = document.getElementById('noteTitleInput').value.trim() || (pendingAudioData ? '🎙️ Voice Memo Note' : 'Untitled Note');
      const body = document.getElementById('noteBodyInput').value.trim() || (pendingAudioData ? 'Offline audio recording attached.' : 'Quick offline note.');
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
            audio: pendingAudioData ? pendingAudioData.dataUrl : null,
            audioDuration: pendingAudioData ? pendingAudioData.duration : null,
            updatedAt: Date.now()
          };
        }
      } else {
        appState.notes.unshift({
          id: 'n_' + Date.now(),
          icon: pendingAudioData ? '🎙️' : '✨',
          title,
          body,
          date: '11 Jan 2027',
          tag,
          color,
          shared: true,
          image: pendingAttachment,
          audio: pendingAudioData ? pendingAudioData.dataUrl : null,
          audioDuration: pendingAudioData ? pendingAudioData.duration : null,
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

    // Camera Quick Action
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

    // ==========================================
    // 4. VOICE NOTE RECORDER STUDIO (AUDIO ONLY)
    // ==========================================
    let mediaRecorder = null;
    let audioChunks = [];
    let recordingStream = null;
    let recTimerInterval = null;
    let recSeconds = 0;
    let isRecordingActive = false;
    let openNewNoteAfterVoice = false;
    let currentRecordedBlobUrl = null;
    let currentRecordedDataUrl = null;
    let currentRecordedDuration = '00:00';
    let audioAnalyserCtx = null;
    let waveAnimFrame = null;

    function formatDuration(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    function openVoiceRecorderModal(createNewNoteOnAttach = true) {
      openNewNoteAfterVoice = createNewNoteOnAttach;
      resetVoiceRecorder();
      document.getElementById('voiceRecorderModal').classList.add('open');
      startVoiceRecording();
    }

    function resetVoiceRecorder() {
      stopAudioHardware();
      recSeconds = 0;
      currentRecordedDataUrl = null;
      document.getElementById('recTimer').textContent = '00:00';
      document.getElementById('recStatusPill').textContent = 'Ready to record';
      document.getElementById('recStatusPill').classList.remove('live');
      document.getElementById('micPulseRing').classList.remove('recording');
      document.getElementById('waveformBars').classList.remove('active');
      document.getElementById('btnStartRec').style.display = 'inline-block';
      document.getElementById('btnStopRec').style.display = 'none';
      document.getElementById('recordedPreviewBox').style.display = 'none';
    }

    async function startVoiceRecording() {
      if (isRecordingActive) return;
      audioChunks = [];
      recSeconds = 0;
      document.getElementById('recTimer').textContent = '00:00';
      document.getElementById('recordedPreviewBox').style.display = 'none';

      isRecordingActive = true;
      document.getElementById('micPulseRing').classList.add('recording');
      document.getElementById('waveformBars').classList.add('active');
      document.getElementById('recStatusPill').textContent = '● Recording audio...';
      document.getElementById('recStatusPill').classList.add('live');
      document.getElementById('btnStartRec').style.display = 'none';
      document.getElementById('btnStopRec').style.display = 'inline-block';

      recTimerInterval = setInterval(() => {
        recSeconds++;
        document.getElementById('recTimer').textContent = formatDuration(recSeconds);
      }, 1000);

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Microphone unavailable');
        }
        recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        startLiveWaveform(recordingStream);

        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
        mediaRecorder = mimeType ? new MediaRecorder(recordingStream, { mimeType }) : new MediaRecorder(recordingStream);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
          const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          if (currentRecordedBlobUrl) URL.revokeObjectURL(currentRecordedBlobUrl);
          currentRecordedBlobUrl = URL.createObjectURL(blob);

          const reader = new FileReader();
          reader.onloadend = () => {
            currentRecordedDataUrl = reader.result;
            showRecordedClipPreview(currentRecordedBlobUrl);
          };
          reader.readAsDataURL(blob);
        };

        mediaRecorder.start(250);
      } catch (err) {
        // Fallback synthetic tone clip if microphone permission is blocked
        mediaRecorder = null;
      }
    }

    function startLiveWaveform(stream) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioAnalyserCtx = new AudioCtx();
        const source = audioAnalyserCtx.createMediaStreamSource(stream);
        const analyser = audioAnalyserCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const bars = document.querySelectorAll('#waveformBars .wave-bar');

        function tick() {
          if (!isRecordingActive) return;
          analyser.getByteFrequencyData(dataArray);
          bars.forEach((bar, i) => {
            const val = dataArray[i % dataArray.length] || 0;
            const h = Math.max(7, Math.min(34, Math.round((val / 255) * 34)));
            bar.style.height = `${h}px`;
          });
          waveAnimFrame = requestAnimationFrame(tick);
        }
        tick();
      } catch (e) {}
    }

    function stopAudioHardware() {
      isRecordingActive = false;
      clearInterval(recTimerInterval);
      if (waveAnimFrame) cancelAnimationFrame(waveAnimFrame);
      if (audioAnalyserCtx) {
        audioAnalyserCtx.close().catch(() => {});
        audioAnalyserCtx = null;
      }
      if (recordingStream) {
        recordingStream.getTracks().forEach(t => t.stop());
        recordingStream = null;
      }
    }

    function stopVoiceRecording() {
      if (!isRecordingActive) return;
      currentRecordedDuration = formatDuration(Math.max(1, recSeconds));
      const hadRealRecorder = Boolean(mediaRecorder && mediaRecorder.state !== 'inactive');

      if (hadRealRecorder) {
        mediaRecorder.stop();
      }
      stopAudioHardware();

      document.getElementById('micPulseRing').classList.remove('recording');
      document.getElementById('waveformBars').classList.remove('active');
      document.getElementById('recStatusPill').textContent = 'Recording saved';
      document.getElementById('recStatusPill').classList.remove('live');
      document.getElementById('btnStopRec').style.display = 'none';
      document.getElementById('btnStartRec').style.display = 'inline-block';

      if (!hadRealRecorder) {
        const wavUrl = createFallbackToneWav(Math.max(1, recSeconds));
        currentRecordedDataUrl = wavUrl;
        showRecordedClipPreview(wavUrl);
      }
    }

    function showRecordedClipPreview(srcUrl) {
      const previewEl = document.getElementById('recordedAudioPreview');
      previewEl.src = srcUrl;
      document.getElementById('recordedPreviewBox').style.display = 'block';
    }

    function createFallbackToneWav(seconds) {
      const sampleRate = 8000;
      const numSamples = sampleRate * Math.min(seconds, 5);
      const buffer = new ArrayBuffer(44 + numSamples);
      const view = new DataView(buffer);
      const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + numSamples, true);
      writeStr(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate, true);
      view.setUint16(32, 1, true);
      view.setUint16(34, 8, true);
      writeStr(36, 'data');
      view.setUint32(40, numSamples, true);
      for (let i = 0; i < numSamples; i++) {
        view.setUint8(44 + i, 128 + Math.round(18 * Math.sin((2 * Math.PI * 440 * i) / sampleRate)));
      }
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      return 'data:audio/wav;base64,' + btoa(binary);
    }

    function attachVoiceToNote() {
      closeModal('voiceRecorderModal');
      if (openNewNoteAfterVoice) {
        openNoteModal();
        document.getElementById('noteTitleInput').value = `🎙️ Voice Note (${currentRecordedDuration})`;
        document.getElementById('noteColorInput').value = 'sky';
      }
      if (currentRecordedDataUrl) {
        pendingAudioData = {
          dataUrl: currentRecordedDataUrl,
          duration: currentRecordedDuration
        };
        renderNoteModalAudioPreview();
      }
      showToast('Voice clip attached to note');
    }

    function cancelVoiceRecording() {
      stopAudioHardware();
      closeModal('voiceRecorderModal');
    }

    function closeVoiceRecorderOnBackdrop(e) {
      if (e.target.id === 'voiceRecorderModal') cancelVoiceRecording();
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

    // Calendar Events & Native Date/Time Pickers + 8 Accent Colors
    function selectCalendarDate(iso) {
      appState.selectedDate = iso;
      persistState();
      renderCalendar();
    }

    function shiftCalendarWeek(daysDelta) {
      const dt = parseISODate(appState.selectedDate);
      dt.setDate(dt.getDate() + daysDelta);
      selectCalendarDate(toISODate(dt));
    }

    function jumpToCalendarDate(iso) {
      if (iso) selectCalendarDate(iso);
    }

    function resetCalendarToDefault() {
      selectCalendarDate('2027-01-17');
    }

    function selectEventAccent(theme, btnEl) {
      document.getElementById('eventThemeInput').value = theme;
      document.querySelectorAll('#accentSwatchGrid .accent-swatch').forEach(b => b.classList.remove('active'));
      if (btnEl) btnEl.classList.add('active');
    }

    function openEventModal() {
      document.getElementById('eventTitleInput').value = '';
      document.getElementById('eventDateInput').value = appState.selectedDate || '2027-01-17';
      document.getElementById('eventStartInput').value = '09:00';
      document.getElementById('eventEndInput').value = '10:00';
      selectEventAccent('pink', document.querySelector('#accentSwatchGrid .accent-swatch[data-theme="pink"]'));
      document.getElementById('eventModal').classList.add('open');
    }

    function applyStartPreset(time24) {
      document.getElementById('eventStartInput').value = time24;
      syncEndTimeFromStart();
    }

    function applyDurationMinutes(mins) {
      const startVal = document.getElementById('eventStartInput').value || '09:00';
      const [h, m] = startVal.split(':').map(Number);
      const total = (h * 60 + m + mins) % (24 * 60);
      const eh = String(Math.floor(total / 60)).padStart(2, '0');
      const em = String(total % 60).padStart(2, '0');
      document.getElementById('eventEndInput').value = `${eh}:${em}`;
    }

    function syncEndTimeFromStart() {
      applyDurationMinutes(60);
    }

    function saveEventFromModal() {
      const title = document.getElementById('eventTitleInput').value.trim();
      if (!title) {
        showToast('Please enter an event title');
        return;
      }
      const dateStr = document.getElementById('eventDateInput').value || appState.selectedDate || '2027-01-17';
      const start24 = document.getElementById('eventStartInput').value || '09:00';
      const end24 = document.getElementById('eventEndInput').value || '10:00';
      const theme = document.getElementById('eventThemeInput').value || 'pink';

      const start12 = format12Hour(start24);
      const end12 = format12Hour(end24);

      appState.events.push({
        id: 'e_' + Date.now(),
        dateStr,
        day: parseISODate(dateStr).getDate(),
        slot: start12,
        title,
        range: `${start12} - ${end12}`,
        theme
      });
      appState.selectedDate = dateStr;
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
          migrateEventDates();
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
    // 5. PWA SERVICE WORKER & INSTALL CONTROLLER
    // ==========================================
    let deferredInstallPrompt = null;

    function registerPWA() {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    }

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

    // ==========================================
    // 6. OPENING SPLASH & APP BOOTSTRAP
    // ==========================================
    function dismissSplashNow() {
      const overlay = document.getElementById('splashOverlay');
      if (!overlay) return;
      overlay.classList.add('exit');
      clearTimeout(window._splashHideTimer);
      window._splashHideTimer = setTimeout(() => {
        overlay.classList.add('hidden');
      }, 550);
    }

    function playOpeningAnimation(isReplay = false) {
      const overlay = document.getElementById('splashOverlay');
      if (!overlay) return;

      if (isReplay) {
        const clone = overlay.cloneNode(true);
        clone.classList.remove('exit', 'hidden');
        overlay.parentNode.replaceChild(clone, overlay);
      }

      clearTimeout(window._splashExitTimer);
      clearTimeout(window._splashHideTimer);

      window._splashExitTimer = setTimeout(() => {
        dismissSplashNow();
      }, 1900);
    }

    async function bootstrapApp() {
      playOpeningAnimation(false);
      registerPWA();
      await loadState();
      renderAll();

      if (isAppInstalled()) {
        hideInstallUI();
      } else {
        setTimeout(() => {
          if (!isAppInstalled()) showInstallUI();
        }, 900);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrapApp);
    } else {
      bootstrapApp();
    }
