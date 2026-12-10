import type { ModalProps, SlideoverProps } from "@nuxt/ui";

export const fullscreenModalUi = {
  content: "divide-y-0",
  header: "min-h-14 pl-14 sm:pl-14 relative",
  title: "text-2xl",
  close: "size-11 justify-center left-2 top-1/2 -translate-y-1/2",
  body: "px-5 py-6",
  footer: "px-5 py-4",
} satisfies NonNullable<ModalProps["ui"]>;

export const fullscreenSlideoverUi = {
  ...fullscreenModalUi,
} satisfies NonNullable<SlideoverProps["ui"]>;
