/** Language ids used in search queries (JioSaavn-style). */
export const MUSIC_LANGUAGES = [
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
  { id: 'tamil', label: 'Tamil' },
  { id: 'telugu', label: 'Telugu' },
  { id: 'punjabi', label: 'Punjabi' },
  { id: 'malayalam', label: 'Malayalam' },
  { id: 'kannada', label: 'Kannada' },
  { id: 'marathi', label: 'Marathi' },
  { id: 'bengali', label: 'Bengali' },
  { id: 'gujarati', label: 'Gujarati' },
  { id: 'bhojpuri', label: 'Bhojpuri' },
  { id: 'haryanvi', label: 'Haryanvi' },
  { id: 'rajasthani', label: 'Rajasthani' },
  { id: 'odia', label: 'Odia' },
  { id: 'assamese', label: 'Assamese' },
] as const;

export type MusicLanguageId = (typeof MUSIC_LANGUAGES)[number]['id'];
