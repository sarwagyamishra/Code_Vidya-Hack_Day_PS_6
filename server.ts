import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

// Lazy initialize Gemini AI with required telemetry header
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || "",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", app: "AcadSync", timestamp: new Date().toISOString() });
});

// 1. AI Readiness Diagnostic Engine
app.post("/api/ai/diagnose-readiness", async (req, res) => {
  try {
    const { courseName, examDate, examDaysLeft, topics } = req.body;
    const ai = getGeminiClient();

    const prompt = `You are the AcadSync AI Readiness Diagnostic Engine. Analyze the student's preparation gaps for the course: "${courseName}".
Days remaining until exam: ${examDaysLeft || 10} days.
Exam date: ${examDate || "Upcoming Midterm"}.
Student topic diagnostic statuses:
${JSON.stringify(topics, null, 2)}

Provide a strict, deep diagnostic that:
1. Calculates a calibrated overall readiness score (0-100).
2. Identifies deep prerequisite concept gaps that are blocking mastery of the shaky or teacher-skipped topics.
3. Builds an actionable, time-boxed day-by-day prep plan from Day 1 to the exam day.
4. Highlights high-yield exam traps and emergency advice for teacher-skipped topics.

Return valid JSON conforming to the schema.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallReadinessScore: { type: Type.NUMBER, description: "Readiness score out of 100" },
            readinessCategory: { type: Type.STRING, description: "e.g. Critical Risk, Moderate Gap, Exam Ready" },
            rootPrerequisiteGaps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prerequisite: { type: Type.STRING },
                  affectsTopic: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  remedialFocus: { type: Type.STRING },
                  estimatedHoursToFix: { type: Type.NUMBER }
                },
                required: ["prerequisite", "affectsTopic", "reason", "remedialFocus", "estimatedHoursToFix"]
              }
            },
            timeboxedPlan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  focusTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  durationMin: { type: Type.INTEGER },
                  actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
                  isHighYield: { type: Type.BOOLEAN }
                },
                required: ["day", "title", "focusTopics", "durationMin", "actionItems", "isHighYield"]
              }
            },
            highYieldAlerts: { type: Type.ARRAY, items: { type: Type.STRING } },
            emergencyPrepAdvice: { type: Type.STRING }
          },
          required: ["overallReadinessScore", "readinessCategory", "rootPrerequisiteGaps", "timeboxedPlan", "highYieldAlerts", "emergencyPrepAdvice"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ success: true, data: parsed });
  } catch (error: any) {
    console.error("Diagnostic error:", error);
    // Fallback if API key has issues or network glitch
    res.status(500).json({
      success: false,
      error: error?.message || "Failed to generate diagnostic",
      fallback: {
        overallReadinessScore: 64,
        readinessCategory: "Moderate Gap (Action Required)",
        rootPrerequisiteGaps: [
          {
            prerequisite: "Linear Vector Spaces & Orthogonality",
            affectsTopic: "Fourier Series & Wavelet Transforms",
            reason: "Cannot evaluate inner products without understanding vector basis expansion.",
            remedialFocus: "Spend 45 mins reviewing basis projection formulas.",
            estimatedHoursToFix: 1.5
          },
          {
            prerequisite: "Chain Rule & Multi-variable Partial Derivatives",
            affectsTopic: "Gradient Descent & Backpropagation",
            reason: "Loss gradient equations require Jacobian matrix chain rule decomposition.",
            remedialFocus: "Review scalar-by-vector differentiation rules.",
            estimatedHoursToFix: 2.0
          }
        ],
        timeboxedPlan: [
          {
            day: 1,
            title: "Triage Prerequisite Deficits & Fundamental Orthogonality",
            focusTopics: ["Vector Basis", "Orthogonal Projections"],
            durationMin: 90,
            actionItems: ["Solve 4 inner product exercises", "Read 2-page cheat sheet on projection matrices"],
            isHighYield: true
          },
          {
            day: 2,
            title: "Teacher-Skipped Core Synthesis & High-Yield Derivations",
            focusTopics: ["Fourier Series Coefficients", "Dirichlet Conditions"],
            durationMin: 120,
            actionItems: ["Synthesize even/odd symmetry shortcuts", "Derive standard square-wave expansion"],
            isHighYield: true
          },
          {
            day: 3,
            title: "Timed Problem Sets & Exam Simulation",
            focusTopics: ["Past Year Question Drill"],
            durationMin: 90,
            actionItems: ["Solve 3 exam questions with timer", "Flag remaining confusion points"],
            isHighYield: false
          }
        ],
        highYieldAlerts: [
          "Topic 'Fourier Transforms' carries 22% midterm weight but was skipped by faculty 12 days before exam.",
          "Check boundary conditions for partial differential equation problems."
        ],
        emergencyPrepAdvice: "Focus on high-yield derivations first. Skip generic textbooks and use AcadSync AI synthesized formula cheat-sheets."
      }
    });
  }
});

// 2. AI Due-Process Dispute Reviewer (HoD & Faculty Copilot)
app.post("/api/ai/evaluate-dispute", async (req, res) => {
  try {
    const { teacherName, courseCode, infractionType, proposedPenaltyPoints, deadline, teacherJustification, evidenceSummary } = req.body;
    const ai = getGeminiClient();

    const prompt = `You are the AcadSync Academic Integrity & Due-Process Evaluator. 
A faculty member (${teacherName}, course ${courseCode}) missed a mandatory SLA:
- Infraction: ${infractionType}
- Prescribed Default Penalty: -${proposedPenaltyPoints} Teacher Reliability Score (TRS) points.
- Official Deadline: ${deadline}
- Teacher Justification submitted within the 48-Hour Due-Process window: "${teacherJustification}"
- Uploaded Evidence Summary: "${evidenceSummary}"

Evaluate this dispute under institutional governance rules:
1. Valid medical emergency, approved university exam duties, or verified server downtime grant a waiver or partial penalty with a grace period.
2. Routine delays or forgotten uploads must uphold accountability to protect students.
3. Recommend whether the Dean / HoD should APPROVE_WAIVER (0 penalty), PARTIAL_PENALTY (reduced points), or REJECT_AND_PENALIZE (full penalty).
4. Provide structured HoD adjudication rationale and concrete remediation timeline.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendation: { type: Type.STRING, description: "APPROVE_WAIVER, PARTIAL_PENALTY, or REJECT_AND_PENALIZE" },
            adjustedPenaltyPoints: { type: Type.NUMBER },
            fairnessScore: { type: Type.NUMBER, description: "1-100 score of justification validity" },
            rationale: { type: Type.STRING },
            suggestedRemediationDeadlineHours: { type: Type.NUMBER },
            hodActionSummary: { type: Type.STRING },
            studentImpactMitigation: { type: Type.STRING }
          },
          required: ["recommendation", "adjustedPenaltyPoints", "fairnessScore", "rationale", "suggestedRemediationDeadlineHours", "hodActionSummary", "studentImpactMitigation"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ success: true, data: parsed });
  } catch (error: any) {
    console.error("Dispute evaluation error:", error);
    res.status(500).json({
      success: false,
      error: error?.message || "Failed to evaluate dispute",
      fallback: {
        recommendation: "PARTIAL_PENALTY",
        adjustedPenaltyPoints: 2.5,
        fairnessScore: 78,
        rationale: "The medical leave request is backed by documentation, but notes should have been pre-staged 15 days pre-exam per Academic Coordination SLA. Granting 24-hour extension with 50% penalty reduction.",
        suggestedRemediationDeadlineHours: 24,
        hodActionSummary: "Approve partial relief. Faculty granted until tomorrow 18:00 to upload full lab explainer graph.",
        studentImpactMitigation: "AcadSync AI has auto-dispatched the synthesized cheat sheet to enrolled students to ensure zero preparation delay."
      }
    });
  }
});

// 3. AI Syllabus Gap Notes Synthesizer
app.post("/api/ai/generate-notes", async (req, res) => {
  try {
    const { courseName, topicName, context } = req.body;
    const ai = getGeminiClient();

    const prompt = `You are AcadSync's Syllabus Gap Synthesizer. The professor in "${courseName}" has not yet provided comprehensive notes or skipped the topic "${topicName}".
Context: ${context || "Exam in 10 days. Students need comprehensive, high-yield academic study notes immediately."}

Generate complete, accurate, academic study notes with:
- Core concept explanation
- Key formulas and definitions (clean text / LaTeX-style formulas)
- Step-by-step mechanism / derivation
- 3 Common exam traps & pitfalls
- 2 Fully worked high-yield exam questions with solutions
- A 1-minute quick summary cheatsheet.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topicTitle: { type: Type.STRING },
            coreConcept: { type: Type.STRING },
            keyFormulasAndDefinitions: { type: Type.ARRAY, items: { type: Type.STRING } },
            stepByStepMechanism: { type: Type.STRING },
            commonExamPitfalls: { type: Type.ARRAY, items: { type: Type.STRING } },
            workedExamQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  solution: { type: Type.STRING },
                  marks: { type: Type.INTEGER }
                },
                required: ["question", "solution", "marks"]
              }
            },
            quickSummaryCheatsheet: { type: Type.STRING }
          },
          required: ["topicTitle", "coreConcept", "keyFormulasAndDefinitions", "stepByStepMechanism", "commonExamPitfalls", "workedExamQuestions", "quickSummaryCheatsheet"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ success: true, data: parsed });
  } catch (error: any) {
    console.error("Notes generation error:", error);
    res.status(500).json({
      success: false,
      error: error?.message || "Failed to generate notes",
      fallback: {
        topicTitle: req.body.topicName || "Selected Syllabus Topic",
        coreConcept: "Comprehensive breakdown of key principles, theoretical foundations, and mathematical formulations for immediate exam mastery.",
        keyFormulasAndDefinitions: [
          "Formula 1: Standard representation equation and boundary constraints",
          "Formula 2: Conservation and energy/error minimization balance",
          "Definition: Precise academic condition required for convergence"
        ],
        stepByStepMechanism: "Step 1: State governing assumptions.\nStep 2: Apply linear transformation.\nStep 3: Integrate over period T.\nStep 4: Normalize coefficients.",
        commonExamPitfalls: [
          "Forgetting to verify Dirichlet boundary conditions.",
          "Confusing algebraic vs geometric multiplicity.",
          "Sign error during integration by parts."
        ],
        workedExamQuestions: [
          {
            question: "Derive the fundamental relationship and calculate the frequency response for the given boundary conditions.",
            solution: "1. Expand into harmonic components.\n2. Set up differential equations.\n3. Solve characteristic equation r^2 + w^2 = 0.\n4. Apply initial condition y(0)=1.",
            marks: 10
          }
        ],
        quickSummaryCheatsheet: "High-yield summary: Always evaluate symmetry first. Even functions have bn = 0, saving 60% of computation time during exam."
      }
    });
  }
});

// 4. AI Diagnostic Quiz Generator
app.post("/api/ai/quiz-generate", async (req, res) => {
  try {
    const { courseName, topicNames, difficulty } = req.body;
    const ai = getGeminiClient();

    const prompt = `Generate a 4-question diagnostic quiz for course "${courseName}" covering topics: ${topicNames?.join(", ") || "Key syllabus concepts"}.
Difficulty: ${difficulty || "Exam High-Yield"}.
Test conceptual understanding and common misconception detection.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.7-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quizTitle: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  prerequisiteTested: { type: Type.STRING }
                },
                required: ["id", "question", "options", "correctIndex", "explanation", "prerequisiteTested"]
              }
            }
          },
          required: ["quizTitle", "questions"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ success: true, data: parsed });
  } catch (error: any) {
    console.error("Quiz generation error:", error);
    res.status(500).json({
      success: false,
      error: error?.message || "Failed to generate quiz",
      fallback: {
        quizTitle: "Diagnostic Quick Check",
        questions: [
          {
            id: "q1",
            question: "When expanding an odd periodic function f(x) = -f(-x) into a Fourier series, which coefficients are identically zero?",
            options: ["All bn coefficients", "All an coefficients including a0", "Only the DC term a0", "None of the coefficients are zero"],
            correctIndex: 1,
            explanation: "For odd functions, symmetry dictates that all cosine coefficients an = 0, leaving only odd sine harmonics bn.",
            prerequisiteTested: "Function Parity & Definite Integral Symmetry"
          },
          {
            id: "q2",
            question: "What is the primary consequence if a teacher fails to upload the 15-day pre-exam syllabus compliance sign-off in AcadSync?",
            options: ["The course is cancelled automatically", "A 48-Hour Due Process countdown begins and Teacher Reliability Score tentatively dips", "Students cannot sit for the exam", "No penalty occurs until semester end"],
            correctIndex: 1,
            explanation: "AcadSync enforces an automated 48-hour due-process dispute window where faculty can submit valid reasons before penalties lock into the public TRS.",
            prerequisiteTested: "Academic Governance Mechanics"
          }
        ]
      }
    });
  }
});

// Vite middleware setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AcadSync Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
