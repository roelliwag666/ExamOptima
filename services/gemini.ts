import { GoogleGenAI } from "@google/genai";
import { ScheduleResult, Exam, TimeSlot } from '../types';

export const analyzeScheduleWithAI = async (
  result: ScheduleResult,
  exams: Exam[],
  slots: TimeSlot[]
): Promise<string> => {
  if (!process.env.API_KEY) {
    return "API Key not found. Please configure the environment.";
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Prepare a summary for the prompt to keep tokens low
  const summaryData = {
    totalExams: result.stats.totalExams,
    successRate: `${result.stats.assignedCount}/${result.stats.totalExams}`,
    unassigned: result.unassigned.map(id => exams.find(e => e.id === id)?.courseCode),
    conflicts: result.conflicts,
    sampleAssignments: result.assignments.slice(0, 15).map(a => {
      const e = exams.find(ex => ex.id === a.examId);
      const s = slots.find(sl => sl.id === a.slotId);
      return `${e?.courseCode} (${e?.cohort} yr) on ${s?.day} ${s?.time}`;
    })
  };

  const prompt = `
    You are an expert academic scheduler. Analyze the following exam schedule summary JSON.
    Provide a professional, concise report in markdown format.
    
    Include:
    1. Overall Assessment (Efficiency, Success Rate).
    2. Critical Issues (Unassigned exams, specific conflicts).
    3. Suggestions for improvement (e.g., extend hours, add rooms).
    4. A reassuring closing.

    Data: ${JSON.stringify(summaryData)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return "Failed to generate analysis. Please try again.";
  }
};
