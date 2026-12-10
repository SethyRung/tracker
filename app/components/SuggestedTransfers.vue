<script setup lang="ts">
const props = defineProps<{
  currency: Currency;
  transfers: ReadonlyArray<SuggestedTransfer>;
  members: ReadonlyMap<string, { avatarUrl?: string | null; color?: string | null }>;
  heading?: string;
  canOpenKhqr?: (transfer: SuggestedTransfer) => boolean;
}>();

const emit = defineEmits<{ openKhqr: [transfer: SuggestedTransfer] }>();

const total = computed(() => formatSuggestedTransferTotal(props.transfers, props.currency));
</script>

<template>
  <section class="space-y-2">
    <div class="flex items-baseline justify-between gap-2">
      <h2 class="text-sm font-semibold text-toned">
        {{ heading ?? $t("settlement.suggested_transfers") }}
      </h2>
      <p class="text-xs text-muted tabular-nums">
        {{ $t("settlement.to_settle_amount", { amount: total }) }}
      </p>
    </div>

    <ul
      v-if="transfers.length"
      class="divide-y divide-default overflow-hidden rounded-xl border border-default bg-default"
    >
      <li
        v-for="transfer in transfers"
        :key="`${transfer.fromMembershipId}-${transfer.toMembershipId}`"
        class="flex items-center justify-between gap-3 px-3 py-3"
      >
        <div class="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
          <UAvatar
            :src="members.get(transfer.fromMembershipId)?.avatarUrl || undefined"
            :text="payerInitials(transfer.fromName)"
            size="xs"
            class="rounded-lg"
            :style="memberAvatarStyle(members.get(transfer.fromMembershipId)?.color)"
            :ui="{ fallback: 'font-semibold text-highlighted' }"
          />
          <span class="truncate text-highlighted">{{ transfer.fromName }}</span>
          <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0 text-muted" />
          <UAvatar
            :src="members.get(transfer.toMembershipId)?.avatarUrl || undefined"
            :text="payerInitials(transfer.toName)"
            size="xs"
            class="rounded-lg"
            :style="memberAvatarStyle(members.get(transfer.toMembershipId)?.color)"
            :ui="{ fallback: 'font-semibold text-highlighted' }"
          />
          <span class="truncate text-highlighted">{{ transfer.toName }}</span>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <span class="text-sm font-bold text-highlighted tabular-nums">
            {{ formatSuggestedTransfer(transfer, currency) }}
          </span>
          <UButton
            v-if="canOpenKhqr?.(transfer)"
            size="xs"
            color="primary"
            variant="soft"
            icon="i-lucide-qr-code"
            :label="$t('khqr.view_khqr')"
            @click="emit('openKhqr', transfer)"
          />
        </div>
      </li>
    </ul>

    <div
      v-else
      class="flex items-center gap-2.5 rounded-xl border border-default bg-default px-3.5 py-3 text-sm text-muted"
    >
      <UIcon name="i-lucide-circle-check" class="size-4 shrink-0 text-success" />
      <p>{{ $t("common.everyone_is_even_no_transfers_needed") }}</p>
    </div>
  </section>
</template>
