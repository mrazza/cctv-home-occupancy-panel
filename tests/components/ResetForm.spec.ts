import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ResetForm from '../../app/components/ResetForm.vue'

describe('ResetForm component', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('renders correctly with default collapsed form', () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: true,
        initialOccupantCount: 2
      }
    })

    expect(wrapper.find('[data-testid="form-content-container"]').attributes('style')).toContain('display: none')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('2')
    expect(wrapper.find('[data-testid="presence-home-btn"]').classes()).toContain('active-home')
  })

  it('collapses and expands form and syncs fresh props on open', async () => {
    const wrapper = mount(ResetForm, {
      props: { initialIsHome: false, initialOccupantCount: 0 }
    })

    const header = wrapper.find('[data-testid="collapse-toggle-btn"]')
    await header.trigger('click')
    expect(wrapper.vm.isExpanded).toBe(true)

    // Props changing while expanded MUST NOT clobber user draft
    await wrapper.find('[data-testid="presence-home-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('1')
    await wrapper.setProps({ initialIsHome: false, initialOccupantCount: 4 })
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('1')

    // Collapse syncs again on next prop update
    await header.trigger('click')
    expect(wrapper.vm.isExpanded).toBe(false)
    await wrapper.setProps({ initialIsHome: true, initialOccupantCount: 5 })
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('5')

    // Reopen and confirm modal open also protects draft from prop changes
    await header.trigger('click')
    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    await wrapper.setProps({ initialIsHome: false, initialOccupantCount: 0 })
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('5')
    ;(document.body.querySelector('[data-testid="modal-cancel-btn"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()

    // Collapse via toggle with modal open branch covered by closing above; verify summary fallback
    wrapper.vm.isExpanded = false
    wrapper.vm.showModal = true
    await wrapper.setProps({ initialIsHome: true, initialOccupantCount: 2 })
    expect(wrapper.vm.occupantCount).toBe(5)
    wrapper.unmount()
  })

  it('enforces occupied count >= 1 when toggling presence buttons', async () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: true,
        initialOccupantCount: 3
      }
    })

    await wrapper.find('[data-testid="presence-away-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="presence-away-btn"]').classes()).toContain('active-away')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('0')

    await wrapper.find('[data-testid="presence-home-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="presence-home-btn"]').classes()).toContain('active-home')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('1')
  })

  it('supports incrementing and decrementing occupants count with floor of 1 while occupied', async () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: true,
        initialOccupantCount: 1
      }
    })

    await wrapper.find('[data-testid="counter-inc-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('2')

    await wrapper.find('[data-testid="counter-dec-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="counter-display"]').text()).toBe('1')

    expect(wrapper.find('[data-testid="counter-dec-btn"]').attributes()).toHaveProperty('disabled')
  })

  it('shows offline note and disables controls when disabled prop is true', () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: true,
        initialOccupantCount: 2,
        disabled: true
      }
    })

    expect(wrapper.find('[data-testid="reset-offline-note"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="open-reconcile-modal-btn"]').attributes()).toHaveProperty('disabled')
  })

  it('disables counter buttons when vacant is active', () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: false,
        initialOccupantCount: 0
      }
    })

    expect(wrapper.find('.form-group:nth-child(2)').classes()).toContain('disabled-field')
    expect(wrapper.find('[data-testid="counter-inc-btn"]').attributes()).toHaveProperty('disabled')
    expect(wrapper.find('[data-testid="counter-dec-btn"]').attributes()).toHaveProperty('disabled')
  })

  it('shows delta summary, optional reason, confirms submit, and handles Escape/cancel/backdrop/X', async () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: true,
        initialOccupantCount: 2
      }
    })

    await wrapper.find('[data-testid="collapse-toggle-btn"]').trigger('click')
    await wrapper.find('[data-testid="reconcile-reason-input"]').setValue('  Two people entered together  ')
    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')

    const modal = document.body.querySelector('[data-testid="confirmation-modal"]') as HTMLDivElement
    expect(modal).not.toBeNull()
    expect(modal.querySelector('[data-testid="reconcile-delta-summary"]')?.textContent).toContain('Occupied (2)')
    expect(modal.querySelector('[data-testid="modal-reason-preview"]')?.textContent).toContain('Two people entered together')

    // Non-Escape key ignored
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="confirmation-modal"]')).not.toBeNull()

    // Escape closes modal
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="confirmation-modal"]')).toBeNull()

    // Reopen and confirm
    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    const confirmBtn = document.body.querySelector('[data-testid="modal-confirm-btn"]') as HTMLButtonElement
    confirmBtn.click()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('submit')?.[0]).toEqual([{
      is_someone_home: true,
      current_occupancy: 2,
      reason: 'Two people entered together'
    }])

    // Vacant override without reason
    await wrapper.find('[data-testid="presence-away-btn"]').trigger('click')
    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    const cancelBtn = document.body.querySelector('[data-testid="modal-cancel-btn"]') as HTMLButtonElement
    cancelBtn.click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="confirmation-modal"]')).toBeNull()

    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    ;(document.body.querySelector('[data-testid="modal-close-x"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="confirmation-modal"]')).toBeNull()

    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    ;(document.body.querySelector('[data-testid="confirmation-modal"]') as HTMLDivElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    )
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="confirmation-modal"]')).toBeNull()

    await wrapper.find('[data-testid="open-reconcile-modal-btn"]').trigger('click')
    ;(document.body.querySelector('[data-testid="modal-confirm-btn"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('submit')?.[1]).toEqual([{
      is_someone_home: false,
      current_occupancy: 0
    }])

    wrapper.unmount()
  })

  it('ignores increment and decrement calls under invalid states', () => {
    const wrapper = mount(ResetForm, {
      props: {
        initialIsHome: false,
        initialOccupantCount: 0
      }
    })

    wrapper.vm.increment()
    expect(wrapper.vm.occupantCount).toBe(0)
    wrapper.vm.decrement()
    expect(wrapper.vm.occupantCount).toBe(0)
    wrapper.vm.isHome = true
    wrapper.vm.decrement()
    expect(wrapper.vm.occupantCount).toBe(0)
  })
})
