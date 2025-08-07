// Content script for additional functionality
(() => {
  // Declare chrome variable
  const chrome = window.chrome;

  // Add visual indicators to semantic elements when extension is active
  let highlightMode = false;

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "toggleHighlight") {
      toggleSemanticHighlight();
      sendResponse({ success: true });
    } else if (request.action === "highlightIssues") {
      clearAllHighlights(); // Clear previous highlights before applying new ones
      request.issues.forEach((issue) => {
        let element = null;
        try {
          element = issue.selector
            ? document.querySelector(issue.selector)
            : null;
          if (
            !element &&
            (issue.selector === "html" ||
              issue.selector === "head" ||
              issue.selector === "body")
          ) {
            // Fallback for document-level selectors if querySelector doesn't find them directly
            if (issue.selector === "html") element = document.documentElement;
            else if (issue.selector === "head") element = document.head;
            else if (issue.selector === "body") element = document.body;
          }
        } catch (e) {
          console.error(`Error querying selector "${issue.selector}":`, e);
        }

        if (element) {
          applyHighlight(element, issue.type, issue.message);
        } else {
          console.warn(
            `Could not find element for issue: "${issue.message}" with selector: "${issue.selector}"`
          );
        }
      });
      sendResponse({ success: true });
    } else if (request.action === "clearHighlights") {
      clearAllHighlights();
      sendResponse({ success: true });
    }
  });

  function toggleSemanticHighlight() {
    const semanticElements = document.querySelectorAll(
      "header, nav, main, section, article, aside, footer, figure, figcaption"
    );

    if (!highlightMode) {
      // Add highlights
      semanticElements.forEach((element) => {
        element.style.outline = "2px solid #3b82f6";
        element.style.outlineOffset = "2px";

        // Add label
        const label = document.createElement("div");
        label.textContent = element.tagName.toLowerCase();
        label.style.cssText = `
          position: absolute;
          background: #3b82f6;
          color: white;
          padding: 2px 6px;
          font-size: 11px;
          font-family: monospace;
          border-radius: 3px;
          z-index: 10000;
          pointer-events: none;
        `;
        label.className = "semantic-label";

        const rect = element.getBoundingClientRect();
        label.style.top = rect.top + window.scrollY - 20 + "px";
        label.style.left = rect.left + window.scrollX + "px";

        document.body.appendChild(label);
      });
      highlightMode = true;
    } else {
      // Remove highlights
      semanticElements.forEach((element) => {
        element.style.outline = "";
        element.style.outlineOffset = "";
      });

      document.querySelectorAll(".semantic-label").forEach((label) => {
        label.remove();
      });
      highlightMode = false;
    }
  }

  function applyHighlight(element, issueType, message) {
    if (!element) return;

    console.log(`Applying highlight for:`, element, `Issue: ${message}`);

    // Clear any existing semantic-label or previous highlight on this specific element
    element.style.outline = "";
    element.style.outlineOffset = "";
    element.style.boxShadow = "";
    const existingLabel = element.querySelector(".v0-semantic-issue-label");
    if (existingLabel) existingLabel.remove();

    const color = issueType === "error" ? "#dc2626" : "#d97706"; // Red for error, orange for warning
    // Use !important to ensure styles override page's CSS
    element.style.setProperty("outline", `2px solid ${color}`, "important");
    element.style.setProperty("outline-offset", `2px`, "important");
    element.style.setProperty("box-shadow", `0 0 0 2px ${color}`, "important");

    // Add a label
    const label = document.createElement("div");
    label.className = "v0-semantic-issue-label";
    label.style.cssText = `
        position: absolute;
        background: ${color};
        color: white;
        padding: 2px 6px;
        font-size: 10px;
        font-family: sans-serif;
        border-radius: 3px;
        z-index: 2147483647; /* Max z-index to ensure visibility */
        pointer-events: none;
        white-space: nowrap;
        transform: translateY(-100%); /* Position above the element */
        left: 0;
        top: 0;
    `;
    label.textContent = `${issueType.toUpperCase()}: ${message.substring(
      0,
      50
    )}...`; // Shorten message

    // Position the label relative to the element
    const rect = element.getBoundingClientRect();
    label.style.top = rect.top + window.scrollY + "px";
    label.style.left = rect.left + window.scrollX + "px";

    document.body.appendChild(label);
  }

  function clearAllHighlights() {
    document
      .querySelectorAll(
        '[style*="outline: 2px solid"], [style*="box-shadow: 0 0 0 2px"]'
      )
      .forEach((el) => {
        el.style.removeProperty("outline");
        el.style.removeProperty("outline-offset");
        el.style.removeProperty("box-shadow");
      });
    document
      .querySelectorAll(".v0-semantic-issue-label")
      .forEach((label) => label.remove());
    document
      .querySelectorAll(".semantic-label")
      .forEach((label) => label.remove()); // Clear semantic highlight labels too
  }
})();
