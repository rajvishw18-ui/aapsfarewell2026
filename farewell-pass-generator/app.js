(function () {
  "use strict";

  const STORAGE_KEY = "aaps_farewell_pass_studio_v1";
  const QR = window.FarewellCryptoQR;

  const DEFAULT_SETTINGS = {
    schoolName: "Angels Abode Public School",
    eventTitle: "After School Farewell",
    subtitle: "Class of 2026 • Farewell Gala",
    committeePhone: "+91 98765 43210",
    quote: "Some goodbyes are not the end — they are the beginning of every dream ahead. Come celebrate one last unforgettable evening together.",
    theme: "gala"
  };

  const DEFAULT_PARTICIPANTS = [
    { id: "p-1", passId: "AAPS-001", name: "Aarav Sharma", className: "XII - A", stream: "Science", paid: true },
    { id: "p-2", passId: "AAPS-002", name: "Ananya Verma", className: "XII - B", stream: "Commerce", paid: false },
    { id: "p-3", passId: "AAPS-003", name: "Rohan Singh", className: "XII - C", stream: "Humanities", paid: true }
  ];

  let state = loadState();
  let scanStream = null;
  let scanRaf = null;
  let lastScannedText = "";
  let lastScanTime = 0;
  const scanHistory = [];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const mergedSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
        if (mergedSettings.theme === "midnight") mergedSettings.theme = "gala";
        return {
          settings: mergedSettings,
          participants: Array.isArray(parsed.participants) ? parsed.participants : [...DEFAULT_PARTICIPANTS]
        };
      }
    } catch (_) {
      // Fallback to default
    }
    return {
      settings: { ...DEFAULT_SETTINGS },
      participants: [...DEFAULT_PARTICIPANTS]
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage quota issues
    }
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function generateNextPassId() {
    let maxNum = 0;
    state.participants.forEach((p) => {
      const m = String(p.passId || "").match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `AAPS-${String(maxNum + 1).padStart(3, "0")}`;
  }

  // Bind Settings Inputs
  function syncSettingsInputs() {
    const s = state.settings;
    document.getElementById("cfg-school").value = s.schoolName;
    document.getElementById("cfg-event").value = s.eventTitle;
    document.getElementById("cfg-subtitle").value = s.subtitle;
    document.getElementById("cfg-committee").value = s.committeePhone;
    document.getElementById("cfg-quote").value = s.quote;
    document.getElementById("cfg-theme").value = s.theme;
    document.getElementById("header-school-name").textContent = s.schoolName || "Angels Abode Public School";
  }

  function attachSettingsListeners() {
    const map = [
      ["cfg-school", "schoolName"],
      ["cfg-event", "eventTitle"],
      ["cfg-subtitle", "subtitle"],
      ["cfg-committee", "committeePhone"],
      ["cfg-quote", "quote"],
      ["cfg-theme", "theme"]
    ];

    map.forEach(([elId, key]) => {
      const el = document.getElementById(elId);
      el.addEventListener("input", () => {
        state.settings[key] = el.value;
        if (key === "schoolName") {
          document.getElementById("header-school-name").textContent = el.value || "Angels Abode Public School";
        }
        saveState();
        renderAll();
      });
    });
  }

  function renderAll() {
    renderStats();
    renderPassesGrid();
    renderRosterTable();
    document.getElementById("roster-count-badge").textContent = String(state.participants.length);
  }

  function renderStats() {
    const total = state.participants.length;
    const paid = state.participants.filter((p) => p.paid).length;
    const unpaid = total - paid;
    document.getElementById("studio-stats").innerHTML = `
      <span class="stat-chip">Total: ${total}</span>
      <span class="stat-chip paid">Paid (Yes): ${paid}</span>
      <span class="stat-chip unpaid">Pending (No): ${unpaid}</span>
    `;
  }

  function renderPassesGrid() {
    const grid = document.getElementById("passes-grid");
    const query = document.getElementById("preview-search").value.trim().toLowerCase();
    const filter = document.getElementById("preview-filter").value;
    const s = state.settings;

    const filtered = state.participants.filter((p) => {
      if (filter === "paid" && !p.paid) return false;
      if (filter === "unpaid" && p.paid) return false;
      if (!query) return true;
      return [p.name, p.className, p.stream, p.passId]
        .some((v) => String(v || "").toLowerCase().includes(query));
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="panel-card" style="grid-column: 1 / -1; text-align:center; padding:36px;">
          <p style="margin:0; color:var(--text-muted);">No passes match the current filter. Add a participant on the left or clear your search.</p>
        </div>`;
      return;
    }

    const themeClass = s.theme === "ivory" ? "theme-ivory" : "theme-gala";
    const logoSrc = window.SCHOOL_LOGO_DATA_URL || "assets/school-logo.png";

    const schoolWords = String(s.schoolName || "").trim().split(/\s+/);
    const schoolDisplay = schoolWords.length >= 3
      ? `${escapeHtml(schoolWords.slice(0, Math.ceil(schoolWords.length / 2)).join(" "))}<br>${escapeHtml(schoolWords.slice(Math.ceil(schoolWords.length / 2)).join(" "))}`
      : escapeHtml(s.schoolName);

    grid.innerHTML = filtered.map((p) => {
      const payload = QR.buildQrPayload(p);
      const qrSvg = QR.renderQrSvg(payload);

      return `
        <div class="pass-wrapper" data-id="${escapeHtml(p.id)}">
          <div class="pass-actions-bar no-print">
            <button type="button" class="btn btn-sm btn-outline btn-toggle-paid" data-id="${escapeHtml(p.id)}">
              QR Payment: ${p.paid ? "Yes" : "No"} (Toggle)
            </button>
            <button type="button" class="btn btn-sm btn-secondary btn-edit-pass" data-id="${escapeHtml(p.id)}">
              Edit
            </button>
            <button type="button" class="btn btn-sm btn-gold btn-download-png" data-id="${escapeHtml(p.id)}">
              Download PNG
            </button>
          </div>

          <article class="farewell-pass ${themeClass}">
            <svg class="pass-bg-decor" viewBox="0 0 640 320" preserveAspectRatio="none" aria-hidden="true">
              <circle cx="410" cy="100" r="34" fill="rgba(255,235,248,0.10)" />
              <circle cx="370" cy="155" r="20" fill="rgba(255,255,255,0.08)" />
              <path d="M360,0 C420,90 480,140 640,115" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.2" />
              <path d="M450,320 C490,220 550,180 640,210" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.2" />
              <path d="M320,26 L322,32 L328,34 L322,36 L320,42 L318,36 L312,34 L318,32 Z" fill="rgba(255,236,179,0.72)" />
              <path d="M422,38 L424,45 L431,47 L424,49 L422,56 L420,49 L413,47 L420,45 Z" fill="rgba(255,236,179,0.75)" />
              <path d="M490,82 L491.5,86.5 L496,88 L491.5,89.5 L490,94 L488.5,89.5 L484,88 L488.5,86.5 Z" fill="rgba(255,255,255,0.72)" />
              <path d="M420,214 L421.5,218.5 L426,220 L421.5,221.5 L420,226 L418.5,221.5 L414,220 L418.5,218.5 Z" fill="rgba(255,255,255,0.68)" />
            </svg>

            <div class="pass-main">
              <div class="pass-brand-row">
                <img class="pass-logo" src="${logoSrc}" alt="${escapeHtml(s.schoolName)} logo" />
                <div class="pass-school">${schoolDisplay}</div>
              </div>

              <div class="pass-event-block">
                <h3 class="pass-event">${escapeHtml(s.eventTitle)}</h3>
                <div class="pass-subtitle">
                  <span>${escapeHtml(s.subtitle)}</span>
                  <span aria-hidden="true">✦</span>
                </div>
                <div class="pass-ornament" aria-hidden="true">
                  <span class="pass-ornament-line"></span>
                  <span>✦ ∞ ✦</span>
                  <span class="pass-ornament-line right"></span>
                </div>
              </div>

              <div class="pass-participant-block">
                <div>
                  <div class="pass-label">Participant Name</div>
                  <div class="pass-name">${escapeHtml(p.name)}</div>
                </div>
                <div class="pass-pills-row">
                  <span class="pass-pill"><span class="pass-pill-key">CLASS:</span> <span class="pass-pill-val">${escapeHtml(p.className)}</span></span>
                  <span class="pass-pill"><span class="pass-pill-key">STREAM:</span> <span class="pass-pill-val">${escapeHtml(p.stream)}</span></span>
                </div>
              </div>

              <blockquote class="pass-quote">“${escapeHtml(s.quote)}”</blockquote>

              <footer class="pass-footer">
                <div class="pass-committee">
                  <span aria-hidden="true">📞</span>
                  <span>Hosting Committee: <strong>${escapeHtml(s.committeePhone)}</strong></span>
                </div>
              </footer>
            </div>

            <aside class="pass-stub">
              <span class="pass-id-badge">${escapeHtml(p.passId)}</span>
              <div class="qr-frame" title="Scan to check payment status">${qrSvg}</div>
              <div class="qr-caption">Scan QR for Payment Status</div>
              <div class="stub-bottom-label">ENTRY PASS • ${escapeHtml(s.eventTitle)}</div>
            </aside>
          </article>
        </div>`;
    }).join("");
  }

  function renderRosterTable() {
    const tbody = document.getElementById("roster-tbody");
    if (state.participants.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No participants added yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.participants.map((p) => {
      return `
        <tr>
          <td><code>${escapeHtml(p.passId)}</code></td>
          <td><strong>${escapeHtml(p.name)}</strong></td>
          <td>${escapeHtml(p.className)}</td>
          <td>${escapeHtml(p.stream)}</td>
          <td>
            <button type="button" class="status-toggle ${p.paid ? "paid" : "unpaid"} btn-toggle-paid" data-id="${escapeHtml(p.id)}">
              ${p.paid ? "YES (PAID)" : "NO (UNPAID)"}
            </button>
          </td>
          <td>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-sm btn-secondary btn-edit-pass" data-id="${escapeHtml(p.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-gold btn-download-png" data-id="${escapeHtml(p.id)}">PNG</button>
              <button type="button" class="btn btn-sm btn-danger-outline btn-delete-pass" data-id="${escapeHtml(p.id)}">Delete</button>
            </div>
          </td>
        </tr>`;
    }).join("");
  }

  // Participant Form Add / Edit
  function resetParticipantForm() {
    document.getElementById("p-edit-id").value = "";
    document.getElementById("participant-form").reset();
    document.getElementById("form-participant-title").textContent = "Add Participant";
    document.getElementById("btn-save-participant").textContent = "Add Pass";
    document.getElementById("btn-cancel-edit").classList.add("hidden");
  }

  function startEditParticipant(id) {
    const p = state.participants.find((item) => item.id === id);
    if (!p) return;
    document.getElementById("p-edit-id").value = p.id;
    document.getElementById("p-name").value = p.name;
    document.getElementById("p-class").value = p.className;
    document.getElementById("p-stream").value = p.stream;
    document.getElementById("p-paid").value = p.paid ? "paid" : "unpaid";
    document.getElementById("p-code").value = p.passId;
    document.getElementById("form-participant-title").textContent = `Edit ${p.passId}`;
    document.getElementById("btn-save-participant").textContent = "Save Changes";
    document.getElementById("btn-cancel-edit").classList.remove("hidden");

    activateTab("studio");
    document.getElementById("p-name").focus();
  }

  function attachParticipantActions() {
    document.getElementById("participant-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("p-edit-id").value.trim();
      const name = document.getElementById("p-name").value.trim();
      const className = document.getElementById("p-class").value.trim();
      const stream = document.getElementById("p-stream").value.trim();
      const paid = document.getElementById("p-paid").value === "paid";
      const customCode = document.getElementById("p-code").value.trim().toUpperCase();

      if (!name || !className || !stream) return;

      if (editId) {
        const idx = state.participants.findIndex((item) => item.id === editId);
        if (idx !== -1) {
          state.participants[idx] = {
            ...state.participants[idx],
            name,
            className,
            stream,
            paid,
            passId: customCode || state.participants[idx].passId
          };
          showToast(`Updated pass for ${name}`);
        }
      } else {
        state.participants.push({
          id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          passId: customCode || generateNextPassId(),
          name,
          className,
          stream,
          paid
        });
        showToast(`Created pass for ${name}`);
      }

      saveState();
      resetParticipantForm();
      renderAll();
    });

    document.getElementById("btn-cancel-edit").addEventListener("click", resetParticipantForm);

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;

      if (btn.classList.contains("btn-toggle-paid")) {
        const p = state.participants.find((x) => x.id === id);
        if (p) {
          p.paid = !p.paid;
          saveState();
          renderAll();
          showToast(`${p.name}: Payment ${p.paid ? "Yes" : "No"}`);
        }
      } else if (btn.classList.contains("btn-edit-pass")) {
        startEditParticipant(id);
      } else if (btn.classList.contains("btn-download-png")) {
        const p = state.participants.find((x) => x.id === id);
        if (p) {
          QR.exportPassAsPng(p, state.settings);
          showToast(`Downloaded PNG for ${p.name}`);
        }
      } else if (btn.classList.contains("btn-delete-pass")) {
        const p = state.participants.find((x) => x.id === id);
        if (p && confirm(`Delete pass for ${p.name} (${p.passId})?`)) {
          state.participants = state.participants.filter((x) => x.id !== id);
          saveState();
          renderAll();
          showToast(`Deleted ${p.name}`);
        }
      }
    });
  }

  // Bulk CSV / Line Import
  function importBulkLines(text) {
    const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let added = 0;

    lines.forEach((line, index) => {
      const parts = line.split(",").map((c) => c.trim());
      if (parts.length < 3) return;
      if (index === 0 && /^name$/i.test(parts[0]) && /class/i.test(parts[1])) return;

      const [name, className, stream, statusRaw = "no", optionalPassId = ""] = parts;
      if (!name || !className || !stream) return;

      const paid = /^(paid|yes|true|1|done|confirmed)$/i.test(statusRaw);
      state.participants.push({
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        passId: optionalPassId ? optionalPassId.toUpperCase() : generateNextPassId(),
        name,
        className,
        stream,
        paid
      });
      added++;
    });

    if (added > 0) {
      saveState();
      renderAll();
      showToast(`Imported ${added} participant${added === 1 ? "" : "s"}`);
    } else {
      showToast("No valid rows found. Use: Name, Class, Stream, Yes/No (or Paid/Unpaid)");
    }
    return added;
  }

  function attachImportExportListeners() {
    document.getElementById("btn-bulk-add").addEventListener("click", () => {
      const area = document.getElementById("bulk-input");
      if (importBulkLines(area.value) > 0) area.value = "";
    });

    document.getElementById("csv-file-input").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => importBulkLines(reader.result);
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "farewell-roster-backup.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Exported roster JSON");
    });

    document.getElementById("json-file-input").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed.settings) state.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
          if (Array.isArray(parsed.participants)) state.participants = parsed.participants;
          saveState();
          syncSettingsInputs();
          renderAll();
          showToast("Imported roster JSON");
        } catch (_) {
          showToast("Invalid JSON file");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("btn-export-csv").addEventListener("click", () => {
      const rows = [["PassID", "Name", "Class", "Stream", "PaymentStatus"]];
      state.participants.forEach((p) => {
        rows.push([
          p.passId,
          `"${String(p.name).replace(/"/g, '""')}"`,
          `"${String(p.className).replace(/"/g, '""')}"`,
          `"${String(p.stream).replace(/"/g, '""')}"`,
          p.paid ? "Yes" : "No"
        ]);
      });
      const csv = rows.map((r) => r.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "angels-abode-farewell-roster.csv";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("btn-clear-all").addEventListener("click", () => {
      if (confirm("Remove all participants from the roster?")) {
        state.participants = [];
        saveState();
        renderAll();
        showToast("Roster cleared");
      }
    });
  }

  // Gate QR Verifier
  function verifyScannedInput(rawText) {
    const parsed = QR.parseQrPayload(rawText);

    if (!parsed) {
      showToast("Enter or scan a QR pass first");
      return;
    }

    if (parsed.source === "lookup") {
      const q = parsed.query.toLowerCase();
      const match = state.participants.find(
        (p) => p.passId.toLowerCase() === q || p.name.toLowerCase() === q
      );
      if (!match) {
        renderVerifyOutcome("invalid", "!", "PASS NOT FOUND", `No pass found matching "${parsed.query}" in the roster.`, null);
        return;
      }
      renderVerifyOutcome(
        match.paid ? "paid" : "unpaid",
        match.paid ? "YES" : "NO",
        match.paid ? "PAYMENT: YES — ENTRY ALLOWED" : "PAYMENT: NO — ENTRY HOLD",
        match.paid ? "Roster confirms payment is completed (Yes)." : "Roster shows payment is not done (No).",
        {
          passId: match.passId,
          name: match.name,
          className: match.className,
          stream: match.stream,
          qrPayText: match.paid ? "Yes" : "No",
          rosterStatus: match.paid ? "Yes (Paid)" : "No (Unpaid)"
        }
      );
      return;
    }

    const rosterMatch = state.participants.find(
      (p) => p.passId.toLowerCase() === String(parsed.passId || "").toLowerCase()
    );

    const effectivePaid = rosterMatch ? rosterMatch.paid : parsed.paid;
    const note = rosterMatch && rosterMatch.paid !== parsed.paid
      ? `Note: QR says "${parsed.payText}", but live roster is now "${rosterMatch.paid ? "Yes" : "No"}".`
      : `QR Payment Status: ${parsed.payText}`;

    renderVerifyOutcome(
      effectivePaid ? "paid" : "unpaid",
      effectivePaid ? "YES" : "NO",
      effectivePaid ? "PAYMENT: YES — ENTRY ALLOWED" : "PAYMENT: NO — ENTRY HOLD",
      note,
      {
        passId: parsed.passId,
        name: parsed.name || (rosterMatch ? rosterMatch.name : "—"),
        className: rosterMatch ? rosterMatch.className : "—",
        stream: rosterMatch ? rosterMatch.stream : "—",
        qrPayText: parsed.payText,
        rosterStatus: rosterMatch ? (rosterMatch.paid ? "Yes (Matched)" : "No (Matched)") : "QR Only"
      }
    );
  }

  function renderVerifyOutcome(kind, iconText, title, subtitle, details) {
    const box = document.getElementById("verify-result-box");
    box.className = `verify-result ${kind}`;
    const detailsHtml = details
      ? `<div class="verify-details-grid">
          <div><strong>ID:</strong><br>${escapeHtml(details.passId || "—")}</div>
          <div><strong>Name:</strong><br>${escapeHtml(details.name || "—")}</div>
          <div><strong>Class:</strong><br>${escapeHtml(details.className || "—")}</div>
          <div><strong>Stream:</strong><br>${escapeHtml(details.stream || "—")}</div>
          <div><strong>QR Status:</strong><br>${escapeHtml(details.qrPayText || "—")}</div>
          <div><strong>Roster Check:</strong><br>${escapeHtml(details.rosterStatus || "—")}</div>
        </div>`
      : "";

    box.innerHTML = `
      <div class="verify-icon">${escapeHtml(iconText)}</div>
      <h3 style="margin:0 0 6px;">${escapeHtml(title)}</h3>
      <p style="margin:0; font-size:0.86rem;">${escapeHtml(subtitle)}</p>
      ${detailsHtml}
    `;

    if (details && details.passId) {
      const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      scanHistory.unshift({
        time,
        passId: details.passId,
        name: details.name || "Unknown",
        kind,
        label: kind === "paid" ? "YES (PAID)" : kind === "unpaid" ? "NO (UNPAID)" : "INVALID"
      });
      if (scanHistory.length > 15) scanHistory.pop();
      renderScanHistory();
    }
  }

  function renderScanHistory() {
    const list = document.getElementById("scan-history-list");
    if (scanHistory.length === 0) {
      list.innerHTML = `<li class="empty-history">No passes scanned yet in this session.</li>`;
      return;
    }
    list.innerHTML = scanHistory.map((item) => `
      <li>
        <span><strong>${escapeHtml(item.passId)}</strong> — ${escapeHtml(item.name)} <small style="opacity:.65">(${escapeHtml(item.time)})</small></span>
        <span class="status-toggle ${item.kind === "paid" ? "paid" : "unpaid"}" style="cursor:default">${escapeHtml(item.label)}</span>
      </li>
    `).join("");
  }

  async function startCameraScanner() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Camera API unavailable here. Use 'Scan from Image' or paste QR text.");
      return;
    }
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      const video = document.getElementById("qr-video");
      video.srcObject = scanStream;
      await video.play();

      document.getElementById("camera-stage").classList.remove("hidden");
      document.getElementById("btn-start-cam").classList.add("hidden");
      document.getElementById("btn-stop-cam").classList.remove("hidden");
      tickCameraScan();
    } catch (err) {
      showToast("Could not access camera: " + (err.message || "Permission denied"));
    }
  }

  function stopCameraScanner() {
    if (scanRaf) {
      cancelAnimationFrame(scanRaf);
      scanRaf = null;
    }
    if (scanStream) {
      scanStream.getTracks().forEach((t) => t.stop());
      scanStream = null;
    }
    document.getElementById("camera-stage").classList.add("hidden");
    document.getElementById("btn-start-cam").classList.remove("hidden");
    document.getElementById("btn-stop-cam").classList.add("hidden");
  }

  function tickCameraScan() {
    const video = document.getElementById("qr-video");
    const canvas = document.getElementById("qr-scan-canvas");
    if (video.readyState === video.HAVE_ENOUGH_DATA && window.jsQR) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = window.jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "dontInvert"
      });
      if (code && code.data) {
        const now = Date.now();
        if (code.data !== lastScannedText || now - lastScanTime > 2500) {
          lastScannedText = code.data;
          lastScanTime = now;
          document.getElementById("manual-qr-input").value = code.data;
          verifyScannedInput(code.data);
        }
      }
    }
    scanRaf = requestAnimationFrame(tickCameraScan);
  }

  function attachVerifierListeners() {
    document.getElementById("btn-start-cam").addEventListener("click", startCameraScanner);
    document.getElementById("btn-stop-cam").addEventListener("click", stopCameraScanner);

    document.getElementById("btn-manual-verify").addEventListener("click", () => {
      verifyScannedInput(document.getElementById("manual-qr-input").value);
    });

    document.getElementById("qr-image-input").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = window.jsQR && window.jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          document.getElementById("manual-qr-input").value = code.data;
          verifyScannedInput(code.data);
          showToast("QR decoded from image");
        } else {
          showToast("No readable QR code found in that image");
        }
        URL.revokeObjectURL(img.src);
      };
      img.src = URL.createObjectURL(file);
      e.target.value = "";
    });
  }

  // Navigation Tabs
  function activateTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
    if (tabName !== "verifier") {
      stopCameraScanner();
    }
  }

  function init() {
    const crestEl = document.querySelector(".brand-crest");
    if (crestEl && window.SCHOOL_LOGO_DATA_URL) {
      crestEl.innerHTML = `<img src="${window.SCHOOL_LOGO_DATA_URL}" alt="School logo" />`;
    }

    syncSettingsInputs();
    attachSettingsListeners();
    attachParticipantActions();
    attachImportExportListeners();
    attachVerifierListeners();

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    });

    document.getElementById("preview-search").addEventListener("input", renderPassesGrid);
    document.getElementById("preview-filter").addEventListener("change", renderPassesGrid);
    document.getElementById("btn-print-all").addEventListener("click", () => {
      activateTab("studio");
      setTimeout(() => window.print(), 60);
    });

    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
