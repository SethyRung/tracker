const controlRadius = "rounded-lg";

export default defineAppConfig({
  ui: {
    colors: {
      primary: "primary",
      neutral: "zinc",
    },
    button: {
      slots: { base: controlRadius },
      compoundVariants: [{ variant: "solid", class: "text-inverted" }],
    },
    input: { slots: { base: controlRadius } },
    textarea: { slots: { base: controlRadius } },
    select: { slots: { base: controlRadius } },
    selectMenu: { slots: { base: controlRadius } },
    tabs: {
      slots: { trigger: controlRadius },
      variants: {
        variant: {
          pill: {
            list: controlRadius,
            indicator: controlRadius,
            trigger:
              "in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:before:rounded-[inherit]",
          },
        },
      },
    },
  },
});
