import React, { useState, useRef, useEffect } from 'react';
import { 
  FileText, 
  Upload as UploadIcon, 
  CheckCircle, 
  User, 
  Wand2, 
  Plus, 
  Trash2, 
  Download, 
  ArrowLeft,
  Loader2,
  Edit2,
  MapPin,
  Mail,
  Phone,
  Globe,
  Briefcase,
  Code,
  GraduationCap,
  Sparkles
} from 'lucide-react';
import { AppState, ResumeData, UserProfile } from './types';
import { extractResumeData, generateSuggestions } from './services/geminiService';

// --- Constants ---
const MAX_FILE_SIZE_MB = 5;
const ALLOWED_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'image/png', 'image/jpeg', 'image/jpg'];

// --- Helper Components ---

const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'outline' | 'ghost' }> = ({ 
  children, className = '', variant = 'primary', ...props 
}) => {
  const baseStyle = "inline-flex items-center justify-center rounded-lg px-4 py-2 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";
  
  const variants = {
    primary: "bg-primary-600 text-white hover:bg-primary-700 shadow-sm",
    secondary: "bg-slate-800 text-white hover:bg-slate-900",
    outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  };

  return (
    <button className={`${baseStyle} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};

const InputGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="mb-4">
    <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
    {children}
  </div>
);

// --- Main App Component ---

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.LOGIN);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  
  // Resume State
  const [resumeData, setResumeData] = useState<ResumeData>({
    fullName: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    summary: '',
    skills: [],
    experience: [],
    projects: [],
    education: []
  });

  // Suggestion Modal State
  const [suggestionModal, setSuggestionModal] = useState<{
    isOpen: boolean;
    type: 'summary' | 'skills' | 'experience' | 'project';
    contextData?: any; // To store project details or experience text
    status: 'idle' | 'loading' | 'success';
    results: string[];
    userInput: string; // To capture specific goal or notes
  }>({
    isOpen: false,
    type: 'summary',
    status: 'idle',
    results: [],
    userInput: ''
  });

  // --- Handlers ---

  const handleLogin = () => {
    setIsLoading(true);
    // Simulate Google Login Delay
    setTimeout(() => {
      const mockUser: UserProfile = {
        uid: '12345',
        displayName: 'Alex Morgan',
        email: 'alex.morgan@example.com',
        photoURL: 'https://picsum.photos/100/100'
      };
      setUser(mockUser);
      // Auto-fill basic info from "Google"
      setResumeData(prev => ({
        ...prev,
        fullName: mockUser.displayName,
        email: mockUser.email
      }));
      setIsLoading(false);
      setAppState(AppState.UPLOAD);
    }, 1500);
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`File size exceeds ${MAX_FILE_SIZE_MB}MB limit.`);
      return;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Unsupported file type. Please upload PDF, DOCX, or Image.");
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const extractedData = await extractResumeData(file);
      
      setResumeData(prev => ({
        ...prev,
        ...extractedData,
        // Keep Google login data if extraction failed for those fields
        fullName: extractedData.fullName || prev.fullName,
        email: extractedData.email || prev.email,
        projects: extractedData.projects || []
      }));
      
      setAppState(AppState.EDITOR);
    } catch (err) {
      setError("Failed to analyze document. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const onDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const openSuggestionModal = (type: 'summary' | 'skills' | 'experience' | 'project', contextData?: any) => {
    let initialInput = '';
    
    // Pre-fill input based on type
    if (type === 'experience') {
      initialInput = contextData?.description || '';
    } else if (type === 'project') {
      initialInput = contextData?.description || '';
    }

    setSuggestionModal({ 
      isOpen: true, 
      type, 
      contextData, 
      status: 'idle', 
      results: [],
      userInput: initialInput
    });
  };

  const generateSuggestionsHandler = async () => {
    setSuggestionModal(prev => ({ ...prev, status: 'loading' }));
    
    try {
      let context = suggestionModal.contextData;

      if (suggestionModal.type === 'summary') {
        context = { targetRole: suggestionModal.userInput };
      } else if (suggestionModal.type === 'experience') {
        context = suggestionModal.userInput; // The text to rewrite
      } else if (suggestionModal.type === 'project') {
        context = {
          ...suggestionModal.contextData, // { name, role, technologies }
          userNotes: suggestionModal.userInput // { description notes }
        };
      }

      const suggestions = await generateSuggestions(suggestionModal.type, resumeData, context);
      setSuggestionModal(prev => ({ ...prev, status: 'success', results: suggestions }));
    } catch (e) {
      setSuggestionModal(prev => ({ ...prev, status: 'success', results: ["Failed to generate suggestions."] }));
    }
  };

  const applySuggestion = (text: string) => {
    if (suggestionModal.type === 'summary') {
      setResumeData(prev => ({ ...prev, summary: text }));
    } else if (suggestionModal.type === 'skills') {
      if (!resumeData.skills.includes(text)) {
        setResumeData(prev => ({ ...prev, skills: [...prev.skills, text] }));
      }
    } else if (suggestionModal.type === 'experience' && suggestionModal.contextData?.id) {
       setResumeData(prev => ({
         ...prev,
         experience: prev.experience.map(exp => 
           exp.id === suggestionModal.contextData.id ? { ...exp, description: text } : exp
         )
       }));
    } else if (suggestionModal.type === 'project' && suggestionModal.contextData?.id) {
       setResumeData(prev => ({
         ...prev,
         projects: prev.projects.map(p =>
           p.id === suggestionModal.contextData.id ? { ...p, description: text } : p
         )
       }));
    }
    setSuggestionModal(prev => ({ ...prev, isOpen: false }));
  };

  // --- Views ---

  // 1. Login View
  if (appState === AppState.LOGIN) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center">
          <div className="mx-auto bg-primary-100 w-16 h-16 rounded-full flex items-center justify-center mb-6">
            <FileText className="w-8 h-8 text-primary-600" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">ResumeAI</h1>
          <p className="text-slate-600 mb-8">Create a professional resume in seconds using your existing documents and Google Gemini AI.</p>
          
          <button 
            onClick={handleLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium py-3 px-4 rounded-lg transition-all shadow-sm group"
          >
             {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
               <>
                <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
                <span>Sign in with Google</span>
               </>
             )}
          </button>
          <div className="mt-4 text-xs text-slate-400">
            By continuing, you agree to our Terms of Service.
          </div>
        </div>
      </div>
    );
  }

  // 2. Upload View
  if (appState === AppState.UPLOAD) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 md:p-8">
        <header className="flex justify-between items-center max-w-5xl mx-auto mb-12">
           <div className="flex items-center gap-2 font-bold text-xl text-slate-800">
             <FileText className="text-primary-600" /> ResumeAI
           </div>
           <div className="flex items-center gap-3">
             <img src={user?.photoURL} alt="Profile" className="w-8 h-8 rounded-full border border-slate-200" />
             <span className="text-sm font-medium text-slate-700 hidden md:inline">{user?.displayName}</span>
           </div>
        </header>

        <main className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-slate-900 mb-4">Upload your existing resume</h2>
          <p className="text-slate-600 mb-8">We'll extract your details to give you a head start. PDF, DOCX, or Image (Max 5MB).</p>

          <div 
            className={`border-2 border-dashed rounded-2xl p-12 transition-all ${dragActive ? 'border-primary-500 bg-primary-50' : 'border-slate-300 bg-white'}`}
            onDragEnter={onDrag}
            onDragLeave={onDrag}
            onDragOver={onDrag}
            onDrop={onDrop}
          >
             <div className="flex flex-col items-center">
               <div className="bg-primary-50 p-4 rounded-full mb-4">
                 <UploadIcon className="w-8 h-8 text-primary-600" />
               </div>
               <p className="text-lg font-medium text-slate-800 mb-2">Drag & Drop your file here</p>
               <p className="text-slate-500 mb-6 text-sm">or click to browse</p>
               
               <label className="cursor-pointer">
                 <input 
                    type="file" 
                    className="hidden" 
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                    onChange={(e) => e.target.files && handleFileUpload(e.target.files[0])}
                 />
                 <span className="bg-primary-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-700 transition-colors shadow-md">
                   Select File
                 </span>
               </label>
             </div>
          </div>

          {isLoading && (
            <div className="mt-8 flex flex-col items-center animate-pulse">
              <Loader2 className="w-8 h-8 text-primary-600 animate-spin mb-2" />
              <p className="text-slate-600 font-medium">Analyzing document with Gemini AI...</p>
            </div>
          )}

          {error && (
            <div className="mt-6 p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
              {error}
            </div>
          )}
        </main>
      </div>
    );
  }

  // 3. Editor View
  if (appState === AppState.EDITOR) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
        
        {/* Sidebar / Editor */}
        <div className="w-full md:w-1/2 lg:w-5/12 bg-white border-r border-slate-200 h-screen overflow-y-auto no-print">
          <div className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-slate-200 p-4 flex justify-between items-center">
             <div className="font-bold text-slate-800 flex items-center gap-2">
               <Edit2 className="w-4 h-4" /> Editor
             </div>
             <Button variant="primary" onClick={() => setAppState(AppState.PREVIEW)} className="text-sm">
               Preview & Download
             </Button>
          </div>

          <div className="p-6 space-y-8">
            
            {/* Personal Info */}
            <section>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <User className="w-5 h-5 text-primary-600" /> Personal Details
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputGroup label="Full Name">
                  <input type="text" className="w-full border rounded-md p-2" value={resumeData.fullName} onChange={e => setResumeData({...resumeData, fullName: e.target.value})} />
                </InputGroup>
                <InputGroup label="Email">
                  <input type="email" className="w-full border rounded-md p-2" value={resumeData.email} onChange={e => setResumeData({...resumeData, email: e.target.value})} />
                </InputGroup>
                <InputGroup label="Phone">
                  <input type="text" className="w-full border rounded-md p-2" value={resumeData.phone} onChange={e => setResumeData({...resumeData, phone: e.target.value})} />
                </InputGroup>
                <InputGroup label="Location">
                  <input type="text" className="w-full border rounded-md p-2" value={resumeData.location} onChange={e => setResumeData({...resumeData, location: e.target.value})} />
                </InputGroup>
                <div className="col-span-1 md:col-span-2">
                  <InputGroup label="Website / LinkedIn">
                    <input type="text" className="w-full border rounded-md p-2" value={resumeData.website} onChange={e => setResumeData({...resumeData, website: e.target.value})} />
                  </InputGroup>
                </div>
              </div>
            </section>

            <hr />

            {/* Summary */}
            <section>
              <div className="flex justify-between items-center mb-4">
                 <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                   <Sparkles className="w-5 h-5 text-primary-600" /> Professional Summary
                 </h3>
                 <Button variant="ghost" className="text-xs text-primary-600 bg-primary-50 hover:bg-primary-100" onClick={() => openSuggestionModal('summary')}>
                   <Wand2 className="w-3 h-3 mr-1" /> AI Assistant
                 </Button>
              </div>
              <textarea 
                className="w-full border rounded-md p-3 h-32 text-sm"
                value={resumeData.summary}
                onChange={e => setResumeData({...resumeData, summary: e.target.value})}
                placeholder="Briefly describe your professional background..."
              />
            </section>

            <hr />

            {/* Skills */}
            <section>
              <div className="flex justify-between items-center mb-4">
                 <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                    <Code className="w-5 h-5 text-primary-600" /> Skills
                 </h3>
                 <Button variant="ghost" className="text-xs text-primary-600 bg-primary-50 hover:bg-primary-100" onClick={() => openSuggestionModal('skills')}>
                   <Wand2 className="w-3 h-3 mr-1" /> Suggest Skills
                 </Button>
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                {resumeData.skills.map((skill, idx) => (
                  <span key={idx} className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full text-sm flex items-center gap-1 group">
                    {skill}
                    <button onClick={() => setResumeData(prev => ({...prev, skills: prev.skills.filter((_, i) => i !== idx)}))} className="text-slate-400 hover:text-red-500">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="Add a skill..." 
                  className="flex-1 border rounded-md p-2 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = (e.target as HTMLInputElement).value.trim();
                      if (val) {
                        setResumeData(prev => ({...prev, skills: [...prev.skills, val]}));
                        (e.target as HTMLInputElement).value = '';
                      }
                    }
                  }}
                />
                <Button variant="outline" onClick={() => { /* logic handled in input keydown */ }}>Add</Button>
              </div>
            </section>

            <hr />

            {/* Experience */}
            <section>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-primary-600" /> Experience
              </h3>
              {resumeData.experience.map((exp, idx) => (
                <div key={exp.id} className="bg-slate-50 p-4 rounded-lg mb-4 border border-slate-200 relative">
                  <button 
                    onClick={() => setResumeData(prev => ({...prev, experience: prev.experience.filter((_, i) => i !== idx)}))}
                    className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <input 
                      placeholder="Role Title" 
                      className="border rounded p-2 text-sm font-medium" 
                      value={exp.role} 
                      onChange={e => {
                        const newExp = [...resumeData.experience];
                        newExp[idx].role = e.target.value;
                        setResumeData({...resumeData, experience: newExp});
                      }}
                    />
                    <input 
                      placeholder="Company" 
                      className="border rounded p-2 text-sm" 
                      value={exp.company} 
                      onChange={e => {
                        const newExp = [...resumeData.experience];
                        newExp[idx].company = e.target.value;
                        setResumeData({...resumeData, experience: newExp});
                      }}
                    />
                    <input 
                      placeholder="Start Date" 
                      className="border rounded p-2 text-sm" 
                      value={exp.startDate} 
                      onChange={e => {
                        const newExp = [...resumeData.experience];
                        newExp[idx].startDate = e.target.value;
                        setResumeData({...resumeData, experience: newExp});
                      }}
                    />
                    <input 
                      placeholder="End Date" 
                      className="border rounded p-2 text-sm" 
                      value={exp.endDate} 
                      onChange={e => {
                        const newExp = [...resumeData.experience];
                        newExp[idx].endDate = e.target.value;
                        setResumeData({...resumeData, experience: newExp});
                      }}
                    />
                  </div>
                  <div className="relative">
                     <textarea 
                        placeholder="Description..." 
                        className="w-full border rounded p-2 text-sm h-24"
                        value={exp.description}
                        onChange={e => {
                          const newExp = [...resumeData.experience];
                          newExp[idx].description = e.target.value;
                          setResumeData({...resumeData, experience: newExp});
                        }}
                     />
                     <button 
                        onClick={() => openSuggestionModal('experience', { id: exp.id, description: exp.description })}
                        className="absolute bottom-2 right-2 text-xs bg-primary-100 text-primary-700 px-2 py-1 rounded hover:bg-primary-200 flex items-center gap-1 transition-colors"
                     >
                       <Wand2 className="w-3 h-3" /> Improve with AI
                     </button>
                  </div>
                </div>
              ))}
              <Button 
                variant="outline" 
                className="w-full"
                onClick={() => setResumeData(prev => ({
                  ...prev, 
                  experience: [...prev.experience, { id: Date.now().toString(), company: '', role: '', startDate: '', endDate: '', description: '' }]
                }))}
              >
                <Plus className="w-4 h-4 mr-2" /> Add Position
              </Button>
            </section>
            
            <hr />

            {/* Projects */}
            <section>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <Code className="w-5 h-5 text-primary-600" /> Projects
              </h3>
              {resumeData.projects.map((proj, idx) => (
                <div key={proj.id} className="bg-slate-50 p-4 rounded-lg mb-4 border border-slate-200 relative">
                  <button 
                    onClick={() => setResumeData(prev => ({...prev, projects: prev.projects.filter((_, i) => i !== idx)}))}
                    className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                    <input 
                      placeholder="Project Name" 
                      className="border rounded p-2 text-sm font-medium" 
                      value={proj.name} 
                      onChange={e => {
                        const newProj = [...resumeData.projects];
                        newProj[idx].name = e.target.value;
                        setResumeData({...resumeData, projects: newProj});
                      }}
                    />
                     <input 
                      placeholder="Your Role" 
                      className="border rounded p-2 text-sm" 
                      value={proj.role} 
                      onChange={e => {
                        const newProj = [...resumeData.projects];
                        newProj[idx].role = e.target.value;
                        setResumeData({...resumeData, projects: newProj});
                      }}
                    />
                    <input 
                      placeholder="Technologies (e.g. React, Python)" 
                      className="border rounded p-2 text-sm md:col-span-2" 
                      value={proj.technologies} 
                      onChange={e => {
                        const newProj = [...resumeData.projects];
                        newProj[idx].technologies = e.target.value;
                        setResumeData({...resumeData, projects: newProj});
                      }}
                    />
                     <input 
                      placeholder="Link (Optional)" 
                      className="border rounded p-2 text-sm md:col-span-2" 
                      value={proj.link} 
                      onChange={e => {
                        const newProj = [...resumeData.projects];
                        newProj[idx].link = e.target.value;
                        setResumeData({...resumeData, projects: newProj});
                      }}
                    />
                  </div>
                  <div className="relative">
                     <textarea 
                        placeholder="Project Description... (What did you build? What was the outcome?)" 
                        className="w-full border rounded p-2 text-sm h-24"
                        value={proj.description}
                        onChange={e => {
                          const newProj = [...resumeData.projects];
                          newProj[idx].description = e.target.value;
                          setResumeData({...resumeData, projects: newProj});
                        }}
                     />
                     <button 
                        onClick={() => openSuggestionModal('project', proj)}
                        className="absolute bottom-2 right-2 text-xs bg-primary-100 text-primary-700 px-2 py-1 rounded hover:bg-primary-200 flex items-center gap-1"
                     >
                       <Wand2 className="w-3 h-3" /> Suggest Description
                     </button>
                  </div>
                </div>
              ))}
              <Button 
                variant="outline" 
                className="w-full"
                onClick={() => setResumeData(prev => ({
                  ...prev, 
                  projects: [...prev.projects, { id: Date.now().toString(), name: '', role: '', technologies: '', link: '', description: '' }]
                }))}
              >
                <Plus className="w-4 h-4 mr-2" /> Add Project
              </Button>
            </section>

            <hr />

             {/* Education */}
             <section>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-primary-600" /> Education
              </h3>
              {resumeData.education.map((edu, idx) => (
                <div key={edu.id} className="bg-slate-50 p-4 rounded-lg mb-4 border border-slate-200 relative">
                   <button 
                    onClick={() => setResumeData(prev => ({...prev, education: prev.education.filter((_, i) => i !== idx)}))}
                    className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="grid grid-cols-1 gap-3">
                     <input 
                      placeholder="Institution" 
                      className="border rounded p-2 text-sm font-medium" 
                      value={edu.institution} 
                      onChange={e => {
                        const newEdu = [...resumeData.education];
                        newEdu[idx].institution = e.target.value;
                        setResumeData({...resumeData, education: newEdu});
                      }}
                    />
                    <div className="grid grid-cols-2 gap-3">
                       <input 
                        placeholder="Degree" 
                        className="border rounded p-2 text-sm" 
                        value={edu.degree} 
                        onChange={e => {
                          const newEdu = [...resumeData.education];
                          newEdu[idx].degree = e.target.value;
                          setResumeData({...resumeData, education: newEdu});
                        }}
                      />
                      <input 
                        placeholder="Year" 
                        className="border rounded p-2 text-sm" 
                        value={edu.year} 
                        onChange={e => {
                          const newEdu = [...resumeData.education];
                          newEdu[idx].year = e.target.value;
                          setResumeData({...resumeData, education: newEdu});
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
               <Button 
                variant="outline" 
                className="w-full"
                onClick={() => setResumeData(prev => ({
                  ...prev, 
                  education: [...prev.education, { id: Date.now().toString(), institution: '', degree: '', year: '' }]
                }))}
              >
                <Plus className="w-4 h-4 mr-2" /> Add Education
              </Button>
             </section>

          </div>
        </div>

        {/* Live Preview Panel (Desktop) */}
        <div className="hidden md:block w-full md:w-1/2 lg:w-7/12 bg-slate-100 h-screen overflow-y-auto p-8 flex justify-center items-start">
             <div className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[10mm] text-slate-900 scale-[0.6] lg:scale-[0.8] origin-top transform transition-transform">
                <ResumePreview data={resumeData} />
             </div>
        </div>
      </div>
    );
  }

  // 4. Full Preview / Print Mode
  if (appState === AppState.PREVIEW) {
    return (
      <div className="min-h-screen bg-slate-800">
        <div className="fixed top-0 left-0 w-full bg-white/10 backdrop-blur-md p-4 text-white flex justify-between items-center z-50 no-print">
          <Button variant="secondary" onClick={() => setAppState(AppState.EDITOR)}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Editor
          </Button>
          <div className="font-bold text-lg">Final Preview</div>
          <Button variant="primary" onClick={() => window.print()}>
            <Download className="w-4 h-4 mr-2" /> Save as PDF
          </Button>
        </div>

        <div className="flex justify-center p-8 mt-16 print:p-0 print:mt-0">
          <div className="bg-white shadow-2xl w-[210mm] min-h-[297mm] p-[15mm] text-slate-900 print:shadow-none print:w-full">
            <ResumePreview data={resumeData} />
          </div>
        </div>
      </div>
    );
  }

  // AI Suggestion Modal
  return (
    <>
      {suggestionModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[80vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="p-4 border-b flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-primary-600" /> 
                {suggestionModal.type === 'summary' && 'AI Resume Objective Assistant'}
                {suggestionModal.type === 'project' && 'Project Description Assistant'}
                {suggestionModal.type === 'skills' && 'AI Skill Suggestions'}
                {suggestionModal.type === 'experience' && 'Experience Rewriter'}
              </h3>
              <button onClick={() => setSuggestionModal(prev => ({...prev, isOpen: false}))} className="text-slate-400 hover:text-slate-600">×</button>
            </div>
            
            {/* Modal Content */}
            <div className="p-4 overflow-y-auto flex-1">
              {/* Input Phase */}
              {suggestionModal.status === 'idle' && (
                <div className="space-y-4">
                  {suggestionModal.type === 'summary' && (
                    <>
                      <p className="text-sm text-slate-600">To create the perfect objective, tell us a bit about your goals.</p>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Target Job Title / Career Goal</label>
                        <input 
                          autoFocus
                          type="text"
                          className="w-full border rounded-md p-2 text-sm"
                          placeholder="e.g. Senior Frontend Engineer looking for leadership roles..."
                          value={suggestionModal.userInput}
                          onChange={(e) => setSuggestionModal(prev => ({...prev, userInput: e.target.value}))}
                        />
                      </div>
                    </>
                  )}

                  {suggestionModal.type === 'project' && (
                    <>
                       <p className="text-sm text-slate-600">Help the AI write a better description for <strong>{suggestionModal.contextData?.name}</strong>.</p>
                       <div>
                         <label className="block text-xs font-semibold text-slate-700 mb-1">Key Contributions / Context (Optional)</label>
                         <textarea 
                           className="w-full border rounded-md p-2 text-sm h-24"
                           placeholder="What did you build? What technologies were crucial? What was the impact?"
                           value={suggestionModal.userInput}
                           onChange={(e) => setSuggestionModal(prev => ({...prev, userInput: e.target.value}))}
                         />
                       </div>
                    </>
                  )}
                   {suggestionModal.type === 'experience' && (
                    <>
                       <p className="text-sm text-slate-600">The AI will rewrite your experience using strong action verbs and quantifiable achievements.</p>
                       <div>
                         <label className="block text-xs font-semibold text-slate-700 mb-1">Current Draft / Notes</label>
                         <textarea 
                           className="w-full border rounded-md p-2 text-sm h-24"
                           value={suggestionModal.userInput}
                           onChange={(e) => setSuggestionModal(prev => ({...prev, userInput: e.target.value}))}
                         />
                       </div>
                    </>
                  )}

                  {suggestionModal.type === 'skills' && (
                    <p className="text-sm text-slate-600">The AI will analyze your experience and projects to find missing skills.</p>
                  )}

                  <Button className="w-full mt-4" onClick={generateSuggestionsHandler}>
                    <Wand2 className="w-4 h-4 mr-2" /> Generate
                  </Button>
                </div>
              )}

              {/* Loading Phase */}
              {suggestionModal.status === 'loading' && (
                <div className="flex flex-col items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 text-primary-600 animate-spin mb-2" />
                  <p className="text-slate-500">Consulting Gemini AI...</p>
                </div>
              )}

              {/* Results Phase */}
              {suggestionModal.status === 'success' && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-slate-400 uppercase">Suggestions</p>
                  {suggestionModal.results.map((res, i) => (
                    <div 
                      key={i} 
                      className="p-3 border border-slate-200 rounded-lg hover:border-primary-500 hover:bg-primary-50 cursor-pointer transition-colors group"
                      onClick={() => applySuggestion(res)}
                    >
                      <p className="text-sm text-slate-700 whitespace-pre-line">{res}</p>
                      <div className="mt-2 text-xs text-primary-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                        Click to apply
                      </div>
                    </div>
                  ))}
                  {suggestionModal.results.length === 0 && (
                    <p className="text-center text-slate-500">No suggestions available.</p>
                  )}
                  <div className="pt-4 border-t mt-2">
                     <button 
                       onClick={() => setSuggestionModal(prev => ({...prev, status: 'idle'}))} 
                       className="text-sm text-slate-500 hover:text-slate-800 underline"
                     >
                       Back to input
                     </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// --- Resume Preview Component ---
const ResumePreview: React.FC<{ data: ResumeData }> = ({ data }) => {
  return (
    <div>
      {/* Header */}
      <header className="border-b-2 border-slate-800 pb-6 mb-6">
        <h1 className="text-4xl font-bold text-slate-900 mb-2 uppercase tracking-wide">{data.fullName || "Your Name"}</h1>
        <div className="flex flex-wrap gap-4 text-sm text-slate-600 mt-3">
          {data.email && <div className="flex items-center gap-1"><Mail className="w-3 h-3" /> {data.email}</div>}
          {data.phone && <div className="flex items-center gap-1"><Phone className="w-3 h-3" /> {data.phone}</div>}
          {data.location && <div className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {data.location}</div>}
          {data.website && <div className="flex items-center gap-1"><Globe className="w-3 h-3" /> {data.website}</div>}
        </div>
      </header>

      {/* Summary */}
      {data.summary && (
        <section className="mb-6">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b border-slate-200 pb-1 mb-3">Professional Summary</h2>
          <p className="text-slate-700 text-sm leading-relaxed">{data.summary}</p>
        </section>
      )}

      {/* Experience */}
      {data.experience.length > 0 && (
        <section className="mb-6">
           <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b border-slate-200 pb-1 mb-4">Experience</h2>
           <div className="space-y-5">
             {data.experience.map((exp) => (
               <div key={exp.id}>
                 <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-bold text-slate-800">{exp.role}</h3>
                    <span className="text-xs font-medium text-slate-500">{exp.startDate} - {exp.endDate}</span>
                 </div>
                 <div className="text-sm font-semibold text-slate-600 mb-2">{exp.company}</div>
                 <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{exp.description}</p>
               </div>
             ))}
           </div>
        </section>
      )}

       {/* Projects */}
       {data.projects.length > 0 && (
        <section className="mb-6">
           <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b border-slate-200 pb-1 mb-4">Projects</h2>
           <div className="space-y-5">
             {data.projects.map((proj) => (
               <div key={proj.id}>
                 <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-bold text-slate-800">{proj.name}</h3>
                    {proj.link && <a href={proj.link} target="_blank" rel="noreferrer" className="text-xs text-primary-600 hover:underline">{proj.link}</a>}
                 </div>
                 <div className="text-sm font-semibold text-slate-600 mb-1">{proj.role} <span className="font-normal text-slate-400">|</span> <span className="font-normal text-slate-500 italic">{proj.technologies}</span></div>
                 <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{proj.description}</p>
               </div>
             ))}
           </div>
        </section>
      )}

      {/* Skills */}
      {data.skills.length > 0 && (
        <section className="mb-6">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b border-slate-200 pb-1 mb-3">Skills</h2>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {data.skills.map((skill, i) => (
              <span key={i} className="text-sm text-slate-700 relative pl-3 before:content-['•'] before:absolute before:left-0 before:text-slate-400">
                {skill}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Education */}
      {data.education.length > 0 && (
        <section>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b border-slate-200 pb-1 mb-4">Education</h2>
          <div className="space-y-3">
             {data.education.map((edu) => (
               <div key={edu.id} className="flex justify-between">
                 <div>
                   <h3 className="font-bold text-slate-800">{edu.institution}</h3>
                   <div className="text-sm text-slate-600">{edu.degree}</div>
                 </div>
                 <div className="text-sm text-slate-500 font-medium">{edu.year}</div>
               </div>
             ))}
           </div>
        </section>
      )}
    </div>
  );
};

export default App;