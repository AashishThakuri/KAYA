(() => {
  if (!document.querySelector('link[href="cookie-consent.css"]')) {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "cookie-consent.css";
    document.head.append(stylesheet);
  }
  const STORAGE_KEY = "kaya-cookie-choice-v1";
  const readChoice = () => {
    try {
      const choice = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return choice && choice.version === 1 ? choice : null;
    } catch { return null; }
  };
  const saveChoice = (functional, analytics, marketing) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1, essential: true, functional: Boolean(functional),
        analytics: Boolean(analytics), marketing: Boolean(marketing),
        savedAt: new Date().toISOString()
      }));
      banner.hidden = true;
      dialog.hidden = true;
      trigger.hidden = false;
    } catch {
      status.textContent = "Your browser could not save this choice. Essential site storage remains available.";
    }
  };

  const root = document.createElement("div");
  root.className = "cookie-consent-root";
  root.innerHTML = `
    <section class="cookie-consent-banner" id="kayaCookieBanner" role="region" aria-labelledby="kayaCookieTitle" hidden>
      <h2 id="kayaCookieTitle">Your privacy choices</h2>
      <p>Essential browser storage keeps the bag, saved pieces and sign-in features working. No analytics or advertising tools are currently identified on this site. You can accept optional categories, reject them, or review settings. <a href="policies.html#cookies">Cookie policy</a></p>
      <div class="cookie-consent-actions">
        <button type="button" data-cookie-accept>Accept all</button>
        <button type="button" class="secondary" data-cookie-reject>Reject non-essential</button>
        <button type="button" class="secondary" data-cookie-settings>Settings</button>
      </div>
      <p id="kayaCookieStatus" role="status" aria-live="polite"></p>
    </section>
    <button class="cookie-consent-trigger" type="button" data-cookie-reopen hidden>Cookie settings</button>
    <div class="cookie-consent-dialog" id="kayaCookieDialog" role="dialog" aria-modal="true" aria-labelledby="kayaCookieSettingsTitle" hidden>
      <div class="cookie-consent-panel">
        <h2 id="kayaCookieSettingsTitle">Cookie settings</h2>
        <p>Choose whether optional categories may be used. There are no analytics or advertising scripts enabled in the reviewed site files. Essential storage cannot be switched off because the store needs it to work.</p>
        <div class="cookie-consent-row"><div><strong>Essential</strong><small>Bag, saved pieces, sign-in session and this preference.</small></div><span class="cookie-consent-always">Always on</span></div>
        <label class="cookie-consent-row"><span><strong>Functional</strong><small>Optional conveniences beyond the core store features.</small></span><input type="checkbox" id="kayaFunctionalChoice"></label>
        <label class="cookie-consent-row"><span><strong>Analytics</strong><small>Optional measurement of site use.</small></span><input type="checkbox" id="kayaAnalyticsChoice"></label>
        <label class="cookie-consent-row"><span><strong>Marketing</strong><small>Optional advertising or cross-site measurement.</small></span><input type="checkbox" id="kayaMarketingChoice"></label>
        <div class="cookie-consent-actions"><button type="button" data-cookie-save>Save choices</button><button type="button" class="secondary" data-cookie-dialog-reject>Reject non-essential</button><button type="button" class="secondary" data-cookie-dialog-close>Cancel</button></div>
        <p id="kayaCookieDialogStatus" role="status" aria-live="polite"></p>
      </div>
    </div>`;
  const accountFooter = document.querySelector(".account-footer");
  if (accountFooter) accountFooter.before(root);
  else document.body.append(root);
  const banner = root.querySelector("#kayaCookieBanner");
  const dialog = root.querySelector("#kayaCookieDialog");
  const trigger = root.querySelector("[data-cookie-reopen]");
  document.querySelector(".page-home .kaya-footer .footer-bottom, .account-footer .account-links")?.append(trigger);
  const status = root.querySelector("#kayaCookieStatus");
  const dialogStatus = root.querySelector("#kayaCookieDialogStatus");
  const functional = root.querySelector("#kayaFunctionalChoice");
  const analytics = root.querySelector("#kayaAnalyticsChoice");
  const marketing = root.querySelector("#kayaMarketingChoice");
  const existing = readChoice();
  if (existing) {
    trigger.hidden = false;
    functional.checked = existing.functional;
    analytics.checked = existing.analytics;
    marketing.checked = existing.marketing;
  } else banner.hidden = false;

  root.querySelector("[data-cookie-accept]").addEventListener("click", () => saveChoice(true, true, true));
  root.querySelector("[data-cookie-reject]").addEventListener("click", () => saveChoice(false, false, false));
  root.querySelector("[data-cookie-settings]").addEventListener("click", () => {
    dialog.hidden = false;
    root.querySelector("[data-cookie-save]").focus();
  });
  root.querySelector("[data-cookie-save]").addEventListener("click", () => saveChoice(functional.checked, analytics.checked, marketing.checked));
  root.querySelector("[data-cookie-dialog-reject]").addEventListener("click", () => saveChoice(false, false, false));
  root.querySelector("[data-cookie-dialog-close]").addEventListener("click", () => { dialog.hidden = true; });
  trigger.addEventListener("click", () => {
    banner.hidden = false;
    trigger.hidden = true;
    if (accountFooter) {
      banner.scrollIntoView({block:"nearest"});
      root.querySelector("[data-cookie-settings]").focus({preventScroll:true});
    }
  });
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.hidden = true; });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !dialog.hidden) {
      dialog.hidden = true;
      root.querySelector("[data-cookie-settings]")?.focus();
    }
  });
  void status; void dialogStatus;
})();
