/* =============================================================
   Spinning Wheel of Names – app.js
   =============================================================
   Canvas‑drawn wheel, physics‑style easing, Web Audio tick sound
   ============================================================= */

(() => {
  "use strict";

  // ── DOM refs ──────────────────────────────────────────────
  const textarea = document.getElementById("namesInput");
  const nameCountEl = document.getElementById("nameCount");
  const clearBtn = document.getElementById("clearBtn");

  const canvas = document.getElementById("wheelCanvas");
  const ctx = canvas.getContext("2d");

  // ── High-DPI canvas scaling ──────────────────────────────
  const DPR = window.devicePixelRatio || 1;
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height);
    canvas.width = size * DPR;
    canvas.height = size * DPR;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return size;
  }
  let CSS_SIZE = resizeCanvas();
  window.addEventListener("resize", () => {
    CSS_SIZE = resizeCanvas();
    drawWheel();
  });

  const pointer = document.getElementById("pointer");
  const modalOverlay = document.getElementById("modalOverlay");
  const winnerNameEl = document.getElementById("winnerName");
  const closeModal = document.getElementById("closeModal");
  const confettiEl = document.getElementById("confettiBurst");
  const spinTextOverlay = document.getElementById("spinTextOverlay");
  const themeToggle = document.getElementById("themeToggle");
  const themeIcon = document.getElementById("themeIcon");

  // ── Theme toggle ─────────────────────────────────────────
  function isDark() {
    return document.documentElement.classList.contains("dark");
  }

  function setThemeUI(dark) {
    if (dark) {
      document.documentElement.classList.add("dark");
      themeIcon.textContent = "🌙";
    } else {
      document.documentElement.classList.remove("dark");
      themeIcon.textContent = "☀️";
    }
    localStorage.setItem("theme", dark ? "dark" : "light");
  }

  // Apply saved preference immediately (no drawWheel yet — state not ready)
  setThemeUI(localStorage.getItem("theme") !== "light");

  themeToggle.addEventListener("click", () => {
    setThemeUI(!isDark());
    drawWheel(); // re-render canvas with correct theme colors
  });

  // ── Fullscreen toggle ─────────────────────────────────────
  const fullscreenToggle = document.getElementById("fullscreenToggle");
  const fullscreenIcon = document.getElementById("fullscreenIcon");

  function updateFullscreenIcon() {
    fullscreenIcon.textContent = document.fullscreenElement ? "⛌" : "⛶";
  }

  fullscreenToggle.addEventListener("click", () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  });

  // ── Troll Mode ────────────────────────────────────────────
  let isTrollMode = false;
  const trollToggle = document.getElementById("trollToggle");
  trollToggle.addEventListener("click", () => {
    isTrollMode = !isTrollMode;
    trollToggle.classList.toggle("text-accent", isTrollMode);
    trollToggle.classList.toggle("dark:text-accent", isTrollMode);
    trollToggle.classList.toggle("text-gray-400", !isTrollMode);
    trollToggle.classList.toggle("dark:text-gray-600", !isTrollMode);
  });

  document.addEventListener("fullscreenchange", updateFullscreenIcon);

  // ── State ─────────────────────────────────────────────────
  let names = [];
  let angle = 0; // current rotation in radians
  let spinning = false;

  // ── Idle spin ─────────────────────────────────────────────
  const IDLE_SPEED = 0.3; // radians per second (slow & readable)
  let idleRunning = false;
  let lastIdleTime = 0;

  function startIdleSpin() {
    if (idleRunning) return;
    idleRunning = true;
    lastIdleTime = performance.now();
    requestAnimationFrame(idleLoop);
  }

  function stopIdleSpin() {
    idleRunning = false;
  }

  function idleLoop(now) {
    if (!idleRunning) return;
    const dt = (now - lastIdleTime) / 1000; // seconds
    lastIdleTime = now;
    angle += IDLE_SPEED * dt;
    angle %= Math.PI * 2;
    drawWheel();
    requestAnimationFrame(idleLoop);
  }

  // ── Rich color palette ────────────────────────────────────
  const COLORS = [
    "#6c5ce7",
    "#fd79a8",
    "#e84393",
    "#fdcb6e",
    "#0984e3",
    "#00b894",
    "#e17055",
    "#a29bfe",
    "#55efc4",
    "#fab1a0",
    "#74b9ff",
    "#ff7675",
    "#00cec9",
    "#81ecec",
    "#ffeaa7",
    "#dfe6e9",
    "#636e72",
    "#2d3436",
    "#b2bec3",
    "#d63031",
  ];

  // ── Pointer color sync ───────────────────────────────────
  const pointerGradStops = pointer.querySelectorAll("stop");

  function updatePointerColor(sliceIndex) {
    if (sliceIndex < 0 || names.length === 0) return;
    const color = COLORS[sliceIndex % COLORS.length];
    // Lighter tint for the gradient top
    pointerGradStops[0].setAttribute("stop-color", lightenColor(color, 40));
    pointerGradStops[1].setAttribute("stop-color", color);
    // Update glow shadow to match
    pointer.style.filter = `drop-shadow(0 4px 10px ${color}80)`;
  }

  function lightenColor(hex, amount) {
    const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
    const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
    const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
    return `rgb(${r},${g},${b})`;
  }

  // ── Audio context (lazy init for browser autoplay policy) ─
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
  }

  /** Generate a short "tick" click sound */
  function playTick() {
    const ctx = ensureAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(1800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.06);

    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.08);
  }

  /** Play a celebratory "ding!" for the winner */
  function playWinSound() {
    const ctx = ensureAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.6);
  }

  // ── Parse names from textarea ─────────────────────────────
  function parseNames() {
    names = textarea.value
      .split("\n")
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    nameCountEl.textContent = `${names.length} name${
      names.length !== 1 ? "s" : ""
    }`;
    canvas.style.cursor =
      names.length >= 2 && !spinning ? "pointer" : "default";

    // Start or stop idle spin based on name count
    if (names.length >= 2 && !spinning) {
      startIdleSpin();
    } else if (names.length < 2) {
      stopIdleSpin();
      drawWheel();
    }
  }

  textarea.addEventListener("input", parseNames);
  clearBtn.addEventListener("click", () => {
    textarea.value = "";
    parseNames();
  });

  // ── Draw the wheel ────────────────────────────────────────
  function drawWheel() {
    const w = CSS_SIZE;
    const h = CSS_SIZE;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(cx, cy) - 4;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (names.length === 0) {
      // Empty state — theme-aware
      const dark = isDark();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = dark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)";
      ctx.fill();
      ctx.strokeStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = dark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.25)";
      ctx.font = "600 18px Outfit";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Enter names to begin", cx, cy);
      return;
    }

    const sliceAngle = (Math.PI * 2) / names.length;

    names.forEach((name, i) => {
      const startAngle = angle + i * sliceAngle;
      const endAngle = startAngle + sliceAngle;

      // Slice fill
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();

      // Subtle border between slices
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Text
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(startAngle + sliceAngle / 2);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      // Determine text color based on background brightness
      const color = COLORS[i % COLORS.length];
      const brightness = getBrightness(color);
      ctx.fillStyle = brightness > 160 ? "#1a1a2e" : "#ffffff";

      const maxLen = r * 0.55;
      // Font size proportional to slice arc height, clamped between 9–18px
      const arcHeight = r * sliceAngle * 0.45;
      const fontSize = Math.max(9, Math.min(18, arcHeight));
      ctx.font = `700 ${fontSize}px Outfit`;

      // Truncate long names
      let display = name;
      while (ctx.measureText(display).width > maxLen && display.length > 1) {
        display = display.slice(0, -1);
      }
      if (display !== name) display += "…";

      ctx.fillText(display, r - 14, 0);
      ctx.restore();
    });

    // Outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Tick marks at slice boundaries
    names.forEach((_, i) => {
      const a = angle + i * sliceAngle;
      const x1 = cx + Math.cos(a) * (r - 8);
      const y1 = cy + Math.sin(a) * (r - 8);
      const x2 = cx + Math.cos(a) * r;
      const y2 = cy + Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  /** Get perceived brightness of a hex color */
  function getBrightness(hex) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000;
  }

  // ── Spin logic ────────────────────────────────────────────
  const TOTAL_DURATION = 11000; // 11 seconds total
  const RAMP_UP_TIME = 500; // 0.5s ease-in from idle → peak
  const MAX_SPEED = 20; // rad/s at peak
  const MIN_TICK_INTERVAL = 70; // ms – minimum gap between tick sounds
  let lastTickTime = 0;

  canvas.addEventListener("click", startSpin);

  function startSpin() {
    if (spinning || names.length < 2) return;
    spinning = true;
    canvas.style.cursor = "default";
    textarea.disabled = true; // lock names during spin
    clearBtn.disabled = true;
    stopIdleSpin(); // stop the gentle idle rotation
    if (spinTextOverlay) spinTextOverlay.style.opacity = "0";

    let startTime = performance.now();
    // ── Fair Random Logic ──────────────────────────────────────
    // 1. Pick a random target slice (different from current to avoid appearing stuck, if possible)
    let targetSlice = Math.floor(Math.random() * names.length);
    const currentSliceIndex = getCurrentSliceIndex();
    if (names.length > 1) {
      while (targetSlice === currentSliceIndex) {
        targetSlice = Math.floor(Math.random() * names.length);
      }
    }

    // 2. Calculate angle to target
    // Target is where pointer (-PI/2) is in center of slice
    const sliceAngle = (Math.PI * 2) / names.length;
    // The slice starts at angle + i*sliceAngle. Center is + (i+0.5)*sliceAngle
    // We want angle + centerOffset = -PI/2  =>  angle = -PI/2 - centerOffset
    const targetAngle = -Math.PI / 2 - (targetSlice + 0.5) * sliceAngle;

    const currentAngle = angle % (Math.PI * 2);
    let distance = targetAngle - currentAngle;
    while (distance <= 0) distance += Math.PI * 2; // ensure positive forward rotation

    // 3. Add random spins (min 5, max 10) for variety
    const extraRotations = 5 + Math.floor(Math.random() * 5);
    distance += extraRotations * Math.PI * 2;

    // 4. Randomize duration (8s to 11s)
    let currentTotalDuration = 8000 + Math.random() * 3000;

    // 5. Derive Max Speed to cover 'distance' in 'currentTotalDuration'
    // Profile: RampUp (Quad In, 0.5s) + Decel (Cubic Out, rest)
    // Dist1 = Vmax * t1 / 3
    // Dist2 = Vmax * t2 / 4
    const t1 = RAMP_UP_TIME / 1000;
    const t2 = currentTotalDuration / 1000 - t1;
    let currentMaxSpeed = distance / (t1 / 3 + t2 / 4);
    let trollTriggered = false;
    let lastSliceIndex = getCurrentSliceIndex();

    let prevTime = startTime;

    function animate(now) {
      let elapsed = now - startTime;
      const dt = (now - prevTime) / 1000; // delta in seconds
      prevTime = now;

      // ── Troll Mode Logic: Sudden burst near the end ──────────
      if (
        isTrollMode &&
        !trollTriggered &&
        elapsed > currentTotalDuration - 2000
      ) {
        trollTriggered = true;
        // Reset timing for the "troll" phase
        startTime = now;
        elapsed = 0;
        // Hardcoded short duration for a quick snap
        currentTotalDuration = 500;

        // Calculate random target slice (different from current)
        const currentSlice = getCurrentSliceIndex();
        let targetSlice = Math.floor(Math.random() * names.length);
        while (targetSlice === currentSlice) {
          targetSlice = Math.floor(Math.random() * names.length);
        }

        // Calculate rotation needed to reach target
        // Target angle is where the pointer (-π/2) aligns with the center of targetSlice
        const sliceAngle = (Math.PI * 2) / names.length;
        const targetAngle = -Math.PI / 2 - (targetSlice + 0.5) * sliceAngle;

        // Current angle normalized
        const currentAngle = angle % (Math.PI * 2);

        // Distance to target (ensure forward rotation)
        let distance = targetAngle - currentAngle;
        while (distance <= 0) distance += Math.PI * 2;

        // Add random full rotations to make it spin more
        distance += (Math.floor(Math.random() * 2) + 1) * Math.PI * 2;

        // Calculate required initial speed (maxSpeed) such that distance is covered in 500ms
        // Using cubic ease-out: speed = maxSpeed * (1 - t/T)^3
        // Distance = integral(speed) dt from 0 to T = maxSpeed * T / 4
        // So maxSpeed = Distance * 4 / T (where T is in seconds)
        currentMaxSpeed = (distance * 4) / (currentTotalDuration / 1000);
      }

      let speed; // current angular velocity in rad/s

      if (!trollTriggered && elapsed < RAMP_UP_TIME) {
        // Phase 1: Ease-in (Normal spin only)
        const rampT = elapsed / RAMP_UP_TIME;
        // Quadratic ease-in: starts at idle, accelerates to max
        speed = IDLE_SPEED + (currentMaxSpeed - IDLE_SPEED) * (rampT * rampT);
      } else {
        // Phase 2: Deceleration (Normal or Troll)
        let decelDuration, decelElapsed;

        if (trollTriggered) {
          // Troll mode: instant max speed, then decelerate
          decelDuration = currentTotalDuration;
          decelElapsed = elapsed;
        } else {
          // Normal mode: decelerate after ramp-up
          decelDuration = currentTotalDuration - RAMP_UP_TIME;
          decelElapsed = elapsed - RAMP_UP_TIME;
        }

        const decelT = Math.min(decelElapsed / decelDuration, 1);
        const easeOut = 1 - decelT;
        // Cubic ease-out
        speed = currentMaxSpeed * (easeOut * easeOut * easeOut);
      }

      angle += speed * dt;

      // Detect slice boundary crossing for tick sound
      const currentSlice = getCurrentSliceIndex();
      if (currentSlice !== lastSliceIndex) {
        // Throttle ticks: skip if too rapid (avoids noise with many names)
        const now2 = performance.now();
        if (now2 - lastTickTime >= MIN_TICK_INTERVAL) {
          playTick();
          lastTickTime = now2;
        }
        // Update pointer color to match the current slice
        updatePointerColor(currentSlice);
        lastSliceIndex = currentSlice;
      }

      drawWheel();

      if (elapsed < currentTotalDuration) {
        requestAnimationFrame(animate);
      } else {
        // Done!
        spinning = false;
        if (spinTextOverlay) spinTextOverlay.style.opacity = "1";
        canvas.style.cursor = names.length >= 2 ? "pointer" : "default";
        textarea.disabled = false; // unlock names
        clearBtn.disabled = false;

        // Normalize angle
        angle = angle % (Math.PI * 2);

        // Determine winner
        const winner = getWinnerName();
        showWinner(winner);
      }
    }

    requestAnimationFrame(animate);
  }

  /** Which slice index is currently under the pointer (right side) */
  function getCurrentSliceIndex() {
    if (names.length === 0) return -1;
    const sliceAngle = (Math.PI * 2) / names.length;
    // Pointer is at the right = 0 radians
    // The slice under the pointer at angle `a`:
    // pointerAngle in wheel-space = (0 - angle) mod 2π = (-angle) mod 2π
    let pointerAngle = -angle % (Math.PI * 2);
    if (pointerAngle < 0) pointerAngle += Math.PI * 2;
    return Math.floor(pointerAngle / sliceAngle) % names.length;
  }

  function getWinnerName() {
    const idx = getCurrentSliceIndex();
    return names[idx] || "???";
  }

  // ── Winner modal ──────────────────────────────────────────
  const removeWinnerBtn = document.getElementById("removeWinnerBtn");
  const historyPanel = document.getElementById("historyPanel");
  const winnersBody = document.getElementById("winnersBody");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");
  const winnersTable = document.getElementById("winnersTable");

  let winnersHistory = []; // { order, name }
  let currentWinner = "";
  let sortKey = "order"; // "order" | "name"
  let sortAsc = true;

  const medalBadge = document.getElementById("medalBadge");
  const medalNumber = document.getElementById("medalNumber");

  function showWinner(name) {
    currentWinner = name;
    playWinSound();
    winnerNameEl.textContent = name;

    // Set medal badge based on position
    const position = winnersHistory.length + 1;
    medalNumber.textContent = `#${position}`;
    if (position === 1) {
      medalBadge.dataset.tier = "gold";
    } else if (position === 2) {
      medalBadge.dataset.tier = "silver";
    } else {
      medalBadge.dataset.tier = "bronze";
    }
    // Re-trigger pop animation
    medalBadge.style.animation = "none";
    medalBadge.offsetHeight; // force reflow
    medalBadge.style.animation = "";

    modalOverlay.classList.add("active");
    spawnConfetti();

    // Add to history
    winnersHistory.push({ order: position, name });
    renderHistoryTable();
  }

  function dismissModal(andRemove) {
    modalOverlay.classList.remove("active");

    if (andRemove && currentWinner) {
      // Remove the winner from the textarea
      const lines = textarea.value.split("\n");
      const idx = lines.findIndex(
        (l) => l.trim().toLowerCase() === currentWinner.toLowerCase()
      );
      if (idx !== -1) lines.splice(idx, 1);
      textarea.value = lines.join("\n");
      parseNames(); // re-parse → updates wheel + idle
    }

    // Resume idle spin after winner is dismissed
    if (names.length >= 2) {
      startIdleSpin();
    } else {
      drawWheel();
    }
    currentWinner = "";
  }

  closeModal.addEventListener("click", () => dismissModal(false));
  removeWinnerBtn.addEventListener("click", () => dismissModal(true));

  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) dismissModal(false);
  });

  // ── Winners history table ─────────────────────────────────
  const historyEmpty = document.getElementById("historyEmpty");

  function renderHistoryTable() {
    if (winnersHistory.length === 0) {
      historyEmpty.style.display = "";
      winnersTable.style.display = "none";
      return;
    }
    historyEmpty.style.display = "none";
    winnersTable.style.display = "";

    // Sort
    const sorted = [...winnersHistory].sort((a, b) => {
      let cmp;
      if (sortKey === "order") {
        cmp = a.order - b.order;
      } else {
        cmp = a.name.localeCompare(b.name);
      }
      return sortAsc ? cmp : -cmp;
    });

    winnersBody.innerHTML = "";
    sorted.forEach((entry, i) => {
      const tr = document.createElement("tr");
      tr.className = "winner-row-enter";
      tr.innerHTML = `<td>${entry.order}</td><td>${escapeHTML(
        entry.name
      )}</td>`;
      winnersBody.appendChild(tr);
    });

    // Update sort arrows in header
    winnersTable.querySelectorAll("th.sortable").forEach((th) => {
      const key = th.dataset.sort;
      const arrow = th.querySelector(".sort-arrow");
      if (key === sortKey) {
        th.classList.add("active-sort");
        arrow.textContent = sortAsc ? "▲" : "▼";
      } else {
        th.classList.remove("active-sort");
        arrow.textContent = "";
      }
    });
  }

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // Column header click → sort
  winnersTable.querySelectorAll("th.sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (sortKey === key) {
        sortAsc = !sortAsc; // toggle direction
      } else {
        sortKey = key;
        sortAsc = true;
      }
      renderHistoryTable();
    });
  });

  // Clear history
  clearHistoryBtn.addEventListener("click", () => {
    winnersHistory = [];
    renderHistoryTable();
  });

  // ── Confetti effect ───────────────────────────────────────
  function spawnConfetti() {
    confettiEl.innerHTML = "";
    const confettiColors = [
      "#6c5ce7",
      "#00cec9",
      "#e84393",
      "#fdcb6e",
      "#ff7675",
      "#55efc4",
      "#fab1a0",
      "#ffd700",
    ];

    for (let i = 0; i < 60; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = "50%";
      piece.style.top = "50%";
      piece.style.backgroundColor =
        confettiColors[Math.floor(Math.random() * confettiColors.length)];
      piece.style.setProperty("--tx", `${(Math.random() - 0.5) * 400}px`);
      piece.style.setProperty("--ty", `${(Math.random() - 0.5) * 400}px`);
      piece.style.animationDelay = `${Math.random() * 0.3}s`;
      piece.style.width = `${6 + Math.random() * 6}px`;
      piece.style.height = `${6 + Math.random() * 6}px`;
      confettiEl.appendChild(piece);
    }
  }

  // ── Initial load: prefill example names ───────────────────
  textarea.value = "Sattar\nShabira\nGlenn\nKeyza\nAde";
  parseNames();
})();
