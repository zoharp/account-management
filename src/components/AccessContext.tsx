'use client';

import { createContext, useContext } from 'react';
import { can, type ConsoleAccess } from '@/lib/console-access-key';

/**
 * The signed-in person's console access (1.15.0), for the Accounts screen and everything it opens.
 * UX only — every route checks the level again (`requireAccess` in `lib/session.ts`). Defaults to
 * admin so a component rendered outside the provider behaves as before.
 */
const AccessContext = createContext<ConsoleAccess>('admin');

export const AccessProvider = AccessContext.Provider;

export function useAccess(): ConsoleAccess {
  return useContext(AccessContext);
}

export function useCan(need: ConsoleAccess): boolean {
  return can(useContext(AccessContext), need);
}
