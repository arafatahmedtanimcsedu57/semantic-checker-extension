let currentAnalysisStep = 0;
const totalSteps = 5;
let htmlLines = [];
const capturedConsoleLogs = []; // New array to store console logs

// Override console methods to capture logs
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
const originalConsoleLog = console.log; // Also capture logs for completeness

console.error = (...args) => {
  capturedConsoleLogs.push(
    `ERROR: ${args
      .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
      .join(" ")}`
  );
  originalConsoleError(...args);
};

console.warn = (...args) => {
  capturedConsoleLogs.push(
    `WARNING: ${args
      .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
      .join(" ")}`
  );
  originalConsoleWarn(...args);
};

console.log = (...args) => {
  capturedConsoleLogs.push(
    `LOG: ${args
      .map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a)))
      .join(" ")}`
  );
  originalConsoleLog(...args);
};

document.addEventListener("DOMContentLoaded", async () => {
  const loadingEl = document.getElementById("loading");
  const progressEl = document.getElementById("analysis-progress");
  const downloadLogsBtn = document.getElementById("download-logs"); // Get the new button

  try {
    // Show progress container
    loadingEl.style.display = "none";
    progressEl.style.display = "block";

    // Get the active tab
    const [tab] = await window.chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    // First, get the HTML content for display
    await getHTMLContent(tab.id);

    // Then start the analysis
    await startAnalysis(tab.id);

    // Add event listener for when the popup is closed to clear highlights
    // This is a best-effort cleanup, and errors are expected if the tab is already closing.
    window.addEventListener("beforeunload", () => {
      if (tab && tab.id) {
        window.chrome.tabs
          .sendMessage(tab.id, { action: "clearHighlights" })
          .catch((e) => {
            // Suppress "Receiving end does not exist" for beforeunload, as it's common
            if (!e.message.includes("Receiving end does not exist")) {
              console.warn("Could not send clearHighlights message:", e);
            }
          });
      }
    });
  } catch (error) {
    console.error("Error analyzing page:", error);
    loadingEl.textContent = "Error analyzing page. Please try again.";
    loadingEl.style.display = "block";
    progressEl.style.display = "none";
  }

  // Add event listener for download logs button
  downloadLogsBtn.addEventListener("click", downloadConsoleLogs);
});

async function getHTMLContent(tabId) {
  updateStep(1, "Reading HTML content...");

  const results = await window.chrome.scripting.executeScript({
    target: { tabId },
    function: () => {
      const html = document.documentElement.outerHTML;
      // Limit to first 100 lines for display to prevent performance issues
      const lines = html.split("\n").slice(0, 100);
      return lines.map((line) => line.trim()).filter((line) => line.length > 0);
    },
  });

  console.log("results : ", results);

  htmlLines = results[0].result;
  displayHTMLLines();

  // Simulate reading through the HTML
  await animateHTMLReading();
}

function displayHTMLLines() {
  const preview = document.getElementById("html-preview");
  preview.innerHTML = "";

  htmlLines.forEach((line, index) => {
    const lineEl = document.createElement("div");
    lineEl.className = "html-line";
    lineEl.id = `line-${index}`;

    // Basic syntax highlighting
    const formattedLine = line
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/(&lt;\/?[^&\s]+)/g, '<span class="tag">$1</span>')
      .replace(/(\w+)=/g, '<span class="attribute">$1</span>=')
      .replace(/"([^"]*)"/g, '"<span class="text-content">$1</span>"');

    lineEl.innerHTML = formattedLine;
    preview.appendChild(lineEl);
  });
}

async function animateHTMLReading() {
  for (let i = 0; i < Math.min(htmlLines.length, 30); i++) {
    const lineEl = document.getElementById(`line-${i}`);
    if (lineEl) {
      lineEl.classList.add("analyzing");
      lineEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      await sleep(50); // Faster animation
      lineEl.classList.remove("analyzing");
      lineEl.classList.add("analyzed");
    }
  }
  await sleep(500); // Pause after reading
}

async function startAnalysis(tabId) {
  updateStep(2, "Performing comprehensive semantic analysis...");
  updateProgress(20);

  // Execute the entire analysis function in the content script
  const results = await window.chrome.scripting.executeScript({
    target: { tabId },
    function: analyzeSemanticHTML, // This function now contains all sub-functions
  });

  const { analysis, allIssues } = results[0].result;

  // Simulate progress for remaining steps
  updateStep(3, "Analyzing document structure and landmarks...");
  updateProgress(40);
  await sleep(500);

  updateStep(4, "Checking content semantics and accessibility...");
  updateProgress(70);
  await sleep(500);

  updateStep(5, "Calculating final score and compiling report...");
  updateProgress(100);

  // Show final results
  document.getElementById("analysis-progress").style.display = "none";
  displayResults(analysis);

  // Add a small delay before sending the highlight message
  // This can help with race conditions where the content script might not be fully ready
  // to receive messages immediately after the executeScript call returns.
  await sleep(100);

  // Send issues to content script for on-page highlighting
  if (allIssues && allIssues.length > 0) {
    window.chrome.tabs
      .sendMessage(tabId, { action: "highlightIssues", issues: allIssues })
      .catch((e) => {
        // Suppress "Receiving end does not exist" if the tab was closed or navigated away
        if (!e.message.includes("Receiving end does not exist")) {
          console.error("Error sending highlight message:", e);
        } else {
          console.warn(
            "Highlight message not sent: Receiving end does not exist (tab likely closed/navigated).",
            e
          );
        }
      });
  }
}

function updateStep(stepNumber, message) {
  currentAnalysisStep = stepNumber;
  document.getElementById("current-step").textContent = message;

  // Update step indicators
  for (let i = 1; i <= totalSteps; i++) {
    const dot = document.getElementById(`step-${i}`);
    if (i < stepNumber) {
      dot.className = "step-dot completed";
    } else if (i === stepNumber) {
      dot.className = "step-dot active";
    } else {
      dot.className = "step-dot";
    }
  }
}

function updateProgress(percentage) {
  document.getElementById("progress-fill").style.width = `${percentage}%`;
  document.getElementById("progress-percentage").textContent = `${Math.round(
    percentage
  )}%`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function displayResults(analysis) {
  const resultsEl = document.getElementById("results");
  resultsEl.style.display = "block";

  const scoreEl = document.getElementById("score");
  const score = analysis?.score || 0;
  scoreEl.textContent = `${score}%`;

  if (score >= 80) {
    scoreEl.className = "score excellent";
  } else if (score >= 60) {
    scoreEl.className = "score good";
  } else {
    scoreEl.className = "score poor";
  }

  updateSection("structure", analysis?.structure || { issues: [] });
  updateSection("landmarks", analysis?.landmarks || { issues: [] });
  updateSection("headings", analysis?.headings || { issues: [] });
  updateSection("content", analysis?.content || { issues: [] });
  updateSection("accessibility", analysis?.accessibility || { issues: [] });
  updateSection("forms", analysis?.forms || { issues: [] });
  updateSection("deprecated", analysis?.deprecated || { issues: [] });

  document.getElementById("semantic-count").textContent =
    analysis?.semanticElementsCount || 0;
  document.getElementById("issues-count").textContent =
    analysis?.totalIssues || 0;

  // Highlight final results in HTML preview
  highlightFinalResults(analysis);
}

function highlightFinalResults(analysis) {
  // Reset all lines
  document.querySelectorAll(".html-line").forEach((line) => {
    line.classList.remove("analyzing", "issue", "good");
  });

  // Create a map of issues by line number (approximate)
  const issueLines = new Set();
  const goodLines = new Set();

  // Collect all issues
  const allIssues = [];
  Object.values(analysis).forEach((section) => {
    if (section && section.issues) {
      allIssues.push(...section.issues);
    }
  });

  // This is a simplified highlighting. A more robust solution would require
  // sending line numbers from the content script along with issues.
  // For now, we'll just highlight based on keywords.
  htmlLines.forEach((line, index) => {
    const lineEl = document.getElementById(`line-${index}`);
    if (!lineEl) return;

    let hasIssue = false;
    let isGood = false;

    // Check for common issue patterns
    if (
      line.includes("<div") &&
      (line.includes("onclick") ||
        line.includes("cursor: pointer") ||
        line.includes("btn") ||
        line.includes("button"))
    ) {
      hasIssue = true;
    }
    if (line.includes("<img") && !line.includes("alt=")) {
      hasIssue = true;
    }
    if (line.includes("<input") && !line.includes("label")) {
      hasIssue = true;
    }
    if (
      line.includes("<center") ||
      line.includes("<font") ||
      line.includes("<marquee")
    ) {
      hasIssue = true;
    }
    if (line.includes("<h1>") && document.querySelectorAll("h1").length > 1) {
      hasIssue = true;
    }
    if (
      line.includes("<div") &&
      (line.includes("article-like") || line.includes("section-like"))
    ) {
      hasIssue = true;
    }
    if (
      line.includes("<table") &&
      !line.includes("th") &&
      !line.includes("caption")
    ) {
      hasIssue = true;
    }

    // Check for good semantic elements
    if (
      line.includes("<main") ||
      line.includes("<header") ||
      line.includes("<nav") ||
      line.includes("<section") ||
      line.includes("<article") ||
      line.includes("<footer") ||
      line.includes("<figure") ||
      line.includes("<figcaption") ||
      line.includes("<time") ||
      line.includes("<address") ||
      line.includes("<label") ||
      line.includes("<fieldset") ||
      line.includes("<legend")
    ) {
      isGood = true;
    }

    if (hasIssue) {
      lineEl.classList.add("issue");
    } else if (isGood) {
      lineEl.classList.add("good");
    }
  });
}

function updateSection(sectionName, sectionData) {
  const iconEl = document.getElementById(`${sectionName}-icon`);
  const issuesEl = document.getElementById(`${sectionName}-issues`);

  if (!sectionData || !sectionData.issues) {
    sectionData = { issues: [] };
  }

  if (sectionData.issues.length === 0) {
    iconEl.className = "status-icon success";
    iconEl.textContent = "✓";
  } else if (sectionData.issues.some((issue) => issue.type === "error")) {
    iconEl.className = "status-icon error";
    iconEl.textContent = "✗";
  } else {
    iconEl.className = "status-icon warning";
    iconEl.textContent = "!";
  }

  issuesEl.innerHTML = "";
  if (sectionData.issues.length === 0) {
    const li = document.createElement("li");
    li.className = "issue-item success";
    li.textContent = "No issues found";
    issuesEl.appendChild(li);
  } else {
    sectionData.issues.forEach((issue) => {
      const li = document.createElement("li");
      li.className = `issue-item ${issue.type}`;
      li.textContent = issue.message;
      issuesEl.appendChild(li);
    });
  }
}

function downloadConsoleLogs() {
  const logContent = capturedConsoleLogs.join("\n");
  const blob = new Blob([logContent], { type: "text/plain" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "semantic_checker_console_logs.txt";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url); // Clean up the URL object
}

document.getElementById("refresh").addEventListener("click", () => {
  location.reload();
});

// --- ALL ANALYSIS LOGIC MOVED INSIDE THIS FUNCTION ---
// This function will be executed in the content script's isolated world.
function analyzeSemanticHTML() {
  const allIssues = []; // Collect all issues with selectors here
  // Helper to generate a more robust CSS selector for an element
  function getElementSelector(el) {
    if (!el || !el.tagName) return null;

    const path = [];
    while (el && el.nodeType === Node.ELEMENT_NODE) {
      let selector = el.tagName.toLowerCase();
      if (el.id) {
        selector += `#${el.id}`;
        path.unshift(selector);
        break; // ID is unique, so we can stop here for this branch
      } else {
        const classNames = Array.from(el.classList).filter(
          (name) => name.length > 0
        );
        if (classNames.length > 0) {
          selector += `.${classNames.join(".")}`;
        }

        // Add nth-of-type if there are multiple siblings of the same tag
        const parent = el.parentNode;
        if (parent) {
          const siblings = Array.from(parent.children);
          const matchingSiblings = siblings.filter(
            (s) => s.tagName.toLowerCase() === el.tagName.toLowerCase()
          );
          if (matchingSiblings.length > 1) {
            const index = matchingSiblings.indexOf(el) + 1;
            selector += `:nth-of-type(${index})`;
          }
        }
        path.unshift(selector);
      }
      el = el.parentNode;
    }

    console.log(path.join("--->"));
    return path.join(" > ");
  }

  // Helper to add issues and their selectors
  function addIssue(sectionIssues, type, message, element) {
    const issue = { type, message };
    if (element) {
      issue.selector = getElementSelector(element);
    } else {
      // For document-level issues, use a generic selector or specific body/html
      if (message.includes("DOCTYPE") || message.includes("lang attribute")) {
        issue.selector = "html";
      } else if (message.includes("<title>") || message.includes("meta")) {
        issue.selector = "head";
      } else {
        issue.selector = "body"; // Default fallback
      }
    }
    sectionIssues.push(issue);
    allIssues.push(issue); // Add to the global list
  }

  // Helper functions (now defined within analyzeSemanticHTML's scope)
  function checkDocumentStructure(analysis) {
    if (!analysis.structure) analysis.structure = { issues: [] };
    const issues = analysis.structure.issues;
    if (!document.doctype) {
      addIssue(
        issues,
        "error",
        "Missing DOCTYPE declaration",
        document.documentElement
      );
    }
    const html = document.documentElement;
    if (!html.hasAttribute("lang")) {
      addIssue(
        issues,
        "error",
        "Missing lang attribute on <html> element",
        html
      );
    }
    const title = document.querySelector("title");
    if (!title || !title.textContent.trim()) {
      addIssue(
        issues,
        "error",
        "Missing or empty <title> element",
        document.head
      );
    }
    const viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) {
      addIssue(issues, "warning", "Missing viewport meta tag", document.head);
    }
    const description = document.querySelector('meta[name="description"]');
    if (!description) {
      addIssue(issues, "warning", "Missing meta description", document.head);
    }
  }

  function checkLandmarkElements(analysis) {
    if (!analysis.landmarks) analysis.landmarks = { issues: [] };
    const issues = analysis.landmarks.issues;
    const mains = document.querySelectorAll("main");
    if (mains.length === 0) {
      addIssue(
        issues,
        "error",
        "Missing <main> landmark element",
        document.body
      );
    } else if (mains.length > 1) {
      addIssue(
        issues,
        "error",
        "Multiple <main> elements found (should be only one)",
        mains[1]
      ); // Highlight the second one
    }
    const headers = document.querySelectorAll("header");
    if (headers.length === 0) {
      addIssue(issues, "warning", "No <header> element found", document.body);
    }
    const footers = document.querySelectorAll("footer");
    if (footers.length === 0) {
      addIssue(issues, "warning", "No <footer> element found", document.body);
    }
    const navs = document.querySelectorAll("nav");
    if (navs.length === 0) {
      addIssue(issues, "warning", "No <nav> elements found", document.body);
    }
    const sections = document.querySelectorAll("section");
    const articles = document.querySelectorAll("article");
    if (sections.length === 0 && articles.length === 0) {
      addIssue(
        issues,
        "warning",
        "No <section> or <article> elements found",
        document.body
      );
    }
  }

  function checkHeadingStructure(analysis) {
    if (!analysis.headings) analysis.headings = { issues: [] };
    const issues = analysis.headings.issues;
    const headings = document.querySelectorAll("h1, h2, h3, h4, h5, h6");
    if (headings.length === 0) {
      addIssue(issues, "error", "No heading elements found", document.body);
      return;
    }
    const h1s = document.querySelectorAll("h1");
    if (h1s.length === 0) {
      addIssue(issues, "error", "Missing <h1> element", document.body);
    } else if (h1s.length > 1) {
      addIssue(
        issues,
        "warning",
        "Multiple <h1> elements found (consider using only one)",
        h1s[1]
      );
    }
    let previousLevel = 0;
    let skippedLevels = false;
    headings.forEach((heading, index) => {
      const level = Number.parseInt(heading.tagName.charAt(1));
      if (index === 0 && level !== 1) {
        addIssue(issues, "warning", "First heading should be <h1>", heading);
      }
      if (level > previousLevel + 1) {
        skippedLevels = true;
        addIssue(
          issues,
          "warning",
          `Heading level skipped: h${previousLevel} to h${level}`,
          heading
        );
      }
      previousLevel = level;
    });
    if (skippedLevels) {
      // This message is already added per skipped level, so this might be redundant or for a summary.
      // Keeping it for now as per original logic.
      // issues.push({ type: "warning", message: "Heading levels are not sequential (skipping levels)" });
    }
  }

  function checkContentSemantics(analysis) {
    if (!analysis.content) analysis.content = { issues: [] };
    const issues = analysis.content.issues;
    const divs = document.querySelectorAll("div");
    let divsWithTextContent = 0;
    let potentialArticles = 0;
    let potentialSections = 0;
    divs.forEach((div) => {
      const textContent = div.textContent.trim();
      const hasSemanticChildren = div.querySelector(
        "article, section, header, footer, nav, main, aside"
      );
      const hasOnlyLayoutClasses =
        div.className &&
        /^(container|wrapper|row|col|flex|grid|layout)/.test(div.className);
      if (
        textContent.length > 50 &&
        !hasSemanticChildren &&
        !hasOnlyLayoutClasses
      ) {
        divsWithTextContent++;
        const paragraphs = div.querySelectorAll("p");
        const headings = div.querySelectorAll("h1, h2, h3, h4, h5, h6");
        if (
          textContent.length > 300 &&
          (paragraphs.length > 1 || headings.length > 0)
        ) {
          potentialArticles++;
          addIssue(
            issues,
            "warning",
            `Div could be an <article> element: "${textContent.substring(
              0,
              50
            )}..."`,
            div
          );
        }
        if (headings.length > 0 && textContent.length > 100) {
          potentialSections++;
          addIssue(
            issues,
            "warning",
            `Div could be a <section> element: "${textContent.substring(
              0,
              50
            )}..."`,
            div
          );
        }
      }
    });
    if (potentialArticles > 0) {
      // This message is now redundant as individual issues are added
      // addIssue(issues, "warning", `Found ${potentialArticles} div(s) that could be <article> elements`);
    }
    if (potentialSections > 0) {
      // This message is now redundant as individual issues are added
      // addIssue(issues, "warning", `Found ${potentialSections} div(s) that could be <section> elements`);
    }
    if (divsWithTextContent > 5) {
      addIssue(
        issues,
        "warning",
        `Found ${divsWithTextContent} divs with significant text content - consider semantic alternatives`,
        document.body
      ); // General warning
    }
    checkSpecificContentPatterns(issues);
    checkInteractiveDivs(issues);
  }

  function checkSpecificContentPatterns(issues) {
    const navDivs = document.querySelectorAll("div");
    navDivs.forEach((div) => {
      const links = div.querySelectorAll("a");
      const listItems = div.querySelectorAll("li");
      if (
        links.length >= 3 &&
        (listItems.length >= 3 ||
          div.textContent.includes("Home") ||
          div.textContent.includes("Menu"))
      ) {
        const hasNavParent = div.closest("nav");
        if (!hasNavParent) {
          addIssue(
            issues,
            "error",
            "Navigation links found in <div> - should use <nav> element",
            div
          );
        }
      }
    });
    const addressKeywords = [
      "address",
      "street",
      "city",
      "zip",
      "phone",
      "email",
      "contact",
    ];
    document.querySelectorAll("div").forEach((div) => {
      const text = div.textContent.toLowerCase();
      const hasAddressKeywords = addressKeywords.some((keyword) =>
        text.includes(keyword)
      );
      const hasAddressParent = div.closest("address");
      if (hasAddressKeywords && !hasAddressParent && text.length < 500) {
        addIssue(
          issues,
          "warning",
          "Contact/address information found in <div> - consider using <address> element",
          div
        );
      }
    });
    const timePattern =
      /\b\d{1,2}[:/]\d{2}|\b\d{4}[-/]\d{1,2}[-/]\d{1,2}|\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
    document.querySelectorAll("div").forEach((div) => {
      if (
        timePattern.test(div.textContent) &&
        !div.querySelector("time") &&
        div.textContent.length < 200
      ) {
        addIssue(
          issues,
          "warning",
          "Date/time information found in <div> - consider using <time> element",
          div
        );
      }
    });
    document.querySelectorAll("div").forEach((div) => {
      const hasImage = div.querySelector("img");
      const hasCaptionLikeText =
        div.textContent.toLowerCase().includes("caption") ||
        div.textContent.toLowerCase().includes("figure");
      const hasSingleParagraphOrSpan =
        div.querySelectorAll("p, span").length === 1;

      if (
        hasImage &&
        (hasCaptionLikeText || hasSingleParagraphOrSpan) &&
        !div.closest("figure")
      ) {
        addIssue(
          issues,
          "warning",
          "Image with caption found in <div> - should use <figure> and <figcaption>",
          div
        );
      }
    });
  }

  function checkInteractiveDivs(issues) {
    const interactiveDivs = document.querySelectorAll("div");
    let clickableDivs = 0;
    let keyboardAccessibleDivs = 0;
    interactiveDivs.forEach((div) => {
      const hasClickHandler =
        div.onclick !== null ||
        div.getAttribute("onclick") !== null ||
        div.style.cursor === "pointer" ||
        div.classList.contains("clickable") ||
        div.classList.contains("btn") ||
        div.classList.contains("button");
      const hasPointerCursor =
        window.getComputedStyle(div).cursor === "pointer";
      const role = div.getAttribute("role");
      const interactiveRoles = ["button", "link", "tab", "menuitem", "option"];
      const hasInteractiveRole = role && interactiveRoles.includes(role);
      const hasTabIndex = div.hasAttribute("tabindex");
      if (hasClickHandler || hasPointerCursor || hasInteractiveRole) {
        clickableDivs++;
        if (hasTabIndex || hasInteractiveRole) {
          keyboardAccessibleDivs++;
        }
        const textContent = div.textContent.trim();
        const hasHref = div.querySelector("a[href]");
        if (
          hasHref ||
          textContent.toLowerCase().includes("link") ||
          role === "link"
        ) {
          addIssue(
            issues,
            "error",
            `Interactive div detected - should use <a> element for links: "${textContent.substring(
              0,
              50
            )}..."`,
            div
          );
        } else {
          addIssue(
            issues,
            "error",
            `Interactive div detected - should use <button> element: "${textContent.substring(
              0,
              50
            )}..."`,
            div
          );
        }
      }
    });
    if (clickableDivs > 0) {
      const nonAccessibleCount = clickableDivs - keyboardAccessibleDivs;
      if (nonAccessibleCount > 0) {
        addIssue(
          issues,
          "error",
          `${nonAccessibleCount} interactive div(s) lack keyboard accessibility (missing tabindex or role)`,
          document.body
        ); // General warning, could be more specific
      }
      addIssue(
        issues,
        "warning",
        `Found ${clickableDivs} interactive div(s) total - consider using semantic elements instead`,
        document.body
      ); // General warning
    }
    checkFormControlDivs(issues);
  }

  function checkFormControlDivs(issues) {
    document.querySelectorAll("div").forEach((div) => {
      const role = div.getAttribute("role");
      const textContent = div.textContent.toLowerCase();
      if (
        role === "combobox" ||
        role === "listbox" ||
        textContent.includes("select") ||
        textContent.includes("dropdown")
      ) {
        addIssue(
          issues,
          "warning",
          "Custom dropdown found in div - consider using <select> for better accessibility",
          div
        );
      }
      if (
        role === "checkbox" ||
        role === "radio" ||
        div.classList.contains("checkbox") ||
        div.classList.contains("radio")
      ) {
        addIssue(
          issues,
          "warning",
          "Custom form control found in div - consider using native <input> elements",
          div
        );
      }
      if (role === "textbox" || div.contentEditable === "true") {
        addIssue(
          issues,
          "warning",
          "Editable div found - should use <input> or <textarea> for form inputs",
          div
        );
      }
    });
  }

  function checkSemanticMisuse(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const footerHeadings = document.querySelectorAll("footer h1, footer h2");
    if (footerHeadings.length > 0) {
      addIssue(
        issues,
        "warning",
        `Found ${footerHeadings.length} heading(s) in footer - consider using different elements`,
        footerHeadings[0]
      );
    }
    const buttons = document.querySelectorAll("button");
    buttons.forEach((button) => {
      if (
        !button.onclick &&
        !button.type &&
        !button.form &&
        button.textContent.trim().length > 0
      ) {
        const hasEventListener =
          button.getAttribute("onclick") ||
          button.hasAttribute("data-toggle") ||
          button.classList.contains("btn");
        if (!hasEventListener) {
          addIssue(
            issues,
            "warning",
            `Button element appears non-interactive: "${button.textContent.substring(
              0,
              30
            )}..."`,
            button
          );
        }
      }
    });
    const navs = document.querySelectorAll("nav");
    navs.forEach((nav) => {
      const links = nav.querySelectorAll("a[href]");
      if (links.length < 2) {
        addIssue(
          issues,
          "warning",
          "Nav element contains fewer than 2 links - may not be true navigation",
          nav
        );
      }
    });
  }

  function checkPresentationTags(analysis) {
    if (!analysis.deprecated) analysis.deprecated = { issues: [] };
    const issues = analysis.deprecated.issues;
    const presentationTags = ["b", "i", "u", "font", "center"];
    presentationTags.forEach((tag) => {
      const elements = document.querySelectorAll(tag);
      if (elements.length > 0) {
        addIssue(
          issues,
          "warning",
          `Found ${elements.length} <${tag}> tag(s) - use CSS for styling instead`,
          elements[0]
        );
      }
    });
  }

  function checkARIAUsage(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const interactiveElements = document.querySelectorAll(
      '[onclick], [role="button"], [role="link"], [tabindex]'
    );
    interactiveElements.forEach((element) => {
      if (element.tagName === "DIV" || element.tagName === "SPAN") {
        const hasAriaLabel =
          element.hasAttribute("aria-label") ||
          element.hasAttribute("aria-labelledby");
        const hasRole = element.hasAttribute("role");
        if (!hasAriaLabel && hasRole) {
          addIssue(
            issues,
            "error",
            `Interactive element missing aria-label: "${element.textContent.substring(
              0,
              30
            )}..."`,
            element
          );
        }
      }
    });
    const images = document.querySelectorAll("img");
    let missingAltCount = 0;
    images.forEach((img) => {
      if (!img.hasAttribute("alt")) {
        missingAltCount++;
        addIssue(issues, "error", `Image missing alt attribute`, img);
      }
    });
    if (missingAltCount > 0) {
      // This message is now redundant as individual issues are added
      // addIssue(issues, "error", `${missingAltCount} image(s) missing alt attributes`);
    }
  }

  function checkInteractiveNesting(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const buttons = document.querySelectorAll("button");
    buttons.forEach((button) => {
      const nestedInteractive = button.querySelectorAll(
        "a, button, input, select, textarea"
      );
      if (nestedInteractive.length > 0) {
        addIssue(
          issues,
          "error",
          "Interactive elements nested inside button - causes accessibility issues",
          button
        );
      }
    });
    const links = document.querySelectorAll("a");
    links.forEach((link) => {
      const nestedInteractive = link.querySelectorAll(
        "a, button, input, select, textarea"
      );
      if (nestedInteractive.length > 0) {
        addIssue(
          issues,
          "error",
          "Interactive elements nested inside link - causes accessibility issues",
          link
        );
      }
    });
  }

  function checkTableUsage(analysis) {
    if (!analysis.content) analysis.content = { issues: [] };
    const issues = analysis.content.issues;
    const tables = document.querySelectorAll("table");
    tables.forEach((table) => {
      const hasHeaders = table.querySelectorAll("th").length > 0;
      const hasCaption = table.querySelector("caption");
      const cellCount = table.querySelectorAll("td").length;
      if (!hasHeaders && !hasCaption && cellCount > 4) {
        addIssue(
          issues,
          "warning",
          "Table appears to be used for layout - use CSS Grid/Flexbox instead",
          table
        );
      }
      if (hasHeaders && cellCount > 6 && !table.querySelector("thead")) {
        addIssue(
          issues,
          "warning",
          "Data table missing proper structure (thead, tbody)",
          table
        );
      }
    });
  }

  function checkTextAlternatives(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const buttonsWithoutText = document.querySelectorAll(
      "button:empty, button:not([aria-label]):not([aria-labelledby])"
    );
    buttonsWithoutText.forEach((button) => {
      if (!button.textContent.trim() && !button.querySelector("img[alt]")) {
        addIssue(
          issues,
          "error",
          "Button without accessible text or label",
          button
        );
      }
    });
  }

  function checkFormAccessibility(analysis) {
    if (!analysis.forms) analysis.forms = { issues: [] };
    const issues = analysis.forms.issues;
    const inputs = document.querySelectorAll(
      'input:not([type="hidden"]), textarea, select'
    );
    let unlabeledInputs = 0;
    inputs.forEach((input) => {
      const hasLabel =
        document.querySelector(`label[for="${input.id}"]`) ||
        input.closest("label") ||
        input.hasAttribute("aria-label") ||
        input.hasAttribute("aria-labelledby");
      if (!hasLabel) {
        unlabeledInputs++;
        addIssue(
          issues,
          "error",
          `Form input without proper label: "${
            input.name || input.id || input.placeholder || input.type
          }"`,
          input
        );
      }
    });
    if (unlabeledInputs > 0) {
      // This message is now redundant as individual issues are added
      // addIssue(issues, "error", `${unlabeledInputs} form input(s) without proper labels`);
    }
    const fieldsets = document.querySelectorAll("fieldset");
    fieldsets.forEach((fieldset) => {
      if (!fieldset.querySelector("legend")) {
        addIssue(
          issues,
          "warning",
          "Fieldset without legend - reduces form accessibility",
          fieldset
        );
      }
    });
  }

  function checkDeprecatedTags(analysis) {
    if (!analysis.deprecated) analysis.deprecated = { issues: [] };
    const issues = analysis.deprecated.issues;
    const deprecatedTags = [
      "marquee",
      "blink",
      "font",
      "center",
      "big",
      "small",
      "tt",
    ];
    deprecatedTags.forEach((tag) => {
      const elements = document.querySelectorAll(tag);
      if (elements.length > 0) {
        addIssue(
          issues,
          "error",
          `Found deprecated <${tag}> tag(s) - use modern alternatives`,
          elements[0]
        );
      }
    });
  }

  function checkHiddenContent(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const hiddenElements = document.querySelectorAll(
      '[style*="display:none"], [style*="visibility:hidden"]'
    );
    hiddenElements.forEach((element) => {
      const hasAriaHidden = element.hasAttribute("aria-hidden");
      const isImportant =
        element.querySelector("h1, h2, h3, nav, main") ||
        element.textContent.trim().length > 100;
      if (isImportant && !hasAriaHidden) {
        addIssue(
          issues,
          "warning",
          "Important content hidden without aria-hidden consideration",
          element
        );
      }
    });
  }

  function checkReadingOrder(analysis) {
    if (!analysis.accessibility) analysis.accessibility = { issues: [] };
    const issues = analysis.accessibility.issues;
    const elementsWithOrder = document.querySelectorAll(
      '[style*="order:"], [style*="position:absolute"], [style*="position:fixed"]'
    );
    if (elementsWithOrder.length > 3) {
      addIssue(
        issues,
        "warning",
        "Multiple elements with CSS positioning - verify reading order matches visual order",
        document.body
      ); // General warning
    }
    const positiveTabindex = document.querySelectorAll(
      '[tabindex]:not([tabindex="0"]):not([tabindex="-1"])'
    );
    if (positiveTabindex.length > 0) {
      addIssue(
        issues,
        "warning",
        `${positiveTabindex.length} element(s) with positive tabindex - can disrupt natural tab order`,
        positiveTabindex[0]
      );
    }
  }

  function countSemanticElements(analysis) {
    const semanticElements = [
      "header",
      "nav",
      "main",
      "section",
      "article",
      "aside",
      "footer",
      "figure",
      "figcaption",
      "details",
      "summary",
      "mark",
      "time",
    ];
    let count = 0;
    semanticElements.forEach((element) => {
      count += document.querySelectorAll(element).length;
    });
    analysis.semanticElementsCount = count;
  }

  function calculateScore(analysis) {
    let score = 100;
    let totalIssues = 0;
    const sections = [
      analysis.structure,
      analysis.landmarks,
      analysis.headings,
      analysis.content,
      analysis.accessibility,
      analysis.forms,
      analysis.deprecated,
    ];
    sections.forEach((section) => {
      if (section && section.issues) {
        section.issues.forEach((issue) => {
          totalIssues++;
          if (issue.type === "error") {
            score -= 15;
          } else if (issue.type === "warning") {
            score -= 5;
          }
        });
      }
    });
    if (analysis.semanticElementsCount > 5) {
      score += 10;
    }
    analysis.totalIssues = totalIssues;
    analysis.score = Math.max(0, Math.min(100, score));
  }

  // --- Main analysis execution ---
  try {
    const analysis = {
      score: 0,
      semanticElementsCount: 0,
      totalIssues: 0,
      structure: { issues: [] },
      landmarks: { issues: [] },
      headings: { issues: [] },
      content: { issues: [] },
      accessibility: { issues: [] },
      forms: { issues: [] },
      deprecated: { issues: [] },
    };

    checkDocumentStructure(analysis);
    checkLandmarkElements(analysis);
    checkHeadingStructure(analysis);
    checkContentSemantics(analysis); // This calls checkSpecificContentPatterns and checkInteractiveDivs
    checkSemanticMisuse(analysis); // This populates analysis.accessibility
    checkPresentationTags(analysis); // This populates analysis.deprecated
    checkARIAUsage(analysis); // This populates analysis.accessibility
    checkInteractiveNesting(analysis); // This populates analysis.accessibility
    checkTableUsage(analysis); // This populates analysis.content
    checkTextAlternatives(analysis); // This populates analysis.accessibility
    checkFormAccessibility(analysis); // This populates analysis.forms
    checkDeprecatedTags(analysis); // This populates analysis.deprecated
    checkHiddenContent(analysis); // This populates analysis.accessibility
    checkReadingOrder(analysis); // This populates analysis.accessibility

    countSemanticElements(analysis);
    calculateScore(analysis);

    return { analysis, allIssues }; // Return both analysis and the flattened issues list
  } catch (error) {
    console.error("Error during analyzeSemanticHTML execution:", error);
    return {
      analysis: {
        score: 0,
        semanticElementsCount: 0,
        totalIssues: 1,
        structure: {
          issues: [
            { type: "error", message: "Analysis failed: " + error.message },
          ],
        },
        landmarks: { issues: [] },
        headings: { issues: [] },
        content: { issues: [] },
        accessibility: { issues: [] },
        forms: { issues: [] },
        deprecated: { issues: [] },
      },
      allIssues: [
        {
          type: "error",
          message: "Analysis failed: " + error.message,
          selector: "body",
        },
      ],
    };
  }
}
