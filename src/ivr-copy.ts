import type { Language } from './data'

type Triple<T> = readonly [T, T, T]

export type Dialogue = {
  services: Triple<string>
  levels: Triple<string>
  interests: Triple<string>
  answersOne: Triple<string>
  answersTwo: Triple<string>
  menu: string
  level: string
  interest: string
  back: string
  begin: string
  press: string
  invalid: string
  lesson: string
  questionOne: string
  questionTwo: string
  correctOne: string
  retryOne: string
  correctTwo: string
  retryTwo: string
  complete: string
  funding: string
  end: string
  pathways: Triple<Triple<string>>
}

const english: Dialogue = {
  services: ['Career guidance', 'Science tutoring', 'Scholarships and opportunities'],
  levels: ['Class 10', 'Class 12', 'Undergraduate'],
  interests: ['Electronics', 'Clean energy', 'Computing'],
  answersOne: ['Switch open', 'Switch closed', 'Battery removed'],
  answersTwo: ['Power increases', 'Power stays the same', 'Power decreases'],
  menu: 'You’re connected to STEMBridge. What would you like to explore?',
  level: 'I can suggest a study route. What level are you at?',
  interest: 'What are you most interested in?',
  back: 'Main menu',
  begin: 'Start the quiz',
  press: 'Press',
  invalid: 'That key isn’t on this menu. Try one of the listed keys.',
  lesson: 'A closed circuit makes a complete loop from the battery through the bulb and back. An open switch breaks the loop, so no current flows and the bulb stays off. In our Pocket Lab model, the bulb has fixed resistance. Raising the voltage increases the power delivered to the bulb when the circuit is closed.',
  questionOne: 'Question 1 of 2. When can the battery light the bulb?',
  questionTwo: 'Question 2 of 2. What happens to the bulb’s power when you raise the voltage in this closed circuit?',
  correctOne: 'Correct. A closed switch completes the loop so current can flow.',
  retryOne: 'Try again. The circuit needs an unbroken path from the battery, through the bulb and back.',
  correctTwo: 'Correct. With the resistance fixed, higher voltage means more current and more power.',
  retryTwo: 'Try again. Higher voltage pushes more current through the same resistance. Power is voltage times current.',
  complete: 'You completed the lesson. In the Pocket STEM Lab, compare the bulb at 3 volts and 6 volts to see what changes.',
  funding: 'Ask a teacher about government scholarships and fee support from nearby institutions. Check the National Scholarship Portal for official information. For vocational training, ask your local Industrial Training Institute about trades and entry requirements. Confirm eligibility and deadlines with the organisation offering the opportunity.',
  end: 'Thanks for learning with STEMBridge. Goodbye.',
  pathways: [
    [
      'After Class 10, explore a polytechnic diploma in electronics or a higher-secondary science route with Physics and Mathematics before considering engineering. Ask a teacher to help compare local institutions, travel and fees.',
      'After Class 10, explore an electrical diploma or ask a local Industrial Training Institute about relevant trades. If you prefer a degree route, consider higher-secondary science with Physics and Mathematics before exploring energy engineering.',
      'After Class 10, compare a computing diploma with a higher-secondary route that includes Mathematics. Try planning a simple quiz or calculator on paper to see if you enjoy designing programs.',
    ],
    [
      'After Class 12, compare electronics engineering and applied electronics courses. Check subject requirements and lab access with each institution. Try sketching the circuit of a small lamp.',
      'After Class 12, compare electrical or energy engineering programmes and vocational training in solar installation. Check course requirements, travel costs and practical training options.',
      'After Class 12, compare computer science, information technology and computer applications programmes. Ask about Mathematics requirements and lab access. Start a small coding project to practise.',
    ],
    [
      'As an undergraduate, deepen your electronics skills with circuit design and measurement. Ask your department about lab projects or supervised internships, and document one project for your portfolio.',
      'As an undergraduate, ask about projects in solar energy, power systems or energy efficiency. Keep a short portfolio of measurements and designs, and explore supervised placements with local energy organisations.',
      'As an undergraduate, choose a small project in software, data or IT support. Document how you tested it and ask your department about relevant internships and practical electives.',
    ],
  ],
}

const kannada: Dialogue = {
  services: ['ವೃತ್ತಿ ಮಾರ್ಗದರ್ಶನ', 'ವಿಜ್ಞಾನ ಪಾಠ', 'ವಿದ್ಯಾರ್ಥಿವೇತನ ಮತ್ತು ಅವಕಾಶಗಳು'],
  levels: ['10ನೇ ತರಗತಿ', '12ನೇ ತರಗತಿ', 'ಪದವಿ ಹಂತ'],
  interests: ['ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್', 'ಶುದ್ಧ ಇಂಧನ', 'ಕಂಪ್ಯೂಟಿಂಗ್'],
  answersOne: ['ಸ್ವಿಚ್ ತೆರೆದಾಗ', 'ಸ್ವಿಚ್ ಮುಚ್ಚಿದಾಗ', 'ಬ್ಯಾಟರಿ ತೆಗೆದಾಗ'],
  answersTwo: ['ಶಕ್ತಿ ಹೆಚ್ಚುತ್ತದೆ', 'ಶಕ್ತಿ ಬದಲಾಗುವುದಿಲ್ಲ', 'ಶಕ್ತಿ ಕಡಿಮೆಯಾಗುತ್ತದೆ'],
  menu: 'ಸ್ಟೆಮ್‌ಬ್ರಿಡ್ಜ್‌ಗೆ ಸ್ವಾಗತ. ನೀವು ಯಾವುದರ ಬಗ್ಗೆ ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?',
  level: 'ನಿಮಗೆ ಸೂಕ್ತವಾದ ಅಧ್ಯಯನ ಮಾರ್ಗವನ್ನು ಸೂಚಿಸಬಹುದು. ನೀವು ಯಾವ ಹಂತದಲ್ಲಿ ಓದುತ್ತಿದ್ದೀರಿ?',
  interest: 'ನಿಮಗೆ ಯಾವುದರಲ್ಲಿ ಹೆಚ್ಚು ಆಸಕ್ತಿ ಇದೆ?',
  back: 'ಮುಖ್ಯ ಮೆನು',
  begin: 'ಪ್ರಶ್ನೋತ್ತರ ಆರಂಭಿಸಿ',
  press: 'ಒತ್ತಿರಿ',
  invalid: 'ಈ ಕೀ ಈ ಮೆನುವಿನಲ್ಲಿ ಇಲ್ಲ. ಕೊಟ್ಟಿರುವ ಕೀಗಳಲ್ಲಿ ಒಂದನ್ನು ಒತ್ತಿರಿ.',
  lesson: 'ಮುಚ್ಚಿದ ವಿದ್ಯುತ್ ಮಂಡಲದಲ್ಲಿ ಬ್ಯಾಟರಿಯಿಂದ ದೀಪದ ಮೂಲಕ ಮತ್ತೆ ಬ್ಯಾಟರಿಗೆ ಸಂಪೂರ್ಣ ಮಾರ್ಗ ಇರುತ್ತದೆ. ಸ್ವಿಚ್ ತೆರೆದಾಗ ಮಾರ್ಗ ತುಂಡಾಗುತ್ತದೆ. ಪ್ರವಾಹ ಹರಿಯುವುದಿಲ್ಲ ಮತ್ತು ದೀಪ ಉರಿಯುವುದಿಲ್ಲ. ನಮ್ಮ ಪಾಕೆಟ್ ಲ್ಯಾಬ್ ಮಾದರಿಯಲ್ಲಿ ದೀಪದ ಪ್ರತಿರೋಧ ಸ್ಥಿರವಾಗಿದೆ. ಮಂಡಲ ಮುಚ್ಚಿದ್ದಾಗ ವೋಲ್ಟೇಜ್ ಹೆಚ್ಚಿಸಿದರೆ ದೀಪಕ್ಕೆ ಸಿಗುವ ಶಕ್ತಿ ಹೆಚ್ಚುತ್ತದೆ.',
  questionOne: 'ಪ್ರಶ್ನೆ 1. ಬ್ಯಾಟರಿಯಿಂದ ದೀಪ ಯಾವಾಗ ಉರಿಯುತ್ತದೆ?',
  questionTwo: 'ಪ್ರಶ್ನೆ 2. ಮುಚ್ಚಿದ ಮಂಡಲದಲ್ಲಿ ವೋಲ್ಟೇಜ್ ಹೆಚ್ಚಿಸಿದಾಗ ದೀಪದ ಶಕ್ತಿ ಏನಾಗುತ್ತದೆ?',
  correctOne: 'ಸರಿ. ಸ್ವಿಚ್ ಮುಚ್ಚಿದಾಗ ಮಂಡಲ ಪೂರ್ಣವಾಗುತ್ತದೆ ಮತ್ತು ಪ್ರವಾಹ ಹರಿಯುತ್ತದೆ.',
  retryOne: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. ಬ್ಯಾಟರಿಯಿಂದ ದೀಪದ ಮೂಲಕ ಮತ್ತೆ ಬ್ಯಾಟರಿಗೆ ನಿರಂತರ ಮಾರ್ಗ ಬೇಕು.',
  correctTwo: 'ಸರಿ. ಪ್ರತಿರೋಧ ಸ್ಥಿರವಾಗಿದ್ದರೆ ಹೆಚ್ಚು ವೋಲ್ಟೇಜ್‌ನಿಂದ ಹೆಚ್ಚು ಪ್ರವಾಹ ಮತ್ತು ಶಕ್ತಿ ಸಿಗುತ್ತದೆ.',
  retryTwo: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. ಅದೇ ಪ್ರತಿರೋಧದಲ್ಲಿ ವೋಲ್ಟೇಜ್ ಹೆಚ್ಚಿದಂತೆ ಪ್ರವಾಹ ಹೆಚ್ಚುತ್ತದೆ. ಶಕ್ತಿ ಎಂದರೆ ವೋಲ್ಟೇಜ್ ಮತ್ತು ಪ್ರವಾಹದ ಗುಣಲಬ್ಧ.',
  complete: 'ನೀವು ಪಾಠವನ್ನು ಮುಗಿಸಿದ್ದೀರಿ. ಪಾಕೆಟ್ ಲ್ಯಾಬ್‌ನಲ್ಲಿ 3 ವೋಲ್ಟ್ ಮತ್ತು 6 ವೋಲ್ಟ್‌ನಲ್ಲಿ ದೀಪದ ಬೆಳಕನ್ನು ಹೋಲಿಸಿ.',
  funding: 'ಸರ್ಕಾರಿ ವಿದ್ಯಾರ್ಥಿವೇತನ ಮತ್ತು ಹತ್ತಿರದ ಕಾಲೇಜುಗಳ ಶುಲ್ಕ ಸಹಾಯದ ಬಗ್ಗೆ ಶಿಕ್ಷಕರನ್ನು ಕೇಳಿ. ಅಧಿಕೃತ ಮಾಹಿತಿಗೆ ರಾಷ್ಟ್ರೀಯ ವಿದ್ಯಾರ್ಥಿವೇತನ ಪೋರ್ಟಲ್ ನೋಡಿ. ವೃತ್ತಿ ತರಬೇತಿಯ ಕೋರ್ಸ್‌ಗಳು ಮತ್ತು ಪ್ರವೇಶ ನಿಯಮಗಳ ಬಗ್ಗೆ ಹತ್ತಿರದ ಐಟಿಐಯಲ್ಲಿ ಕೇಳಿ. ಅರ್ಹತೆ ಮತ್ತು ಕೊನೆಯ ದಿನಾಂಕವನ್ನು ಸಂಬಂಧಿಸಿದ ಸಂಸ್ಥೆಯಲ್ಲಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
  end: 'ಸ್ಟೆಮ್‌ಬ್ರಿಡ್ಜ್ ಜೊತೆ ಕಲಿತಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.',
  pathways: [
    [
      '10ನೇ ತರಗತಿಯ ನಂತರ ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ಪಾಲಿಟೆಕ್ನಿಕ್ ಡಿಪ್ಲೊಮಾ ನೋಡಬಹುದು. ಅಥವಾ ಪಿಯುಸಿಯಲ್ಲಿ ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ಗಣಿತ ಓದಿ ಎಂಜಿನಿಯರಿಂಗ್ ಪರಿಗಣಿಸಬಹುದು. ಹತ್ತಿರದ ಸಂಸ್ಥೆಗಳು, ಪ್ರಯಾಣ ಮತ್ತು ಶುಲ್ಕವನ್ನು ಶಿಕ್ಷಕರ ಸಹಾಯದಿಂದ ಹೋಲಿಸಿ.',
      '10ನೇ ತರಗತಿಯ ನಂತರ ಎಲೆಕ್ಟ್ರಿಕಲ್ ಡಿಪ್ಲೊಮಾ ಅಥವಾ ಐಟಿಐ ತರಬೇತಿ ಬಗ್ಗೆ ವಿಚಾರಿಸಿ. ಪದವಿ ಓದಲು ಬಯಸಿದರೆ ಪಿಯುಸಿಯಲ್ಲಿ ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ಗಣಿತ ಆಯ್ದು ಇಂಧನ ಎಂಜಿನಿಯರಿಂಗ್ ಪರಿಗಣಿಸಿ.',
      '10ನೇ ತರಗತಿಯ ನಂತರ ಕಂಪ್ಯೂಟಿಂಗ್ ಡಿಪ್ಲೊಮಾ ಮತ್ತು ಗಣಿತವಿರುವ ಪಿಯುಸಿ ಮಾರ್ಗವನ್ನು ಹೋಲಿಸಿ. ಸರಳ ಪ್ರಶ್ನೋತ್ತರ ಆಟದ ಹಂತಗಳನ್ನು ಕಾಗದದ ಮೇಲೆ ಬರೆದು ನೋಡಿ.',
    ],
    [
      '12ನೇ ತರಗತಿಯ ನಂತರ ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ಎಂಜಿನಿಯರಿಂಗ್ ಮತ್ತು ಅನ್ವಯಿಕ ಎಲೆಕ್ಟ್ರಾನಿಕ್ಸ್ ಕೋರ್ಸ್‌ಗಳನ್ನು ಹೋಲಿಸಿ. ಅಗತ್ಯ ವಿಷಯಗಳು ಮತ್ತು ಪ್ರಯೋಗಾಲಯದ ಸೌಲಭ್ಯಗಳ ಬಗ್ಗೆ ಸಂಸ್ಥೆಯಲ್ಲಿ ಕೇಳಿ.',
      '12ನೇ ತರಗತಿಯ ನಂತರ ಎಲೆಕ್ಟ್ರಿಕಲ್ ಅಥವಾ ಇಂಧನ ಎಂಜಿನಿಯರಿಂಗ್ ಹಾಗೂ ಸೌರ ಉಪಕರಣ ಅಳವಡಿಕೆ ತರಬೇತಿಯನ್ನು ಹೋಲಿಸಿ. ಪ್ರವೇಶ ನಿಯಮ, ಪ್ರಯಾಣ ವೆಚ್ಚ ಮತ್ತು ಪ್ರಾಯೋಗಿಕ ತರಬೇತಿ ಬಗ್ಗೆ ವಿಚಾರಿಸಿ.',
      '12ನೇ ತರಗತಿಯ ನಂತರ ಕಂಪ್ಯೂಟರ್ ವಿಜ್ಞಾನ, ಮಾಹಿತಿ ತಂತ್ರಜ್ಞಾನ ಮತ್ತು ಕಂಪ್ಯೂಟರ್ ಅಪ್ಲಿಕೇಶನ್‌ಗಳ ಕೋರ್ಸ್‌ಗಳನ್ನು ಹೋಲಿಸಿ. ಗಣಿತದ ಅಗತ್ಯತೆ ವಿಚಾರಿಸಿ. ಅಭ್ಯಾಸಕ್ಕಾಗಿ ಸಣ್ಣ ಕೋಡಿಂಗ್ ಯೋಜನೆ ಮಾಡಿ.',
    ],
    [
      'ಪದವಿ ಹಂತದಲ್ಲಿ ವಿದ್ಯುತ್ ಮಂಡಲದ ವಿನ್ಯಾಸ ಮತ್ತು ಅಳತೆಯನ್ನು ಅಭ್ಯಾಸ ಮಾಡಿ. ಪ್ರಯೋಗಾಲಯದ ಯೋಜನೆ ಅಥವಾ ಮಾರ್ಗದರ್ಶನವಿರುವ ಇಂಟರ್ನ್‌ಶಿಪ್ ಬಗ್ಗೆ ನಿಮ್ಮ ವಿಭಾಗದಲ್ಲಿ ವಿಚಾರಿಸಿ.',
      'ಪದವಿ ಹಂತದಲ್ಲಿ ಸೌರ ಶಕ್ತಿ ಅಥವಾ ಇಂಧನ ದಕ್ಷತೆಯ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ. ನಿಮ್ಮ ಅಳತೆ ಮತ್ತು ವಿನ್ಯಾಸಗಳನ್ನು ದಾಖಲಿಸಿ. ಸ್ಥಳೀಯ ಸಂಸ್ಥೆಗಳಲ್ಲಿ ತರಬೇತಿಯ ಅವಕಾಶಗಳನ್ನು ವಿಚಾರಿಸಿ.',
      'ಪದವಿ ಹಂತದಲ್ಲಿ ಸಾಫ್ಟ್‌ವೇರ್, ದತ್ತಾಂಶ ಅಥವಾ ಐಟಿ ಬೆಂಬಲಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಸಣ್ಣ ಯೋಜನೆ ಆಯ್ಕೆ ಮಾಡಿ. ಅದನ್ನು ಹೇಗೆ ಪರೀಕ್ಷಿಸಿದಿರಿ ಎಂಬುದನ್ನು ದಾಖಲಿಸಿ ಮತ್ತು ಇಂಟರ್ನ್‌ಶಿಪ್ ಬಗ್ಗೆ ಕೇಳಿ.',
    ],
  ],
}

const hindi: Dialogue = {
  services: ['करियर मार्गदर्शन', 'विज्ञान का पाठ', 'छात्रवृत्ति और अवसर'],
  levels: ['कक्षा 10', 'कक्षा 12', 'स्नातक स्तर'],
  interests: ['इलेक्ट्रॉनिक्स', 'स्वच्छ ऊर्जा', 'कंप्यूटिंग'],
  answersOne: ['स्विच खुला हो', 'स्विच बंद हो', 'बैटरी हटा दी जाए'],
  answersTwo: ['शक्ति बढ़ती है', 'शक्ति उतनी ही रहती है', 'शक्ति घटती है'],
  menu: 'स्टेमब्रिज में आपका स्वागत है। आप किस बारे में जानना चाहेंगी?',
  level: 'मैं पढ़ाई का एक रास्ता सुझा सकती हूँ। आप किस स्तर पर पढ़ रही हैं?',
  interest: 'आपको किसमें सबसे ज़्यादा रुचि है?',
  back: 'मुख्य मेनू',
  begin: 'प्रश्नोत्तरी शुरू करें',
  press: 'दबाएँ',
  invalid: 'यह बटन इस मेनू में नहीं है। दिए गए बटनों में से कोई एक दबाएँ।',
  lesson: 'बंद परिपथ में बैटरी से बल्ब तक और वापस बैटरी तक पूरा रास्ता होता है। स्विच खुला हो तो रास्ता टूट जाता है, धारा नहीं बहती और बल्ब नहीं जलता। हमारे पॉकेट लैब मॉडल में बल्ब का प्रतिरोध स्थिर है। बंद परिपथ में वोल्टेज बढ़ाने से बल्ब को मिलने वाली शक्ति बढ़ती है।',
  questionOne: 'प्रश्न 1। बैटरी से बल्ब कब जल सकता है?',
  questionTwo: 'प्रश्न 2। इस बंद परिपथ में वोल्टेज बढ़ाने पर बल्ब की शक्ति का क्या होता है?',
  correctOne: 'सही। स्विच बंद करने से परिपथ पूरा होता है और धारा बह सकती है।',
  retryOne: 'फिर कोशिश करें। धारा को बैटरी से बल्ब तक और वापस बैटरी तक पूरा रास्ता चाहिए।',
  correctTwo: 'सही। प्रतिरोध स्थिर हो तो अधिक वोल्टेज से धारा और शक्ति दोनों बढ़ती हैं।',
  retryTwo: 'फिर कोशिश करें। एक ही प्रतिरोध पर अधिक वोल्टेज से अधिक धारा बहती है। शक्ति, वोल्टेज और धारा का गुणनफल है।',
  complete: 'आपने पाठ पूरा किया। पॉकेट लैब में 3 वोल्ट और 6 वोल्ट पर बल्ब की चमक की तुलना करें।',
  funding: 'सरकारी छात्रवृत्ति और पास के संस्थानों में शुल्क सहायता के बारे में किसी शिक्षक से पूछें। आधिकारिक जानकारी के लिए राष्ट्रीय छात्रवृत्ति पोर्टल देखें। व्यावसायिक प्रशिक्षण के लिए पास के आईटीआई से ट्रेड और प्रवेश शर्तों के बारे में पूछें। पात्रता और अंतिम तिथि संबंधित संस्था से जाँचें।',
  end: 'स्टेमब्रिज के साथ सीखने के लिए धन्यवाद।',
  pathways: [
    [
      'कक्षा 10 के बाद इलेक्ट्रॉनिक्स का पॉलिटेक्निक डिप्लोमा देख सकती हैं। दूसरा रास्ता है उच्च माध्यमिक स्तर पर भौतिकी और गणित लेकर आगे इंजीनियरिंग पर विचार करना। स्थानीय संस्थानों, यात्रा और शुल्क की तुलना के लिए शिक्षक से मदद लें।',
      'कक्षा 10 के बाद इलेक्ट्रिकल डिप्लोमा या आईटीआई में संबंधित ट्रेड देखें। डिग्री के रास्ते के लिए उच्च माध्यमिक स्तर पर भौतिकी और गणित के साथ विज्ञान चुनकर आगे ऊर्जा इंजीनियरिंग पर विचार करें।',
      'कक्षा 10 के बाद कंप्यूटिंग डिप्लोमा और गणित वाले उच्च माध्यमिक पाठ्यक्रम की तुलना करें। कागज़ पर किसी सरल क्विज़ या कैलकुलेटर के चरण बनाकर देखें।',
    ],
    [
      'कक्षा 12 के बाद इलेक्ट्रॉनिक्स इंजीनियरिंग और अनुप्रयुक्त इलेक्ट्रॉनिक्स पाठ्यक्रमों की तुलना करें। संस्थानों से आवश्यक विषयों और प्रयोगशाला की सुविधा के बारे में पूछें।',
      'कक्षा 12 के बाद इलेक्ट्रिकल या ऊर्जा इंजीनियरिंग और सौर उपकरण लगाने के व्यावसायिक प्रशिक्षण की तुलना करें। प्रवेश की शर्तें, यात्रा खर्च और व्यावहारिक प्रशिक्षण देखें।',
      'कक्षा 12 के बाद कंप्यूटर विज्ञान, सूचना प्रौद्योगिकी और कंप्यूटर अनुप्रयोग के पाठ्यक्रमों की तुलना करें। गणित की ज़रूरत और लैब सुविधा के बारे में पूछें। अभ्यास के लिए एक छोटा कोडिंग प्रोजेक्ट करें।',
    ],
    [
      'स्नातक स्तर पर परिपथ बनाना और माप लेना सीखें। अपने विभाग से लैब प्रोजेक्ट या मार्गदर्शन वाली इंटर्नशिप के बारे में पूछें। अपने किसी प्रोजेक्ट का रिकॉर्ड रखें।',
      'स्नातक स्तर पर सौर ऊर्जा, विद्युत प्रणालियों या ऊर्जा दक्षता पर प्रोजेक्ट के बारे में पूछें। अपने माप और डिज़ाइन दर्ज करें और स्थानीय संस्थाओं में प्रशिक्षण के अवसर देखें।',
      'स्नातक स्तर पर सॉफ्टवेयर, डेटा या आईटी सहायता में एक छोटा प्रोजेक्ट चुनें। उसकी जाँच कैसे की, यह दर्ज करें और संबंधित इंटर्नशिप तथा व्यावहारिक विषयों के बारे में पूछें।',
    ],
  ],
}

export const dialogue: Record<Language, Dialogue> = { en: english, kn: kannada, hi: hindi }
