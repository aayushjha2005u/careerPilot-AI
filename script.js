/* ===================================================
   CareerPilot AI - script.js
   Fully client-side Resume Analyzer + ATS Checker
   Uses PDF.js for text extraction + heuristic scoring
   (No backend / API key required)
=================================================== */

// ---------- PDF.js worker setup ----------
pdfjsLib.GlobalWorkerOptions.workerSrc =
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// ================= DOM REFERENCES =================
const resumeInput = document.getElementById("resume");
const fileNameEl = document.getElementById("fileName");
const roleInput = document.getElementById("role");
const analyzeBtn = document.getElementById("analyzeBtn");
const loading = document.getElementById("loading");
const errorBox = document.getElementById("errorBox");

const resumeName = document.getElementById("resumeName");
const resumeSize = document.getElementById("resumeSize");
const resumeType = document.getElementById("resumeType");
const aiStatus = document.getElementById("aiStatus");

const resultSection = document.getElementById("resultSection");
const summaryEl = document.getElementById("summary");

const overallScoreEl = document.getElementById("overallScore");
const atsScoreEl = document.getElementById("atsScore");
const interviewScoreEl = document.getElementById("interviewScore");
const resumeLevelEl = document.getElementById("resumeLevel");

const resumeScoreEl = document.getElementById("resumeScore");
const atsResultEl = document.getElementById("atsResult");
const interviewResultEl = document.getElementById("interviewResult");
const levelEl = document.getElementById("level");

const skillsContainer = document.getElementById("skillsContainer");
const strengthsEl = document.getElementById("strengths");
const keywordsContainer = document.getElementById("keywordsContainer");
const suggestionsEl = document.getElementById("suggestions");
const recommendationEl = document.getElementById("recommendation");

const jobDescription = document.getElementById("jobDescription");
const compareBtn = document.getElementById("compareBtn");
const matchedSkillsEl = document.getElementById("matchedSkills");
const missingSkillsEl = document.getElementById("missingSkills");

const historyEl = document.getElementById("history");
const downloadBtn = document.getElementById("downloadBtn");
const resetBtn = document.getElementById("resetBtn");

// ================= STATE =================
let resumeFile = null;
let resumeText = "";
let lastAnalysis = null;

// ================= KNOWLEDGE BASE =================
const SKILL_KEYWORDS = [
  // Programming
  "javascript", "typescript", "python", "java", "c++", "c#", "php", "ruby",
  "go", "rust", "kotlin", "swift", "sql", "html", "css", "sass",
  // Frameworks / Libraries
  "react", "angular", "vue", "next.js", "node.js", "express", "django",
  "flask", "spring boot", "laravel", "bootstrap", "tailwind", "redux",
  // Data / Cloud / DevOps
  "aws", "azure", "gcp", "docker", "kubernetes", "git", "github", "ci/cd",
  "jenkins", "linux", "firebase", "mongodb", "mysql", "postgresql", "redis",
  "graphql", "rest api", "microservices",
  // Data science / AI
  "machine learning", "deep learning", "tensorflow", "pytorch", "pandas",
  "numpy", "data analysis", "nlp", "computer vision", "power bi", "tableau",
  "excel",
  // Soft skills
  "leadership", "communication", "teamwork", "problem solving",
  "time management", "critical thinking", "adaptability", "collaboration",
  "project management", "agile", "scrum"
];

const SECTION_KEYWORDS = [
  "experience", "education", "skills", "projects", "certification",
  "summary", "objective", "achievements", "contact"
];

const ACTION_VERBS = [
  "developed", "designed", "built", "created", "led", "managed",
  "implemented", "improved", "optimized", "launched", "increased",
  "reduced", "achieved", "delivered", "collaborated", "automated",
  "engineered", "architected", "spearheaded", "streamlined"
];

const ROLE_KEYWORD_MAP = {
  "frontend developer": ["react", "javascript", "html", "css", "typescript", "responsive design", "redux", "tailwind"],
  "backend developer": ["node.js", "sql", "rest api", "express", "mongodb", "microservices", "django", "java"],
  "full stack developer": ["react", "node.js", "sql", "javascript", "rest api", "mongodb", "git"],
  "data analyst": ["excel", "sql", "power bi", "tableau", "python", "data analysis", "statistics"],
  "data scientist": ["python", "machine learning", "pandas", "numpy", "deep learning", "sql", "statistics"],
  "devops engineer": ["docker", "kubernetes", "aws", "ci/cd", "jenkins", "linux", "terraform"],
  "software engineer": ["git", "sql", "data structures", "algorithms", "rest api", "java", "python"],
  "ui/ux designer": ["figma", "wireframing", "prototyping", "user research", "adobe xd", "responsive design"],
  "project manager": ["agile", "scrum", "project management", "leadership", "communication", "jira"]
};

const DEFAULT_ROLE_KEYWORDS = [
  "communication", "leadership", "teamwork", "problem solving", "git",
  "sql", "project management"
];

// ================= FILE SELECT =================
resumeInput.addEventListener("change", () => {
  const file = resumeInput.files[0];
  hideError();

  if (!file) {
    fileNameEl.textContent = "No file selected";
    resumeFile = null;
    return;
  }

  if (file.type !== "application/pdf") {
    showError("Please upload a PDF file only.");
    resumeInput.value = "";
    return;
  }

  resumeFile = file;
  fileNameEl.textContent = file.name;
  resumeName.textContent = file.name;
  resumeSize.textContent = (file.size / 1024).toFixed(1) + " KB";
  resumeType.textContent = "PDF";
  aiStatus.textContent = "Resume ready. Click 'Analyze Resume' to continue.";
});

// ================= ANALYZE BUTTON =================
analyzeBtn.addEventListener("click", async () => {
  hideError();

  if (!resumeFile) {
    showError("Please upload a resume.");
    return;
  }

  const role = roleInput.value.trim() || "Software Engineer";

  showLoading(true);
  aiStatus.textContent = "Reading and analyzing your resume...";

  try {
    resumeText = await extractTextFromPDF(resumeFile);

    if (!resumeText || resumeText.trim().length < 30) {
      showLoading(false);
      showError("Couldn't read text from this PDF. Try a text-based (not scanned) PDF.");
      aiStatus.textContent = "Waiting for Resume...";
      return;
    }

    aiStatus.textContent = "Talking to Gemini AI...";
    const analysis = await analyzeResume(resumeText, role);
    lastAnalysis = analysis;

    renderAnalysis(analysis, role, resumeFile.name);
    saveToHistory(analysis, role, resumeFile.name);
    renderHistory();

    resultSection.classList.remove("hidden");
    aiStatus.textContent = analysis.source === "gemini"
      ? "Analysis complete ✅ (powered by Gemini AI)"
      : "Analysis complete ✅ (local engine — set your Gemini API key in config.js for AI-powered analysis)";
  } catch (err) {
    console.error(err);
    showError("Something went wrong while analyzing the resume.");
    aiStatus.textContent = "Waiting for Resume...";
  } finally {
    showLoading(false);
  }
});

// ================= PDF TEXT EXTRACTION =================
async function extractTextFromPDF(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => item.str).join(" ");
    fullText += pageText + "\n";
  }
  return fullText;
}

// ================= CORE ANALYSIS ENGINE (Gemini-powered, with local fallback) =================
async function analyzeResume(text, role) {
  const isKeySet = typeof GEMINI_API_KEY !== "undefined" &&
    GEMINI_API_KEY &&
    GEMINI_API_KEY !== "YOUR_GEMINI_API_KEY_HERE";

  if (!isKeySet) {
    console.warn("Gemini API key not set — using local heuristic analysis.");
    return analyzeResumeLocal(text, role);
  }

  try {
    const geminiResult = await analyzeResumeWithGemini(text, role);
    if (geminiResult) return geminiResult;
    return analyzeResumeLocal(text, role);
  } catch (err) {
    console.error("Gemini analysis failed, falling back to local engine:", err);
    return analyzeResumeLocal(text, role);
  }
}

// ---- Gemini API call ----
async function callGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error("Empty response from Gemini.");

  const cleaned = rawText.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

async function analyzeResumeWithGemini(text, role) {
  const wordCount = text.trim().split(/\s+/).length;
  const truncatedText = text.slice(0, 12000); // keep prompt size sane

  const prompt = `
You are an expert resume reviewer and ATS (Applicant Tracking System) simulator.
Analyze the resume text below for the target job role: "${role}".

Return ONLY a valid JSON object (no markdown, no commentary) with EXACTLY this shape:
{
  "atsScore": number (0-100, how well this resume would pass an ATS scan),
  "resumeScore": number (0-100, overall resume quality),
  "interviewScore": number (0-100, how ready this candidate is for an interview for the target role),
  "level": string (one of "Beginner", "Intermediate", "Advanced", "Expert"),
  "skillsFound": string[] (technical + soft skills detected in the resume, max 15),
  "missingKeywords": string[] (important keywords/skills missing for the target role, max 10),
  "strengths": string[] (3-6 short strength statements),
  "suggestions": string[] (3-6 short, actionable improvement suggestions),
  "summary": string (2-3 sentence overview of the candidate and resume quality),
  "recommendation": string (1-2 sentence final recommendation for this candidate targeting this role)
}

Resume text:
"""
${truncatedText}
"""
`.trim();

  const result = await callGemini(prompt);

  const overall = Math.round(
    ((result.atsScore || 0) + (result.resumeScore || 0) + (result.interviewScore || 0)) / 3
  );

  return {
    wordCount,
    skillsFound: result.skillsFound || [],
    atsScore: clampScore(result.atsScore),
    resumeScore: clampScore(result.resumeScore),
    interviewScore: clampScore(result.interviewScore),
    overall: clampScore(overall),
    level: result.level || "Intermediate",
    missingKeywords: result.missingKeywords || [],
    strengths: result.strengths || [],
    suggestions: result.suggestions || [],
    summary: result.summary || "",
    recommendation: result.recommendation || "",
    source: "gemini"
  };
}

function clampScore(n) {
  n = Number(n) || 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

// ================= LOCAL HEURISTIC ENGINE (fallback, no API needed) =================
function analyzeResumeLocal(text, role) {
  const lowerText = text.toLowerCase();
  const wordCount = text.trim().split(/\s+/).length;

  const skillsFound = extractSkills(lowerText);
  const atsScore = calculateATSScore(text, lowerText, wordCount);
  const resumeScore = calculateResumeScore(lowerText, wordCount, skillsFound, atsScore);
  const interviewScore = calculateInterviewReadiness(lowerText, role, skillsFound);
  const level = getResumeLevel(lowerText);
  const missingKeywords = getMissingKeywords(role, lowerText);

  const strengths = generateStrengths(lowerText, skillsFound, atsScore, wordCount);
  const suggestions = generateSuggestions(lowerText, skillsFound, missingKeywords, wordCount);
  const summary = generateSummary(role, level, skillsFound, wordCount);
  const overall = Math.round((atsScore + resumeScore + interviewScore) / 3);
  const recommendation = generateRecommendation(overall, role);

  return {
    wordCount,
    skillsFound,
    atsScore,
    resumeScore,
    interviewScore,
    overall,
    level,
    missingKeywords,
    strengths,
    suggestions,
    summary,
    recommendation,
    source: "local"
  };
}

// ---- Skill extraction ----
function extractSkills(lowerText) {
  return SKILL_KEYWORDS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    return regex.test(lowerText);
  });
}

// ---- ATS Score ----
function calculateATSScore(text, lowerText, wordCount) {
  let score = 0;

  // Contact info
  const hasEmail = /[\w.+-]+@[\w-]+\.[\w.-]+/.test(text);
  const hasPhone = /(\+?\d[\d\s-]{8,}\d)/.test(text);
  if (hasEmail) score += 15;
  if (hasPhone) score += 10;

  // Section headings present
  const sectionsFound = SECTION_KEYWORDS.filter((s) => lowerText.includes(s));
  score += Math.min(sectionsFound.length * 6, 30);

  // Bullet points / structured formatting
  const bulletCount = (text.match(/[•\-\u2022]\s/g) || []).length;
  if (bulletCount >= 5) score += 15;
  else if (bulletCount >= 1) score += 8;

  // Action verbs
  const verbHits = ACTION_VERBS.filter((v) => lowerText.includes(v)).length;
  score += Math.min(verbHits * 2, 15);

  // Quantifiable achievements (numbers/%)
  const numberHits = (text.match(/\d+%|\d+\+|\$\d+/g) || []).length;
  score += Math.min(numberHits * 3, 15);

  // Ideal word count range
  if (wordCount >= 250 && wordCount <= 900) score += 15;
  else if (wordCount >= 150) score += 8;

  return Math.min(Math.round(score), 100);
}

// ---- Overall Resume Quality Score ----
function calculateResumeScore(lowerText, wordCount, skillsFound, atsScore) {
  let score = atsScore * 0.5;

  // Skill diversity
  score += Math.min(skillsFound.length * 3, 25);

  // Length appropriateness
  if (wordCount >= 300 && wordCount <= 800) score += 15;
  else if (wordCount >= 150) score += 8;

  // Section completeness
  const hasEducation = lowerText.includes("education");
  const hasExperience = lowerText.includes("experience") || lowerText.includes("project");
  if (hasEducation) score += 5;
  if (hasExperience) score += 5;

  return Math.min(Math.round(score), 100);
}

// ---- Interview Readiness ----
function calculateInterviewReadiness(lowerText, role, skillsFound) {
  const roleKeywords = getRoleKeywords(role);
  const matched = roleKeywords.filter((k) => lowerText.includes(k));
  const matchRatio = roleKeywords.length ? matched.length / roleKeywords.length : 0;

  let score = matchRatio * 55;

  if (lowerText.includes("project")) score += 15;
  if (lowerText.includes("experience")) score += 10;
  if ((lowerText.match(/\d+%|\d+\+/g) || []).length > 0) score += 10;
  if (skillsFound.length >= 6) score += 10;

  return Math.min(Math.round(score), 100);
}

// ---- Resume Level ----
function getResumeLevel(lowerText) {
  const yearsMatch = lowerText.match(/(\d+)\+?\s*years?/);
  const years = yearsMatch ? parseInt(yearsMatch[1], 10) : 0;

  const seniorSignals = ["senior", "lead", "manager", "architect", "head of"];
  const hasSeniorSignal = seniorSignals.some((s) => lowerText.includes(s));

  if (hasSeniorSignal || years >= 6) return "Expert";
  if (years >= 3) return "Advanced";
  if (years >= 1 || lowerText.includes("intern") || lowerText.includes("project")) return "Intermediate";
  return "Beginner";
}

// ---- Missing keywords (role-based) ----
function getMissingKeywords(role, lowerText) {
  const roleKeywords = getRoleKeywords(role);
  return roleKeywords.filter((k) => !lowerText.includes(k));
}

function getRoleKeywords(role) {
  const key = role.trim().toLowerCase();
  for (const roleName in ROLE_KEYWORD_MAP) {
    if (key.includes(roleName) || roleName.includes(key)) {
      return ROLE_KEYWORD_MAP[roleName];
    }
  }
  return DEFAULT_ROLE_KEYWORDS;
}

// ---- Strengths ----
function generateStrengths(lowerText, skillsFound, atsScore, wordCount) {
  const strengths = [];

  if (skillsFound.length >= 6) strengths.push("Strong and diverse technical skill set.");
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(lowerText)) strengths.push("Contact information is clearly present.");
  if ((lowerText.match(/\d+%|\d+\+/g) || []).length > 0) strengths.push("Includes quantifiable achievements (numbers/percentages).");
  if (lowerText.includes("project")) strengths.push("Demonstrates practical experience through projects.");
  if (atsScore >= 70) strengths.push("Resume format is largely ATS-friendly.");
  if (wordCount >= 250 && wordCount <= 900) strengths.push("Resume length is well balanced.");
  if (ACTION_VERBS.some((v) => lowerText.includes(v))) strengths.push("Uses strong action verbs to describe experience.");

  if (strengths.length === 0) strengths.push("Resume has a basic structure in place to build on.");
  return strengths;
}

// ---- Suggestions ----
function generateSuggestions(lowerText, skillsFound, missingKeywords, wordCount) {
  const suggestions = [];

  if (!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(lowerText)) suggestions.push("Add a clear email address for recruiters to reach you.");
  if (!/(\+?\d[\d\s-]{8,}\d)/.test(lowerText)) suggestions.push("Include a phone number in your contact section.");
  if (skillsFound.length < 5) suggestions.push("List more relevant technical and soft skills.");
  if ((lowerText.match(/\d+%|\d+\+/g) || []).length === 0) suggestions.push("Add quantifiable results (e.g., 'improved performance by 30%').");
  if (!lowerText.includes("project")) suggestions.push("Add a Projects section to showcase practical work.");
  if (wordCount < 200) suggestions.push("Your resume looks short — add more detail about your experience.");
  if (wordCount > 1000) suggestions.push("Your resume is quite long — consider trimming to 1-2 pages.");
  if (missingKeywords.length > 0) {
    suggestions.push(`Consider adding these role-relevant keywords: ${missingKeywords.slice(0, 5).join(", ")}.`);
  }
  if (!ACTION_VERBS.some((v) => lowerText.includes(v))) suggestions.push("Start bullet points with strong action verbs like 'developed', 'led', 'built'.");

  if (suggestions.length === 0) suggestions.push("Great job! Your resume covers the essentials well.");
  return suggestions;
}

// ---- Summary text ----
function generateSummary(role, level, skillsFound, wordCount) {
  const topSkills = skillsFound.slice(0, 5).join(", ") || "a few core skills";
  return `This resume reflects a ${level.toLowerCase()}-level profile targeting the ${role} role, spanning ${wordCount} words. Key strengths include ${topSkills}. The analysis below breaks down ATS compatibility, interview readiness, and areas to improve.`;
}

// ---- Recommendation text ----
function generateRecommendation(overall, role) {
  if (overall >= 80) {
    return `Excellent! This resume is well-optimized for a ${role} role. Minor tweaks could push it even closer to perfect.`;
  } else if (overall >= 60) {
    return `Good foundation for a ${role} role. Addressing the suggestions above will meaningfully boost your chances of getting shortlisted.`;
  } else if (overall >= 40) {
    return `This resume needs moderate improvements to be competitive for a ${role} role. Focus on ATS formatting and adding measurable achievements.`;
  }
  return `This resume needs significant rework to be competitive for a ${role} role. Start with the core sections: contact info, skills, experience, and quantifiable results.`;
}

// ================= RENDER RESULTS =================
function renderAnalysis(analysis, role, fileName) {
  overallScoreEl.textContent = analysis.overall + "%";
  atsScoreEl.textContent = analysis.atsScore + "%";
  interviewScoreEl.textContent = analysis.interviewScore + "%";
  resumeLevelEl.textContent = analysis.level;

  resumeScoreEl.textContent = analysis.resumeScore;
  atsResultEl.textContent = analysis.atsScore;
  interviewResultEl.textContent = analysis.interviewScore;
  levelEl.textContent = analysis.level;

  summaryEl.textContent = analysis.summary;
  recommendationEl.textContent = analysis.recommendation;

  renderTags(skillsContainer, analysis.skillsFound, "No specific skills detected.");
  renderTags(keywordsContainer, analysis.missingKeywords, "No missing keywords — great match!");

  renderList(strengthsEl, analysis.strengths);
  renderList(suggestionsEl, analysis.suggestions);
}

function renderTags(container, items, emptyText) {
  container.innerHTML = "";
  if (!items || items.length === 0) {
    container.innerHTML = `<p>${emptyText}</p>`;
    return;
  }
  items.forEach((item) => {
    const span = document.createElement("span");
    span.className = "skill";
    span.textContent = item;
    container.appendChild(span);
  });
}

function renderList(container, items) {
  container.innerHTML = "";
  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    container.appendChild(li);
  });
}

// ================= JD COMPARISON =================
compareBtn.addEventListener("click", async () => {
  hideError();

  if (!resumeText) {
    showError("Please analyze a resume first.");
    return;
  }

  const jdTextRaw = jobDescription.value.trim();
  if (!jdTextRaw) {
    showError("Please paste a job description to compare.");
    return;
  }

  compareBtn.disabled = true;
  compareBtn.textContent = "Comparing...";

  try {
    const isKeySet = typeof GEMINI_API_KEY !== "undefined" &&
      GEMINI_API_KEY &&
      GEMINI_API_KEY !== "YOUR_GEMINI_API_KEY_HERE";

    let matched = [];
    let missing = [];

    if (isKeySet) {
      try {
        const result = await compareWithGemini(resumeText, jdTextRaw);
        matched = result.matchedSkills || [];
        missing = result.missingSkills || [];
      } catch (err) {
        console.error("Gemini comparison failed, using local matching:", err);
        ({ matched, missing } = compareLocal(resumeText, jdTextRaw));
      }
    } else {
      ({ matched, missing } = compareLocal(resumeText, jdTextRaw));
    }

    renderTags(matchedSkillsEl, matched, "No overlapping skills found.");
    renderTags(missingSkillsEl, missing, "Your resume covers all key skills in this JD!");
  } finally {
    compareBtn.disabled = false;
    compareBtn.textContent = "Compare Resume";
  }
});

async function compareWithGemini(resumeTextFull, jdText) {
  const prompt = `
Compare the resume below against the job description below.
Return ONLY a valid JSON object (no markdown) with EXACTLY this shape:
{
  "matchedSkills": string[] (skills/keywords present in BOTH the resume and job description, max 15),
  "missingSkills": string[] (important skills/keywords in the job description that are MISSING from the resume, max 15)
}

Resume:
"""
${resumeTextFull.slice(0, 8000)}
"""

Job Description:
"""
${jdText.slice(0, 4000)}
"""
`.trim();

  return await callGemini(prompt);
}

function compareLocal(resumeTextFull, jdText) {
  const resumeSkills = extractSkills(resumeTextFull.toLowerCase());
  const jdSkills = extractSkills(jdText.toLowerCase());

  const matched = jdSkills.filter((s) => resumeSkills.includes(s));
  const missing = jdSkills.filter((s) => !resumeSkills.includes(s));

  return { matched, missing };
}

// ================= HISTORY (localStorage) =================
function saveToHistory(analysis, role, fileName) {
  const history = JSON.parse(localStorage.getItem("careerpilot_history") || "[]");

  history.unshift({
    fileName,
    role,
    overall: analysis.overall,
    ats: analysis.atsScore,
    interview: analysis.interviewScore,
    level: analysis.level,
    date: new Date().toLocaleString()
  });

  localStorage.setItem("careerpilot_history", JSON.stringify(history.slice(0, 10)));
}

function renderHistory() {
  const history = JSON.parse(localStorage.getItem("careerpilot_history") || "[]");

  if (history.length === 0) {
    historyEl.innerHTML = "No analysis yet.";
    return;
  }

  historyEl.innerHTML = "";
  history.forEach((h) => {
    const div = document.createElement("div");
    div.className = "history-item";
    div.innerHTML = `
      <strong>${h.fileName}</strong> — ${h.role}<br>
      Overall: ${h.overall}% | ATS: ${h.ats}% | Interview: ${h.interview}% | Level: ${h.level}<br>
      <small>${h.date}</small>
    `;
    historyEl.appendChild(div);
  });
}

// ================= DOWNLOAD REPORT =================
downloadBtn.addEventListener("click", () => {
  if (!lastAnalysis) {
    showError("Please analyze a resume first.");
    return;
  }

  const a = lastAnalysis;
  const report = `
CAREERPILOT AI - RESUME ANALYSIS REPORT
========================================
File: ${resumeFile ? resumeFile.name : "N/A"}
Target Role: ${roleInput.value || "N/A"}
Date: ${new Date().toLocaleString()}

SCORES
------
Overall Score: ${a.overall}%
ATS Score: ${a.atsScore}%
Interview Readiness: ${a.interviewScore}%
Resume Level: ${a.level}

SUMMARY
-------
${a.summary}

SKILLS FOUND
------------
${a.skillsFound.join(", ") || "None detected"}

MISSING KEYWORDS
-----------------
${a.missingKeywords.join(", ") || "None"}

STRENGTHS
---------
${a.strengths.map((s) => "- " + s).join("\n")}

SUGGESTIONS
-----------
${a.suggestions.map((s) => "- " + s).join("\n")}

RECOMMENDATION
--------------
${a.recommendation}
`.trim();

  const blob = new Blob([report], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "CareerPilot_Report.txt";
  link.click();
  URL.revokeObjectURL(url);
});

// ================= RESET =================
resetBtn.addEventListener("click", () => {
  resumeInput.value = "";
  roleInput.value = "";
  jobDescription.value = "";
  resumeFile = null;
  resumeText = "";
  lastAnalysis = null;

  fileNameEl.textContent = "No file selected";
  resumeName.textContent = "--";
  resumeSize.textContent = "--";
  resumeType.textContent = "PDF";
  aiStatus.textContent = "Waiting for Resume...";

  overallScoreEl.textContent = "0%";
  atsScoreEl.textContent = "0%";
  interviewScoreEl.textContent = "0%";
  resumeLevelEl.textContent = "--";

  resultSection.classList.add("hidden");
  hideError();
});

// ================= HELPERS =================
function showLoading(state) {
  loading.classList.toggle("hidden", !state);
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}

function hideError() {
  errorBox.classList.add("hidden");
}

// ================= INIT =================
renderHistory();
