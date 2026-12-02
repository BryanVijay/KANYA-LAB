export const interests = {
  circuits: { label: 'Circuits & electronics', icon: 'zap' },
  nature: { label: 'Nature & climate', icon: 'leaf' },
  coding: { label: 'Coding & computers', icon: 'code' },
  design: { label: 'Design & making', icon: 'shapes' },
} as const

export const languages = { en: 'English', kn: 'Kannada', hi: 'Hindi' } as const
export type Language = keyof typeof languages
export type Interest = keyof typeof interests

export const resources = {
  phone: 'Shared smartphone',
  notebooks: 'Books and notebooks',
  computer: 'Computer access',
  kit: 'School lab or STEM kit',
} as const

export const connections = { limited: 'Limited mobile data', none: 'Usually offline', regular: 'Regular internet access' } as const
export const budgets = { support: 'Need financial support', low: 'Low-cost options preferred', flexible: 'Flexible budget' } as const

export type Profile = {
  grade: '8' | '9' | '10' | '11' | '12'
  interests: Interest[]
  language: Language
  connection: keyof typeof connections
  resources: (keyof typeof resources)[]
  budget: keyof typeof budgets
}

export const sample: Profile = {
  grade: '10',
  interests: ['circuits'],
  language: 'kn',
  connection: 'limited',
  resources: ['phone', 'notebooks'],
  budget: 'support',
}

const tracks = {
  circuits: {
    title: 'Electronics & clean energy', project: 'Use the Pocket STEM Lab to see how voltage changes a lamp’s brightness.',
    skill: 'Circuit diagrams, Ohm’s law and measuring electrical quantities.',
    studies: 'Explore a diploma in electrical or electronics engineering, or take Physics and Mathematics in PUC before considering an engineering degree.',
    careers: ['Solar technician', 'Electronics technician', 'Electrical engineer'],
  },
  nature: {
    title: 'Environment & sustainability', project: 'Record one week of local weather observations and look for patterns.',
    skill: 'Collect observations, plot simple graphs and compare patterns.',
    studies: 'Explore a science PUC stream, then compare degrees in environmental science, agriculture or related fields.',
    careers: ['Field technician', 'Environmental scientist', 'Agricultural researcher'],
  },
  coding: {
    title: 'Computing & problem-solving', project: 'Write a paper prototype of a quiz that teaches a concept you enjoy.',
    skill: 'Break a problem into steps, then practice variables, loops and simple tests.',
    studies: 'Compare a computer science diploma with a PUC route into computing or information technology.',
    careers: ['IT support technician', 'Software developer', 'Data analyst'],
  },
  design: {
    title: 'Design & engineering', project: 'Sketch and test a paper bridge using material you already have.',
    skill: 'Make a labelled sketch, build a small prototype and record what changes with each test.',
    studies: 'Explore a polytechnic diploma in mechanical or civil engineering, or a science PUC route into engineering or design.',
    careers: ['CAD technician', 'Product designer', 'Mechanical engineer'],
  },
}

export function createPathway(profile: Profile) {
  const [primary = 'circuits', ...additional] = profile.interests
  const resourceAdvice = profile.resources.includes('kit')
    ? 'Ask a teacher to supervise hands-on practice in your school lab.'
    : profile.resources.includes('computer')
      ? 'Use available computer time to record and review the results of your practice.'
      : 'Sketch your observations on paper so you can revisit them at any time.'
  const accessAdvice = profile.connection === 'regular'
    ? 'Use online lessons when you have time and keep your notes handy.'
    : profile.connection === 'none'
      ? 'Open the learning materials once when connected. Use the saved lesson and lab when offline.'
      : 'Open the learning materials when data is available, then practise offline.'
  const funding = {
    support: 'Start with government and aided institutions, and ask a school counsellor about fee waivers and need-based aid.',
    low: 'Compare total fees, transport and device costs before you shortlist an institution.',
    flexible: 'Compare fees and travel together with lab access and student support.',
  }[profile.budget]

  return { ...tracks[primary], additional, resourceAdvice, accessAdvice, funding }
}

export const labText = {
  en: {
    title: 'Light up a circuit', intro: 'Close the switch. Change the voltage. Watch what happens to the lamp.',
    workspace: 'Circuit workspace', open: 'Circuit open', closed: 'Circuit closed', battery: 'Battery', lamp: 'Lamp', switch: 'Switch',
    controls: 'Experiment controls', voltage: 'Battery voltage', toggle: 'Close circuit', current: 'Current', power: 'Lamp power',
    on: 'Lamp on', off: 'Lamp off', observe: 'What’s happening?', reset: 'Reset',
    openExplanation: 'An open switch leaves a gap in the circuit. No current flows, so the lamp stays off at any voltage.',
    closedExplanation: 'A closed switch completes the loop. Raising the voltage increases current and power, so the lamp shines brighter.',
    model: 'Model uses a fixed 12 Ω lamp. Current = V ÷ R and power = V × I.',
    try: 'Try 3 V, then 6 V with the switch closed. What changes?',
  },
  kn: {
    title: 'ವಿದ್ಯುತ್ ಮಂಡಲದಲ್ಲಿ ದೀಪ ಬೆಳಗಿಸಿ', intro: 'ಸ್ವಿಚ್ ಮುಚ್ಚಿ, ವೋಲ್ಟೇಜ್ ಬದಲಾಯಿಸಿ. ದೀಪದಲ್ಲಿ ಏನಾಗುತ್ತದೆ ಎಂದು ನೋಡಿ.',
    workspace: 'ವಿದ್ಯುತ್ ಮಂಡಲ', open: 'ಮಂಡಲ ತೆರೆದಿದೆ', closed: 'ಮಂಡಲ ಮುಚ್ಚಿದೆ', battery: 'ಬ್ಯಾಟರಿ', lamp: 'ದೀಪ', switch: 'ಸ್ವಿಚ್',
    controls: 'ಪ್ರಯೋಗದ ನಿಯಂತ್ರಣಗಳು', voltage: 'ಬ್ಯಾಟರಿ ವೋಲ್ಟೇಜ್', toggle: 'ಮಂಡಲ ಮುಚ್ಚಿ', current: 'ವಿದ್ಯುತ್ ಪ್ರವಾಹ', power: 'ದೀಪದ ಶಕ್ತಿ',
    on: 'ದೀಪ ಉರಿಯುತ್ತಿದೆ', off: 'ದೀಪ ಆರಿದೆ', observe: 'ಏನಾಗುತ್ತಿದೆ?', reset: 'ಮರುಹೊಂದಿಸಿ',
    openExplanation: 'ಸ್ವಿಚ್ ತೆರೆದಾಗ ಮಂಡಲದಲ್ಲಿ ಅಂತರ ಇರುತ್ತದೆ. ವಿದ್ಯುತ್ ಪ್ರವಾಹ ಹರಿಯುವುದಿಲ್ಲ, ಆದ್ದರಿಂದ ದೀಪ ಉರಿಯುವುದಿಲ್ಲ.',
    closedExplanation: 'ಸ್ವಿಚ್ ಮುಚ್ಚಿದಾಗ ಮಂಡಲ ಪೂರ್ಣವಾಗುತ್ತದೆ. ವೋಲ್ಟೇಜ್ ಹೆಚ್ಚಿಸಿದಾಗ ವಿದ್ಯುತ್ ಪ್ರವಾಹ ಮತ್ತು ಶಕ್ತಿ ಹೆಚ್ಚುತ್ತವೆ. ದೀಪ ಹೆಚ್ಚು ಪ್ರಕಾಶಮಾನವಾಗಿ ಉರಿಯುತ್ತದೆ.',
    model: 'ಈ ಮಾದರಿಯಲ್ಲಿ ದೀಪದ ಪ್ರತಿರೋಧ 12 Ω. ಪ್ರವಾಹ = V ÷ R, ಶಕ್ತಿ = V × I.',
    try: 'ಸ್ವಿಚ್ ಮುಚ್ಚಿ 3 V ಮತ್ತು 6 V ನಲ್ಲಿ ಪ್ರಯತ್ನಿಸಿ. ಏನು ಬದಲಾಗುತ್ತದೆ?',
  },
  hi: {
    title: 'परिपथ में बल्ब जलाएँ', intro: 'स्विच बंद करें, वोल्टेज बदलें और देखें कि बल्ब पर क्या असर होता है।',
    workspace: 'परिपथ कार्यक्षेत्र', open: 'परिपथ खुला है', closed: 'परिपथ बंद है', battery: 'बैटरी', lamp: 'बल्ब', switch: 'स्विच',
    controls: 'प्रयोग के नियंत्रण', voltage: 'बैटरी का वोल्टेज', toggle: 'परिपथ पूरा करें', current: 'विद्युत धारा', power: 'बल्ब की शक्ति',
    on: 'बल्ब जल रहा है', off: 'बल्ब बुझा है', observe: 'क्या हो रहा है?', reset: 'फिर से शुरू करें',
    openExplanation: 'स्विच खुला होने पर परिपथ में एक अंतर रहता है। धारा नहीं बहती, इसलिए बल्ब नहीं जलता।',
    closedExplanation: 'स्विच बंद करने पर परिपथ पूरा होता है। वोल्टेज बढ़ाने से धारा और शक्ति बढ़ती हैं और बल्ब अधिक चमकता है।',
    model: 'इस मॉडल में बल्ब का प्रतिरोध 12 Ω है। धारा = V ÷ R, शक्ति = V × I।',
    try: 'स्विच बंद करके 3 V और 6 V आज़माएँ। क्या बदलता है?',
  },
}
