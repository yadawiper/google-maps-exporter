// Google Maps Business Exporter — Content Script v3
(function () {
  'use strict';

  let isRunning = false;

  // ─── Utilities ────────────────────────────────────────────────────────────

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const safeText = el => el ? el.textContent.trim() : '';

  function send(msg) {
    chrome.runtime.sendMessage(msg).catch(() => {});
  }

  // ─── Scroll container ─────────────────────────────────────────────────────
  // Google Maps search results sit inside a scrollable div (not role=feed itself)

  function getScrollContainer() {
    // Primary: the known class combo (confirmed via DOM inspection)
    const sel = [
      'div.m6QErb.DxyBCb',
      'div[role="feed"]',
      'div.m6QErb',
    ];
    for (const s of sel) {
      const el = document.querySelector(s);
      if (el && el.scrollHeight > el.clientHeight) return el;
    }
    // Fallback: any scrollable div that contains result cards
    for (const div of document.querySelectorAll('div')) {
      const st = window.getComputedStyle(div);
      if ((st.overflowY === 'auto' || st.overflowY === 'scroll') &&
          div.scrollHeight > div.clientHeight + 50 &&
          div.querySelector('div[role="article"]')) {
        return div;
      }
    }
    return null;
  }

  // ─── Extract data from a single list card ─────────────────────────────────
  // Confirmed selectors (via DOM inspection):
  //   Card:         div[role="article"]
  //   Link:         a.hfpxzc[href*="/maps/place/"]
  //   Name:         .qBF1Pd
  //   Rating:       span.MW4etd
  //   Review count: span.UY7F9
  //   Phone:        span.UsdlK   ← directly in card, no click needed
  //   Website:      a[href^="https"] excluding google domains (some cards)
  //   Info rows:    .W4Efsd[2] = type+address, .W4Efsd[3] = hours+phone

  function extractCard(article) {
    const link = article.querySelector('a.hfpxzc[href*="/maps/place/"]');
    if (!link) return null;

    const url = link.href || '';

    // Name
    const nameEl = article.querySelector('.qBF1Pd');
    const name = safeText(nameEl) || (link.getAttribute('aria-label') || '').trim();
    if (!name) return null;

    const rating      = safeText(article.querySelector('span.MW4etd'));
    const reviewCount = safeText(article.querySelector('span.UY7F9')).replace(/[()]/g, '').trim();

    // Phone — span.UsdlK is confirmed to contain the phone number directly
    const phone = safeText(article.querySelector('span.UsdlK'));

    // Website — some cards have an external link directly
    let website = '';
    const extLinks = article.querySelectorAll('a[href^="https://"]');
    for (const a of extLinks) {
      const h = a.href || '';
      if (!h.includes('google.') && !h.includes('gstatic') && !h.includes('maps.app')) {
        website = h;
        break;
      }
    }

    // Category & address from .W4Efsd rows
    // W4Efsd[2] = "type · · address", W4Efsd[3] = "hours · phone"
    const infoRows = article.querySelectorAll('.W4Efsd');
    let category = '', address = '';

    infoRows.forEach((row, i) => {
      const parts = Array.from(row.querySelectorAll('span'))
        .map(s => s.textContent.trim())
        .filter(t => t && t !== '·' && t !== '·');
      if (i === 2 && parts.length > 0) {
        category = parts[0] || '';
        // address is the part that looks like a street (has digit or address keywords)
        const addrPart = parts.find(p =>
          /\d/.test(p) && p.length > 4 ||
          p.includes('路') || p.includes('街') || p.includes('区') ||
          p.includes('St') || p.includes('Ave') || p.includes('Rd') || p.includes('Blvd')
        );
        if (addrPart) address = addrPart;
      }
    });

    return { name, rating, reviewCount, category, address, phone, website, hours: '', url };
  }

  // ─── Phase 1: scroll and collect all list cards ───────────────────────────

  async function collectCards(onProgress) {
    const container = getScrollContainer();
    if (!container) {
      send({ action: 'error', message: '未找到搜索结果面板，请确认已在 Google Maps 搜索页面' });
      return [];
    }

    const seen    = new Set();
    const results = [];
    let prevTop   = -1;
    let stuckCount = 0;

    while (isRunning) {
      const articles = document.querySelectorAll('div[role="article"]');

      for (const art of articles) {
        const link = art.querySelector('a[href*="/maps/place/"]');
        if (!link) continue;
        const url = link.href;
        if (!url || seen.has(url)) continue;
        seen.add(url);

        const data = extractCard(art);
        if (data) {
          results.push(data);
          onProgress(results.length, data.name, data);
        }
      }

      // Scroll down
      container.scrollTop += 800;
      await sleep(800);

      const cur = container.scrollTop;
      if (cur === prevTop) {
        stuckCount++;
        if (stuckCount >= 5) break;  // reached bottom
      } else {
        stuckCount = 0;
      }
      prevTop = cur;
    }

    return results;
  }

  // ─── Phase 2: click each card to get full detail ─────────────────────────
  // Detail panel selectors (confirmed via inspection):
  //   Name:    h1.DUwDvf
  //   Address: button[aria-label*="地址"] or button[data-item-id="address"]
  //   Phone:   button[aria-label*="电话"] or a[href^="tel:"]
  //   Website: a[data-item-id="authority"] or first external a[href^="https"]

  async function extractDetailPanel() {
    // Wait up to 5s for h1 to appear
    const start = Date.now();
    while (Date.now() - start < 5000) {
      const h1 = document.querySelector('h1.DUwDvf');
      if (h1 && h1.textContent.trim()) break;
      await sleep(300);
    }

    const name = safeText(document.querySelector('h1.DUwDvf') ||
                           document.querySelector('h1[class*="fontHeadlineLarge"]'));
    if (!name) return null;

    // Address
    let address = '';
    const addrBtn = document.querySelector('button[data-item-id="address"]') ||
                    document.querySelector('[aria-label*="地址"]') ||
                    document.querySelector('[aria-label*="Address"]');
    if (addrBtn) {
      address = safeText(addrBtn.querySelector('.rogA2c, .Io6YTe, span') || addrBtn);
    }

    // Phone: prefer the tel: href (cleanest), fall back to button text
    let phone = '';
    const telLink = document.querySelector('a[href^="tel:"]');
    if (telLink) {
      phone = telLink.href.replace('tel:', '').trim() || safeText(telLink);
    } else {
      const phoneBtn = document.querySelector('button[data-item-id^="phone:tel"]') ||
                       document.querySelector('[aria-label*="电话"]') ||
                       document.querySelector('[aria-label*="Phone"]');
      if (phoneBtn) phone = safeText(phoneBtn.querySelector('.rogA2c, .Io6YTe, span') || phoneBtn);
    }

    // Website
    let website = '';
    const webLink = document.querySelector('a[data-item-id="authority"]');
    if (webLink) {
      website = webLink.href || safeText(webLink);
      // Unwrap Google redirect (/url?q=...)
      try {
        const u = new URL(website);
        website = u.searchParams.get('q') || u.searchParams.get('url') || website;
      } catch {}
    } else {
      // Fallback: first external link in detail panel (exclude maps/google/gstatic)
      const extLinks = document.querySelectorAll('[role="main"] a[href^="https://"]');
      for (const a of extLinks) {
        if (!a.href.includes('google.') && !a.href.includes('gstatic') &&
            !a.href.includes('maps.app')) {
          website = a.href;
          break;
        }
      }
    }

    // Rating & reviews
    const rating = safeText(document.querySelector('div.F7nice span[aria-hidden="true"]') ||
                             document.querySelector('span.ceNzKf'));
    const reviewCount = safeText(document.querySelector('div.F7nice span[aria-label]'))
                          .replace(/[^\d,万]/g, '');

    // Category
    const category = safeText(document.querySelector('button.DkEaL') ||
                               document.querySelector('[jsaction*="category"] span'));

    // Hours
    const hours = safeText(document.querySelector('.o0Svhf') ||
                            document.querySelector('[data-item-id*="oh"] .lo7U087div') ||
                            document.querySelector('[data-item-id*="oh"]'));

    // Do NOT use window.location.href — it changes per click and causes cross-record contamination
    return { name, rating, reviewCount, category, address, phone, website, hours };
  }

  async function enrichItems(items, onProgress) {
    const container = getScrollContainer();

    for (let i = 0; i < items.length; i++) {
      if (!isRunning) break;

      const item = items[i];

      // Find the article card for this item by matching its URL
      const placeSlug = extractSlug(item.url);
      let article = null;

      if (placeSlug) {
        const candidates = document.querySelectorAll('div[role="article"]');
        for (const art of candidates) {
          const a = art.querySelector(`a[href*="${placeSlug}"]`);
          if (a) { article = art; break; }
        }
      }

      // If card not found in current view, scroll container to top and retry
      if (!article && container) {
        container.scrollTop = 0;
        await sleep(600);
        const candidates = document.querySelectorAll('div[role="article"]');
        for (const art of candidates) {
          const a = art.querySelector(`a[href*="${placeSlug}"]`);
          if (a) { article = art; break; }
        }
      }

      if (article) {
        // Scroll article into view
        article.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(400);

        // Click the link inside the article
        const link = article.querySelector('a.hfpxzc') || article.querySelector('a[href*="/maps/place/"]');
        if (link) {
          link.click();
          const detail = await extractDetailPanel();
          if (detail) {
            // Only fill in fields that are empty from the card-level extraction.
            // Always keep the original card url (not the clicked detail page URL).
            items[i] = {
              ...item,
              address:     detail.address     || item.address,
              phone:       item.phone         || detail.phone,   // card phone takes priority
              website:     item.website       || detail.website, // card website takes priority
              hours:       detail.hours       || item.hours,
              rating:      item.rating        || detail.rating,
              reviewCount: item.reviewCount   || detail.reviewCount,
              category:    item.category      || detail.category,
              // url is NOT overwritten — always the original search-result card URL
            };
          }
        }
      }

      onProgress(i + 1, items.length, items[i].name, items[i]);
      await sleep(600);
    }

    return items;
  }

  function extractSlug(url) {
    try {
      const m = url.match(/\/maps\/place\/([^/]+)/);
      return m ? m[1] : null;
    } catch { return null; }
  }

  // ─── Message handler ──────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

    if (msg.action === 'ping') {
      sendResponse({
        ready: !!getScrollContainer() || document.querySelectorAll('div[role="article"]').length > 0,
        url: window.location.href,
      });
      return true;
    }

    if (msg.action === 'start') {
      if (isRunning) { sendResponse({ status: 'already_running' }); return true; }
      isRunning = true;
      const deep = !!msg.deep;

      (async () => {
        // Phase 1
        const items = await collectCards((count, name, obj) => {
          send({ action: 'progress', phase: 1, count, lastName: name, item: obj });
        });

        if (!isRunning || !deep || items.length === 0) {
          isRunning = false;
          send({ action: 'done', businesses: items });
          return;
        }

        // Phase 2
        send({ action: 'phase2', total: items.length });
        await enrichItems(items, (done, total, name, obj) => {
          send({ action: 'enrichProgress', done, total, lastName: name, item: obj });
        });

        isRunning = false;
        send({ action: 'done', businesses: items });
      })().catch(err => {
        isRunning = false;
        send({ action: 'error', message: String(err) });
      });

      sendResponse({ status: 'started' });
      return true;
    }

    if (msg.action === 'stop') {
      isRunning = false;
      sendResponse({ status: 'stopped' });
      return true;
    }
  });

})();
