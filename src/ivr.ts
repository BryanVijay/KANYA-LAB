import type { Language } from './data'
import { dialogue } from './ivr-copy'
import { isCorrect, missionIds, missions, missionText } from './missions'
import type { MissionId } from './missions'

type Step = 'language' | 'menu' | 'level' | 'interest' | 'pathway' | 'lesson' | 'questionOne' | 'questionTwo' | 'complete' | 'funding' | 'missions' | 'missionQuestion' | 'missionResult'
type Index = 0 | 1 | 2
type Feedback = 'invalid' | 'correctOne' | 'retryOne' | 'correctTwo' | 'retryTwo' | 'retryMission'
export type Session = { step: Step; lang: Language; level: Index; interest: Index; mission: MissionId }
export type Choice = { key: string; label: string }
export type Message = { lang: Language; title: string; text: string; choices: Choice[]; followUp?: 'lab' | 'resources' }

const languageKeys = ['kn', 'en', 'hi'] as const
export const newCall: Session = { step: 'language', lang: 'en', level: 0, interest: 0, mission: 'water' }
const choose = (labels: readonly string[]) => labels.map((label, index) => ({ key: String(index + 1), label }))

export function describe(session: Session, feedback?: Feedback): Message {
  const t = dialogue[session.lang]
  const daily = missionText[session.lang]
  const available = missions[session.lang]
  const mission = available[session.mission]
  const moveBack = { key: '0', label: t.back }
  const missionBack = { key: '0', label: daily.back }
  const content: Record<Step, Omit<Message, 'lang'>> = {
    language: {
      title: 'Choose language',
      text: 'Welcome to KANYA_LAB. Choose the language you’d like to use.',
      choices: choose(['Kannada · ಕನ್ನಡ', 'English', 'Hindi · हिन्दी']),
    },
    menu: { title: t.back, text: t.menu, choices: choose([...t.services, daily.title]) },
    level: { title: t.services[0], text: t.level, choices: [...choose(t.levels), moveBack] },
    interest: { title: t.services[0], text: t.interest, choices: [...choose(t.interests), moveBack] },
    pathway: { title: t.interests[session.interest], text: t.pathways[session.level][session.interest], choices: [moveBack] },
    lesson: { title: t.services[1], text: t.lesson, choices: [{ key: '1', label: t.begin }, moveBack] },
    questionOne: { title: '1 / 2', text: t.questionOne, choices: [...choose(t.answersOne), moveBack] },
    questionTwo: { title: '2 / 2', text: t.questionTwo, choices: [...choose(t.answersTwo), moveBack] },
    complete: { title: t.services[1], text: t.complete, choices: [moveBack], followUp: 'lab' },
    funding: { title: t.services[2], text: t.funding, choices: [moveBack], followUp: 'resources' },
    missions: { title: daily.title, text: daily.choose, choices: [...choose(missionIds.map(id => available[id].title)), moveBack] },
    missionQuestion: { title: mission.title, text: `${mission.problem} ${daily.speak}`, choices: [...choose(mission.options), missionBack] },
    missionResult: { title: daily.completed, text: `${daily.correct} ${mission.explanation} ${daily.skill}. ${mission.skill}. ${daily.career}. ${mission.career}.`, choices: [missionBack] },
  }
  const message = content[session.step]
  const correction = feedback === 'retryMission' ? daily.retry : feedback ? t[feedback] : ''
  return { ...message, lang: session.lang, text: correction ? `${correction} ${message.text}` : message.text }
}

export function pressKey(session: Session, key: string): { session: Session; message: Message; completed?: MissionId } {
  const choice = describe(session).choices.find(option => option.key === key)
  let next = session
  let feedback: Feedback | undefined
  let completed: MissionId | undefined

  if (!choice) feedback = 'invalid'
  else if (key === '0') next = { ...session, step: session.step === 'missionQuestion' || session.step === 'missionResult' ? 'missions' : 'menu' }
  else {
    const selected = (Number(key) - 1) as Index
    switch (session.step) {
      case 'language': next = { ...session, lang: languageKeys[selected], step: 'menu' }; break
      case 'menu': next = { ...session, step: key === '4' ? 'missions' : (['level', 'lesson', 'funding'] as const)[selected] }; break
      case 'level': next = { ...session, level: selected, step: 'interest' }; break
      case 'interest': next = { ...session, interest: selected, step: 'pathway' }; break
      case 'lesson': next = { ...session, step: 'questionOne' }; break
      case 'questionOne':
        if (key === '2') next = { ...session, step: 'questionTwo' }
        feedback = key === '2' ? 'correctOne' : 'retryOne'
        break
      case 'questionTwo':
        if (key === '1') next = { ...session, step: 'complete' }
        feedback = key === '1' ? 'correctTwo' : 'retryTwo'
        break
      case 'missions': next = { ...session, step: 'missionQuestion', mission: missionIds[selected] }; break
      case 'missionQuestion':
        if (isCorrect(session.mission, selected)) {
          completed = session.mission
          next = { ...session, step: 'missionResult' }
        } else feedback = 'retryMission'
        break
    }
  }

  return { session: next, message: describe(next, feedback), completed }
}

export function speechText(message: Message) {
  const text = dialogue[message.lang]
  if (message.title === 'Choose language') return `${message.text} Press 1 for Kannada. Press 2 for English. Press 3 for Hindi.`
  const prompts = message.choices.map(({ key, label }) => {
    if (message.lang === 'en') return `Press ${key} for ${label}.`
    if (message.lang === 'kn') return `${label}ಗಾಗಿ ${key} ${text.press}.`
    return `${label} के लिए ${key} ${text.press}।`
  })
  return [message.text, ...prompts].join(' ')
}
