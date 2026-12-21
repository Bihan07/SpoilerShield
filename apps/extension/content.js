(() => {
  const SCANNED_ATTR = "data-spoilershield-scanned";
  const WRAPPED_ATTR = "data-spoilershield-wrapped";
  const BATCH_SIZE = 20;
  const TEXT_PREVIEW_LENGTH = 90;

  // Milestone 3 temporary test rules (replaced by the FastAPI + Gemini backend in Milestone 6).
  const TEST_SHOW_KEYWORDS = [
    "stranger things",
    "breaking bad",
    "game of thrones",
    "one piece",
    "the last of us"
  ];
  const TEST_SUSPICIOUS_WORDS = ["spoiler", "spoilers", "ending", "finale"];
  const TEST_MAJOR_WORDS = ["dies", "died", "dead", "kills", "killed", "death", "twist"];
  const SIMULATED_CHECK_DELAY_MS = 850;

  let protectionEnabled = true;
  let observer = null;
  let scanScheduled = false;
  const pendingNodes = new Set();
  const counts = { posts: 0, comments: 0, flagged: 0 };
  const protectedItems = new Map();

  function cleanText(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function previewText(text, maxLength = TEXT_PREVIEW_LENGTH) {
    if (text.length <= maxLength) {
      return text;
    }
    return `${text.slice(0, maxLength)}...`;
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

  function extractPostData(el) {
    if (isOldReddit()) {
      const id = el.getAttribute("data-fullname") || "";
      const titleEl = queryOwnElement(el, ["a.title"], ".thing.link");
      const bodyEl = queryOwnElement(el, [".expando .md"], ".thing.link");
      const title = cleanText(titleEl?.textContent);
      const body = cleanText(bodyEl?.textContent);
      const subreddit = el.getAttribute("data-subreddit-prefixed") || "";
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
    const subreddit =
      el.getAttribute("subreddit-prefixed-name") ||
      (el.getAttribute("subreddit-name")
        ? `r/${el.getAttribute("subreddit-name")}`
        : "");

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
      text: cleanText(bodyEl?.textContent),
      element: el,
      primaryTarget: bodyEl,
      extraTargets: []
    };
  }

  function checkTestRule(text) {
    const lower = text.toLowerCase();

    if (lower.includes("test-safe")) {
      return {
        suspicious: true,
        classification: "SAFE",
        show: "Test Show",
        reason: "Test rule marked this content as safe."
      };
    }

    if (lower.includes("test-major")) {
      return {
        suspicious: true,
        classification: "MAJOR_SPOILER",
        show: "Test Show",
        reason: "Test rule detected a major spoiler keyword."
      };
    }

    const matchedShow = TEST_SHOW_KEYWORDS.find((show) => lower.includes(show));
    const hasSuspiciousWord = TEST_SUSPICIOUS_WORDS.some((word) =>
      lower.includes(word)
    );

    if (!matchedShow && !hasSuspiciousWord) {
      return { suspicious: false };
    }

    const hasMajorWord = TEST_MAJOR_WORDS.some((word) => lower.includes(word));
    const showLabel = matchedShow
      ? matchedShow.replace(/\b\w/g, (char) => char.toUpperCase())
      : "Protected topic";

    if (matchedShow && hasMajorWord) {
      return {
        suspicious: true,
        classification: "MAJOR_SPOILER",
        show: showLabel,
        reason: `Test rule: mentions "${showLabel}" with a major plot keyword.`
      };
    }

    return {
      suspicious: true,
      classification: "POTENTIAL_SPOILER",
      show: showLabel,
      reason: matchedShow
        ? `Test rule: mentions "${showLabel}".`
        : "Test rule: contains a spoiler-related keyword."
    };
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
      reason.textContent = item.reason;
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
      title.textContent = "SpoilerShield: Checking for spoilers...";
      reason.textContent = item.reason;
      actionBtn.textContent = "Reveal";
      return;
    }

    if (item.classification === "MAJOR_SPOILER") {
      banner.classList.add("ss-banner--major");
      title.textContent = `Major spoiler hidden — ${item.show}`;
      reason.textContent = item.reason;
      actionBtn.textContent = "Reveal";
      return;
    }

    banner.classList.add("ss-banner--potential");
    title.textContent = `Potential spoiler — ${item.show}`;
    reason.textContent = item.reason;
    actionBtn.textContent = "Review";
  }

  function applyTemporaryBlurAndCheck(data, ruleResult) {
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
      show: ruleResult.show,
      reason: "Temporarily blurred while checking (Milestone 3 test rule).",
      userRevealed: false,
      blurTargets: [wrapped.blurEl, ...extraBlurEls],
      ui: null
    };

    item.ui = createBanner(item);
    wrapped.container.insertBefore(item.ui.banner, wrapped.blurEl);
    protectedItems.set(data.element, item);
    renderProtectionItem(item);

    counts.flagged += 1;
    console.log(
      `[SpoilerShield] Flagged ${data.kind} #${counts.flagged} (${ruleResult.show}): "${previewText(data.title || data.text)}"`
    );

    // Simulate AI latency so you can see the temporary blur before classification settles.
    window.setTimeout(() => {
      if (!item.element.isConnected) {
        protectedItems.delete(item.element);
        return;
      }

      item.classification = ruleResult.classification;
      item.reason = ruleResult.reason;
      renderProtectionItem(item);

      console.log(
        `[SpoilerShield] Result for ${data.kind} (${ruleResult.show}): ${ruleResult.classification}`
      );
    }, SIMULATED_CHECK_DELAY_MS);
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

    const ruleResult = checkTestRule(data.text);
    if (ruleResult.suspicious) {
      applyTemporaryBlurAndCheck(data, ruleResult);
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

    console.log("[SpoilerShield] MutationObserver started.");
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
      pendingNodes.clear();
      scanScheduled = false;
      console.log("[SpoilerShield] MutationObserver paused.");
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

  function applyProtectionState(enabled) {
    protectionEnabled = enabled;
    refreshAllProtectedItems();

    if (enabled) {
      startObserver();
      queueScan(document);
    } else {
      stopObserver();
    }
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes.protectionEnabled) {
      return;
    }

    const nextEnabled = Boolean(changes.protectionEnabled.newValue);
    console.log(
      `[SpoilerShield] Protection toggled: ${nextEnabled ? "ON" : "OFF"}`
    );
    applyProtectionState(nextEnabled);
  });

  async function init() {
    try {
      const response = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
      protectionEnabled = response?.ok ? response.protectionEnabled : true;

      console.log(
        `[SpoilerShield] Loaded on ${window.location.hostname} | Protection: ${protectionEnabled ? "ON" : "OFF"} (Milestone 3 test rules active)`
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
