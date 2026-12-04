import type { ModalProps } from "@nuxt/ui";

export const fullscreenModalUi = {
  content: "divide-y-0 overflow-y-auto scroll-pt-14",
  header: "sticky top-0 z-10 min-h-14 shrink-0 bg-default px-16 py-0",
  title: "text-2xl",
  close: "inset-s-2 top-1/2 -translate-y-1/2 size-11 justify-center",
  body: "flex-auto shrink-0 overflow-visible px-5 py-6",
  footer: "shrink-0 px-5 py-4",
} satisfies NonNullable<ModalProps["ui"]>;
