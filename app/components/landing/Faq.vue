<script setup lang="ts">
const faqs = [
  {
    label: "Can we use both dollars and riel?",
    content:
      "Yes. USD and KHR stay in separate ledgers, with their own totals and settlement plans. You pay back in the currency that was spent. Tracker never converts between them.",
  },
  {
    label: "What if we don't split equally?",
    content:
      "Set a percentage for each person on that bill, or leave someone off it. Shares must add up to 100%. Rent can be 40/30/30 while groceries are split evenly.",
  },
  {
    label: "Does Tracker move money for us?",
    content:
      "No. Tracker shows who should pay whom. You make those transfers yourself, in cash or through your own bank app.",
  },
  {
    label: "Can we change a bill after the month is closed?",
    content:
      "Not while it's closed. Closing locks that month against new bills, edits, and deletions. A room admin can reopen it if something needs correcting.",
  },
];
</script>

<template>
  <section id="faq" class="scroll-mt-20 bg-default py-12 sm:py-16 lg:py-20">
    <UContainer>
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        <div class="lg:col-span-4">
          <h2
            class="font-serif text-2xl font-bold tracking-tight text-pretty text-highlighted sm:text-3xl"
          >
            Frequently asked questions
          </h2>
          <p class="mt-2 text-sm text-muted">
            Everything you need to know about splitting household bills.
          </p>
        </div>

        <div class="lg:col-span-8">
          <UAccordion
            :items="faqs"
            :ui="{
              root: 'divide-y divide-default rounded-xl border border-default bg-default',
              item: 'border-none',
              trigger:
                'px-4 py-3.5 text-sm font-semibold text-highlighted hover:bg-muted sm:px-5 sm:text-base',
              body: 'px-4 pb-4 text-sm leading-relaxed text-muted sm:px-5',
            }"
          />
        </div>
      </div>
    </UContainer>
  </section>
</template>
