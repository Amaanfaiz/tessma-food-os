"use client";

import { useSyncExternalStore } from "react";

/**
 * The kitchen's new-order chime. It is made in the browser, so there is no sound file to load or license.
 *
 * Browsers only allow sound after someone has tapped the page. The choice is remembered on this device,
 * but after a reload the sound is "blocked" until the first tap anywhere, and the screen says so: a
 * kitchen must not believe the sound works when it doesn't.
 */
export type SoundState = "off" | "blocked" | "on";

const KEY = "tessma.kitchen-sound.v1";
const listeners = new Set<() => void>();
let audio: AudioContext | null = null;

const wanted = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false; // storage switched off in this browser
  }
};
const remember = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Stays off.
  }
};
const getState = (): SoundState => (!wanted() ? "off" : audio?.state === "running" ? "on" : "blocked");
const changed = () => listeners.forEach((l) => l());

/** Must run during a tap or key press. */
async function unlock() {
  if (!wanted() || audio?.state === "running") return;
  try {
    if (!audio) {
      audio = new AudioContext();
      audio.onstatechange = changed; // the device can also take the sound away, e.g. during a call
    }
    await audio.resume();
  } catch {
    remember(false); // no sound on this device: show "off" instead of waiting for ever
  }
  changed();
}

/** Turning it on plays the chime once, so staff hear how loud it is. */
export async function setKitchenSound(on: boolean) {
  remember(on);
  changed();
  if (!on) return;
  await unlock();
  ringNewOrder();
}

/** Two rising notes, twice. */
export function ringNewOrder() {
  if (getState() !== "on" || !audio) return;
  for (const [delay, frequency] of [[0, 880], [0.18, 1175], [0.5, 880], [0.68, 1175]]) {
    const start = audio.currentTime + delay;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.5, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.3); // fades out, so it doesn't click
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.3);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  document.addEventListener("click", unlock);
  document.addEventListener("keydown", unlock);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    document.removeEventListener("click", unlock);
    document.removeEventListener("keydown", unlock);
  };
}

export const useKitchenSound = (): SoundState => useSyncExternalStore(subscribe, getState, () => "off");
