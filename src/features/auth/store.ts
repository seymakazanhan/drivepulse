import type { Session, User } from "@supabase/supabase-js";
import { create } from "zustand";

import { getSupabase } from "../../services/supabase";

import { completeEmailSignIn, signOut as requestSignOut, signUpWithEmail, startEmailSignIn, type LoginChallenge } from "./api";
import type { RegisterValues } from "./schemas";

type AuthState = {
  session: Session | null;
  user: User | null;
  initialized: boolean;
  start: () => () => void;
  signIn: (email: string, password: string) => Promise<LoginChallenge>;
  completeSignIn: (challengeId: string, code: string) => Promise<void>;
  signUp: (values: RegisterValues) => Promise<{ needsEmailConfirm: boolean }>;
  signOut: () => Promise<void>;
};

function applySession(session: Session | null) {
  return {
    session,
    user: session?.user ?? null,
    initialized: true,
  };
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  initialized: false,
  start: () => {
    let supabase;
    try {
      supabase = getSupabase();
    } catch {
      set({ session: null, user: null, initialized: true });
      return () => {};
    }

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      set(applySession(session));
    });

    return () => {
      data.subscription.unsubscribe();
    };
  },
  signIn: (email, password) => startEmailSignIn(email, password),
  completeSignIn: (challengeId, code) => completeEmailSignIn(challengeId, code),
  signUp: (values) => signUpWithEmail(values),
  signOut: () => requestSignOut(),
}));
