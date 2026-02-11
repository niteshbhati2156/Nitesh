export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface Experience {
  id: string;
  company: string;
  role: string;
  startDate: string;
  endDate: string;
  description: string;
}

export interface Project {
  id: string;
  name: string;
  role: string;
  technologies: string;
  link: string;
  description: string;
}

export interface Education {
  id: string;
  institution: string;
  degree: string;
  year: string;
}

export interface ResumeData {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skills: string[];
  experience: Experience[];
  projects: Project[];
  education: Education[];
}

export enum AppState {
  LOGIN = 'LOGIN',
  UPLOAD = 'UPLOAD',
  EDITOR = 'EDITOR',
  PREVIEW = 'PREVIEW'
}

export interface AIResponseSchema {
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  summary?: string;
  skills?: string[];
  experience?: {
    company?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
  }[];
  projects?: {
    name?: string;
    role?: string;
    technologies?: string;
    link?: string;
    description?: string;
  }[];
  education?: {
    institution?: string;
    degree?: string;
    year?: string;
  }[];
}