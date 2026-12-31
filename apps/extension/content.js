(() => {
  const SCANNED_ATTR = "data-spoilershield-scanned";
  const WRAPPED_ATTR = "data-spoilershield-wrapped";
  const BATCH_SIZE = 20;
  const MAX_PENDING_ANALYSES = 6;
  const COMMENT_PRIORITY_OFFSET = 3;
  const SETTINGS_REFRESH_INTERVAL_MS = 30000;
  const SHADOW_STYLE_TEXT = `
.ss-blur-target { transition: filter 0.2s ease, opacity 0.2s ease; }
.ss-blur-target.ss-is-blurred { filter: blur(8px); opacity: 0.72; user-select: none; pointer-events: none; }
.ss-banner { box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; margin: 0 0 8px 0; padding: 8px 12px; border-radius: 8px; border: 1px solid #334155; background-color: #0f172a; color: #f8fafc; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 12px; font-weight: 500; line-height: 1.35; pointer-events: auto; user-select: auto; position: relative; z-index: 2; }
.ss-banner[hidden] { display: none; }
.ss-banner--checking { border-color: #38bdf8; background-color: rgba(15, 23, 42, 0.96); }
.ss-banner--potential { border-color: #f59e0b; background-color: rgba(41, 29, 7, 0.96); }
.ss-banner--major { border-color: #ef4444; background-color: rgba(48, 12, 16, 0.96); }
.ss-banner--unavailable { border-color: #818cf8; background-color: rgba(23, 22, 48, 0.96); }
.ss-banner--revealed { border-color: #475569; background-color: rgba(15, 23, 42, 0.88); color: #cbd5e1; }
.ss-banner__info { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 180px; }
.ss-banner__title { font-weight: 700; font-size: 12px; color: #f8fafc; }
.ss-banner--potential .ss-banner__title { color: #fcd34d; }
.ss-banner--major .ss-banner__title { color: #fca5a5; }
.ss-banner--unavailable .ss-banner__title { color: #c7d2fe; }
.ss-banner--checking .ss-banner__title { color: #7dd3fc; }
.ss-banner--revealed .ss-banner__title { color: #cbd5e1; }
.ss-banner__reason { font-size: 11px; color: #cbd5e1; }
.ss-btn { box-sizing: border-box; appearance: none; border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 6px; padding: 5px 10px; background-color: #1e293b; color: #f8fafc; font-family: inherit; font-size: 11px; font-weight: 600; line-height: 1.2; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
.ss-banner--unavailable .ss-btn { border-color: rgba(165, 180, 252, 0.55); background-color: rgba(49, 46, 129, 0.7); }
`;

  let protectionEnabled = true;
  let protectedShows = [];
  let protectedShowsFingerprint = null;
  let authenticationRequired = false;
  let settingsRefreshTimer = null;
  let settingsRefreshInFlight = false;
  let pendingRescanOnResume = false;
  let observer = null;
  let scanScheduled = false;
  let lastHref = window.location.href;
  const pendingNodes = new Set();
  const inFlightElements = new Set();
  const scannedTextByElement = new WeakMap();
  const scannedIdByElement = new WeakMap();
  let observedShadowRoots = new WeakSet();
  const styledShadowRoots = new WeakSet();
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
    if (container.shadowRoot) {
      ensureShadowStyles(container.shadowRoot);
      for (const selector of selectors) {
        const candidate = container.shadowRoot.querySelector(selector);
        if (candidate) {
          return candidate;
        }
      }
    }
    return null;
  }

  function isOldReddit() {
    return window.location.hostname === "old.reddit.com";
  }

  function isLegacyNewReddit() {
    return (
      window.location.hostname === "new.reddit.com" &&
      !document.querySelector("shreddit-post, shreddit-comment") &&
      Boolean(document.querySelector('[data-testid="post-container"], [data-testid="comment"]'))
    );
  }

  function getSelectors() {
    if (isOldReddit()) {
      return { post: ".thing.link", comment: ".thing.comment" };
    }
    if (isLegacyNewReddit()) {
      return {
        post: '[data-testid="post-container"]',
        comment: '[data-testid="comment"]'
      };
    }
    return { post: "shreddit-post", comment: "shreddit-comment" };
  }

  function getSubredditFromLocation() {
    const match = window.location.pathname.match(/^\/r\/([^/]+)/i);
    return match ? `r/${match[1]}` : "";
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

  function readCleanElementText(el) {
    if (!el) {
      return "";
    }
    const wrapped = el.querySelector?.(":scope > .ss-blur-target");
    if (wrapped) {
      return cleanText(wrapped.textContent);
    }
    return cleanText(el.textContent);
  }

  function normalizeRedditItemId(value, kind, allowRawId = false) {
    const candidate = typeof value === "string" ? value.trim() : "";
    const typePrefix = kind === "post" ? "t3" : "t1";
    const prefix = `${typePrefix}_`;
    const fullnameMatch = /^(t[13])_([a-z0-9]{1,32})$/.exec(candidate);

    if (candidate.startsWith("t1_") || candidate.startsWith("t3_")) {
      return fullnameMatch && fullnameMatch[1] === typePrefix
        ? candidate
        : null;
    }

    if (allowRawId && /^[a-z0-9]{1,32}$/.test(candidate)) {
      return `${prefix}${candidate}`;
    }

    return null;
  }

  function extractPostData(el) {
    if (isOldReddit()) {
      const id = normalizeRedditItemId(
        el.getAttribute("data-fullname"),
        "post"
      );
      const titleEl = queryOwnElement(el, ["a.title"], ".thing.link");
      const bodyEl = queryOwnElement(el, [".expando .md"], ".thing.link");
      const title = readCleanElementText(titleEl);
      const body = readCleanElementText(bodyEl);
      const subreddit = getSubredditForElement(el) || getSubredditFromLocation();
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

    if (isLegacyNewReddit()) {
      const id = normalizeRedditItemId(el.getAttribute("id"), "post", true);
      const titleEl = queryOwnElement(
        el,
        ["h3", '[data-adclicklocation="title"] h3', '[data-testid="post-title"]'],
        '[data-testid="post-container"]'
      );
      const bodyEl = queryOwnElement(
        el,
        ['[data-click-id="text"] .RichTextJSON-root', '[data-testid="post-rtjson-content"]', ".RichTextJSON-root"],
        '[data-testid="post-container"]'
      );
      const title = readCleanElementText(titleEl);
      const body = readCleanElementText(bodyEl);
      const subreddit = getSubredditFromLocation();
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

    const id = normalizeRedditItemId(el.getAttribute("id"), "post", true);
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
    const title = readCleanElementText(titleEl) || cleanText(el.getAttribute("post-title"));
    const body = readCleanElementText(bodyEl);
    const subreddit = getSubredditForElement(el) || getSubredditFromLocation();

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
    const subreddit =
      getSubredditForElement(el) ||
      getSubredditForElement(parentPost) ||
      getSubredditFromLocation() ||
      getSubredditForElement(document.querySelector(post));

    if (isOldReddit()) {
      const id = normalizeRedditItemId(
        el.getAttribute("data-fullname"),
        "comment"
      );
      const bodyEl = queryOwnElement(
        el,
        [".entry > form .usertext-body .md", ".usertext-body .md"],
        ".thing.comment"
      );
      return {
        kind: "comment",
        id,
        subreddit,
        text: readCleanElementText(bodyEl),
        element: el,
        primaryTarget: bodyEl,
        extraTargets: []
      };
    }

    if (isLegacyNewReddit()) {
      const id = normalizeRedditItemId(el.getAttribute("id"), "comment", true);
      const bodyEl = queryOwnElement(
        el,
        ['[data-testid="comment"] > div .RichTextJSON-root', ".RichTextJSON-root"],
        '[data-testid="comment"]'
      );
      return {
        kind: "comment",
        id,
        subreddit,
        text: readCleanElementText(bodyEl),
        element: el,
        primaryTarget: bodyEl,
        extraTargets: []
      };
    }

    const id =
      normalizeRedditItemId(el.getAttribute("thingid"), "comment", true) ||
      normalizeRedditItemId(el.getAttribute("id"), "comment", true);
    const bodyEl = queryOwnElement(
      el,
      ['[slot="comment"]', '[id$="-post-rtjson-content"]', ".md"],
      "shreddit-comment"
    );

    return {
      kind: "comment",
      id,
      subreddit,
      text: readCleanElementText(bodyEl),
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
    if (source === "fallback") return "AI unavailable";
    return "";
  }

  function isGenuineSafeClassification(item) {
    return (
      item.classification === "SAFE" &&
      (item.source === "gemini" || item.source === "cache" || item.source === "mock")
    );
  }

  function ensureShadowStyles(rootNode) {
    if (!(rootNode instanceof ShadowRoot) || styledShadowRoots.has(rootNode)) {
      return;
    }
    styledShadowRoots.add(rootNode);
    if (rootNode.querySelector('style[data-spoilershield-styles="true"]')) {
      return;
    }
    const style = document.createElement("style");
    style.setAttribute("data-spoilershield-styles", "true");
    style.textContent = SHADOW_STYLE_TEXT;
    rootNode.appendChild(style);
  }

  function ensureWrappedTarget(targetEl) {
    if (!targetEl) {
      return null;
    }

    const rootNode = targetEl.getRootNode();
    if (rootNode instanceof ShadowRoot) {
      ensureShadowStyles(rootNode);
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

  function insertBannerForTarget(banner, wrapped) {
    const anchor = wrapped.container.closest("a");
    if (anchor && anchor.parentNode) {
      const slotName = anchor.getAttribute("slot");
      if (slotName && !banner.hasAttribute("slot")) {
        banner.setAttribute("slot", slotName);
      }
      anchor.parentNode.insertBefore(banner, anchor);
      return;
    }
    wrapped.container.insertBefore(banner, wrapped.blurEl);
  }

  function cleanupProtectedItem(element) {
    const existing = protectedItems.get(element);
    if (!existing) {
      return;
    }
    if (existing.ui?.banner?.isConnected) {
      existing.ui.banner.remove();
    }
    for (const blurEl of existing.blurTargets || []) {
      blurEl.classList.remove("ss-is-blurred");
      if (
        blurEl.tagName === "SPAN" &&
        blurEl.classList.contains("ss-blur-target") &&
        blurEl.parentElement?.hasAttribute(WRAPPED_ATTR)
      ) {
        const host = blurEl.parentElement;
        while (blurEl.firstChild) {
          host.insertBefore(blurEl.firstChild, blurEl);
        }
        blurEl.remove();
        host.removeAttribute(WRAPPED_ATTR);
      } else {
        blurEl.classList.remove("ss-blur-target");
      }
    }
    protectedItems.delete(element);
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
    const isUnavailable = item.source === "fallback";
    const sourceLabel = formatSourceLabel(item.source);
    const reasonText = sourceLabel && !isUnavailable ? `${item.reason} (${sourceLabel})` : item.reason;

    if (!protectionEnabled || isGenuineSafeClassification(item)) {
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
      "ss-banner--unavailable",
      "ss-banner--revealed"
    );

    if (item.userRevealed) {
      banner.classList.add("ss-banner--revealed");
      title.textContent = isUnavailable
        ? `SpoilerShield: Revealed — AI check was unavailable (${item.show})`
        : `SpoilerShield: Revealed (${item.show})`;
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

    if (isUnavailable) {
      banner.classList.add("ss-banner--unavailable");
      title.textContent = `AI check unavailable — ${item.show}`;
      reason.textContent = item.reason;
      actionBtn.textContent = "Review";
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
        const rootNode = el.getRootNode();
        if (rootNode instanceof ShadowRoot) {
          ensureShadowStyles(rootNode);
        }
        el.classList.add("ss-blur-target");
        return el;
      })
      .filter(Boolean);

    const item = {
      element: data.element,
      kind: data.kind,
      id: data.id || "",
      primaryTarget: data.primaryTarget,
      analysisVersion: 1,
      classification: "CHECKING",
      show: matchedShow.show,
      matchedKey: normalizeShowKey(matchedShow.show),
      matchedSeason: Number(matchedShow.season),
      matchedEpisode: Number(matchedShow.episode),
      reason: `Temporarily blurred while checking against S${matchedShow.season}E${matchedShow.episode}.`,
      source: "",
      userRevealed: false,
      blurTargets: [wrapped.blurEl, ...extraBlurEls],
      ui: null
    };

    item.ui = createBanner(item);
    const payload = {
      text: data.text,
      show: matchedShow.show,
      contentType: data.kind,
      subreddit: data.subreddit || null,
      origin: "reddit",
      redditItemId: data.id || null
    };
    insertBannerForTarget(item.ui.banner, wrapped);
    protectedItems.set(data.element, item);
    renderProtectionItem(item);

    counts.flagged += 1;
    analysisWaitQueue.push({ item, version: item.analysisVersion, payload });
    pumpAnalysisSends();
  }

  function isRequestCurrent(item, version) {
    return (
      Boolean(item?.element?.isConnected) &&
      protectedItems.get(item.element) === item &&
      item.analysisVersion === version
    );
  }

  function getElementPriority(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") {
      return 2;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return 2;
    }
    const viewportHeight =
      window.innerHeight || document.documentElement.clientHeight || 0;
    const viewportWidth =
      window.innerWidth || document.documentElement.clientWidth || 0;
    if (
      rect.bottom > 0 &&
      rect.top < viewportHeight &&
      rect.right > 0 &&
      rect.left < viewportWidth
    ) {
      return 0;
    }
    const nearThreshold = viewportHeight + Math.max(viewportHeight, 800);
    if (rect.top >= viewportHeight && rect.top <= nearThreshold) {
      return 1;
    }
    return 2;
  }

  function getTargetQueuePriority(el, kind) {
    const viewportPriority = getElementPriority(el);
    return kind === "comment"
      ? viewportPriority + COMMENT_PRIORITY_OFFSET
      : viewportPriority;
  }

  function dequeueNextAnalysisRequest() {
    let bestIndex = -1;
    let bestPriority = Infinity;

    for (let i = 0; i < analysisWaitQueue.length; i += 1) {
      const candidate = analysisWaitQueue[i];
      if (!isRequestCurrent(candidate?.item, candidate?.version)) {
        analysisWaitQueue.splice(i, 1);
        i -= 1;
        continue;
      }
      const priority = getTargetQueuePriority(
        candidate.item.element,
        candidate?.payload?.contentType
      );
      if (priority < bestPriority) {
        bestPriority = priority;
        bestIndex = i;
        if (bestPriority === 0) {
          break;
        }
      }
    }

    if (bestIndex === -1) {
      return null;
    }
    const [selected] = analysisWaitQueue.splice(bestIndex, 1);
    return { request: selected, priority: bestPriority };
  }

  function pumpAnalysisSends() {
    if (!protectionEnabled) {
      return;
    }

    while (pendingAnalyses < MAX_PENDING_ANALYSES && analysisWaitQueue.length > 0) {
      const next = dequeueNextAnalysisRequest();
      if (!next) {
        break;
      }
      pendingAnalyses += 1;
      sendAnalysis(next.request, next.priority).finally(() => {
        pendingAnalyses -= 1;
        pumpAnalysisSends();
      });
    }
  }

  async function sendAnalysis(request, priority = 2) {
    const { item, version, payload } = request;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "ANALYZE_TEXT",
        payload,
        priority
      });

      if (!isRequestCurrent(item, version)) {
        return;
      }

      const result = response?.result;
      if (result) {
        item.show = result.show || item.show;
        item.classification = result.classification || "POTENTIAL_SPOILER";
        item.reason = result.reason || "Kept blurred for manual review.";
        item.source = result.source || "fallback";
        // Never treat a fallback result as SAFE.
        if (item.source === "fallback" && item.classification === "SAFE") {
          item.classification = "POTENTIAL_SPOILER";
        }
      } else {
        item.classification = "POTENTIAL_SPOILER";
        item.reason = "Backend returned no result. Kept blurred for manual review.";
        item.source = "fallback";
      }
    } catch (error) {
      if (!isRequestCurrent(item, version)) {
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

    function walk(node) {
      if (
        !node ||
        (node.nodeType !== Node.ELEMENT_NODE &&
          node !== document &&
          !(node instanceof ShadowRoot))
      ) {
        return;
      }

      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches(post)) {
          targets.push({ kind: "post", element: node });
        } else if (node.matches(comment)) {
          targets.push({ kind: "comment", element: node });
        }
        if (node.shadowRoot) {
          observeShadowRoot(node.shadowRoot);
          walk(node.shadowRoot);
        }
      }

      node.querySelectorAll(post).forEach((el) => {
        targets.push({ kind: "post", element: el });
      });

      node.querySelectorAll(comment).forEach((el) => {
        targets.push({ kind: "comment", element: el });
      });

      const candidates = node.querySelectorAll("*");
      for (const el of candidates) {
        if (el.tagName.includes("-") && el.shadowRoot) {
          observeShadowRoot(el.shadowRoot);
          walk(el.shadowRoot);
        }
      }
    }

    walk(root);
    return targets;
  }

  function processTarget(target) {
    const { kind, element } = target;
    if (!element.isConnected) {
      return;
    }

    const data =
      kind === "post" ? extractPostData(element) : extractCommentData(element);

    // Wait until Reddit mounts a renderable target and text before marking scanned.
    if (!data.text || !data.primaryTarget) {
      return;
    }

    let existingProtected = protectedItems.get(element);
    const prevId = existingProtected?.id || scannedIdByElement.get(element) || "";
    if (prevId && data.id && prevId !== data.id) {
      if (existingProtected) {
        cleanupProtectedItem(element);
        existingProtected = null;
      }
      element.removeAttribute(SCANNED_ATTR);
      scannedTextByElement.delete(element);
      scannedIdByElement.delete(element);
    }

    const alreadyScanned = element.hasAttribute(SCANNED_ATTR);
    const textUnchanged =
      alreadyScanned && scannedTextByElement.get(element) === data.text;
    const primaryTargetUnchanged =
      !existingProtected || existingProtected.primaryTarget === data.primaryTarget;

    if (textUnchanged && primaryTargetUnchanged) {
      return;
    }

    element.setAttribute(SCANNED_ATTR, "true");
    scannedTextByElement.set(element, data.text);
    scannedIdByElement.set(element, data.id || "");

    if (!alreadyScanned) {
      if (kind === "post") {
        counts.posts += 1;
      } else {
        counts.comments += 1;
      }
    }

    if (existingProtected) {
      if (existingProtected.primaryTarget !== data.primaryTarget) {
        cleanupProtectedItem(element);
      } else {
        const matchedShow = findMatchingShow(data);
        if (!matchedShow) {
          cleanupProtectedItem(element);
          return;
        }

        for (const extraEl of data.extraTargets) {
          if (!existingProtected.blurTargets.includes(extraEl)) {
            const rootNode = extraEl.getRootNode();
            if (rootNode instanceof ShadowRoot) {
              ensureShadowStyles(rootNode);
            }
            extraEl.classList.add("ss-blur-target");
            existingProtected.blurTargets.push(extraEl);
          }
        }

        existingProtected.analysisVersion += 1;
        existingProtected.kind = data.kind;
        existingProtected.classification = "CHECKING";
        existingProtected.show = matchedShow.show;
        existingProtected.matchedKey = normalizeShowKey(matchedShow.show);
        existingProtected.matchedSeason = Number(matchedShow.season);
        existingProtected.matchedEpisode = Number(matchedShow.episode);
        existingProtected.reason = `Temporarily blurred while checking updated content against S${matchedShow.season}E${matchedShow.episode}.`;
        existingProtected.source = "";
        existingProtected.userRevealed = false;
        renderProtectionItem(existingProtected);

        const payload = {
          text: data.text,
          show: matchedShow.show,
          contentType: data.kind,
          subreddit: data.subreddit || null,
          origin: "reddit",
          redditItemId: data.id || null
        };
        analysisWaitQueue.push({
          item: existingProtected,
          version: existingProtected.analysisVersion,
          payload
        });
        pumpAnalysisSends();
        return;
      }
    }

    const matchedShow = findMatchingShow(data);
    if (matchedShow) {
      applyTemporaryBlurAndAnalyze(data, matchedShow);
    }
  }

  async function processTargetsInBatches(targets) {
    try {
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
              inFlightElements.delete(target.element);
              processTarget(target);
            }
            resolve();
          });
        });

        if (globalThis.scheduler?.yield) {
          await scheduler.yield();
        }
      }
    } finally {
      for (const target of targets) {
        inFlightElements.delete(target.element);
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
        if (
          !uniqueElements.has(target.element) &&
          !inFlightElements.has(target.element)
        ) {
          uniqueElements.add(target.element);
          inFlightElements.add(target.element);
          targets.push(target);
        }
      }
    }
    pendingNodes.clear();

    if (targets.length > 0) {
      targets.sort(
        (a, b) =>
          getTargetQueuePriority(a.element, a.kind) -
          getTargetQueuePriority(b.element, b.kind)
      );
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

  function isSpoilerShieldElement(el) {
    if (!(el instanceof Element)) {
      return false;
    }
    return (
      el.classList.contains("ss-banner") ||
      el.classList.contains("ss-blur-target") ||
      el.getAttribute("data-spoilershield-styles") === "true" ||
      Boolean(el.closest(".ss-banner, .ss-blur-target"))
    );
  }

  function findOwnerAcrossShadowRoots(startEl, commentSelector, postSelector) {
    let current = startEl;

    while (current) {
      if (current.nodeType === Node.ELEMENT_NODE) {
        const owner =
          current.closest(commentSelector) || current.closest(postSelector);
        if (owner) {
          return owner;
        }
      }

      const root = current.getRootNode?.();
      if (root instanceof ShadowRoot && root.host) {
        current = root.host;
      } else {
        break;
      }
    }

    return null;
  }

  function resolveOwnerForNode(node) {
    const { post, comment } = getSelectors();
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (isSpoilerShieldElement(node)) {
        return null;
      }
      return findOwnerAcrossShadowRoots(node, comment, post) || node;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const startEl =
        node.parentElement ||
        (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
      if (!startEl || isSpoilerShieldElement(startEl)) {
        return null;
      }
      return findOwnerAcrossShadowRoots(startEl, comment, post);
    }
    return null;
  }

  function handleMutations(mutations) {
    if (!protectionEnabled) {
      return;
    }

    if (window.location.href !== lastHref) {
      lastHref = window.location.href;
      refreshAllProtectedItems();
      queueScan(document);
    }

    for (const mutation of mutations) {
      if (isSpoilerShieldElement(mutation.target)) {
        continue;
      }

      if (mutation.type === "characterData") {
        const owner = resolveOwnerForNode(mutation.target);
        if (owner) {
          queueScan(owner);
        }
        continue;
      }

      if (mutation.type !== "childList" || mutation.addedNodes.length === 0) {
        continue;
      }

      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE && isSpoilerShieldElement(node)) {
          continue;
        }
        const owner = resolveOwnerForNode(node);
        if (owner) {
          queueScan(owner);
        }
      }
    }
  }

  function observeShadowRoot(shadowRoot) {
    if (!observer || !(shadowRoot instanceof ShadowRoot) || observedShadowRoots.has(shadowRoot)) {
      return;
    }
    observedShadowRoots.add(shadowRoot);
    observer.observe(shadowRoot, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function observeExistingShadowRoots(root) {
    if (!observer || !root) {
      return;
    }
    const elements = root.querySelectorAll("*");
    for (const el of elements) {
      if (el.tagName.includes("-") && el.shadowRoot) {
        observeShadowRoot(el.shadowRoot);
        observeExistingShadowRoots(el.shadowRoot);
      }
    }
  }

  function startObserver() {
    if (observer || !document.body) {
      return;
    }

    observedShadowRoots = new WeakSet();
    observer = new MutationObserver(handleMutations);

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    observeExistingShadowRoots(document);
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
      observedShadowRoots = new WeakSet();
      pendingNodes.clear();
      inFlightElements.clear();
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

  function normalizeShowKey(showName) {
    return (typeof showName === "string" ? showName : "").trim().toLowerCase();
  }

  function normalizeShowList(shows) {
    if (!Array.isArray(shows)) {
      return [];
    }
    const normalized = [];
    for (const entry of shows) {
      const show = typeof entry?.show === "string" ? entry.show.trim() : "";
      const season = Number(entry?.season);
      const episode = Number(entry?.episode);
      if (
        !show ||
        !Number.isInteger(season) ||
        season < 1 ||
        !Number.isInteger(episode) ||
        episode < 0
      ) {
        continue;
      }
      normalized.push({ show, season, episode });
    }
    return normalized;
  }

  function fingerprintProtectedShows(shows) {
    const rows = normalizeShowList(shows)
      .map((entry) => ({
        key: normalizeShowKey(entry.show),
        season: entry.season,
        episode: entry.episode
      }))
      .sort(
        (a, b) =>
          a.key.localeCompare(b.key) || a.season - b.season || a.episode - b.episode
      );
    return JSON.stringify(rows);
  }

  function reevaluateProtectedItemsForSettings() {
    let queuedAny = false;

    for (const [element, item] of Array.from(protectedItems.entries())) {
      if (!element.isConnected) {
        protectedItems.delete(element);
        continue;
      }

      const kind = item.kind === "comment" ? "comment" : "post";
      const data =
        kind === "post" ? extractPostData(element) : extractCommentData(element);

      if (!data.text || !data.primaryTarget) {
        continue;
      }

      const matchedShow = findMatchingShow(data);
      if (!matchedShow) {
        // Show was removed (and item does not match any other protected show).
        item.analysisVersion += 1;
        cleanupProtectedItem(element);
        continue;
      }

      const nextKey = normalizeShowKey(matchedShow.show);
      const nextSeason = Number(matchedShow.season);
      const nextEpisode = Number(matchedShow.episode);
      const progressUnchanged =
        item.matchedKey === nextKey &&
        item.matchedSeason === nextSeason &&
        item.matchedEpisode === nextEpisode;

      if (progressUnchanged) {
        continue;
      }

      if (item.primaryTarget !== data.primaryTarget) {
        item.analysisVersion += 1;
        cleanupProtectedItem(element);
        applyTemporaryBlurAndAnalyze(data, matchedShow);
        continue;
      }

      for (const extraEl of data.extraTargets) {
        if (!item.blurTargets.includes(extraEl)) {
          const rootNode = extraEl.getRootNode();
          if (rootNode instanceof ShadowRoot) {
            ensureShadowStyles(rootNode);
          }
          extraEl.classList.add("ss-blur-target");
          item.blurTargets.push(extraEl);
        }
      }

      item.analysisVersion += 1;
      item.kind = data.kind;
      item.show = matchedShow.show;
      item.matchedKey = nextKey;
      item.matchedSeason = nextSeason;
      item.matchedEpisode = nextEpisode;
      item.classification = "CHECKING";
      item.reason = `Re-checking against updated progress (S${nextSeason}E${nextEpisode}).`;
      item.source = "";
      item.userRevealed = false;
      renderProtectionItem(item);

      analysisWaitQueue.push({
        item,
        version: item.analysisVersion,
        payload: {
          text: data.text,
          show: matchedShow.show,
          contentType: data.kind,
          subreddit: data.subreddit || null,
          origin: "reddit",
          redditItemId: data.id || null
        }
      });
      queuedAny = true;
    }

    if (queuedAny) {
      pumpAnalysisSends();
    }
  }

  function applyProtectedShowsUpdate(rawShows) {
    const nextShows = normalizeShowList(rawShows);
    const nextFingerprint = fingerprintProtectedShows(nextShows);

    if (protectedShowsFingerprint === null) {
      protectedShows = nextShows;
      protectedShowsFingerprint = nextFingerprint;
      return false;
    }

    if (nextFingerprint === protectedShowsFingerprint) {
      return false;
    }

    const previousKeys = new Set(
      protectedShows.map((entry) => normalizeShowKey(entry.show))
    );
    const hasNewShow = nextShows.some(
      (entry) => !previousKeys.has(normalizeShowKey(entry.show))
    );

    protectedShows = nextShows;
    protectedShowsFingerprint = nextFingerprint;

    if (!protectionEnabled) {
      pendingRescanOnResume = true;
      return true;
    }

    reevaluateProtectedItemsForSettings();
    if (hasNewShow) {
      rescanUnprotectedElements();
    }
    return true;
  }

  function enforceAuthenticationRequiredProtection() {
    if (authenticationRequired) {
      return;
    }

    authenticationRequired = true;
    protectedShows = [];
    protectedShowsFingerprint = null;

    for (const [element, item] of protectedItems.entries()) {
      if (!element.isConnected) {
        protectedItems.delete(element);
        continue;
      }

      item.analysisVersion += 1;
      item.classification = "POTENTIAL_SPOILER";
      item.reason =
        "Pair this extension with your SpoilerShield dashboard. Kept blurred for manual review.";
      item.source = "fallback";
      item.userRevealed = false;
      item.matchedKey = null;
      item.matchedSeason = 0;
      item.matchedEpisode = 0;
      renderProtectionItem(item);
    }
  }

  async function loadProtectedShows(forceRefresh = false) {
    if (settingsRefreshInFlight) {
      return;
    }
    settingsRefreshInFlight = true;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "GET_SETTINGS",
        forceRefresh
      });

      if (response?.authRequired) {
        enforceAuthenticationRequiredProtection();
        return;
      }

      if (!response || !Array.isArray(response.protectedShows)) {
        return;
      }

      if (response.backendOnline === true) {
        const wasAuthenticationRequired = authenticationRequired;
        authenticationRequired = false;
        applyProtectedShowsUpdate(response.protectedShows);
        if (wasAuthenticationRequired && protectionEnabled) {
          reevaluateProtectedItemsForSettings();
          rescanUnprotectedElements();
        }
        if (protectedShows.length === 0) {
          console.warn(
            "[SpoilerShield] Connected, but no protected shows are configured."
          );
        }
        return;
      }

      // Backend is temporarily unreachable: preserve existing in-memory settings
      // and protection; only seed from cache during initial load if empty.
      if (protectedShowsFingerprint === null && response.protectedShows.length > 0) {
        applyProtectedShowsUpdate(response.protectedShows);
      } else if (protectedShows.length === 0) {
        console.warn(
          "[SpoilerShield] No protected shows loaded. Ensure backend is running on http://127.0.0.1:8000 and shows are configured."
        );
      }
    } catch (error) {
      console.error("[SpoilerShield] Failed to load protected shows:", error);
    } finally {
      settingsRefreshInFlight = false;
    }
  }

  function startSettingsRefreshTimer() {
    if (settingsRefreshTimer !== null) {
      return;
    }
    settingsRefreshTimer = window.setInterval(() => {
      if (!protectionEnabled || document.visibilityState === "hidden") {
        return;
      }
      loadProtectedShows(true);
    }, SETTINGS_REFRESH_INTERVAL_MS);
  }

  function applyProtectionState(enabled) {
    protectionEnabled = enabled;
    refreshAllProtectedItems();

    if (enabled) {
      startObserver();
      if (pendingRescanOnResume) {
        pendingRescanOnResume = false;
        reevaluateProtectedItemsForSettings();
        rescanUnprotectedElements();
      } else {
        queueScan(document);
      }
      pumpAnalysisSends();
      loadProtectedShows(true);
    } else {
      stopObserver();
    }
  }

  function rescanUnprotectedElements() {
    function clearScannedInRoot(root) {
      root.querySelectorAll(`[${SCANNED_ATTR}]`).forEach((el) => {
        if (!protectedItems.has(el)) {
          el.removeAttribute(SCANNED_ATTR);
          scannedTextByElement.delete(el);
          scannedIdByElement.delete(el);
        }
      });
      root.querySelectorAll("*").forEach((el) => {
        if (el.tagName.includes("-") && el.shadowRoot) {
          clearScannedInRoot(el.shadowRoot);
        }
      });
    }

    clearScannedInRoot(document);
    queueScan(document);
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") {
      return;
    }

    if (changes.protectedShowsAuthRequired?.newValue === true) {
      enforceAuthenticationRequiredProtection();
    }

    if (changes.cachedProtectedShows) {
      const nextShows = changes.cachedProtectedShows.newValue;
      if (Array.isArray(nextShows)) {
        applyProtectedShowsUpdate(nextShows);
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

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "SPOILERSHIELD_PROTECTION_STATUS_CHANGED") {
      applyProtectionState(Boolean(message.protectionEnabled));
      return;
    }

    if (message?.type === "SPOILERSHIELD_AUTH_REQUIRED") {
      enforceAuthenticationRequiredProtection();
      return;
    }

    if (
      message?.type === "SPOILERSHIELD_SETTINGS_UPDATED" &&
      Array.isArray(message.protectedShows)
    ) {
      const wasAuthenticationRequired = authenticationRequired;
      authenticationRequired = false;
      applyProtectedShowsUpdate(message.protectedShows);
      if (wasAuthenticationRequired && protectionEnabled) {
        reevaluateProtectedItemsForSettings();
        rescanUnprotectedElements();
      }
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
      startSettingsRefreshTimer();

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

  function handleNavigationChange() {
    if (window.location.href === lastHref) {
      return;
    }
    lastHref = window.location.href;
    refreshAllProtectedItems();
    if (protectionEnabled) {
      queueScan(document);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (protectionEnabled && document.visibilityState === "visible") {
      loadProtectedShows(true);
    }
  });

  window.addEventListener("popstate", handleNavigationChange);
  window.addEventListener("hashchange", handleNavigationChange);

  init();
})();
