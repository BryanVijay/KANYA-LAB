import type { Language, Profile } from './data'
import { dialogue } from './ivr-copy'

type Topic = 'study' | 'engineer' | 'electronics' | 'cost' | 'circuit' | 'scholarship' | 'voltage'
type Track = 0 | 1 | 2
export type Context = { topic?: Topic; grade: 10 | 12; track: Track }
export type Answer = { text: string; link?: 'lab' | 'scholarship'; context: Context }

export function conversationContext(profile?: Profile): Context {
  const track = profile?.interests[0] === 'coding' ? 2 : profile?.interests[0] === 'nature' ? 1 : 0
  return { grade: profile?.grade === '12' ? 12 : 10, track }
}

const patterns = {
  ten: /\b(?:class\s*)?(?:10th|10|ten|tenth)\b|೧೦|ಹತ್ತನ|ಹತ್ತನೇ|ತರಗತಾನ|१०|दसवीं|दसवी|दस्वी|कक्षा दस/u,
  twelve: /\b(?:class\s*)?(?:12th|12|twelve|twelfth)\b|೧೨|ಹನ್ನೆರಡ|१२|बारह|कक्षा बारह/u,
  computing: /comput|cod(?:e|ing)|software|ಕಂಪ್ಯೂಟ|ಕೋಡಿಂಗ್|ಸಾಫ್ಟ್|कंप्यू|कम्प्यू|कोडिंग|सॉफ्ट/u,
  energy: /solar|clean energy|renewable|ಸೌರ|ಶುದ್ಧ ಇಂಧನ|सौर|स्वच्छ ऊर्जा/u,
  electronics: /electroni[ck]|ಎಲೆಕ್ಟ್ರಾನಿ|ಇಲೆಕ್ಟ್ರಾನಿ|ವಿದ್ಯುನ್ಮಾನ|इलेक्ट्रॉनिक|इलेक्ट्रोनिक|इलेक्ट्रानिक/u,
  scholarship: /scholar|stipend|ವಿದ್ಯಾರ್ಥಿ.?ವೇತನ|[ವಬ]ಿದ್ಯಾರ್ತಿ[ವಬ]ೇ\s*ತ|ಸ್ಕಾಲರ್|छात्रवृत्ति|स्कॉलर/u,
  cost: /afford|money|fees?|expensive|financ|cost|budget|low income|poor|ಶುಲ್ಕ|ಶಲ್ಕ|ಶುಲಕ|ಶಲಕ|ಸುಲ್ಕ|ಸುಲಕ|ಹಣ|ವೆಚ್ಚ|ಖರ್ಚು|ಆರ್ಥಿಕ|ಬಡ|ಫೀಸ್|पैस|खर्च|महँग|महंग|फीस|शुल्क|आर्थिक|गरीब|बजट/u,
  voltage: /voltage|ohm|brightness|power|current|resistance|ವೋಲ್ಟ|ಬ್ರೈಟ್|ಪ್ರವಾಹ|ಪ್ರತಿರೋಧ|वोल्ट|धारा|प्रतिरोध|चमक/u,
  circuit: /circuit|bulb|lamp|electricity|closed loop|ಸ್ವಿಚ್|ಮಂಡಲ|ಸರ್ಕಿಟ್|ಸರ್ಕ್ಯೂಟ್|ಬಲ್ಬ್|ದೀಪ|ಪರಿಪಥ|परिपथ|सर्किट|बल्ब|स्विच|बिजली/u,
  engineer: /engineer|ಎಂಜಿನಿಯ|ಇಂಜಿನ|ಯಂಜಿನ|ಎಂಜಿನೀ|इंजीन|इञ्जीन|अभियंत/u,
  study: /study|learn|diplom|polytechnic|stream|course|puc|subject|ಓದ|ಕಲಿಯ|ಅಧ್ಯಯನ|ತರಗತ|ಡಿಪ್ಲೊಮಾ|ಪಿಯುಸಿ|कोर्स|पढ़|पढ|विषय|डिप्लोमा|पॉलिटेक्निक/u,
  followUp: /\b(it|that|then|more|next|why|what about|how long|how much)\b|ಆಮೇಲೆ|ಅದರ|ಮುಂದೆ|ಇನ್ನಷ್ಟು|ಅದು|ಹೇಗೆ|ಯಾಕೆ|उसके|इसके|वह|उसमें|फिर|आगे|और बत|कितना|क्यों|कैसे/u,
}

const copy = {
  en: {
    electronics: 'Electronics engineering is about designing and testing circuits that control signals and power in devices, from phones to solar chargers. Try drawing a battery, switch and lamp as a first circuit. After Class 10, a polytechnic diploma or higher-secondary science are routes to explore.',
    circuit: 'A circuit is a path from a battery, through a device such as a lamp, and back to the battery. Close the switch and current can flow through the complete loop. Open the switch and the gap stops the current, so the lamp goes dark. Try both switch positions in Pocket STEM Lab.',
    voltage: 'In Pocket STEM Lab, the lamp has a fixed resistance of 12 ohms. Closing the switch at 3 volts gives 0.25 amps and 0.75 watts. At 6 volts, the lamp gets 0.50 amps and 3 watts, so it shines brighter.',
    cost: 'Start with nearby government or aided institutions. Compare the total cost of fees, travel and supplies. Ask a school counsellor or college office about fee waivers and need-based aid, and check current details on the National Scholarship Portal.',
    routeCost: 'For that study route,',
    study: 'Compare two routes after Class 10. A polytechnic diploma builds practical skills, while higher-secondary science with Physics and Mathematics can lead to a degree route. Compare the entry requirements, labs and costs at nearby institutions.',
    engineer: 'To work towards engineering, build up Physics and Mathematics. From Class 10 you could take higher-secondary science before an engineering degree, or explore a polytechnic diploma. Ask each institution about its current entry requirements and progression options.',
    unknown: 'I can help with study after Class 10, becoming an engineer, electronics, college costs, scholarships and electrical circuits. Which of those would you like to explore?',
  },
  kn: {
    electronics: 'ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ಎಂಜಿನಿಯರಿಂಗ್‌ನಲ್ಲಿ ಫೋನ್ ಮತ್ತು ಸೌರ ಚಾರ್ಜರ್‌ನಂತಹ ಸಾಧನಗಳಲ್ಲಿ ಸಂಕೇತ ಹಾಗೂ ವಿದ್ಯುತ್ ಶಕ್ತಿಯನ್ನು ನಿಯಂತ್ರಿಸುವ ಮಂಡಲಗಳನ್ನು ವಿನ್ಯಾಸಗೊಳಿಸಿ ಪರೀಕ್ಷಿಸುತ್ತಾರೆ. ಮೊದಲ ಅಭ್ಯಾಸವಾಗಿ ಬ್ಯಾಟರಿ, ಸ್ವಿಚ್ ಮತ್ತು ದೀಪದ ಮಂಡಲವನ್ನು ಚಿತ್ರಿಸಿ.',
    circuit: 'ವಿದ್ಯುತ್ ಮಂಡಲದಲ್ಲಿ ಬ್ಯಾಟರಿಯಿಂದ ದೀಪದ ಮೂಲಕ ಮತ್ತೆ ಬ್ಯಾಟರಿಗೆ ಮಾರ್ಗವಿರುತ್ತದೆ. ಸ್ವಿಚ್ ಮುಚ್ಚಿದಾಗ ಮಾರ್ಗ ಪೂರ್ಣವಾಗಿ ವಿದ್ಯುತ್ ಪ್ರವಾಹ ಹರಿಯುತ್ತದೆ. ಸ್ವಿಚ್ ತೆರೆದಾಗ ಮಾರ್ಗ ತುಂಡಾಗುತ್ತದೆ ಮತ್ತು ದೀಪ ಆರಿಹೋಗುತ್ತದೆ. ಪಾಕೆಟ್ ಲ್ಯಾಬ್‌ನಲ್ಲಿ ಎರಡನ್ನೂ ಪ್ರಯತ್ನಿಸಿ.',
    voltage: 'ಪಾಕೆಟ್ ಲ್ಯಾಬ್‌ನಲ್ಲಿ ದೀಪದ ಪ್ರತಿರೋಧ 12 ಓಮ್. ಸ್ವಿಚ್ ಮುಚ್ಚಿ 3 ವೋಲ್ಟ್ ನೀಡಿದಾಗ 0.25 ಆಂಪಿಯರ್ ಪ್ರವಾಹ ಮತ್ತು 0.75 ವಾಟ್ ಶಕ್ತಿ ಸಿಗುತ್ತದೆ. 6 ವೋಲ್ಟ್‌ನಲ್ಲಿ 0.50 ಆಂಪಿಯರ್ ಮತ್ತು 3 ವಾಟ್ ಸಿಗುತ್ತದೆ. ಆದ್ದರಿಂದ ದೀಪ ಹೆಚ್ಚು ಪ್ರಕಾಶಮಾನವಾಗಿ ಉರಿಯುತ್ತದೆ.',
    cost: 'ಹತ್ತಿರದ ಸರ್ಕಾರಿ ಮತ್ತು ಅನುದಾನಿತ ಸಂಸ್ಥೆಗಳನ್ನು ನೋಡಿ. ಶುಲ್ಕ, ಪ್ರಯಾಣ ಮತ್ತು ಸಾಮಗ್ರಿಗಳ ಒಟ್ಟು ವೆಚ್ಚವನ್ನು ಹೋಲಿಸಿ. ಶುಲ್ಕ ವಿನಾಯಿತಿ ಮತ್ತು ಆರ್ಥಿಕ ನೆರವಿನ ಬಗ್ಗೆ ಶಿಕ್ಷಕರನ್ನು ಅಥವಾ ಕಾಲೇಜು ಕಚೇರಿಯನ್ನು ಕೇಳಿ. ಇತ್ತೀಚಿನ ಮಾಹಿತಿಗೆ ರಾಷ್ಟ್ರೀಯ ವಿದ್ಯಾರ್ಥಿವೇತನ ಪೋರ್ಟಲ್ ನೋಡಿ.',
    routeCost: 'ಆ ಅಧ್ಯಯನ ಮಾರ್ಗದ ವೆಚ್ಚ ಕಡಿಮೆ ಮಾಡಲು ಈ ಕ್ರಮಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ.',
    study: '10ನೇ ತರಗತಿಯ ನಂತರ ಎರಡು ಮಾರ್ಗಗಳನ್ನು ಹೋಲಿಸಿ. ಪಾಲಿಟೆಕ್ನಿಕ್ ಡಿಪ್ಲೊಮಾದಲ್ಲಿ ಪ್ರಾಯೋಗಿಕ ಕೌಶಲ ಕಲಿಯಬಹುದು. ಅಥವಾ ಪಿಯುಸಿಯಲ್ಲಿ ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ಗಣಿತ ಓದಿ ಮುಂದೆ ಪದವಿ ಪರಿಗಣಿಸಬಹುದು. ಹತ್ತಿರದ ಸಂಸ್ಥೆಗಳ ಪ್ರವೇಶ ನಿಯಮ, ಪ್ರಯೋಗಾಲಯ ಮತ್ತು ಶುಲ್ಕ ವಿಚಾರಿಸಿ.',
    engineer: 'ಎಂಜಿನಿಯರಿಂಗ್‌ಗೆ ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ಗಣಿತದಲ್ಲಿ ಅಡಿಪಾಯ ಬೆಳೆಸಿಕೊಳ್ಳಿ. 10ನೇ ತರಗತಿಯ ನಂತರ ಪಿಯುಸಿಯಲ್ಲಿ ವಿಜ್ಞಾನ ಓದಿ ಎಂಜಿನಿಯರಿಂಗ್ ಪದವಿ ಪರಿಗಣಿಸಬಹುದು. ಅಥವಾ ಪಾಲಿಟೆಕ್ನಿಕ್ ಡಿಪ್ಲೊಮಾ ಬಗ್ಗೆ ವಿಚಾರಿಸಿ. ಪ್ರವೇಶ ನಿಯಮಗಳನ್ನು ಸಂಬಂಧಿಸಿದ ಸಂಸ್ಥೆಯಲ್ಲೇ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
    unknown: '10ನೇ ತರಗತಿಯ ನಂತರದ ಓದು, ಎಂಜಿನಿಯರಿಂಗ್, ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್, ಕಾಲೇಜು ವೆಚ್ಚ, ವಿದ್ಯಾರ್ಥಿವೇತನ ಅಥವಾ ವಿದ್ಯುತ್ ಮಂಡಲದ ಬಗ್ಗೆ ಕೇಳಬಹುದು. ಯಾವುದರ ಬಗ್ಗೆ ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?',
  },
  hi: {
    electronics: 'इलेक्ट्रॉनिक्स इंजीनियरिंग में ऐसे परिपथों को बनाना और जाँचना सीखते हैं जो फोन या सौर चार्जर जैसे उपकरणों में संकेत और बिजली नियंत्रित करते हैं। शुरुआत में बैटरी, स्विच और बल्ब का परिपथ बनाकर देखें।',
    circuit: 'विद्युत परिपथ बैटरी से बल्ब तक और वापस बैटरी तक का रास्ता है। स्विच बंद करने पर रास्ता पूरा होता है और धारा बहती है। स्विच खोलने पर रास्ता टूट जाता है और बल्ब बुझ जाता है। पॉकेट लैब में दोनों स्थितियाँ आज़माएँ।',
    voltage: 'पॉकेट लैब में बल्ब का प्रतिरोध 12 ओम है। बंद परिपथ में 3 वोल्ट पर 0.25 ऐम्पियर धारा और 0.75 वॉट शक्ति मिलती है। 6 वोल्ट पर 0.50 ऐम्पियर और 3 वॉट मिलते हैं, इसलिए बल्ब ज़्यादा चमकता है।',
    cost: 'पास के सरकारी और सहायता प्राप्त संस्थानों से शुरुआत करें। फीस, यात्रा और पढ़ाई की सामग्री का कुल खर्च जोड़ें। शुल्क में छूट और आर्थिक सहायता के बारे में शिक्षक या कॉलेज कार्यालय से पूछें। ताज़ा जानकारी के लिए राष्ट्रीय छात्रवृत्ति पोर्टल देखें।',
    routeCost: 'उस पढ़ाई का खर्च कम करने के लिए ये कदम आज़माएँ।',
    study: 'कक्षा 10 के बाद दो रास्तों की तुलना करें। पॉलिटेक्निक डिप्लोमा में व्यावहारिक कौशल सीख सकती हैं। उच्च माध्यमिक स्तर पर भौतिकी और गणित के साथ विज्ञान पढ़कर आगे डिग्री पर विचार कर सकती हैं। पास के संस्थानों की प्रवेश शर्तें, लैब और फीस पूछें।',
    engineer: 'इंजीनियरिंग की तैयारी के लिए भौतिकी और गणित की नींव मजबूत करें। कक्षा 10 के बाद विज्ञान लेकर आगे इंजीनियरिंग की डिग्री पर विचार कर सकती हैं, या पॉलिटेक्निक डिप्लोमा का रास्ता देख सकती हैं। प्रवेश की शर्तें संस्था से जाँचें।',
    unknown: 'आप कक्षा 10 के बाद की पढ़ाई, इंजीनियरिंग, इलेक्ट्रॉनिक्स, कॉलेज के खर्च, छात्रवृत्ति या विद्युत परिपथ के बारे में पूछ सकती हैं। आप क्या जानना चाहेंगी?',
  },
}

function identify(question: string, previous?: Topic): Topic | undefined {
  if (patterns.scholarship.test(question)) return 'scholarship'
  if (patterns.cost.test(question)) return 'cost'
  if (patterns.voltage.test(question)) return 'voltage'
  if (patterns.circuit.test(question)) return 'circuit'
  if (patterns.electronics.test(question) && !patterns.study.test(question) && !patterns.ten.test(question)) return 'electronics'
  if (patterns.engineer.test(question)) return 'engineer'
  if (patterns.study.test(question) || patterns.ten.test(question) || patterns.twelve.test(question)) return 'study'
  if (patterns.computing.test(question) || patterns.energy.test(question)) return 'study'
  if (patterns.followUp.test(question)) return previous
}

export function respond(question: string, lang: Language, previous: Context): Answer {
  const normalized = question.normalize('NFC').toLowerCase()
  const topic = identify(normalized, previous.topic)
  const grade = patterns.twelve.test(normalized) ? 12 : patterns.ten.test(normalized) ? 10 : previous.grade
  const explicitTrack = patterns.computing.test(normalized) ? 2 : patterns.energy.test(normalized) ? 1 : patterns.electronics.test(normalized) ? 0 : undefined
  const track = explicitTrack ?? previous.track
  const context = { grade, track, topic: topic ?? previous.topic }
  const t = copy[lang]
  const pathway = dialogue[lang].pathways[grade === 10 ? 0 : 1][track]

  switch (topic) {
    case 'study':
      return { context, text: grade === 12 || explicitTrack !== undefined || previous.topic ? pathway : t.study }
    case 'engineer':
      return { context, text: grade === 12 || explicitTrack !== undefined || track !== 0 ? pathway : t.engineer }
    case 'electronics': return { context, text: t.electronics }
    case 'circuit': return { context, text: t.circuit, link: 'lab' }
    case 'voltage': return { context, text: t.voltage, link: 'lab' }
    case 'cost': {
      const onStudyRoute = previous.topic === 'study' || previous.topic === 'engineer' || previous.topic === 'electronics'
      return { context, text: onStudyRoute ? `${t.routeCost} ${lang === 'en' ? t.cost.replace(/^Start/, 'start') : t.cost}` : t.cost, link: 'scholarship' }
    }
    case 'scholarship': return { context, text: dialogue[lang].funding, link: 'scholarship' }
    default: return { context, text: t.unknown }
  }
}
