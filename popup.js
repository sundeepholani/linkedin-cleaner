const promotedToggle = document.getElementById("hidePromoted");
const suggestedToggle = document.getElementById("hideSuggested");
const reactionsToggle = document.getElementById("hideReactions");
const repostsToggle = document.getElementById("hideReposts");

// Load saved settings
chrome.storage.sync.get(
  { hidePromoted: true, hideSuggested: true, hideReactions: true, hideReposts: false },
  (data) => {
    promotedToggle.checked = data.hidePromoted;
    suggestedToggle.checked = data.hideSuggested;
    reactionsToggle.checked = data.hideReactions;
    repostsToggle.checked = data.hideReposts;
  }
);

promotedToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ hidePromoted: promotedToggle.checked });
});

suggestedToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ hideSuggested: suggestedToggle.checked });
});

reactionsToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ hideReactions: reactionsToggle.checked });
});

repostsToggle.addEventListener("change", () => {
  chrome.storage.sync.set({ hideReposts: repostsToggle.checked });
});
