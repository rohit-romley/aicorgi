import { describe, expect, it } from 'vitest'
import { replaceDogHost, shouldRecheckCoach } from '@/lib/dog-hosts'

describe('replaceDogHost', () => {
  it('removes leftover hosts so a new content script can own the dog', () => {
    document.body.innerHTML = ''
    const leftover = document.createElement('div')
    leftover.id = 'stale-jobs-dog-host'
    leftover.textContent = 'dead-world-dog'
    document.body.appendChild(leftover)

    const host = replaceDogHost('aicorgi-jobs-dog-host', ['stale-jobs-dog-host'])
    document.body.appendChild(host)

    expect(document.getElementById('stale-jobs-dog-host')).toBeNull()
    expect(document.getElementById('aicorgi-jobs-dog-host')).toBe(host)
    expect(host.textContent).toBe('')
  })

  it('removes any leftover jobs-dog-host so a dead dog cannot hide the plan', () => {
    document.body.innerHTML = ''
    const leftover = document.createElement('div')
    leftover.id = 'old-jobs-dog-host'
    leftover.textContent = 'dead-world-dog'
    document.body.appendChild(leftover)

    const host = replaceDogHost('aicorgi-jobs-dog-host')
    document.body.appendChild(host)

    expect(document.getElementById('old-jobs-dog-host')).toBeNull()
    expect(document.getElementById('aicorgi-jobs-dog-host')).toBe(host)
  })

  it('replaces a stale host with the same id after an extension reload', () => {
    document.body.innerHTML = ''
    const stale = document.createElement('div')
    stale.id = 'aicorgi-jobs-dog-host'
    stale.textContent = 'stale'
    document.body.appendChild(stale)

    const host = replaceDogHost('aicorgi-jobs-dog-host')
    document.body.appendChild(host)

    expect(document.getElementById('aicorgi-jobs-dog-host')).toBe(host)
    expect(host.textContent).toBe('')
  })
})

describe('shouldRecheckCoach', () => {
  it('rechecks when the selected job changes', () => {
    expect(shouldRecheckCoach('jid:1', 'jid:2', true, true)).toBe(true)
  })

  it('rechecks the same job when the plan never appeared', () => {
    expect(shouldRecheckCoach('jid:1', 'jid:1', false, false)).toBe(true)
  })

  it('does not reopen after the user closed a plan that already showed', () => {
    expect(shouldRecheckCoach('jid:1', 'jid:1', true, false)).toBe(false)
  })

  it('does not recheck when the plan is already visible for that job', () => {
    expect(shouldRecheckCoach('jid:1', 'jid:1', true, true)).toBe(false)
  })
})
