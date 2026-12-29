import { create } from "zustand";

export type Toast = { id: number; tone: "info" | "error"; text: string; action?: { label: string; run: () => void } };

type ToastStore = { toasts: Toast[]; add: (toast: Omit<Toast, "id">) => void; remove: (id: number) => void };

let nextId = 1;

export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  add: (toast) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { ...toast, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), toast.action ? 8000 : 5000);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (text: string, action?: Toast["action"]) => useToasts.getState().add({ tone: "info", text, action });
export const toastError = (text: string) => useToasts.getState().add({ tone: "error", text });
