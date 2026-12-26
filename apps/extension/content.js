(() => {
  const SCANNED_ATTR = "data-spoilershield-scanned";
  const WRAPPED_ATTR = "data-spoilershield-wrapped";
  const BATCH_SIZE = 20;
  const MAX_PENDING_ANALYSES = 2;

  let protectionEnabled = true;
  let protectedShows = [];
  let observer = null;
  let scanScheduled = false;
  const pendingNodes = new Set();
  const analysisWaitQueue = [];
  let pendingAnalyses = 0;
  const counts = { posts: 0, comments: 0, flagged: 0 };
  const protectedItems = new Map();

  function cleanText(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function slugify(value) {
    return (value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function queryOwnElement(container, selectors, ownerSelector) {
    for (const selector of selectors) {
      const candidates = container.querySelectorAll(selector);
      for (const candidate of candidates) {
        if (candidate.closest(ownerSelector) === container) {
          return candidate;
        }
      }
    }
    return null;
  }

  function isOldReddit() {
    return window.location.hostname === "old.reddit.com";
  }

  function getSelectors() {
    if (isOldReddit()) {
      return { post: ".thing.link", comment: ".thing.comment" };
    }
    return { post: "shreddit-post", comment: "shreddit-comment" };
  }

  function getSubredditForElement(el) {
    if (!el) {
      return "";
    }
    if (isOldReddit()) {
      return (
        el.getAttribute("data-subreddit-prefixed") ||
        (el.getAttribute("data-subreddit")
          ? `r/${el.getAttribute("data-subreddit")}`
          : "")
      );
    }
    return (
      el.getAttribute("subreddit-prefixed-name") ||
      (el.getAttribute("subreddit-name")
        ? `r/${el.getAttribute("subreddit-name")}`
        : "")
    );
  }

  function extractPostData(el) {
    if (isOldReddit()) {
      const id = el.getAttribute("data-fullname") || "";
      const titleEl = queryOwnElement(el, ["a.title"], ".thing.link");
      const bodyEl = queryOwnElement(el, [".expando .md"], ".thing.link");
      const title = cleanText(titleEl?.textContent);
      const body = cleanText(bodyEl?.textContent);
      const subreddit = getSubredditForElement(el);
      return {
        kind: "post",
        id,
        subreddit,
        title,
        body,
        text: cleanText(`${title} ${body}`),
        element: el,
        primaryTarget: titleEl || bodyEl,
        extraTargets: titleEl && bodyEl ? [bodyEl] : []
      };
    }

    const id = el.getAttribute("id") || "";
    const titleEl = queryOwnElement(
      el,
      ['[slot="title"]', 'a[slot="title"]', "h1"],
      "shreddit-post"
    );
    const bodyEl = queryOwnElement(
      el,
      ['[slot="text-body"]', '[data-post-click-location="text-body"]', ".md"],
      "shreddit-post"
    );
    const title = cleanText(titleEl?.textContent || el.getAttribute("post-title"));
    const body = cleanText(bodyEl?.textContent);
    const subreddit = getSubredditForElement(el);

    return {
      kind: "post",
      id,
      subreddit,
      title,
      body,
      text: cleanText(`${title} ${body}`),
      element: el,
      primaryTarget: titleEl || bodyEl,
      extraTargets: titleEl && bodyEl ? [bodyEl] : []
    };
  }

  function extractCommentData(el) {
    const { post } = getSelectors();
    const parentPost = el.closest(post);
    const subreddit = getSubredditForElement(parentPost);

    if (isOldReddit()) {
      const id = el.getAttribute("data-fullname") || "";
      const bodyEl = queryOwnElement(
        el,
        [".entry > form .usertext-body .md", ".usertext-body .md"],
        ".thing.comment"
      );
      return {
        kind: "comment",
        id,
        subreddit,
        text: cleanText(bodyEl?.textContent),
        element: el,
        primaryTarget: bodyEl,
        extraTargets: []
      };
    }

    const id = el.getAttribute("thingid") || el.getAttribute("id") || "";
    const bodyEl = queryOwnElement(
      el,
      ['[slot="comment"]', '[id$="-post-rtjson-content"]', ".md"],
      "shreddit-comment"
    );

    return {
      kind: "comment",
      id,
      subreddit,
      text: cleanText(bodyEl?.textContent),
      element: el,
      primaryTarget: bodyEl,
      extraTargets: []
    };
  }

  function findMatchingShow(data) {
    if (!Array.isArray(protectedShows) || protectedShows.length === 0) {
      return null;
    }

    const text = data.text || "";
    const subredditSlug = slugify((data.subreddit || "").replace(/^r\//i, ""));

    for (const entry of protectedShows) {
      const showName = (entry?.show || "").trim();
      if (!showName) {
        continue;
      }

      const showRegex = new RegExp(`\\b${escapeRegExp(showName)}\\b`, "i");
      if (showRegex.test(text)) {
        return entry;
      }

      const showSlug = slugify(showName);
      if (showSlug && showSlug.length >= 4 && subredditSlug === showSlug) {
        return entry;
      }
    }

    return null;
  }

  function formatSourceLabel(source) {
    if (source === "gemini") return "AI";
    if (source === "cache") return "Cached";
    if (source === "mock") return "Mock";
    if (source === "fallback") return "Fallback";
    return "";
  }

  function ensureWrappedTarget(targetEl) {
    if (!targetEl) {
      return null;
    }

    const existing = targetEl.querySelector(":scope > .ss-blur-target");
    if (existing) {
      return { container: targetEl, blurEl: existing };
    }

    const blurWrapper = document.createElement("span");
    blurWrapper.className = "ss-blur-target";
    blurWrapper.style.display = "block";

    while (targetEl.firstChild) {
      blurWrapper.appendChild(targetEl.firstChild);
    }

    targetEl.appendChild(blurWrapper);
    targetEl.setAttribute(WRAPPED_ATTR, "true");

    return { container: targetEl, blurEl: blurWrapper };
  }

  function createBanner(item) {
    const banner = document.createElement("div");
    banner.className = "ss-banner ss-banner--checking";
    banner.setAttribute("role", "status");

    const info = document.createElement("div");
    info.className = "ss-banner__info";

    const title = document.createElement("span");
    title.className = "ss-banner__title";

    const reason = document.createElement("span");
    reason.className = "ss-banner__reason";

    info.appendChild(title);
    info.appendChild(reason);

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "ss-btn";

    // Stop clicks on the banner from opening Reddit post links underneath.
    banner.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });

    actionBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();

      item.userRevealed = !item.userRevealed;
      renderProtectionItem(item);
    });

    banner.appendChild(info);
    banner.appendChild(actionBtn);

    return { banner, title, reason, actionBtn };
  }

  function renderProtectionItem(item) {
    const { banner, title, reason, actionBtn } = item.ui;
    const sourceLabel = formatSourceLabel(item.source);
    const reasonText = sourceLabel ? `${item.reason} (${sourceLabel})` : item.reason;

    if (!protectionEnabled || item.classification === "SAFE") {
      banner.hidden = true;
      for (const el of item.blurTargets) {
        el.classList.remove("ss-is-blurred");
      }
      return;
    }

    banner.hidden = false;
    banner.classList.remove(
      "ss-banner--checking",
      "ss-banner--potential",
      "ss-banner--major",
      "ss-banner--revealed"
    );

    if (item.userRevealed) {
      banner.classList.add("ss-banner--revealed");
      title.textContent = `SpoilerShield: Revealed (${item.show})`;
      reason.textContent = reasonText;
      actionBtn.textContent = "Hide again";
      for (const el of item.blurTargets) {
        el.classList.remove("ss-is-blurred");
      }
      return;
    }

    for (const el of item.blurTargets) {
      el.classList.add("ss-is-blurred");
    }

    if (item.classification === "CHECKING") {
      banner.classList.add("ss-banner--checking");
      title.textContent = `SpoilerShield: Checking for spoilers (${item.show})...`;
      reason.textContent = item.reason;
      actionBtn.textContent = "Reveal";
      return;
    }

    if (item.classification === "MAJOR_SPOILER") {
      banner.classList.add("ss-banner--major");
      title.textContent = `Major spoiler hidden — ${item.show}`;
      reason.textContent = reasonText;
      actionBtn.textContent = "Reveal";
      return;
    }

    banner.classList.add("ss-banner--potential");
    title.textContent = `Potential spoiler — ${item.show}`;
    reason.textContent = reasonText;
    actionBtn.textContent = "Review";
  }

  async function applyTemporaryBlurAndAnalyze(data, matchedShow) {
    if (!data.primaryTarget) {
      return;
    }

    const wrapped = ensureWrappedTarget(data.primaryTarget);
    if (!wrapped) {
      return;
    }

    const extraBlurEls = data.extraTargets
      .map((el) => {
        el.classList.add("ss-blur-target");
        return el;
      })
      .filter(Boolean);

    const item = {
      element: data.element,
      classification: "CHECKING",
      show: matchedShow.show,
      reason: `Temporarily blurred while checking against S${matchedShow.season}E${matchedShow.episode}.`,
      source: "",
      userRevealed: false,
      blurTargets: [wrapped.blurEl, ...extraBlurEls],
      ui: null
    };

    item.ui = createBanner(item);
    item.payload = {
      text: data.text,
      show: matchedShow.show,
      contentType: data.kind,
      subreddit: data.subreddit || null
    };
    wrapped.container.insertBefore(item.ui.banner, wrapped.blurEl);
    protectedItems.set(data.element, item);
    renderProtectionItem(item);

    counts.flagged += 1;
    analysisWaitQueue.push(item);
    pumpAnalysisSends();
  }

  function pumpAnalysisSends() {
    if (!protectionEnabled) {
      return;
    }

    while (pendingAnalyses < MAX_PENDING_ANALYSES && analysisWaitQueue.length > 0) {
      const item = analysisWaitQueue.shift();
      if (!item.element.isConnected) {
        protectedItems.delete(item.element);
        continue;
      }
      pendingAnalyses += 1;
      sendAnalysis(item).finally(() => {
        pendingAnalyses -= 1;
        pumpAnalysisSends();
      });
    }
  }

  async function sendAnalysis(item) {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "ANALYZE_TEXT",
        payload: item.payload
      });

      if (!item.element.isConnected) {
        protectedItems.delete(item.element);
        return;
      }

      const result = response?.result;
      if (result) {
        item.show = result.show || item.show;
        item.classification = result.classification || "POTENTIAL_SPOILER";
        item.reason = result.reason || "Kept blurred for manual review.";
        item.source = result.source || "fallback";
      } else {
        item.classification = "POTENTIAL_SPOILER";
        item.reason = "Backend returned no result. Kept blurred for manual review.";
        item.source = "fallback";
      }
    } catch (error) {
      if (!item.element.isConnected) {
        protectedItems.delete(item.element);
        return;
      }
      console.error("[SpoilerShield] Failed to analyze item:", error);
      item.classification = "POTENTIAL_SPOILER";
      item.reason = "Extension messaging error. Kept blurred for manual review.";
      item.source = "fallback";
    }

    renderProtectionItem(item);
  }

  function collectTargets(root) {
    const { post, comment } = getSelectors();
    const targets = [];

    if (!root || (root.nodeType !== Node.ELEMENT_NODE && root !== document)) {
      return targets;
    }

    if (root.nodeType === Node.ELEMENT_NODE) {
      if (root.matches(post)) {
        targets.push({ kind: "post", element: root });
      } else if (root.matches(comment)) {
        targets.push({ kind: "comment", element: root });
      }
    }

    root.querySelectorAll(post).forEach((el) => {
      targets.push({ kind: "post", element: el });
    });

    root.querySelectorAll(comment).forEach((el) => {
      targets.push({ kind: "comment", element: el });
    });

    return targets;
  }

  function processTarget(target) {
    const { kind, element } = target;
    if (!element.isConnected || element.hasAttribute(SCANNED_ATTR)) {
      return;
    }

    const data =
      kind === "post" ? extractPostData(element) : extractCommentData(element);

    // Wait until Reddit finishes filling in the text before marking scanned.
    if (!data.text) {
      return;
    }

    element.setAttribute(SCANNED_ATTR, "true");

    if (kind === "post") {
      counts.posts += 1;
    } else {
      counts.comments += 1;
    }

    const matchedShow = findMatchingShow(data);
    if (matchedShow) {
      applyTemporaryBlurAndAnalyze(data, matchedShow);
    }
  }

  async function processTargetsInBatches(targets) {
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      if (!protectionEnabled) {
        return;
      }

      const batch = targets.slice(i, i + BATCH_SIZE);
      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          if (!protectionEnabled) {
            resolve();
            return;
          }
          for (const target of batch) {
            processTarget(target);
          }
          resolve();
        });
      });

      if (globalThis.scheduler?.yield) {
        await scheduler.yield();
      }
    }
  }

  function flushPendingNodes() {
    scanScheduled = false;
    if (!protectionEnabled || pendingNodes.size === 0) {
      pendingNodes.clear();
      return;
    }

    const uniqueElements = new Set();
    const targets = [];

    for (const node of pendingNodes) {
      for (const target of collectTargets(node)) {
        if (!uniqueElements.has(target.element)) {
          uniqueElements.add(target.element);
          targets.push(target);
        }
      }
    }
    pendingNodes.clear();

    if (targets.length > 0) {
      processTargetsInBatches(targets).catch((error) => {
        console.error("[SpoilerShield] Error scanning batch:", error);
      });
    }
  }

  function queueScan(root) {
    if (!protectionEnabled || !root) {
      return;
    }
    pendingNodes.add(root);

    if (!scanScheduled) {
      scanScheduled = true;
      requestAnimationFrame(flushPendingNodes);
    }
  }

  function startObserver() {
    if (observer || !document.body) {
      return;
    }

    observer = new MutationObserver((mutations) => {
      if (!protectionEnabled) {
        return;
      }

      for (const mutation of mutations) {
        if (mutation.type !== "childList" || mutation.addedNodes.length === 0) {
          continue;
        }

        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const { post, comment } = getSelectors();
            const owner =
              node.closest?.(post) || node.closest?.(comment) || node;
            queueScan(owner);
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
      pendingNodes.clear();
      scanScheduled = false;
    }
  }

  function refreshAllProtectedItems() {
    for (const [element, item] of protectedItems.entries()) {
      if (!element.isConnected) {
        protectedItems.delete(element);
        continue;
      }
      renderProtectionItem(item);
    }
  }

  async function loadProtectedShows(forceRefresh = false) {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "GET_SETTINGS",
        forceRefresh
      });
      protectedShows = Array.isArray(response?.protectedShows)
        ? response.protectedShows
        : [];

      if (protectedShows.length === 0) {
        console.warn(
          "[SpoilerShield] No protected shows loaded. Ensure backend is running on http://127.0.0.1:8000 and shows are configured."
        );
      }
    } catch (error) {
      console.error("[SpoilerShield] Failed to load protected shows:", error);
    }
  }

  function applyProtectionState(enabled) {
    protectionEnabled = enabled;
    refreshAllProtectedItems();

    if (enabled) {
      startObserver();
      queueScan(document);
      pumpAnalysisSends();
    } else {
      stopObserver();
    }
  }

  function rescanUnprotectedElements() {
    document.querySelectorAll(`[${SCANNED_ATTR}]`).forEach((el) => {
      if (!protectedItems.has(el)) {
        el.removeAttribute(SCANNED_ATTR);
      }
    });
    queueScan(document);
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") {
      return;
    }

    if (changes.cachedProtectedShows) {
      const nextShows = changes.cachedProtectedShows.newValue;
      if (Array.isArray(nextShows)) {
        const previousKeys = new Set(
          protectedShows.map((entry) => (entry?.show || "").trim().toLowerCase())
        );
        const hasNewShow = nextShows.some((entry) => {
          const name = (entry?.show || "").trim().toLowerCase();
          return name && !previousKeys.has(name);
        });
        protectedShows = nextShows;

        if (protectionEnabled && hasNewShow) {
          rescanUnprotectedElements();
        }
      }
    }

    if (changes.protectionEnabled) {
      const nextEnabled = Boolean(changes.protectionEnabled.newValue);
      console.log(
        `[SpoilerShield] Protection toggled: ${nextEnabled ? "ON" : "OFF"}`
      );
      applyProtectionState(nextEnabled);
    }
  });

  async function init() {
    try {
      const statusResponse = await chrome.runtime.sendMessage({
        type: "GET_STATUS"
      });
      protectionEnabled = statusResponse?.ok
        ? statusResponse.protectionEnabled
        : true;

      await loadProtectedShows(false);

      console.log(
        `[SpoilerShield] Loaded on ${window.location.hostname} | Protection: ${protectionEnabled ? "ON" : "OFF"} | Shows: ${protectedShows.length}`
      );

      if (protectionEnabled) {
        startObserver();
        queueScan(document);
      }
    } catch (error) {
      console.error("[SpoilerShield] Content script failed to initialize:", error);
    }
  }

  init();
})();
