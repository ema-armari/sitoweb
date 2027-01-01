(() => {
  'use strict';

  /* =========================================
     Shared Helpers
     ========================================= */

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pageLoadCallbacks = [];
  const pointerMoveCallbacks = [];
  const pointerLeaveCallbacks = [];
  const reducedMotionCallbacks = [];
  let pageLoadBound = false;
  let pointerMoveBound = false;
  let pointerLeaveBound = false;
  let reducedMotionBound = false;

  // `store` is 'localStorage' or 'sessionStorage'; the property lookup itself can throw
  const safeGet = (store, key) => {
    try {
      return window[store].getItem(key);
    } catch {
      return null;
    }
  };

  const safeSet = (store, key, value) => {
    try {
      window[store].setItem(key, value);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const isSlowConnection = () => {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return Boolean(
      conn && (conn.saveData || conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g')
    );
  };

  const onPageLoad = (fn) => {
    if (document.readyState === 'complete') {
      fn();
      return;
    }
    pageLoadCallbacks.push(fn);
    if (!pageLoadBound) {
      pageLoadBound = true;
      window.addEventListener(
        'load',
        () => {
          pageLoadCallbacks.splice(0).forEach((cb) => cb());
        },
        { once: true }
      );
    }
  };

  const onPointerMove = (fn) => {
    pointerMoveCallbacks.push(fn);
    if (!pointerMoveBound) {
      pointerMoveBound = true;
      document.addEventListener(
        'mousemove',
        (event) => {
          pointerMoveCallbacks.forEach((cb) => cb(event));
        },
        { passive: true }
      );
    }
  };

  const onPointerLeave = (fn) => {
    pointerLeaveCallbacks.push(fn);
    if (!pointerLeaveBound) {
      pointerLeaveBound = true;
      const notify = () => pointerLeaveCallbacks.forEach((cb) => cb());
      document.addEventListener('mouseleave', notify);
      window.addEventListener('blur', notify);
    }
  };

  const onMediaChange = (query, fn) => {
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', fn);
    }
  };

  const onReducedMotionChange = (fn) => {
    reducedMotionCallbacks.push(fn);
    if (!reducedMotionBound) {
      reducedMotionBound = true;
      onMediaChange(reducedMotionQuery, (event) => {
        reducedMotionCallbacks.forEach((cb) => cb(event));
      });
    }
  };

  const runWhenIdle = (fn, timeout, fallbackDelay) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(fn, { timeout });
    } else {
      setTimeout(fn, fallbackDelay);
    }
  };

  const getWindowScrollTop = () => window.scrollY || document.documentElement.scrollTop || 0;

  /* =========================================
     Guest Counter
     ========================================= */

  const initGuestCounter = () => {
    const counterEl = document.getElementById('guest-counter');
    if (!counterEl) return;

    const STORAGE_KEY = 'wavema_guest_count';
    const SESSION_KEY = 'wavema_guest_counted';
    const API_STATUS_KEY = 'wavema_guest_api';

    const formatCount = (value) => {
      const num = Math.max(0, Number.parseInt(value, 10) || 0);
      return `guests = #${String(num).padStart(4, '0')}`;
    };

    const readLocalCount = () => {
      const stored = Number.parseInt(safeGet('localStorage', STORAGE_KEY), 10);
      return Number.isFinite(stored) && stored >= 0 ? stored : 0;
    };

    const writeLocalCount = (value) => safeSet('localStorage', STORAGE_KEY, String(value));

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
    if (safeGet('sessionStorage', API_STATUS_KEY) === 'unavailable') return;

    const markApiUnavailable = () => safeSet('sessionStorage', API_STATUS_KEY, 'unavailable');

    fetch('/api/guests', { headers: { Accept: 'application/json' } })
      .then((res) => {
        if (!res.ok) {
          markApiUnavailable();
          return null;
        }
        return res.json();
      })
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
      .catch(markApiUnavailable);
  };

  /* =========================================
     Background Photo Preloader (Above-the-Fold Batch)
     ========================================= */

  const initPhotoPreloader = () => {
    // Skip on /photos/ itself so native lazy-loading manages below-the-fold bandwidth
    if (document.querySelector('.photo-grid')) return;
    if (isSlowConnection()) return;

    const WARMED_KEY = 'wavema_photos_warmed';
    if (safeGet('sessionStorage', WARMED_KEY) === '1') return;

    // Preload only the initial visible grid cycle (16 photos) to avoid saturating memory/bandwidth
    const PRELOAD_LIMIT = 16;
    const CONCURRENCY = 2;

    const preloadUrls = (urls) => {
      if (!urls.length) return;
      let cursor = 0;

      const loadNext = () => {
        if (cursor >= urls.length) {
          safeSet('sessionStorage', WARMED_KEY, '1');
          return;
        }
        const url = urls[cursor];
        cursor += 1;
        const img = new Image();
        img.decoding = 'async';
        img.addEventListener('load', loadNext, { once: true });
        img.addEventListener('error', loadNext, { once: true });
        img.src = url;
      };

      const workers = Math.min(CONCURRENCY, urls.length);
      for (let i = 0; i < workers; i += 1) {
        loadNext();
      }
    };

    const startPreload = () => {
      if (typeof fetch !== 'function') return;

      fetch('/photos/', { priority: 'low' })
        .then((res) => (res.ok ? res.text() : ''))
        .then((html) => {
          if (!html) return;
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const urls = Array.from(doc.querySelectorAll('.photo-tile img'))
            .slice(0, PRELOAD_LIMIT)
            .map((img) => img.getAttribute('src'))
            .filter(Boolean);
          preloadUrls(urls);
        })
        .catch(() => {
          // Ignore network errors during background preloading
        });
    };

    onPageLoad(() => runWhenIdle(startPreload, 2500, 600));
  };

  /* =========================================
     Link Intent Prefetching & Service Worker Caching
     ========================================= */

  const initResourceCaching = () => {
    const prefetched = new Set();

    const prefetchHref = (anchor) => {
      if (!anchor || !anchor.href) return;
      let url;
      try {
        url = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      if (url.pathname.endsWith('.pdf')) return;
      if (prefetched.has(url.pathname)) return;

      prefetched.add(url.pathname);
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = url.pathname;
      link.as = 'document';
      document.head.appendChild(link);
    };

    const handleIntent = (event) => {
      const target = event.target;
      const anchor = target && typeof target.closest === 'function' ? target.closest('a[href]') : null;
      if (anchor) prefetchHref(anchor);
    };

    document.addEventListener('pointerenter', handleIntent, { passive: true, capture: true });
    document.addEventListener('focusin', handleIntent, { passive: true });
    document.addEventListener('touchstart', handleIntent, { passive: true });

    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.protocol === 'http:')) {
      onPageLoad(() => {
        navigator.serviceWorker.register('/sw.js').catch(() => {
          // Ignore registration errors in unsupported/restricted environments
        });
      });
    }
  };

  /* =========================================
     Smooth Photo Reveal (/photos/)
     ========================================= */

  const initPhotoReveal = () => {
    const imgs = document.querySelectorAll('.photo-tile img');
    if (!imgs.length) return;

    const reveal = (img) => {
      if (img.classList.contains('is-loaded')) return;
      if (typeof img.decode === 'function') {
        img.decode()
          .catch(() => {})
          .then(() => {
            img.classList.add('is-loaded');
          });
      } else {
        img.classList.add('is-loaded');
      }
    };

    imgs.forEach((img) => {
      img.decoding = 'async';
      if (img.complete && img.naturalWidth > 0) {
        reveal(img);
      } else {
        img.addEventListener('load', () => reveal(img), { once: true });
        img.addEventListener('error', () => img.classList.add('is-loaded'), { once: true });
      }
    });
  };

  /* =========================================
     Lightbox (/photos/ & /now/)
     ========================================= */

  const initLightbox = () => {
    const photoGrid = document.querySelector('.photo-grid');
    const nowGrid = document.querySelector('.now-grid');
    const grid = photoGrid || nowGrid;
    if (!grid) return;

    const isSvgGrid = !photoGrid;
    const itemSelector = isSvgGrid ? '.now-item' : '.photo-tile';
    const noun = isSvgGrid ? 'item' : 'photo';
    const items = Array.from(grid.querySelectorAll(itemSelector));
    const hasNav = items.length > 1;

    const createNavButton = (symbol, label) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lightbox-nav-btn';
      button.textContent = symbol;
      button.setAttribute('aria-label', label);
      return button;
    };

    const backdrop = document.createElement('div');
    backdrop.className = isSvgGrid ? 'lightbox lightbox--svg' : 'lightbox';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', isSvgGrid ? 'Illustration preview' : 'Photo preview');
    backdrop.hidden = true;

    const content = document.createElement('div');
    content.className = 'lightbox-content';

    const stage = document.createElement('div');
    stage.className = 'lightbox-stage';

    const previewImg = document.createElement('img');
    previewImg.className = 'lightbox-img';
    previewImg.alt = '';
    stage.appendChild(previewImg);
    content.appendChild(stage);

    const nav = document.createElement('div');
    nav.className = 'lightbox-nav';
    nav.hidden = !hasNav;

    const prevBtn = createNavButton('◀', `Previous ${noun}`);
    const nextBtn = createNavButton('▶', `Next ${noun}`);

    const sep = document.createElement('span');
    sep.className = 'lightbox-nav-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';

    nav.append(prevBtn, sep, nextBtn);
    content.appendChild(nav);

    backdrop.appendChild(content);
    document.body.appendChild(backdrop);

    let lastFocused = null;
    let currentIndex = -1;
    let loadToken = 0;
    let touchStartX = null;
    let touchStartY = null;

    const getImageSource = (img) => img.currentSrc || img.src;

    const preloadAdjacent = (index) => {
      if (!hasNav) return;
      const prevIdx = (index - 1 + items.length) % items.length;
      const nextIdx = (index + 1) % items.length;
      [prevIdx, nextIdx].forEach((idx) => {
        const adjImg = items[idx].querySelector('img');
        if (!adjImg) return;
        const src = getImageSource(adjImg);
        if (!src) return;
        const pre = new Image();
        pre.src = src;
      });
    };

    const showItemAt = (index) => {
      if (!items.length) return;
      currentIndex = ((index % items.length) + items.length) % items.length;
      const targetImg = items[currentIndex].querySelector('img');
      if (!targetImg) return;

      const src = getImageSource(targetImg);
      const alt = targetImg.alt || '';
      const token = ++loadToken;

      const applyImage = () => {
        if (token !== loadToken || backdrop.hidden) return;
        previewImg.src = src;
        previewImg.alt = alt;
        previewImg.style.opacity = '1';
        preloadAdjacent(currentIndex);
      };

      if (targetImg.complete && targetImg.naturalWidth > 0) {
        applyImage();
        return;
      }

      previewImg.style.opacity = '0.35';
      const loader = new Image();
      loader.decoding = 'async';
      loader.addEventListener(
        'load',
        () => {
          if (typeof loader.decode === 'function') {
            loader.decode().catch(() => {}).then(applyImage);
          } else {
            applyImage();
          }
        },
        { once: true }
      );
      loader.addEventListener('error', applyImage, { once: true });
      loader.src = src;
    };

    const openLightbox = (item) => {
      const index = items.indexOf(item);
      if (index === -1) return;
      lastFocused = document.activeElement;
      backdrop.hidden = false;
      showItemAt(index);
      requestAnimationFrame(() => backdrop.classList.add('is-open'));
    };

    const closeLightbox = () => {
      if (backdrop.hidden) return;
      loadToken += 1;
      currentIndex = -1;
      backdrop.classList.remove('is-open');
      backdrop.hidden = true;
      previewImg.removeAttribute('src');
      previewImg.style.opacity = '';
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
      lastFocused = null;
    };

    items.forEach((item) => {
      item.setAttribute('tabindex', '0');
      item.setAttribute('role', 'button');
      if (!item.getAttribute('aria-label')) {
        const img = item.querySelector('img');
        const label = img && img.alt ? `View ${img.alt}` : 'View photo';
        item.setAttribute('aria-label', label);
      }
    });

    grid.addEventListener('click', (event) => {
      const item = event.target.closest(itemSelector);
      if (item) openLightbox(item);
    });

    grid.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const item = event.target.closest(itemSelector);
      if (!item) return;
      event.preventDefault();
      openLightbox(item);
    });

    prevBtn.addEventListener('click', () => showItemAt(currentIndex - 1));
    nextBtn.addEventListener('click', () => showItemAt(currentIndex + 1));

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop || event.target === content || event.target === stage) {
        closeLightbox();
      }
    });

    backdrop.addEventListener(
      'touchstart',
      (event) => {
        if (!hasNav || event.touches.length !== 1) return;
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;
      },
      { passive: true }
    );

    backdrop.addEventListener(
      'touchend',
      (event) => {
        if (!hasNav || touchStartX === null || touchStartY === null) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          showItemAt(dx > 0 ? currentIndex - 1 : currentIndex + 1);
        }
      },
      { passive: true }
    );

    document.addEventListener('keydown', (event) => {
      if (backdrop.hidden) return;
      if (event.key === 'Escape') {
        closeLightbox();
      } else if (hasNav && event.key === 'ArrowLeft') {
        event.preventDefault();
        showItemAt(currentIndex - 1);
      } else if (hasNav && event.key === 'ArrowRight') {
        event.preventDefault();
        showItemAt(currentIndex + 1);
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

    let lastScrollY = 0;
    let revealTimer = null;
    let hideTimer = null;
    let returnLockTimer = null;
    let isVisible = false;
    let isReturningToTop = false;

    // Every element that can scroll the page, paired with how to read its offset
    const scrollSources = [
      { target: window, getTop: getWindowScrollTop },
      { target: zineCol, getTop: () => zineCol.scrollTop || 0 },
    ];
    if (windowInner) {
      scrollSources.push({ target: windowInner, getTop: () => windowInner.scrollTop || 0 });
    }

    const getCurrentScrollTop = () =>
      Math.max(...scrollSources.map(({ getTop }) => getTop()));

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

    const handleScrollEnd = () => {
      if (isReturningToTop) {
        unlockReturnLock();
      }
    };

    scrollSources.forEach(({ target, getTop }) => {
      target.addEventListener('scroll', () => handleScroll(getTop()), { passive: true });
      target.addEventListener('scrollend', handleScrollEnd, { passive: true });
    });

    returnBtn.addEventListener('click', () => {
      isReturningToTop = true;
      hidePill();
      scheduleReturnUnlock();
      const behavior = reducedMotionQuery.matches ? 'auto' : 'smooth';

      scrollSources.forEach(({ target, getTop }) => {
        if (getTop() > 0) {
          target.scrollTo({ top: 0, behavior });
        }
      });
    });
  };

  /* =========================================
     Desktop Cursor Trail (#675950)
     ========================================= */

  const initCursorTrail = () => {
    const desktopQuery = window.matchMedia('(min-width: 768px) and (pointer: fine)');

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
      pool.forEach((dot) => {
        dot.style.transition = 'none';
        dot.style.opacity = '0';
      });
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

    onMediaChange(desktopQuery, updateEnabled);
    onReducedMotionChange(updateEnabled);

    onPointerMove(handleMouseMove);
    onPointerLeave(hideAllDots);
    document.addEventListener('scroll', handleScroll, { passive: true, capture: true });
  };

  /* =========================================
     Chess.com Embed Preloader & Smooth Reveal
     ========================================= */

  const initChessEmbed = () => {
    const CHESS_GAME_ID = '16822856';
    const CHESS_EMBED_URL = `https://www.chess.com/emboard?id=${CHESS_GAME_ID}`;
    const frame = document.getElementById(CHESS_GAME_ID);

    if (frame) {
      const wrapper = frame.closest('.now-chess');
      const desktopQuery = window.matchMedia('(min-width: 768px)');
      const DESKTOP_SCALE = 0.55;
      let rawHeight = 480;
      let revealed = false;

      const applyHeight = () => {
        frame.style.height = `${rawHeight}px`;
        if (wrapper) {
          wrapper.style.height = desktopQuery.matches
            ? `${Math.round(rawHeight * DESKTOP_SCALE)}px`
            : '';
        }
      };

      const reveal = () => {
        if (revealed) return;
        revealed = true;
        frame.classList.add('is-loaded');
      };

      window.addEventListener('message', (event) => {
        if (event.data && String(event.data.id) === CHESS_GAME_ID) {
          const h = Number(event.data.frameHeight);
          if (Number.isFinite(h) && h > 0) {
            rawHeight = h + 37;
            applyHeight();
          }
          reveal();
        }
      });

      onMediaChange(desktopQuery, applyHeight);

      frame.addEventListener('load', () => {
        setTimeout(reveal, 160);
      }, { once: true });

      applyHeight();
      setTimeout(reveal, 1800);
      return;
    }

    // On other pages, warm Chess.com embed connection & document on idle
    if (isSlowConnection()) return;

    const warmChessEmbed = () => {
      if (!document.querySelector('link[rel="preconnect"][href="https://www.chess.com"]')) {
        const preconnect = document.createElement('link');
        preconnect.rel = 'preconnect';
        preconnect.href = 'https://www.chess.com';
        preconnect.crossOrigin = 'anonymous';
        document.head.appendChild(preconnect);
      }

      if (!document.querySelector(`link[rel="prefetch"][href="${CHESS_EMBED_URL}"]`)) {
        const prefetch = document.createElement('link');
        prefetch.rel = 'prefetch';
        prefetch.href = CHESS_EMBED_URL;
        prefetch.as = 'document';
        document.head.appendChild(prefetch);
      }
    };

    onPageLoad(() => runWhenIdle(warmChessEmbed, 2000, 500));
  };

  /* =========================================
     Interactive Sine-Wave Background
     ========================================= */

  const initBackgroundWaves = () => {
    const desktopPointerQuery = window.matchMedia('(min-width: 769px) and (pointer: fine)');
    const mobileQuery = window.matchMedia('(max-width: 768px)');
    const windowFrame = document.querySelector('.window-frame');

    const canvas = document.createElement('canvas');
    canvas.className = 'bg-waves';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const WAVES = [
      { yRatio: 0.06, amplitude: 28, wavelength: 270, speed: 0.00058, phase: 0.3, alpha: 0.06 },
      { yRatio: 0.28, amplitude: 34, wavelength: 235, speed: -0.00050, phase: 1.5, alpha: 0.075 },
      { yRatio: 0.50, amplitude: 32, wavelength: 290, speed: 0.00054, phase: 2.8, alpha: 0.07 },
      { yRatio: 0.72, amplitude: 35, wavelength: 245, speed: -0.00046, phase: 4.1, alpha: 0.075 },
      { yRatio: 0.94, amplitude: 28, wavelength: 265, speed: 0.00052, phase: 5.3, alpha: 0.06 },
    ];

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;
    let frameRect = null;

    // Smoothed pointer state for tactile bend/ripple (desktop)
    let targetX = -9999;
    let targetY = -9999;
    let smoothX = -9999;
    let smoothY = -9999;
    let pointerActive = false;
    let influence = 0;
    let rippleEnergy = 0;

    const updateFrameRect = () => {
      frameRect = windowFrame ? windowFrame.getBoundingClientRect() : null;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      updateFrameRect();
    };

    const isOutsideWindowFrame = (x, y) => {
      if (!frameRect) return true;
      return (
        x < frameRect.left ||
        x > frameRect.right ||
        y < frameRect.top ||
        y > frameRect.bottom
      );
    };

    const drawFrame = (time) => {
      ctx.clearRect(0, 0, width, height);

      const isMobile = mobileQuery.matches;

      const targetInfluence = !isMobile && pointerActive ? 1 : 0;
      influence += (targetInfluence - influence) * 0.07;
      rippleEnergy *= 0.94;

      if (!isMobile && pointerActive) {
        if (smoothX < -1000) {
          smoothX = targetX;
          smoothY = targetY;
        } else {
          smoothX += (targetX - smoothX) * 0.12;
          smoothY += (targetY - smoothY) * 0.12;
        }
      }

      const step = 8;
      const sigmaXSq = 2 * 185 * 185;
      const sigmaYSq = 2 * 165 * 165;

      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 0; i < WAVES.length; i += 1) {
        const wave = WAVES[i];
        const baseY = height * wave.yRatio;
        const amp = wave.amplitude;
        const k = (Math.PI * 2) / wave.wavelength;
        const dyCursor = baseY - smoothY;
        const verticalWeight =
          influence > 0.002 ? Math.exp(-(dyCursor * dyCursor) / sigmaYSq) : 0;

        ctx.beginPath();
        ctx.strokeStyle = `rgba(103, 89, 80, ${wave.alpha})`;

        for (let x = -step; x <= width + step; x += step) {
          let y =
            baseY +
            Math.sin(x * k + time * wave.speed + wave.phase) * amp +
            Math.sin(x * k * 0.55 - time * wave.speed * 0.65 + wave.phase) * (amp * 0.22);

          if (verticalWeight > 0.002) {
            const dx = x - smoothX;
            const horizontalWeight = Math.exp(-(dx * dx) / sigmaXSq);
            const weight = influence * verticalWeight * horizontalWeight;
            if (weight > 0.001) {
              const dist = Math.hypot(dx, dyCursor);
              const bend = Math.sin((dyCursor / 110) * Math.PI * 0.5) * 18;
              const ripple =
                Math.sin(dist * 0.042 - time * 0.0055) * (5 + rippleEnergy * 9);
              y += (bend + ripple) * weight;
            }
          }

          if (x === -step) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }

        ctx.stroke();
      }
    };

    const tick = (time) => {
      drawFrame(time);
      rafId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const syncState = () => {
      stopLoop();
      if (document.hidden) return;
      resize();
      if (reducedMotionQuery.matches) {
        drawFrame(0);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const handlePointerMove = (event) => {
      if (!desktopPointerQuery.matches || reducedMotionQuery.matches) return;
      const x = event.clientX;
      const y = event.clientY;
      if (isOutsideWindowFrame(x, y)) {
        if (pointerActive) {
          const speed = Math.hypot(x - targetX, y - targetY);
          rippleEnergy = Math.min(1, rippleEnergy + speed * 0.012);
        }
        targetX = x;
        targetY = y;
        pointerActive = true;
      } else {
        pointerActive = false;
      }
    };

    const handlePointerLeave = () => {
      pointerActive = false;
    };

    window.addEventListener('resize', () => {
      resize();
      if (reducedMotionQuery.matches) drawFrame(0);
    }, { passive: true });

    onPointerMove(handlePointerMove);
    onPointerLeave(handlePointerLeave);
    document.addEventListener('visibilitychange', syncState);

    onMediaChange(desktopPointerQuery, syncState);
    onMediaChange(mobileQuery, syncState);
    onReducedMotionChange(syncState);

    syncState();
  };

  /* =========================================
     Init
     ========================================= */

  initGuestCounter();
  initPhotoReveal();
  initPhotoPreloader();
  initResourceCaching();
  initLightbox();
  initReturnNudge();
  initCursorTrail();
  initChessEmbed();
  initBackgroundWaves();
})();
