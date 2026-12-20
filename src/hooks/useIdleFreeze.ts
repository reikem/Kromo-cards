import { useEffect, useState } from 'react';

export const IDLE_FREEZE_DELAY_MS = 6000;

type Listener = (isFrozen: boolean) => void;

let currentFrozen = false;
let idleTimer: number | null = null;
let listenersAttached = false;
const listeners = new Set<Listener>();

function notifyAll(next: boolean) {
  if (currentFrozen === next) return;
  currentFrozen = next;
  listeners.forEach((fn) => fn(next));
}

function scheduleFreeze() {
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer);
  }
  idleTimer = window.setTimeout(() => {
    idleTimer = null;
    if (document.visibilityState === 'visible') {
      notifyAll(true);
    }
  }, IDLE_FREEZE_DELAY_MS);
}

function handleUserActivity() {
  if (currentFrozen) {
    notifyAll(false);
  }
  scheduleFreeze();
}

function attachGlobalListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  const opts: AddEventListenerOptions = { passive: true };
  window.addEventListener('pointermove', handleUserActivity, opts);
  window.addEventListener('pointerdown', handleUserActivity, opts);
  window.addEventListener('touchstart', handleUserActivity, opts);
  window.addEventListener('touchmove', handleUserActivity, opts);
  window.addEventListener('wheel', handleUserActivity, opts);
  window.addEventListener('keydown', handleUserActivity, opts);
  document.addEventListener('visibilitychange', handleUserActivity);
  scheduleFreeze();
}

function detachGlobalListeners() {
  if (!listenersAttached || typeof window === 'undefined') return;
  listenersAttached = false;
  if (idleTimer !== null) {
    window.clearTimeout(idleTimer);
    idleTimer = null;
  }
  window.removeEventListener('pointermove', handleUserActivity);
  window.removeEventListener('pointerdown', handleUserActivity);
  window.removeEventListener('touchstart', handleUserActivity);
  window.removeEventListener('touchmove', handleUserActivity);
  window.removeEventListener('wheel', handleUserActivity);
  window.removeEventListener('keydown', handleUserActivity);
  document.removeEventListener('visibilitychange', handleUserActivity);
  currentFrozen = false;
}

/**
 * Shared global inactivity hook: triggers gentle frost crystallization across
 * idle 3D cards after 6s of zero user input, and melts immediately on interaction.
 */
export function useIdleFreeze(enabled: boolean): boolean {
  const [isFrozen, setIsFrozen] = useState<boolean>(() => enabled && currentFrozen);

  useEffect(() => {
    if (!enabled) {
      setIsFrozen(false);
      return;
    }

    const listener: Listener = (next) => setIsFrozen(next);
    listeners.add(listener);
    attachGlobalListeners();
    setIsFrozen(currentFrozen);

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        detachGlobalListeners();
      }
    };
  }, [enabled]);

  return enabled && isFrozen;
}
