import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'tl' | 'ceb';
export const LANG_LABEL: Record<Lang, string> = { en: 'English', tl: 'Tagalog', ceb: 'Bisaya' };

const STORAGE_KEY = '@vulcatic/lang';

const STRINGS = {
  en: {
    signInTitle: 'Welcome back',
    signUpTitle: 'Join Vulcatic',
    signInSub: 'Sign in to request roadside help',
    signUpSub: 'Choose what fits you.',
    findHelp: 'Flat tire? Find help',
    requestHelp: 'Request help',
    onTheWay: 'On the way',
    arrived: 'Arrived · Ready to fix',
    payment: 'Payment',
    completed: 'Completed',
    onlineReady: 'Online · Ready for requests',
    offline: 'Offline',
    acceptJob: 'Accept Job',
    imOnTheWay: "I'm on the way",
    iveArrived: "I've arrived · Ready to fix",
    jobDone: 'Job done',
    languageLabel: 'Language',
  },
  tl: {
    signInTitle: 'Maligayang pagbabalik',
    signUpTitle: 'Sumali sa Vulcatic',
    signInSub: 'Mag-sign in para humingi ng tulong sa daan',
    signUpSub: 'Piliin kung ano ang bagay sa iyo.',
    findHelp: 'Flat gulong? Hanap ng tulong',
    requestHelp: 'Humingi ng tulong',
    onTheWay: 'Papunta na',
    arrived: 'Nandito na · Handa nang ayusin',
    payment: 'Bayad',
    completed: 'Tapos na',
    onlineReady: 'Online · Handa sa mga request',
    offline: 'Offline',
    acceptJob: 'Tanggapin',
    imOnTheWay: 'Papunta na ako',
    iveArrived: 'Nandito na ako · Ayusin na',
    jobDone: 'Tapos na ang gawa',
    languageLabel: 'Wika',
  },
  ceb: {
    signInTitle: 'Maayong pagbalik',
    signUpTitle: 'Apil sa Vulcatic',
    signInSub: 'Pag-sign in aron mangayo og tabang sa dalan',
    signUpSub: 'Pilia ang angay kanimo.',
    findHelp: 'Flat ligid? Pangita og tabang',
    requestHelp: 'Pangayo og tabang',
    onTheWay: 'Padulong na',
    arrived: 'Naabot na · Andam na moayo',
    payment: 'Bayad',
    completed: 'Nahuman na',
    onlineReady: 'Online · Andam sa mga request',
    offline: 'Offline',
    acceptJob: 'Dawata',
    imOnTheWay: 'Padulong na ko',
    iveArrived: 'Naabot na ko · Ayo na',
    jobDone: 'Nahuman na',
    languageLabel: 'Pinulongan',
  },
} as const;

export type Strings = { [K in keyof typeof STRINGS.en]: string };

type LangState = {
  lang: Lang;
  setLang: (next: Lang) => void;
  s: Strings;
};

const LangContext = createContext<LangState>({
  lang: 'en',
  setLang: () => {},
  s: STRINGS.en,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === 'en' || v === 'tl' || v === 'ceb') setLangState(v);
      })
      .catch(() => {});
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  return <LangContext.Provider value={{ lang, setLang, s: STRINGS[lang] }}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
