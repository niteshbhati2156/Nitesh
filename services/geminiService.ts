import { GoogleGenAI, Type } from "@google/genai";
import { ResumeData, AIResponseSchema } from '../types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Helper to convert file to base64
export const fileToGenerativePart = async (file: File): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove data url prefix (e.g. "data:image/jpeg;base64,")
      const base64Data = base64String.split(',')[1];
      resolve({
        inlineData: {
          data: base64Data,
          mimeType: file.type
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const extractResumeData = async (file: File): Promise<Partial<ResumeData>> => {
  try {
    const filePart = await fileToGenerativePart(file);
    
    // We use gemini-3-flash-preview for fast multimodal extraction
    const model = "gemini-3-flash-preview";
    
    const prompt = `
      You are an expert Resume Parser. 
      Analyze the attached resume document image/PDF.
      Extract the following information into a strictly structured JSON format:
      - fullName
      - email
      - phone
      - location
      - website (or linkedin url)
      - summary (professional objective or summary)
      - skills (array of strings)
      - experience (array of objects with company, role, startDate, endDate, description)
      - projects (array of objects with name, role, technologies, link, description)
      - education (array of objects with institution, degree, year)

      If a field is missing, return an empty string or empty array. 
      Format dates as "MMM YYYY" or "Present".
    `;

    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [filePart, { text: prompt }]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullName: { type: Type.STRING },
            email: { type: Type.STRING },
            phone: { type: Type.STRING },
            location: { type: Type.STRING },
            website: { type: Type.STRING },
            summary: { type: Type.STRING },
            skills: { type: Type.ARRAY, items: { type: Type.STRING } },
            experience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  company: { type: Type.STRING },
                  role: { type: Type.STRING },
                  startDate: { type: Type.STRING },
                  endDate: { type: Type.STRING },
                  description: { type: Type.STRING },
                }
              }
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  technologies: { type: Type.STRING },
                  link: { type: Type.STRING },
                  description: { type: Type.STRING },
                }
              }
            },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  institution: { type: Type.STRING },
                  degree: { type: Type.STRING },
                  year: { type: Type.STRING },
                }
              }
            }
          }
        }
      }
    });

    if (response.text) {
      const json: AIResponseSchema = JSON.parse(response.text);
      
      // Map to internal ResumeData structure with IDs
      const mappedData: Partial<ResumeData> = {
        fullName: json.fullName || "",
        email: json.email || "",
        phone: json.phone || "",
        location: json.location || "",
        website: json.website || "",
        summary: json.summary || "",
        skills: json.skills || [],
        experience: json.experience?.map((exp, idx) => ({
          id: `ai-exp-${idx}`,
          company: exp.company || "",
          role: exp.role || "",
          startDate: exp.startDate || "",
          endDate: exp.endDate || "",
          description: exp.description || ""
        })) || [],
        projects: json.projects?.map((proj, idx) => ({
          id: `ai-proj-${idx}`,
          name: proj.name || "",
          role: proj.role || "",
          technologies: proj.technologies || "",
          link: proj.link || "",
          description: proj.description || ""
        })) || [],
        education: json.education?.map((edu, idx) => ({
          id: `ai-edu-${idx}`,
          institution: edu.institution || "",
          degree: edu.degree || "",
          year: edu.year || ""
        })) || []
      };
      
      return mappedData;
    }
    throw new Error("No data returned from AI");

  } catch (error) {
    console.error("Error extracting resume data:", error);
    throw error;
  }
};

export const generateSuggestions = async (
  section: 'summary' | 'skills' | 'experience' | 'project',
  currentData: ResumeData,
  context?: any
): Promise<string[]> => {
  try {
    const model = "gemini-3-flash-preview";
    
    let prompt = "";
    
    if (section === 'summary') {
      const target = context?.targetRole ? `Target Role/Goal: ${context.targetRole}` : `Current Role: ${currentData.experience[0]?.role || "Professional"}`;
      prompt = `
        Generate 3 professional, punchy, and distinct resume objective statements (Summaries).
        ${target}
        My Key Skills: ${currentData.skills.join(", ")}
        My Experience Summary: ${currentData.experience.map(e => `${e.role} at ${e.company}`).join("; ")}
        
        The objective should highlight career goals and relevant expertise.
        Return strictly a JSON array of strings.
      `;
    } else if (section === 'skills') {
      const experienceContext = currentData.experience.map(e => `${e.role}: ${e.description}`).join("\n");
      const projectContext = currentData.projects.map(p => `${p.name} (${p.technologies}): ${p.description}`).join("\n");
      prompt = `
        Analyze the following resume context and suggest 15 relevant technical and soft skills.
        
        Professional Summary: ${currentData.summary}
        Experience:
        ${experienceContext}
        Projects:
        ${projectContext}
        
        Return strictly a JSON array of strings.
      `;
    } else if (section === 'experience') {
       prompt = `
        Rewrite and improve the following experience description for a resume to make it more impactful.
        
        Guidelines:
        1. Use strong ACTION VERBS (e.g., spearheaded, engineered, optimized, orchestrated).
        2. Focus on QUANTIFIABLE ACHIEVEMENTS and metrics (e.g., "increased revenue by 20%", "reduced latency by 50ms").
        3. Use the STAR method (Situation, Task, Action, Result) structure implicitly.
        4. Be concise and professional.

        Original Description/Draft: "${context}"
        
        Provide 3 distinct professional variations.
        Return strictly a JSON array of strings.
      `;
    } else if (section === 'project') {
      const { name, role, technologies, userNotes } = context || {};
      prompt = `
        Write 3 concise, accomplishment-oriented project descriptions for a resume.
        Project Name: ${name}
        My Role: ${role}
        Technologies Used: ${technologies}
        Context/Notes: ${userNotes}
        
        Focus on what was built, the tools used, and the impact/outcome.
        Return strictly a JSON array of strings.
      `;
    }

    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text);
    }
    return [];

  } catch (error) {
    console.error("Error generating suggestions:", error);
    return ["Could not generate suggestions at this time."];
  }
};