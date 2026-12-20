<template>
  <div class="glass-card reset-card">
    <button
      type="button"
      class="collapse-header"
      @click="toggleExpand"
      :aria-expanded="isExpanded"
      data-testid="collapse-toggle-btn"
    >
      <h2 class="card-title">State Reconciliation</h2>
      <span class="chevron-icon" :class="{ rotated: isExpanded }">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="icon">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </span>
    </button>

    <div v-show="isExpanded" class="form-content animate-fade-in" data-testid="form-content-container">
      <p class="form-description">
        If tracking gets out of sync (e.g. occupants crossing together), manually reconcile the state below.
      </p>

      <p v-if="disabled" class="offline-note" data-testid="reset-offline-note">
        Reconciliation is paused while the daemon is offline.
      </p>

      <div class="form-fields">
        <!-- Someone Home Field -->
        <div class="form-group">
          <label class="field-label">Household Presence</label>
          <div class="presence-toggle-buttons">
            <button
              type="button"
              :class="['toggle-btn', isHome ? 'active-home' : '']"
              :disabled="disabled"
              @click="selectHome"
              data-testid="presence-home-btn"
            >
              SOMEONE HOME
            </button>
            <button
              type="button"
              :class="['toggle-btn', !isHome ? 'active-away' : '']"
              :disabled="disabled"
              @click="selectVacant"
              data-testid="presence-away-btn"
            >
              VACANT
            </button>
          </div>
        </div>

        <!-- Occupants Count Field -->
        <div class="form-group" :class="{ 'disabled-field': !isHome }">
          <label class="field-label">Occupant Count</label>
          <div class="counter-layout">
            <button
              type="button"
              class="counter-btn"
              @click="decrement"
              :disabled="disabled || !isHome || occupantCount <= 1"
              data-testid="counter-dec-btn"
            >
              &minus;
            </button>
            <span class="counter-value" data-testid="counter-display">{{ occupantCount }}</span>
            <button
              type="button"
              class="counter-btn"
              @click="increment"
              :disabled="disabled || !isHome"
              data-testid="counter-inc-btn"
            >
              &plus;
            </button>
          </div>
        </div>

        <!-- Optional Reason -->
        <div class="form-group">
          <label for="reconcile-reason-input" class="field-label">Reason (optional)</label>
          <input
            id="reconcile-reason-input"
            v-model="reason"
            type="text"
            maxlength="200"
            class="reason-input"
            placeholder="e.g. Two people entered together"
            :disabled="disabled"
            data-testid="reconcile-reason-input"
          />
        </div>
      </div>

      <button
        type="button"
        class="btn btn-primary submit-btn"
        :disabled="disabled"
        @click="openModal"
        data-testid="open-reconcile-modal-btn"
      >
        Reconcile State
      </button>
    </div>

    <!-- Glassmorphic Confirmation Modal -->
    <Teleport to="body">
      <div
        v-if="showModal"
        class="modal-overlay"
        @click.self="closeModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        data-testid="confirmation-modal"
      >
        <div class="modal-card animate-zoom">
          <div class="modal-header">
            <h3 id="modal-title" class="modal-title-text">Confirm State Overwrite</h3>
            <button type="button" class="modal-close-x" @click="closeModal" aria-label="Close modal" data-testid="modal-close-x">&times;</button>
          </div>

          <div class="modal-body">
            <p class="warning-text">
              Warning: This manually overrides the occupancy state. Current active tracker windows will be reset.
            </p>
            <div class="reconcile-summary" data-testid="reconcile-delta-summary">
              <div class="summary-item">
                <span class="summary-label">Current</span>
                <span class="summary-value color-vacant">{{ currentSummaryLabel }}</span>
              </div>
              <div class="summary-arrow" aria-hidden="true">&rarr;</div>
              <div class="summary-item">
                <span class="summary-label">New</span>
                <span :class="['summary-value', isHome ? 'color-occupied' : 'color-vacant']">
                  {{ newSummaryLabel }}
                </span>
              </div>
            </div>
            <p v-if="trimmedReason" class="summary-reason" data-testid="modal-reason-preview">
              Reason: {{ trimmedReason }}
            </p>
            <p class="confirm-query">Are you sure you want to enforce these values?</p>
          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn btn-secondary"
              @click="closeModal"
              data-testid="modal-cancel-btn"
            >
              Cancel
            </button>
            <button
              type="button"
              class="btn btn-danger"
              @click="confirmReconcile"
              data-testid="modal-confirm-btn"
            >
              Confirm Override
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'

const props = withDefaults(
  defineProps<{
    initialIsHome?: boolean
    initialOccupantCount?: number
    disabled?: boolean
  }>(),
  {
    initialIsHome: false,
    initialOccupantCount: 0,
    disabled: false
  }
)

const emit = defineEmits<{
  (e: 'submit', payload: { is_someone_home: boolean; current_occupancy: number; reason?: string }): void
}>()

const isExpanded = ref(false)
const isHome = ref(props.initialIsHome)
const occupantCount = ref(props.initialOccupantCount)
const reason = ref('')
const showModal = ref(false)

const trimmedReason = computed(() => reason.value.trim())

const currentSummaryLabel = computed(() =>
  props.initialIsHome ? `Occupied (${props.initialOccupantCount})` : 'Vacant (0)'
)

const newSummaryLabel = computed(() =>
  isHome.value ? `Occupied (${occupantCount.value})` : 'Vacant (0)'
)

const syncFromProps = () => {
  isHome.value = props.initialIsHome
  occupantCount.value = props.initialOccupantCount
}

// Sync only when collapsed and modal closed so background polls never clobber user drafts
watch(
  [() => props.initialIsHome, () => props.initialOccupantCount],
  () => {
    if (!isExpanded.value && !showModal.value) {
      syncFromProps()
    }
  }
)

const toggleExpand = () => {
  const next = !isExpanded.value
  if (next) {
    syncFromProps()
  }
  isExpanded.value = next
}

const selectHome = () => {
  isHome.value = true
  occupantCount.value = Math.max(1, occupantCount.value)
}

const selectVacant = () => {
  isHome.value = false
  occupantCount.value = 0
}

const increment = () => {
  if (isHome.value) {
    occupantCount.value++
  }
}

const decrement = () => {
  if (isHome.value && occupantCount.value > 1) {
    occupantCount.value--
  }
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && showModal.value) {
    closeModal()
  }
}

const openModal = () => {
  showModal.value = true
  window.addEventListener('keydown', handleKeyDown)
}

const closeModal = () => {
  showModal.value = false
  window.removeEventListener('keydown', handleKeyDown)
}

const confirmReconcile = () => {
  const payload: { is_someone_home: boolean; current_occupancy: number; reason?: string } = {
    is_someone_home: isHome.value,
    current_occupancy: isHome.value ? Math.max(1, occupantCount.value) : 0
  }
  if (trimmedReason.value) {
    payload.reason = trimmedReason.value
  }
  emit('submit', payload)
  reason.value = ''
  closeModal()
}

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<style scoped>
.reset-card {
  padding: 0;
  overflow: hidden;
}

.collapse-header {
  width: 100%;
  background: none;
  border: none;
  padding: 18px 22px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  text-align: left;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-secondary);
}

.chevron-icon {
  color: var(--text-secondary);
  transition: transform var(--transition-normal);
  display: inline-flex;
}

.chevron-icon.rotated {
  transform: rotate(180deg);
}

.icon {
  width: 18px;
  height: 18px;
}

.form-content {
  padding: 0 22px 22px;
  border-top: 1px solid var(--border-color);
}

.form-description {
  font-size: 12.5px;
  color: var(--text-secondary);
  margin: 14px 0 16px;
  line-height: 1.5;
}

.offline-note {
  font-size: 12px;
  color: var(--accent-warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  margin-bottom: 14px;
}

.form-fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 18px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: opacity var(--transition-fast);
}

.disabled-field {
  opacity: 0.4;
  pointer-events: none;
}

.field-label {
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* Presence Toggle Buttons */
.presence-toggle-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.toggle-btn {
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  padding: 10px;
  border-radius: var(--radius-md);
  font-family: var(--font-display);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.toggle-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
}

.toggle-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.toggle-btn.active-home {
  background: rgba(16, 185, 129, 0.12);
  color: var(--accent-success);
  border-color: var(--accent-success);
  box-shadow: 0 0 12px rgba(16, 185, 129, 0.2);
}

.toggle-btn.active-away {
  background: rgba(244, 63, 94, 0.12);
  color: var(--accent-danger);
  border-color: var(--accent-danger);
  box-shadow: 0 0 12px rgba(244, 63, 94, 0.2);
}

/* Counter styles */
.counter-layout {
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 4px;
  max-width: 156px;
}

.counter-btn {
  width: 36px;
  height: 36px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-glass);
  color: var(--text-primary);
  font-size: 20px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.counter-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.counter-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.counter-value {
  flex-grow: 1;
  text-align: center;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.reason-input {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: 13px;
  padding: 9px 12px;
}

.reason-input::placeholder {
  color: var(--text-muted);
}

.reason-input:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.submit-btn {
  width: 100%;
  padding: 11px;
}

/* Modal styling */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(8, 8, 13, 0.85);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.modal-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-lg);
  max-width: 440px;
  width: 100%;
  box-shadow: var(--shadow-lg), 0 0 40px rgba(244, 63, 94, 0.1);
  overflow: hidden;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18px 22px;
  border-bottom: 1px solid var(--border-color);
}

.modal-title-text {
  font-size: 18px;
  font-weight: 600;
}

.modal-close-x {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 28px;
  cursor: pointer;
  line-height: 1;
  transition: color var(--transition-fast);
}

.modal-close-x:hover {
  color: var(--text-primary);
}

.modal-body {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.warning-text {
  font-size: 13px;
  color: var(--accent-danger);
  background: rgba(244, 63, 94, 0.08);
  border: 1px solid rgba(244, 63, 94, 0.18);
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  line-height: 1.4;
}

.reconcile-summary {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
  padding: 14px;
  border-radius: var(--radius-md);
}

.summary-arrow {
  color: var(--text-muted);
  font-size: 18px;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.summary-label {
  font-size: 10.5px;
  text-transform: uppercase;
  color: var(--text-muted);
  letter-spacing: 0.05em;
}

.summary-value {
  font-family: var(--font-display);
  font-size: 15px;
  font-weight: 600;
}

.summary-reason {
  font-size: 12.5px;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.03);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
}

.color-occupied { color: var(--accent-success); }
.color-vacant { color: var(--text-secondary); }

.confirm-query {
  font-size: 14px;
  color: var(--text-primary);
  font-weight: 500;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 22px;
  background: rgba(0, 0, 0, 0.2);
  border-top: 1px solid var(--border-color);
}
</style>
