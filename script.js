(() => {
  "use strict";

  let cfg = window.WEDDING_CONFIG || {};
  const loadedGallery = []; // { id, src, label }
  let countdownIntervalId = null;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ========================================================================
     1. 套用設定檔文字與連結
     ======================================================================== */
  function getByPath(obj, path) {
    return path.split(".").reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
  }

  function renderLines(containerId, lines) {
    const el = document.getElementById(containerId);
    if (!el || !Array.isArray(lines)) return;
    el.innerHTML = "";
    lines.forEach((line, idx) => {
      const p = document.createElement("p");
      p.textContent = line;
      if (containerId === "story-left-zh" && idx === lines.length - 1 && line === "///") {
        p.className = "slash-mark";
      }
      el.appendChild(p);
    });
  }

  function applyConfig() {
    if (cfg.pageTitle) document.title = cfg.pageTitle;

    $$("[data-cfg]").forEach((el) => {
      const val = getByPath(cfg, el.dataset.cfg);
      if (typeof val === "string") {
        el.textContent = val;
      }
    });

    if (cfg.copy) {
      renderLines("opening-poem", cfg.copy.openingPoem);
      renderLines("story-left-zh", cfg.copy.storyLeftZh);
      renderLines("story-prose", cfg.copy.storyProse);
      renderLines("closing-message", cfg.copy.closingMessage);
      renderLines("footer-zh", cfg.copy.footerZh);

      const rightEnEl = $("#story-right-en");
      if (rightEnEl && cfg.copy.storyRightEn) {
        rightEnEl.innerHTML = "";
        cfg.copy.storyRightEn.split("\n").forEach((part, idx) => {
          if (idx > 0) rightEnEl.appendChild(document.createElement("br"));
          rightEnEl.appendChild(document.createTextNode(part));
        });
      }
    }

    if (Array.isArray(cfg.timeline) && cfg.timeline.length === 4) {
      const tlContainer = $("#timeline-items");
      if (tlContainer) {
        tlContainer.innerHTML = "";
        cfg.timeline.forEach((item, idx) => {
          const sideClass = idx % 2 === 0 ? "tl-left" : "tl-right";
          const article = document.createElement("article");
          article.className = `tl-item ${sideClass} tl-${idx + 1}`;
          article.innerHTML = `
            <div class="tl-head">
              <span class="tl-time"></span>
              <h3 class="tl-title"></h3>
            </div>
            <p class="tl-en"></p>
          `;
          $(".tl-time", article).textContent = item.time;
          $(".tl-title", article).textContent = item.title;
          $(".tl-en", article).textContent = item.en;
          tlContainer.appendChild(article);
        });
      }
    }

    if (cfg.venue) {
      const phoneLink = $("#venue-phone-link");
      if (phoneLink) {
        phoneLink.href = cfg.venue.phoneHref || `tel:${String(cfg.venue.phone || "").replace(/[^0-9+]/g, "")}`;
      }

      const navLink = $("#venue-nav-link");
      if (navLink && cfg.venue.mapUrl) navLink.href = cfg.venue.mapUrl;

      const mapIframe = $("#google-map-iframe");
      const targetSrc = cfg.venue.lat && cfg.venue.lng
        ? `https://maps.google.com/maps?q=${cfg.venue.lat},${cfg.venue.lng}&hl=zh-TW&z=16&output=embed`
        : "";
      if (mapIframe && targetSrc && mapIframe.getAttribute("data-coords") !== `${cfg.venue.lat},${cfg.venue.lng}`) {
        mapIframe.src = targetSrc;
        mapIframe.setAttribute("data-coords", `${cfg.venue.lat},${cfg.venue.lng}`);
        mapIframe.title = `${cfg.venue.name} 地圖位置`;
      }
    }

    if (cfg.lineOA && cfg.lineOA.url) {
      const oaLink = $("#line-oa-link");
      const floatLine = $("#line-float");
      if (oaLink) oaLink.href = cfg.lineOA.url;
      if (floatLine) floatLine.href = cfg.lineOA.url;
    }
  }

  /* ========================================================================
     2. 輕提示 Toast
     ======================================================================== */
  let toastTimer = null;
  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  /* ========================================================================
     3. 本地照片自動探測載入（優先 photos-web/，失敗時回退 photos/；支援離線 file://）
     ======================================================================== */
  function buildPhotoCandidates(photoMeta) {
    const id = String(photoMeta.id).padStart(2, "0");
    const numId = String(Number(photoMeta.id));
    const exts = ["jpg", "jpeg", "png", "webp", "JPG", "JPEG", "PNG", "WEBP"];
    const candidates = [];

    if (photoMeta.customSrc) {
      candidates.push(photoMeta.customSrc);
    }
    if (cfg.useWebOptimizedPhotos !== false) {
      ["jpg", "jpeg", "png", "webp"].forEach((ext) => candidates.push(`photos-web/${id}.${ext}`));
    }
    exts.forEach((ext) => candidates.push(`photos/${id}.${ext}`));
    if (numId !== id) {
      ["jpg", "jpeg", "png", "webp"].forEach((ext) => candidates.push(`photos/${numId}.${ext}`));
    }
    return candidates;
  }

  function probeImageChain(candidates, idx, onSuccess) {
    if (idx >= candidates.length) return;
    const probe = new Image();
    const src = candidates[idx];
    probe.onload = () => onSuccess(src);
    probe.onerror = () => probeImageChain(candidates, idx + 1, onSuccess);
    probe.src = src;
  }

  function initPhotoSlots() {
    const photoMap = new Map((cfg.photos || []).map((p) => [String(p.id).padStart(2, "0"), p]));

    $$(".photo-slot").forEach((slotEl) => {
      const id = String(slotEl.dataset.photoId || "").padStart(2, "0");
      const meta = photoMap.get(id) || { id, label: `婚紗照 ${id}`, ratio: "", customSrc: "" };

      const titleEl = $(".slot-title", slotEl);
      if (titleEl && meta.label) titleEl.textContent = meta.label;

      const candidates = buildPhotoCandidates(meta);
      probeImageChain(candidates, 0, (resolvedSrc) => {
        const img = document.createElement("img");
        img.className = "slot-img";
        img.src = resolvedSrc;
        img.alt = meta.label || `婚紗照 ${id}`;
        img.loading = id === "01" ? "eager" : "lazy";
        slotEl.appendChild(img);
        slotEl.classList.add("has-photo");

        const entry = { id, src: resolvedSrc, label: meta.label || `婚紗照 ${id}` };
        loadedGallery.push(entry);
        loadedGallery.sort((a, b) => Number(a.id) - Number(b.id));

        const openThisPhoto = () => openLightboxById(id);
        slotEl.addEventListener("click", openThisPhoto);
        slotEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openThisPhoto();
          }
        });
      });
    });
  }

  /* ========================================================================
     4. 燈箱預覽 Modal
     ======================================================================== */
  let currentLightboxIdx = 0;

  function renderLightbox() {
    const img = $("#lb-img");
    const caption = $("#lb-caption");
    const entry = loadedGallery[currentLightboxIdx];
    if (!entry || !img) return;
    img.src = entry.src;
    img.alt = entry.label;
    if (caption) {
      caption.textContent = `${entry.label}（${currentLightboxIdx + 1} / ${loadedGallery.length}）`;
    }
  }

  function openLightboxById(id) {
    const idx = loadedGallery.findIndex((item) => item.id === id);
    if (idx === -1) return;
    currentLightboxIdx = idx;
    const lb = $("#lightbox");
    if (!lb) return;
    renderLightbox();
    lb.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    const lb = $("#lightbox");
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    document.body.style.overflow = "";
  }

  function initLightbox() {
    const lb = $("#lightbox");
    if (!lb) return;
    $("#lb-close")?.addEventListener("click", closeLightbox);
    $("#lb-prev")?.addEventListener("click", () => {
      if (!loadedGallery.length) return;
      currentLightboxIdx = (currentLightboxIdx - 1 + loadedGallery.length) % loadedGallery.length;
      renderLightbox();
    });
    $("#lb-next")?.addEventListener("click", () => {
      if (!loadedGallery.length) return;
      currentLightboxIdx = (currentLightboxIdx + 1) % loadedGallery.length;
      renderLightbox();
    });
    lb.addEventListener("click", (e) => {
      if (e.target === lb) closeLightbox();
    });
    document.addEventListener("keydown", (e) => {
      if (lb.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") $("#lb-prev")?.click();
      if (e.key === "ArrowRight") $("#lb-next")?.click();
    });
  }

  /* ========================================================================
     5. 即時倒數計時
     ======================================================================== */
  function initCountdown() {
    clearInterval(countdownIntervalId);
    const targetMs = new Date(cfg.weddingDateISO || "2027-03-13T12:00:00+08:00").getTime();
    const elDays = $("#cd-days");
    const elHours = $("#cd-hours");
    const elMinutes = $("#cd-minutes");
    const elSeconds = $("#cd-seconds");
    if (!elDays || !elHours || !elMinutes || !elSeconds || Number.isNaN(targetMs)) return;

    const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, "0");

    function tick() {
      const diff = Math.max(0, targetMs - Date.now());
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);

      elDays.textContent = String(days).padStart(2, "0");
      elHours.textContent = pad2(hours);
      elMinutes.textContent = pad2(minutes);
      elSeconds.textContent = pad2(seconds);
    }

    tick();
    countdownIntervalId = setInterval(tick, 1000);
  }

  /* ========================================================================
     6. 婚期月曆與行事曆匯出 (Google 日曆 + .ics)
     ======================================================================== */
  let icsBound = false;

  function renderCalendar() {
    const cal = cfg.calendar || { year: 2027, month: 3, day: 13, startHour: 10, startMinute: 0, endHour: 15, endMinute: 0 };
    const monthStr = String(cal.month).padStart(2, "0");
    const dayStr = String(cal.day).padStart(2, "0");

    const monthEl = $("#cal-month");
    const daySlashEl = $("#cal-day-slash");
    const yearEl = $("#cal-year");
    if (monthEl) monthEl.textContent = monthStr;
    if (daySlashEl) daySlashEl.textContent = `/ ${dayStr}`;
    if (yearEl) yearEl.textContent = `-${cal.year}-`;

    const spotYearEl = $("#spot-year");
    const spotMdEl = $("#spot-md");
    const spotWeekEl = $("#spot-week");
    const targetDate = new Date(cal.year, cal.month - 1, cal.day);
    const weekNamesEn = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    if (spotYearEl) spotYearEl.textContent = String(cal.year);
    if (spotMdEl) spotMdEl.textContent = `${monthStr}.${dayStr}`;
    if (spotWeekEl && !Number.isNaN(targetDate.getTime())) {
      spotWeekEl.textContent = weekNamesEn[targetDate.getDay()];
    }

    const grid = $("#cal-grid");
    if (grid) {
      grid.innerHTML = "";
      grid.setAttribute("aria-label", `${cal.year}年${cal.month}月月曆`);
      const firstDay = new Date(cal.year, cal.month - 1, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const daysInMonth = new Date(cal.year, cal.month, 0).getDate();

      for (let i = 0; i < startOffset; i++) {
        const empty = document.createElement("div");
        empty.className = "cal-cell is-empty";
        empty.setAttribute("aria-hidden", "true");
        grid.appendChild(empty);
      }

      for (let d = 1; d <= daysInMonth; d++) {
        const cell = document.createElement("div");
        cell.className = "cal-cell";
        if (d === Number(cal.day)) {
          cell.classList.add("is-target");
          cell.setAttribute("aria-label", `${cal.year}年${cal.month}月${d}日 婚禮日`);
          cell.innerHTML = `
            <span>${d}</span>
            <svg class="cal-heart-svg" viewBox="0 0 36 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M18 28 C12 23, 4 17, 4.5 10.5 C5 6, 9 4, 13 5.2 C15.4 5.9, 17 7.8, 18 9.8 C19 7.8, 20.6 5.9, 23 5.2 C27 4, 31 6, 31.5 10.5 C32 17, 24 23, 18 28 Z" stroke="#990000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          `;
        } else {
          cell.textContent = String(d);
        }
        grid.appendChild(cell);
      }
    }

    const pad2 = (n) => String(n).padStart(2, "0");
    const dateStamp = `${cal.year}${monthStr}${dayStr}`;
    const startStamp = `${dateStamp}T${pad2(cal.startHour)}${pad2(cal.startMinute)}00`;
    const endStamp = `${dateStamp}T${pad2(cal.endHour)}${pad2(cal.endMinute)}00`;
    const title = cal.eventTitle || `${cfg.monogram || ""} ${cfg.groom} & ${cfg.bride} 婚禮午宴`.trim();
    const location = cfg.venue ? `${cfg.venue.name} (${cfg.venue.copyAddress || cfg.venue.address})` : "";
    const details = cal.eventDescription || "";

    const gcalBtn = $("#google-cal-link");
    if (gcalBtn) {
      const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title,
        dates: `${startStamp}/${endStamp}`,
        ctz: "Asia/Taipei",
        location,
        details
      });
      gcalBtn.href = `https://calendar.google.com/calendar/render?${params.toString()}`;
    }

    if (!icsBound) {
      icsBound = true;
      $("#download-ics-btn")?.addEventListener("click", () => {
        const curCal = cfg.calendar || { year: 2027, month: 3, day: 13, startHour: 10, startMinute: 0, endHour: 15, endMinute: 0 };
        const mStr = String(curCal.month).padStart(2, "0");
        const dStr = String(curCal.day).padStart(2, "0");
        const dStamp = `${curCal.year}${mStr}${dStr}`;
        const sStamp = `${dStamp}T${pad2(curCal.startHour)}${pad2(curCal.startMinute)}00`;
        const eStamp = `${dStamp}T${pad2(curCal.endHour)}${pad2(curCal.endMinute)}00`;
        const curTitle = curCal.eventTitle || `${cfg.groom} & ${cfg.bride} 婚禮午宴`;
        const curLoc = cfg.venue ? `${cfg.venue.name} (${cfg.venue.copyAddress || cfg.venue.address})` : "";
        const curDesc = curCal.eventDescription || "";

        const icsContent = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//Wedding Invitation//ZH-TW",
          "CALSCALE:GREGORIAN",
          "BEGIN:VEVENT",
          `UID:wedding-${dStamp}@invitation`,
          `DTSTAMP:${dStamp}T000000Z`,
          `DTSTART;TZID=Asia/Taipei:${sStamp}`,
          `DTEND;TZID=Asia/Taipei:${eStamp}`,
          `SUMMARY:${curTitle}`,
          `LOCATION:${curLoc}`,
          `DESCRIPTION:${curDesc}`,
          "END:VEVENT",
          "END:VCALENDAR"
        ].join("\r\n");

        const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `Wedding-${dStamp}.ics`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        showToast("已下載婚禮行事曆檔案 (.ics)");
      });
    }
  }

  /* ========================================================================
     7. 複製場地地址與浮動導覽按鈕
     ======================================================================== */
  function initNavigationAndCopy() {
    const copyBtn = $("#copy-address-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const addr = (cfg.venue && (cfg.venue.copyAddress || cfg.venue.address)) || "406臺中市北屯區崇德路二段347號";
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(addr);
          } else {
            throw new Error("clipboard unavailable");
          }
          showToast("已複製場地地址！");
        } catch {
          const ta = document.createElement("textarea");
          ta.value = addr;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          showToast("已複製場地地址！");
        }
      });
    }

    $("#map-jump")?.addEventListener("click", () => {
      $("#venue-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    const topBtn = $("#back-to-top");
    if (topBtn) {
      topBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      const toggleTopVisibility = () => {
        if (window.scrollY > 520) {
          topBtn.classList.add("is-visible");
        } else {
          topBtn.classList.remove("is-visible");
        }
      };
      window.addEventListener("scroll", toggleTopVisibility, { passive: true });
      toggleTopVisibility();
    }
  }

  /* ========================================================================
     8. 背景音樂控制（優先 music/bgm.mp3，若無則使用柔和八音盒合成旋律）
     ======================================================================== */
  function initMusicPlayer() {
    const btn = $("#music-toggle");
    const audioEl = $("#bgm-audio");
    if (!btn) return;

    let isPlaying = false;
    let audioFileReady = false;
    let synthCtx = null;
    let synthTimer = null;
    let stepIndex = 0;

    const melodyHz = [
      659.25, 587.33, 523.25, 493.88, 440.00, 392.00, 440.00, 493.88,
      523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88, 587.33
    ];

    if (audioEl) {
      const musicSources = ["music/bgm.mp3", "music/bgm.m4a"];
      let srcIdx = 0;
      const tryNextAudio = () => {
        if (srcIdx >= musicSources.length) {
          audioFileReady = false;
          return;
        }
        audioEl.src = musicSources[srcIdx++];
      };
      audioEl.addEventListener("canplay", () => {
        audioFileReady = true;
      });
      audioEl.addEventListener("error", () => {
        audioFileReady = false;
        tryNextAudio();
      });
      tryNextAudio();
    }

    function playMusicBoxNote(freq) {
      if (!synthCtx) return;
      const now = synthCtx.currentTime;
      const osc = synthCtx.createOscillator();
      const gain = synthCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      osc.connect(gain);
      gain.connect(synthCtx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    }

    function startSynthLoop() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        showToast("請於 music/ 資料夾放入 bgm.mp3 即可播放音樂");
        return false;
      }
      if (!synthCtx) {
        synthCtx = new AudioCtx();
      }
      if (synthCtx.state === "suspended") {
        synthCtx.resume().catch(() => {});
      }
      playMusicBoxNote(melodyHz[stepIndex % melodyHz.length]);
      stepIndex += 1;
      clearInterval(synthTimer);
      synthTimer = setInterval(() => {
        playMusicBoxNote(melodyHz[stepIndex % melodyHz.length]);
        stepIndex += 1;
      }, 680);
      return true;
    }

    function stopSynthLoop() {
      clearInterval(synthTimer);
      synthTimer = null;
    }

    function setPlayingUI(playing) {
      isPlaying = playing;
      btn.classList.toggle("is-playing", playing);
      btn.setAttribute("aria-pressed", playing ? "true" : "false");
    }

    btn.addEventListener("click", () => {
      if (isPlaying) {
        if (audioEl && !audioEl.paused) audioEl.pause();
        stopSynthLoop();
        setPlayingUI(false);
        return;
      }

      if (audioEl && audioFileReady) {
        setPlayingUI(true);
        audioEl.play().catch(() => {
          audioFileReady = false;
          if (startSynthLoop()) {
            showToast("播放柔和背景音樂（亦可於 music/ 放入 bgm.mp3）");
          } else {
            setPlayingUI(false);
          }
        });
        return;
      }

      if (startSynthLoop()) {
        setPlayingUI(true);
        showToast("播放柔和背景音樂（亦可於 music/ 放入 bgm.mp3）");
      }
    });
  }

  /* ========================================================================
     9. 捲動進場動畫與 S 型曲線描邊動態（僅限 .s-curve-main）
     ======================================================================== */
  function initScrollReveal() {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealEls = $$(".reveal");

    $$(".s-curve-main").forEach((path) => {
      if (typeof path.getTotalLength === "function") {
        const len = path.getTotalLength();
        path.dataset.dashLen = String(len);
        if (!prefersReduced) {
          path.style.strokeDasharray = `${len}`;
          path.style.strokeDashoffset = `${len}`;
        }
      }
    });

    const activateElement = (el) => {
      el.classList.add("is-visible");
      $$(".s-curve-main", el).forEach((path) => {
        path.style.strokeDashoffset = "0";
      });
    };

    if (prefersReduced || !("IntersectionObserver" in window)) {
      revealEls.forEach(activateElement);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            activateElement(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    revealEls.forEach((el) => observer.observe(el));
    if (revealEls[0]) activateElement(revealEls[0]);
  }

  /* ========================================================================
     10. 即時編輯器 postMessage 橋接（供 editor.html 即時更新預覽）
     ======================================================================== */
  function initEditorBridge() {
    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (!msg || msg.type !== "UPDATE_WEDDING_CONFIG" || !msg.config) return;
      cfg = msg.config;
      window.WEDDING_CONFIG = cfg;
      applyConfig();
      initCountdown();
      renderCalendar();
    });
  }

  /* ========================================================================
     啟動初始化
     ======================================================================== */
  document.addEventListener("DOMContentLoaded", () => {
    applyConfig();
    initPhotoSlots();
    initLightbox();
    initCountdown();
    renderCalendar();
    initNavigationAndCopy();
    initMusicPlayer();
    initScrollReveal();
    initEditorBridge();
  });
})();
