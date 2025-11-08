// popup.js — minimalist popup: "Make copyable now" and "Reload" buttons.

const makeBtn = document.getElementById("makeCopyableBtn");
const reloadBtn = document.getElementById("reloadBtn");
const statusEl = document.getElementById("status");

function setStatus(msg, timeout = 2000) {
  statusEl.textContent = msg;
  if (timeout) setTimeout(() => { if (statusEl.textContent === msg) statusEl.textContent = "Idle"; }, timeout);
}

// The function that will be injected into the page to make it copyable.
// It's declared here so chrome.scripting.executeScript can inject it directly.
function makePageCopyable() {
  try {
    // Helper to change inline attributes and styles
    const setTextSelectable = (el) => {
      try {
        el.style.setProperty('user-select', 'text', 'important');
        el.style.setProperty('-webkit-user-select', 'text', 'important');
        // remove inline handlers/attributes that block selection/copy/contextmenu
        el.oncopy = null;
        el.oncut = null;
        el.onpaste = null;
        el.onselectstart = null;
        el.oncontextmenu = null;
        el.removeAttribute && el.removeAttribute('oncopy');
        el.removeAttribute && el.removeAttribute('oncut');
        el.removeAttribute && el.removeAttribute('onpaste');
        el.removeAttribute && el.removeAttribute('onselectstart');
        el.removeAttribute && el.removeAttribute('oncontextmenu');
      } catch(e){}
    };

    // Apply to all elements quickly (may be heavy on extremely large pages but usually fine)
    try {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) setTextSelectable(all[i]);
    } catch(e){
      // fallback: apply to body/documentElement
    }

    // Ensure root elements allow selection
    document.documentElement && document.documentElement.style && (document.documentElement.style.setProperty('user-select','text','important'));
    document.documentElement && document.documentElement.style && (document.documentElement.style.setProperty('-webkit-user-select','text','important'));
    document.body && document.body.style && (document.body.style.setProperty('user-select','text','important'));
    document.body && document.body.style && (document.body.style.setProperty('-webkit-user-select','text','important'));

    // Add capturing listeners that stop other handlers from preventing copy/selection/contextmenu.
    // We store them on window so repeated runs won't add duplicates uncontrollably.
    (function addCaptureInterceptors() {
      const events = ['copy','cut','paste','selectstart','contextmenu','mousedown','mouseup','keydown','keypress'];
      window.__makeCopyableHandlers = window.__makeCopyableHandlers || {};
      events.forEach(ev => {
        if (window.__makeCopyableHandlers[ev]) return; // already added
        const fn = function(e) {
          try {
            // prevent other listeners from calling stopPropagation or preventDefault for these events
            e.stopImmediatePropagation && e.stopImmediatePropagation();
            // do NOT call preventDefault here — allow default behavior (so copy works)
          } catch(e){}
        };
        window.addEventListener(ev, fn, true);
        window.__makeCopyableHandlers[ev] = fn;
      });
    })();

    // Null global handlers that sometimes block right-click / selection
    try { document.oncopy = null; } catch(e){}
    try { document.onselectstart = null; } catch(e){}
    try { document.oncontextmenu = null; } catch(e){}

    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

// Run injection on current active tab
async function runMakeCopyable() {
  setStatus("Applying...");
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || !tabs[0]) {
      setStatus("No active tab");
      return;
    }
    const tabId = tabs[0].id;
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: makePageCopyable
    });
    // res is ExecutionResult[]; get first result
    if (res && res[0] && res[0].result && res[0].result.success) {
      setStatus("Page made copyable");
    } else {
      const err = (res && res[0] && res[0].result && res[0].result.error) || "Unknown";
      setStatus("Failed: " + err);
    }
  } catch (err) {
    console.error(err);
    setStatus("Error: " + String(err));
  }
}

async function runReload() {
  setStatus("Reloading...");
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || !tabs[0]) {
      setStatus("No active tab");
      return;
    }
    await chrome.tabs.reload(tabs[0].id);
    setStatus("Reloaded");
  } catch (err) {
    console.error(err);
    setStatus("Reload error");
  }
}

makeBtn.addEventListener("click", runMakeCopyable);
reloadBtn.addEventListener("click", runReload);
