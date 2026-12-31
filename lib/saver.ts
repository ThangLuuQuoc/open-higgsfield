"use client"

import { useSyncExternalStore } from "react"

const KEY = "openstudio:saver"

/** For a browser that keeps nothing: then it holds until the page is closed. */
let held = false
const listeners = new Set<() => void>()

function read() {
  try {
    return localStorage.getItem(KEY) === "on"
  } catch {
    return held
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab changed it.
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/** Whether this member wants the cheapest of everything for now. */
export function isSaving() {
  return read()
}

export function setSaving(on: boolean) {
  held = on
  try {
    if (on) localStorage.setItem(KEY, "on")
    else localStorage.removeItem(KEY)
  } catch {
    // Private windows may refuse; `held` has it.
  }
  listeners.forEach((listener) => listener())
}

/**
 * Whether saver mode is on. A form then uses the cheapest model that can do
 * the job, at its smallest size, whatever was picked, and goes back to what
 * was picked when it is turned off. The settings it sends are ordinary ones:
 * nothing else knows about the mode.
 */
export function useSaving() {
  return useSyncExternalStore(subscribe, read, () => false)
}
