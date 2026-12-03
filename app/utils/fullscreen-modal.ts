import type { ModalProps } from "@nuxt/ui";

export const fullscreenModalUi = {
  content: "divide-y-0",
  header: "relative min-h-14 shrink-0 justify-center px-16 py-0",
  title: "text-2xl",
  close: "inset-s-2 top-1/2 -translate-y-1/2 size-11 justify-center",
  body: "px-5 py-6",
  footer: "shrink-0 px-5 py-4",
} satisfies NonNullable<ModalProps["ui"]>;
