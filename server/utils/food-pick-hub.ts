import { consola } from "consola/basic";

export type FoodPickEventType = "dishes-updated" | "spin-started";

export interface FoodPickEvent {
  type: FoodPickEventType;
  dateKey: string;
}

type FoodPickListener = (event: FoodPickEvent) => void;

const roomListeners = new Map<string, Set<FoodPickListener>>();

export function subscribeFoodPickRoom(roomId: string, listener: FoodPickListener): () => void {
  let listeners = roomListeners.get(roomId);
  if (!listeners) {
    listeners = new Set();
    roomListeners.set(roomId, listeners);
  }
  listeners.add(listener);

  return () => {
    const current = roomListeners.get(roomId);
    if (!current) {
      return;
    }
    current.delete(listener);
    if (current.size === 0) {
      roomListeners.delete(roomId);
    }
  };
}

export function broadcastFoodPickEvent(roomId: string, event: FoodPickEvent): void {
  const listeners = roomListeners.get(roomId);
  if (!listeners) {
    return;
  }
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (error) {
      consola.error("[food-pick-hub] listener error", error);
    }
  }
}
