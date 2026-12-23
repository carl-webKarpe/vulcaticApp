import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

const ONBOARDING_KEY = 'vulcatic_onboarding_seen_v1';

type OnboardingCtx = {
  ready: boolean;
  active: boolean;
  showWelcome: boolean;
  completeOnboarding: () => void;
  dismissWelcome: () => void;
  replayOnboarding: () => void;
};

const Ctx = createContext<OnboardingCtx>({
  ready: false,
  active: false,
  showWelcome: false,
  completeOnboarding: () => {},
  dismissWelcome: () => {},
  replayOnboarding: () => {},
});

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((val) => {
        if (!mounted) return;
        setActive(val !== 'true');
        setReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setActive(false);
        setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const completeOnboarding = useCallback(() => {
    AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
    setActive(false);
    setShowWelcome(true);
  }, []);

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
  }, []);

  const replayOnboarding = useCallback(() => {
    setShowWelcome(false);
    setActive(true);
  }, []);

  return (
    <Ctx.Provider value={{ ready, active, showWelcome, completeOnboarding, dismissWelcome, replayOnboarding }}>
      {children}
    </Ctx.Provider>
  );
}

export function useOnboarding() {
  return useContext(Ctx);
}
