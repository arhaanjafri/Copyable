// background.js
// Creates a context menu and responds to clicks or popup "copy now" requests.
// Uses chrome.storage.local settings (removeLineBreaks, collapseSpaces, replacements[]).

// Create context menu when installed
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "copyPlainText",
    title: "Copy as Plain Text (with effects)",
    contexts: ["selection", "page"]
  });
});

// helper: execute copy-transform inside a tab
function runCopyScript(tabId, settings) {
  return chrome.scripting.executeScript({
    target: { tabId },
    func: (settings) => {
      // This function runs inside the page (content context).
      function applyReplacements(text, replacements) {
        try {
          for (const r of replacements || []) {
            if (!r || !r.pattern) continue;
            try {
              const re = new RegExp(r.pattern, r.flags || "g");
              text = text.replace(re, r.replacement ?? "");
            } catch (e) {
              // invalid regex -> skip
              continue;
            }
          }
        } catch (e) {}
        return text;
      }

      function transformText(orig, settings) {
        let t = orig || "";
        if (settings.removeLineBreaks) {
          t = t.replace(/\r?\n+/g, " ");
        }
        if (settings.collapseSpaces) {
          t = t.replace(/\s+/g, " ");
        }
        if (Array.isArray(settings.replacements) && settings.replacements.length) {
          t = applyReplacements(t, settings.replacements);
        }
        return t.trim();
      }

      function fallbackCopy(text) {
        const ta = document.createElement("textarea");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.top = "0";
        ta.value = text;
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        let ok = false;
        try {
          ok = document.execCommand("copy");
        } catch (e) {
          ok = false;
        }
        document.body.removeChild(ta);
        return ok;
      }

      const selection = (window.getSelection && window.getSelection().toString()) || "";
      const raw = selection && selection.trim().length
        ? selection
        : (document.body.innerText || document.documentElement.innerText || "");
      const finalText = transformText(raw, settings);

      if (!finalText) {
        return { success: false, reason: "no_text" };
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(finalText)
          .then(() => ({ success: true, length: finalText.length }))
          .catch(err => {
            const ok = fallbackCopy(finalText);
            return { success: ok, method: ok ? "execCommand-fallback" : "failed", error: err && err.toString() };
          });
      } else {
        const ok = fallbackCopy(finalText);
        return Promise.resolve({ success: ok, method: ok ? "execCommand" : "failed" });
      }
    },
    args: [settings]
  });
}

// When user clicks the context menu
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab || !tab.id) return;
  chrome.storage.local.get({
    removeLineBreaks: false,
    collapseSpaces: false,
    replacements: []
  }, (settings) => {
    runCopyScript(tab.id, settings).catch(err => {
      console.error("executeScript (context menu) failed:", err);
    });
  });
});

// Message listener for popup "Copy Now"
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.cmd !== "copyNow" || !msg.tabId) return;
  chrome.storage.local.get({
    removeLineBreaks: false,
    collapseSpaces: false,
    replacements: []
  }, (settings) => {
    runCopyScript(msg.tabId, settings)
      .then((results) => {
        // results is an array of ExecutionResult; return the first entry's result if present
        const res = (results && results[0] && results[0].result) ? results[0].result : null;
        sendResponse({ ok: true, result: res });
      })
      .catch(err => {
        console.error("executeScript (copyNow) failed:", err);
        sendResponse({ ok: false, error: String(err) });
      });
  });
  // indicate we'll respond asynchronously
  return true;
});
