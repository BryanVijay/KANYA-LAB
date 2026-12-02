import type { Language } from './data'

// Mission scenarios and answer order adapted from the supplied KANYA_LAB integration kit.
export const missionIds = ['water', 'energy', 'grain'] as const
export type MissionId = typeof missionIds[number]
type Mission = {
  title: string
  problem: string
  options: readonly [string, string, string]
  correct: number
  explanation: string
  skill: string
  career: string
}

export const missionStyle = {
  water: { icon: 'droplet', color: 'mint' },
  energy: { icon: 'sun', color: 'sand' },
  grain: { icon: 'sensor', color: 'lilac' },
} as const

export const missions: Record<Language, Record<MissionId, Mission>> = {
  en: {
    water: {
      title: 'Filter cloudy water',
      problem: 'After heavy rain, the village handpump runs cloudy. In a sample filter, which order catches large debris first and finer particles next?',
      options: ['Fine sand, then pebbles, then activated charcoal', 'Coarse pebbles, then fine sand, then activated charcoal', 'Activated charcoal, then cloth, then coarse pebbles'],
      correct: 1,
      explanation: 'Coarse pebbles catch larger debris, sand traps finer particles, and activated charcoal can adsorb some dissolved compounds. This demonstration does not make water safe to drink.',
      skill: 'Filtration and observation',
      career: 'Water and environmental engineering',
    },
    energy: {
      title: 'Plan household solar energy',
      problem: 'Your home uses two 10-watt lamps for five hours and a 20-watt fan for four hours. How much energy do they use in one evening?',
      options: ['100 watt-hours', '180 watt-hours', '260 watt-hours'],
      correct: 1,
      explanation: 'Energy is power multiplied by time. The lamps use 100 watt-hours and the fan uses 80, for a total of 180 watt-hours before system losses.',
      skill: 'Electrical energy calculation',
      career: 'Electrical engineering and solar installation',
    },
    grain: {
      title: 'Protect stored grain',
      problem: 'A ragi storage prototype measures grain moisture and temperature. In this model, it should alert only when moisture exceeds 14 percent and temperature exceeds 30 degrees Celsius. Which rule does that?',
      options: ['Alert if either moisture or temperature exceeds its limit', 'Alert only if both moisture and temperature exceed their limits', 'Alert only when temperature is below its limit'],
      correct: 1,
      explanation: 'An AND rule is true only when both sensor readings cross their limits. A small controller can read both sensors and trigger an alert. These thresholds are for the example.',
      skill: 'Sensor logic and automation',
      career: 'Embedded systems and agricultural technology',
    },
  },
  hi: {
    water: {
      title: 'मटमैले पानी को छानें',
      problem: 'तेज़ बारिश के बाद गाँव के हैंडपंप का पानी मटमैला है। नमूना फ़िल्टर में किस क्रम से पहले बड़े और फिर छोटे कण रुकेंगे?',
      options: ['बारीक रेत, फिर कंकड़, फिर सक्रिय चारकोल', 'मोटे कंकड़, फिर बारीक रेत, फिर सक्रिय चारकोल', 'सक्रिय चारकोल, फिर कपड़ा, फिर मोटे कंकड़'],
      correct: 1,
      explanation: 'मोटे कंकड़ बड़े कण रोकते हैं और रेत छोटे कण रोकती है। सक्रिय चारकोल कुछ घुले पदार्थों को अपनी सतह पर पकड़ सकता है। यह प्रयोग पानी को पीने के लिए सुरक्षित नहीं बनाता।',
      skill: 'छानना और निरीक्षण',
      career: 'जल और पर्यावरण इंजीनियरिंग',
    },
    energy: {
      title: 'घर की सौर ऊर्जा की योजना बनाएँ',
      problem: 'घर में 10 वाट के दो बल्ब पाँच घंटे और 20 वाट का पंखा चार घंटे चलता है। एक शाम में कितनी ऊर्जा खर्च होती है?',
      options: ['100 वाट-घंटे', '180 वाट-घंटे', '260 वाट-घंटे'],
      correct: 1,
      explanation: 'शक्ति को समय से गुणा करने पर ऊर्जा मिलती है। बल्ब 100 और पंखा 80 वाट-घंटे लेते हैं। कुल 180 वाट-घंटे लगते हैं, जिसमें प्रणाली की हानि शामिल नहीं है।',
      skill: 'विद्युत ऊर्जा की गणना',
      career: 'विद्युत इंजीनियरिंग और सौर उपकरण स्थापना',
    },
    grain: {
      title: 'भंडारित अनाज की रक्षा करें',
      problem: 'रागी भंडारण का एक मॉडल नमी और तापमान मापता है। चेतावनी तभी देनी है जब नमी 14 प्रतिशत से अधिक और तापमान 30 डिग्री सेल्सियस से अधिक हो। कौन सा नियम सही है?',
      options: ['नमी या तापमान में से कोई एक सीमा पार करे तो चेतावनी', 'नमी और तापमान दोनों अपनी सीमाएँ पार करें तभी चेतावनी', 'तापमान सीमा से नीचे हो तभी चेतावनी'],
      correct: 1,
      explanation: 'AND नियम तभी सही होता है जब दोनों शर्तें पूरी हों। एक छोटा नियंत्रक दोनों सेंसर की रीडिंग लेकर चेतावनी दे सकता है। ये सीमाएँ इस उदाहरण के लिए हैं।',
      skill: 'सेंसर लॉजिक और स्वचालन',
      career: 'एम्बेडेड सिस्टम और कृषि प्रौद्योगिकी',
    },
  },
  kn: {
    water: {
      title: 'ಮಸುಕಾದ ನೀರನ್ನು ಶೋಧಿಸಿ',
      problem: 'ಜೋರಾಗಿ ಮಳೆ ಬಂದ ನಂತರ ಗ್ರಾಮದ ಕೈಪಂಪಿನ ನೀರು ಮಸುಕಾಗಿದೆ. ಪ್ರಯೋಗದ ಶೋಧಕದಲ್ಲಿ ಯಾವ ಕ್ರಮ ಮೊದಲು ದೊಡ್ಡ ಕಣಗಳನ್ನು, ನಂತರ ಚಿಕ್ಕ ಕಣಗಳನ್ನು ಹಿಡಿಯುತ್ತದೆ?',
      options: ['ನುಣ್ಣನೆಯ ಮರಳು, ನಂತರ ಸಣ್ಣ ಕಲ್ಲುಗಳು, ನಂತರ ಸಕ್ರಿಯ ಇದ್ದಿಲು', 'ದೊಡ್ಡ ಕಲ್ಲುಗಳು, ನಂತರ ನುಣ್ಣನೆಯ ಮರಳು, ನಂತರ ಸಕ್ರಿಯ ಇದ್ದಿಲು', 'ಸಕ್ರಿಯ ಇದ್ದಿಲು, ನಂತರ ಬಟ್ಟೆ, ನಂತರ ದೊಡ್ಡ ಕಲ್ಲುಗಳು'],
      correct: 1,
      explanation: 'ದೊಡ್ಡ ಕಲ್ಲುಗಳು ದೊಡ್ಡ ಕಣಗಳನ್ನು ಮತ್ತು ಮರಳು ನುಣ್ಣನೆಯ ಕಣಗಳನ್ನು ಹಿಡಿಯುತ್ತದೆ. ಸಕ್ರಿಯ ಇದ್ದಿಲು ಕೆಲವು ಕರಗಿದ ಪದಾರ್ಥಗಳನ್ನು ತನ್ನ ಮೇಲ್ಮೈಯಲ್ಲಿ ಹಿಡಿಯಬಹುದು. ಈ ಪ್ರಯೋಗದಿಂದ ನೀರು ಕುಡಿಯಲು ಸುರಕ್ಷಿತವಾಗುವುದಿಲ್ಲ.',
      skill: 'ಶೋಧನೆ ಮತ್ತು ವೀಕ್ಷಣೆ',
      career: 'ಜಲ ಮತ್ತು ಪರಿಸರ ಎಂಜಿನಿಯರಿಂಗ್',
    },
    energy: {
      title: 'ಮನೆಯ ಸೌರ ಶಕ್ತಿಯನ್ನು ಲೆಕ್ಕ ಹಾಕಿ',
      problem: 'ಮನೆಯಲ್ಲಿ ತಲಾ 10 ವಾಟ್‌ನ ಎರಡು ದೀಪಗಳು ಐದು ಗಂಟೆ ಮತ್ತು 20 ವಾಟ್‌ನ ಒಂದು ಫ್ಯಾನ್ ನಾಲ್ಕು ಗಂಟೆ ಓಡುತ್ತವೆ. ಒಂದು ಸಂಜೆಗೆ ಎಷ್ಟು ಶಕ್ತಿ ಬೇಕು?',
      options: ['100 ವಾಟ್-ಗಂಟೆ', '180 ವಾಟ್-ಗಂಟೆ', '260 ವಾಟ್-ಗಂಟೆ'],
      correct: 1,
      explanation: 'ಶಕ್ತಿ ಬಳಕೆ ಎಂದರೆ ವಿದ್ಯುತ್ ಸಾಮರ್ಥ್ಯವನ್ನು ಸಮಯದಿಂದ ಗುಣಿಸುವುದು. ದೀಪಗಳಿಗೆ 100 ವಾಟ್-ಗಂಟೆ ಮತ್ತು ಫ್ಯಾನ್‌ಗೆ 80 ವಾಟ್-ಗಂಟೆ ಬೇಕು. ವ್ಯವಸ್ಥೆಯ ನಷ್ಟ ಸೇರಿಸುವ ಮೊದಲು ಒಟ್ಟು 180 ವಾಟ್-ಗಂಟೆ.',
      skill: 'ವಿದ್ಯುತ್ ಶಕ್ತಿಯ ಲೆಕ್ಕಾಚಾರ',
      career: 'ವಿದ್ಯುತ್ ಎಂಜಿನಿಯರಿಂಗ್ ಮತ್ತು ಸೌರ ಸಾಧನಗಳ ಅಳವಡಿಕೆ',
    },
    grain: {
      title: 'ಸಂಗ್ರಹಿಸಿದ ಧಾನ್ಯವನ್ನು ರಕ್ಷಿಸಿ',
      problem: 'ರಾಗಿ ಸಂಗ್ರಹದ ಮಾದರಿಯು ತೇವಾಂಶ ಮತ್ತು ತಾಪಮಾನವನ್ನು ಅಳೆಯುತ್ತದೆ. ತೇವಾಂಶ 14 ಪ್ರತಿಶತಕ್ಕಿಂತ ಹೆಚ್ಚು ಮತ್ತು ತಾಪಮಾನ 30 ಡಿಗ್ರಿ ಸೆಲ್ಸಿಯಸ್‌ಗಿಂತ ಹೆಚ್ಚಾದಾಗ ಮಾತ್ರ ಎಚ್ಚರಿಕೆ ಬೇಕು. ಯಾವ ನಿಯಮ ಸರಿಯಾಗಿದೆ?',
      options: ['ತೇವಾಂಶ ಅಥವಾ ತಾಪಮಾನ ಯಾವುದಾದರೂ ಒಂದು ಮಿತಿ ಮೀರಿದರೆ ಎಚ್ಚರಿಕೆ', 'ತೇವಾಂಶ ಮತ್ತು ತಾಪಮಾನ ಎರಡೂ ಮಿತಿ ಮೀರಿದಾಗ ಮಾತ್ರ ಎಚ್ಚರಿಕೆ', 'ತಾಪಮಾನ ಮಿತಿಗಿಂತ ಕಡಿಮೆ ಇದ್ದಾಗ ಮಾತ್ರ ಎಚ್ಚರಿಕೆ'],
      correct: 1,
      explanation: 'AND ನಿಯಮದಲ್ಲಿ ಎರಡೂ ಷರತ್ತುಗಳು ಪೂರ್ತಿಯಾಗಬೇಕು. ಸಣ್ಣ ನಿಯಂತ್ರಕವು ಎರಡೂ ಸಂವೇದಕಗಳಿಂದ ಅಳತೆಗಳನ್ನು ಪಡೆದು ಎಚ್ಚರಿಕೆ ನೀಡಬಹುದು. ಈ ಮಿತಿಗಳು ಈ ಉದಾಹರಣೆಗೆ ಮಾತ್ರ.',
      skill: 'ಸಂವೇದಕ ತರ್ಕ ಮತ್ತು ಸ್ವಯಂಚಾಲನೆ',
      career: 'ಎಂಬೆಡೆಡ್ ವ್ಯವಸ್ಥೆಗಳು ಮತ್ತು ಕೃಷಿ ತಂತ್ರಜ್ಞಾನ',
    },
  },
}

export const missionText = {
  en: { title: 'Daily STEM Lab', choose: 'Choose an everyday engineering mission.', back: 'Back to missions', correct: 'Correct. Mission complete.', retry: 'Try again. Compare the choices with the problem.', speak: 'Say the option number, or use the keypad.', skill: 'Skill practised', career: 'Career connection', completed: 'Completed', progress: 'Missions completed' },
  hi: { title: 'दैनिक STEM लैब', choose: 'रोज़मर्रा की इंजीनियरिंग का एक मिशन चुनें।', back: 'मिशन सूची पर लौटें', correct: 'सही जवाब। मिशन पूरा हुआ।', retry: 'फिर कोशिश करें। सवाल से हर विकल्प की तुलना करें।', speak: 'विकल्प का नंबर बोलें या कीपैड दबाएँ।', skill: 'अभ्यास किया गया कौशल', career: 'संबंधित करियर', completed: 'पूरा किया', progress: 'पूरे हुए मिशन' },
  kn: { title: 'ದೈನಂದಿನ STEM ಲ್ಯಾಬ್', choose: 'ದೈನಂದಿನ ಎಂಜಿನಿಯರಿಂಗ್ ಸವಾಲನ್ನು ಆಯ್ಕೆಮಾಡಿ.', back: 'ಸವಾಲುಗಳ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ', correct: 'ಸರಿ. ಸವಾಲು ಪೂರ್ಣಗೊಂಡಿದೆ.', retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. ಪ್ರಶ್ನೆಗೆ ಸರಿಹೊಂದುವ ಆಯ್ಕೆಯನ್ನು ನೋಡಿ.', speak: 'ಆಯ್ಕೆಯ ಸಂಖ್ಯೆಯನ್ನು ಹೇಳಿ ಅಥವಾ ಕೀಪ್ಯಾಡ್ ಬಳಸಿ.', skill: 'ಅಭ್ಯಾಸ ಮಾಡಿದ ಕೌಶಲ', career: 'ಸಂಬಂಧಿತ ವೃತ್ತಿ', completed: 'ಪೂರ್ಣಗೊಂಡಿದೆ', progress: 'ಪೂರ್ಣಗೊಂಡ ಸವಾಲುಗಳು' },
} as const

const progressKey = 'kanya-lab-missions-v1'
const completed = new Set<MissionId>()
try {
  const saved: unknown = JSON.parse(localStorage.getItem(progressKey) ?? '[]')
  if (Array.isArray(saved)) for (const id of missionIds) if (saved.includes(id)) completed.add(id)
} catch { /* Progress is also available for the current session. */ }

export function completedMissions() {
  return missionIds.filter(id => completed.has(id))
}

export function saveMission(id: MissionId) {
  completed.add(id)
  try { localStorage.setItem(progressKey, JSON.stringify(completedMissions())) } catch { /* Session progress is retained. */ }
}

export function isCorrect(id: MissionId, index: number) {
  return missions.en[id].correct === index
}

export function spokenOption(text: string, mission: MissionId) {
  const words: string[] = text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  const values = [
    ['1', '१', '೧', 'one', 'first', 'एक', 'पहला', 'पहली', 'ಒಂದು', 'ಒಂದನೇ', 'ಮೊದಲ'],
    ['2', '२', '೨', 'two', 'second', 'दो', 'दूसरा', 'दूसरी', 'ಎರಡು', 'ಎರಡೂ', 'ಎರಡನೇ'],
    ['3', '३', '೩', 'three', 'third', 'तीन', 'तीसरा', 'तीसरी', 'ಮೂರು', 'ಮೂರೂ', 'ಮೂರನೇ'],
  ]
  const matches = values.map((variants, index) => words.some(word => variants.includes(word)) ? index : -1).filter(index => index >= 0)
  if (matches.length === 1) return String(matches[0] + 1)
  if (mission === 'energy') {
    const total = ['100', '180', '260'].findIndex(value => words.includes(value))
    if (total >= 0) return String(total + 1)
  }
}
