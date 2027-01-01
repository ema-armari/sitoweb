(() => {
  'use strict';

  /* =========================================
     Guest Counter
     ========================================= */

  const initGuestCounter = () => {
    const counterEl = document.getElementById('guest-counter');
    if (!counterEl) return;

    const STORAGE_KEY = 'wavema_guest_count';
    const SESSION_KEY = 'wavema_guest_counted';

    const formatCount = (value) => {
      const num = Math.max(0, Number.parseInt(value, 10) || 0);
      return `guests = #${String(num).padStart(4, '0')}`;
    };

    const readLocalCount = () => {
      try {
        const stored = Number.parseInt(localStorage.getItem(STORAGE_KEY), 10);
        return Number.isFinite(stored) && stored >= 0 ? stored : 0;
      } catch {
        return 0;
      }
    };

    const writeLocalCount = (value) => {
      try {
        localStorage.setItem(STORAGE_KEY, String(value));
      } catch {
        // Ignore storage errors in restricted contexts
      }
    };

    let count = readLocalCount();
    try {
      if (!sessionStorage.getItem(SESSION_KEY)) {
        count += 1;
        writeLocalCount(count);
        sessionStorage.setItem(SESSION_KEY, '1');
      }
    } catch {
      count = Math.max(1, count);
    }

    counterEl.textContent = formatCount(count);

    if (typeof fetch !== 'function') return;

    fetch('/api/guests', { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || typeof data !== 'object') return;
        const remoteCount = Number.parseInt(
          data.count ?? data.guests ?? data.total,
          10
        );
        if (Number.isFinite(remoteCount) && remoteCount >= 0) {
          writeLocalCount(remoteCount);
          counterEl.textContent = formatCount(remoteCount);
        }
      })
      .catch(() => {
        // No backend endpoint available; keep localStorage fallback
      });
  };

  /* =========================================
     Lightbox (/photos/ & /now/)
     ========================================= */

  const initLightbox = () => {
    const photoGrid = document.querySelector('.photo-grid');
    const nowGrid = document.querySelector('.now-grid');
    const container = photoGrid || nowGrid;
    if (!container) return;

    const itemSelector = photoGrid ? '.photo-tile' : '.now-item--zoomable';
    const isSvgMode = Boolean(nowGrid);

    const backdrop = document.createElement('div');
    backdrop.className = 'lightbox';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', isSvgMode ? 'Object preview' : 'Photo preview');
    backdrop.hidden = true;

    const previewImg = document.createElement('img');
    previewImg.className = 'lightbox-img';
    previewImg.alt = '';
    backdrop.appendChild(previewImg);
    document.body.appendChild(backdrop);

    let lastFocused = null;

    const openLightbox = (img) => {
      lastFocused = document.activeElement;
      previewImg.classList.toggle('lightbox-img--svg', isSvgMode);
      previewImg.src = img.currentSrc || img.src;
      previewImg.alt = img.alt || '';
      backdrop.hidden = false;
      requestAnimationFrame(() => backdrop.classList.add('is-open'));
    };

    const closeLightbox = () => {
      if (backdrop.hidden) return;
      backdrop.classList.remove('is-open');
      backdrop.hidden = true;
      previewImg.removeAttribute('src');
      previewImg.classList.remove('lightbox-img--svg');
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
      lastFocused = null;
    };

    container.querySelectorAll(itemSelector).forEach((item) => {
      item.setAttribute('tabindex', '0');
      item.setAttribute('role', 'button');
      if (!item.getAttribute('aria-label')) {
        const img = item.querySelector('img');
        const label = img && img.alt ? `View ${img.alt}` : 'View photo';
        item.setAttribute('aria-label', label);
      }
    });

    container.addEventListener('click', (event) => {
      const item = event.target.closest(itemSelector);
      if (!item) return;
      const img = item.querySelector('img');
      if (img) openLightbox(img);
    });

    container.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const item = event.target.closest(itemSelector);
      if (!item) return;
      event.preventDefault();
      const img = item.querySelector('img');
      if (img) openLightbox(img);
    });

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        closeLightbox();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !backdrop.hidden) {
        closeLightbox();
      }
    });
  };

  /* =========================================
     Scroll-Up Return Nudge (/photos/)
     ========================================= */

  const initReturnNudge = () => {
    const returnBtn = document.getElementById('return-top');
    const zineCol = document.querySelector('.zine-column');
    const windowInner = document.querySelector('.window-inner');
    if (!returnBtn || !zineCol) return;

    const THRESHOLD = 400;
    const TOP_HIDE_THRESHOLD = 16;
    const REVEAL_DELAY = 280;
    const RETURN_SETTLE_DELAY = 200;
    const HIDE_TRANSITION_MS = 240;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let lastScrollY = 0;
    let revealTimer = null;
    let hideTimer = null;
    let returnLockTimer = null;
    let isVisible = false;
    let isReturningToTop = false;

    const getCurrentScrollTop = () =>
      Math.max(
        window.scrollY || document.documentElement.scrollTop || 0,
        zineCol.scrollTop || 0,
        windowInner ? windowInner.scrollTop || 0 : 0
      );

    const clearRevealTimer = () => {
      if (revealTimer) {
        clearTimeout(revealTimer);
        revealTimer = null;
      }
    };

    const clearHideTimer = () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const unlockReturnLock = () => {
      if (returnLockTimer) {
        clearTimeout(returnLockTimer);
        returnLockTimer = null;
      }
      isReturningToTop = false;
      lastScrollY = getCurrentScrollTop();
    };

    const scheduleReturnUnlock = () => {
      if (returnLockTimer) {
        clearTimeout(returnLockTimer);
      }
      returnLockTimer = setTimeout(unlockReturnLock, RETURN_SETTLE_DELAY);
    };

    const showPill = () => {
      if (isVisible || isReturningToTop) return;
      clearHideTimer();
      isVisible = true;
      returnBtn.hidden = false;
      returnBtn.removeAttribute('aria-hidden');
      returnBtn.removeAttribute('tabindex');
      void returnBtn.offsetWidth;
      requestAnimationFrame(() => {
        if (isVisible && !isReturningToTop) {
          returnBtn.classList.add('is-visible');
        }
      });
    };

    const hidePill = () => {
      clearRevealTimer();
      if (!isVisible) return;
      isVisible = false;
      if (document.activeElement === returnBtn) {
        returnBtn.blur();
      }
      returnBtn.classList.remove('is-visible');
      returnBtn.setAttribute('aria-hidden', 'true');
      returnBtn.setAttribute('tabindex', '-1');
      clearHideTimer();
      if (reducedMotionQuery.matches) {
        returnBtn.hidden = true;
      } else {
        hideTimer = setTimeout(() => {
          hideTimer = null;
          if (!isVisible) {
            returnBtn.hidden = true;
          }
        }, HIDE_TRANSITION_MS);
      }
    };

    const handleScroll = (currentY) => {
      if (isReturningToTop) {
        clearRevealTimer();
        if (getCurrentScrollTop() <= 2) {
          hidePill();
          unlockReturnLock();
          return;
        }
        if (currentY > lastScrollY + 4) {
          unlockReturnLock();
        } else {
          scheduleReturnUnlock();
          lastScrollY = currentY;
          return;
        }
      }

      if (currentY <= TOP_HIDE_THRESHOLD) {
        hidePill();
        lastScrollY = currentY;
        return;
      }

      if (currentY > lastScrollY + 2) {
        hidePill();
      } else if (currentY < lastScrollY - 2 && currentY > THRESHOLD) {
        if (!isVisible && !revealTimer) {
          revealTimer = setTimeout(() => {
            revealTimer = null;
            showPill();
          }, REVEAL_DELAY);
        }
      }

      lastScrollY = currentY;
    };

    window.addEventListener(
      'scroll',
      () => handleScroll(window.scrollY || document.documentElement.scrollTop),
      { passive: true }
    );

    zineCol.addEventListener(
      'scroll',
      () => handleScroll(zineCol.scrollTop),
      { passive: true }
    );

    if (windowInner) {
      windowInner.addEventListener(
        'scroll',
        () => handleScroll(windowInner.scrollTop),
        { passive: true }
      );
    }

    const handleScrollEnd = () => {
      if (isReturningToTop) {
        unlockReturnLock();
      }
    };

    window.addEventListener('scrollend', handleScrollEnd, { passive: true });
    zineCol.addEventListener('scrollend', handleScrollEnd, { passive: true });
    if (windowInner) {
      windowInner.addEventListener('scrollend', handleScrollEnd, { passive: true });
    }

    returnBtn.addEventListener('click', () => {
      isReturningToTop = true;
      hidePill();
      scheduleReturnUnlock();
      const behavior = reducedMotionQuery.matches ? 'auto' : 'smooth';

      if (windowInner && windowInner.scrollTop > 0) {
        windowInner.scrollTo({ top: 0, behavior });
      }
      if (zineCol.scrollTop > 0) {
        zineCol.scrollTo({ top: 0, behavior });
      }
      if ((window.scrollY || document.documentElement.scrollTop) > 0) {
        window.scrollTo({ top: 0, behavior });
      }
    });
  };

  /* =========================================
     Desktop Cursor Trail (#675950)
     ========================================= */

  const initCursorTrail = () => {
    const desktopQuery = window.matchMedia('(min-width: 768px) and (pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const POOL_SIZE = 14;
    const MIN_DISTANCE_SQ = 100; // 10px
    const MIN_INTERVAL_MS = 22;
    const FAST_SCROLL_SPEED = 0.6; // px/ms
    const FAST_SCROLL_STEP = 24; // px
    const SCROLL_PAUSE_MS = 140;

    const pool = [];
    let poolIndex = 0;
    let isEnabled = false;
    let lastX = null;
    let lastY = null;
    let lastSpawnTime = 0;
    let scrollPauseUntil = 0;
    let lastScrollTime = 0;
    const scrollPositions = new WeakMap();

    const ensurePool = () => {
      if (pool.length > 0) return;
      for (let i = 0; i < POOL_SIZE; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'cursor-trail-dot';
        dot.setAttribute('aria-hidden', 'true');
        document.body.appendChild(dot);
        pool.push(dot);
      }
    };

    const hideAllDots = () => {
      lastX = null;
      lastY = null;
      for (let i = 0; i < pool.length; i += 1) {
        const dot = pool[i];
        dot.style.transition = 'none';
        dot.style.opacity = '0';
      }
    };

    const spawnDot = (x, y) => {
      ensurePool();
      const dot = pool[poolIndex];
      poolIndex = (poolIndex + 1) % POOL_SIZE;

      dot.style.transition = 'none';
      dot.style.opacity = '0.28';
      dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(1)`;
      void dot.offsetWidth;
      dot.style.transition = '';
      dot.style.opacity = '0';
      dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(0.25)`;
    };

    const handleMouseMove = (event) => {
      if (!isEnabled) return;
      const now = performance.now();
      if (now < scrollPauseUntil) {
        lastX = event.clientX;
        lastY = event.clientY;
        return;
      }

      if (lastX !== null && lastY !== null) {
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        if (dx * dx + dy * dy < MIN_DISTANCE_SQ && now - lastSpawnTime < MIN_INTERVAL_MS) {
          return;
        }
        if (dx * dx + dy * dy < 16) return;
      }

      lastX = event.clientX;
      lastY = event.clientY;
      lastSpawnTime = now;
      spawnDot(event.clientX, event.clientY);
    };

    const handleScroll = (event) => {
      if (!isEnabled) return;
      const target = event.target === document ? document.documentElement : event.target;
      if (!target || typeof target.scrollTop !== 'number') return;

      const now = performance.now();
      const currentTop = target.scrollTop;
      const prevTop = scrollPositions.get(target);
      scrollPositions.set(target, currentTop);

      if (prevTop !== undefined) {
        const delta = Math.abs(currentTop - prevTop);
        const dt = Math.max(now - lastScrollTime, 1);
        if (delta >= FAST_SCROLL_STEP || delta / dt >= FAST_SCROLL_SPEED) {
          scrollPauseUntil = now + SCROLL_PAUSE_MS;
          hideAllDots();
        }
      }
      lastScrollTime = now;
    };

    const updateEnabled = () => {
      const shouldEnable = desktopQuery.matches && !reducedMotionQuery.matches;
      if (shouldEnable === isEnabled) return;
      isEnabled = shouldEnable;
      if (isEnabled) {
        ensurePool();
      } else {
        hideAllDots();
      }
    };

    updateEnabled();

    if (typeof desktopQuery.addEventListener === 'function') {
      desktopQuery.addEventListener('change', updateEnabled);
      reducedMotionQuery.addEventListener('change', updateEnabled);
    }

    document.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', hideAllDots);
    window.addEventListener('blur', hideAllDots);
    document.addEventListener('scroll', handleScroll, { passive: true, capture: true });
  };

  /* =========================================
     Init
     ========================================= */

  initGuestCounter();
  initLightbox();
  initReturnNudge();
  initCursorTrail();
})();
