(() => {
  "use strict";
  console.log("[LinkedIn Feed Cleaner] content script loaded");

  // Labels that mark promoted/sponsored posts.
  // LinkedIn sometimes appends extra text (e.g. "Promoted • Partnership with AI"),
  // so we use startsWith matching rather than exact equality.
  const PROMOTED_LABELS = [
    "Promoted",
    "Gesponsert",
    "Anzeige",
    "Sponsorisé",
    "Promocionado",
    "Promovido",
    "Sponsorizzato",
    "Gesponsord",
  ];

  const SUGGESTED_LABELS = [
    "Suggested",
    "Recommended for you",
  ];

  // Reaction patterns: text that appears as a direct text node inside the
  // header <p> element, after the <a> link containing the username.
  // Structure: <p><a><strong>Username</strong></a><span> </span>likes this</p>
  const REACTION_PATTERNS = [
    /^likes?\s+this$/i,
    /^loves?\s+this$/i,
    /^celebrates?\s+this$/i,
    /^finds?\s+this\s+insightful$/i,
    /^finds?\s+this\s+funny$/i,
    /^finds?\s+this\s+interesting$/i,
    /^supports?\s+this$/i,
  ];

  const REPOST_PATTERNS = [
    /^reposted\s+this$/i,
  ];

  const processed = new WeakSet();
  let settings = { hidePromoted: true, hideSuggested: true, hideReactions: true, hideReposts: false };
  let debounceTimer = null;

  // Load settings from storage
  chrome.storage.sync.get(
    { hidePromoted: true, hideSuggested: true, hideReactions: true, hideReposts: false },
    (stored) => {
      settings = stored;
      scanFeed();
    }
  );

  // Listen for settings changes from popup
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.hidePromoted) settings.hidePromoted = changes.hidePromoted.newValue;
    if (changes.hideSuggested) settings.hideSuggested = changes.hideSuggested.newValue;
    if (changes.hideReactions) settings.hideReactions = changes.hideReactions.newValue;
    if (changes.hideReposts) settings.hideReposts = changes.hideReposts.newValue;
    reapplyAll();
  });

  // Find the outermost wrapper element to hide for a given listitem.
  // LinkedIn wraps each post: flex-container > div(contents) > div(grid) > div(block) > listitem
  // Hiding only the listitem leaves empty 0-height wrappers that still participate in
  // the flex layout and produce ghost gaps via the parent's `gap: 8px`.
  // We walk up from the listitem and hide the first ancestor whose parent is the
  // flex feed container, so no empty wrapper remains in the flow.
  function getHideTarget(listItem) {
    let node = listItem;
    while (node.parentElement) {
      const parentStyle = window.getComputedStyle(node.parentElement);
      // The feed container is a flex column with gap — its direct children are what
      // we need to hide so the gap collapses properly.
      if (parentStyle.display === "flex" && parentStyle.gap && parentStyle.gap !== "normal" && parentStyle.gap !== "0px") {
        return node;
      }
      node = node.parentElement;
    }
    // Fallback: if we can't find the flex container, hide the listitem itself
    return listItem;
  }

  // Walk all text nodes inside a container to find label matches.
  // LinkedIn uses <p> tags with obfuscated classes, so we can't rely on
  // specific tag names or class selectors — text content is the only stable signal.
  function classifyPost(container) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      if (!text) continue;
      if (PROMOTED_LABELS.some((label) => text.startsWith(label))) return "promoted";
      if (SUGGESTED_LABELS.some((label) => text.startsWith(label))) return "suggested";
      if (REACTION_PATTERNS.some((re) => re.test(text))) return "reaction";
      if (REPOST_PATTERNS.some((re) => re.test(text))) return "repost";
    }
    return null;
  }

  function shouldHide(type) {
    if (type === "promoted") return settings.hidePromoted;
    if (type === "suggested") return settings.hideSuggested;
    if (type === "reaction") return settings.hideReactions;
    if (type === "repost") return settings.hideReposts;
    return false;
  }

  function hideOrShow(hideTarget, type) {
    hideTarget.dataset.linkedinCleaner = type;
    hideTarget.style.display = shouldHide(type) ? "none" : "";
  }

  function scanFeed() {
    // Current LinkedIn: each post is a div[role="listitem"] containing a div[data-view-name="feed-full-update"]
    const posts = document.querySelectorAll('[data-view-name="feed-full-update"]');
    for (const post of posts) {
      const container = post.closest('[role="listitem"]') || post;
      if (processed.has(container)) continue;
      processed.add(container);

      const type = classifyPost(container);
      if (type) {
        const hideTarget = getHideTarget(container);
        hideOrShow(hideTarget, type);
      }
    }

    // Legacy fallback
    const legacyPosts = document.querySelectorAll(".feed-shared-update-v2");
    for (const post of legacyPosts) {
      const container = post.closest(".fie-impression-container") || post.closest("div[data-id]") || post;
      if (processed.has(container)) continue;
      processed.add(container);

      const type = classifyPost(container);
      if (type) {
        const hideTarget = getHideTarget(container);
        hideOrShow(hideTarget, type);
      }
    }
  }

  function reapplyAll() {
    document.querySelectorAll("[data-linkedin-cleaner]").forEach((el) => {
      const type = el.dataset.linkedinCleaner;
      el.style.display = shouldHide(type) ? "none" : "";
    });
    scanFeed();
  }

  function debouncedScan() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(scanFeed, 200);
  }

  // Observe DOM mutations for dynamically loaded posts (infinite scroll)
  const observer = new MutationObserver(debouncedScan);
  observer.observe(document.body, { childList: true, subtree: true });

  // Initial scan
  scanFeed();
})();
