import { useCallback, useEffect, useRef } from 'react'
import { Workbox } from 'workbox-window'

interface WorkboxLifecycleEvent {
  isUpdate?: boolean
  wasWaitingBeforeRegister?: boolean
}

/**
 * Registers the PWA service worker and makes updates take effect immediately.
 *
 * `registerType: 'autoUpdate'` installs the new worker, but a page that is
 * already open keeps running the old cached bundle until it reloads. Activating
 * the waiting worker and reloading once on `controlling` ensures users see the
 * new build instead of a stale one.
 */
export function ServiceWorkerRegistration() {
  const reloadingRef = useRef(false)

  const notify = useCallback((message: string) => {
    if (
      'serviceWorker' in navigator &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('ClassPay', { body: message, icon: '/favicon.svg' })
    }
  }, [])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    const wb = new Workbox('/sw.js')

    const activateWaitingWorker = () => {
      // Ask the waiting worker to activate now instead of waiting for every tab
      // to close. The new worker then fires `controlling` below.
      wb.messageSkipWaiting()
    }

    const onWaiting = (event: WorkboxLifecycleEvent) => {
      if (event.wasWaitingBeforeRegister) {
        notify('A new version of ClassPay is ready. Updating now…')
      }
      activateWaitingWorker()
    }

    const onControlling = (event: WorkboxLifecycleEvent) => {
      // Only reload for an actual update, never for the first install.
      if (!event.isUpdate || reloadingRef.current) return
      reloadingRef.current = true
      window.location.reload()
    }

    wb.addEventListener('waiting', onWaiting)
    wb.addEventListener('controlling', onControlling)

    wb.register()
      .then(() => {
        if (import.meta.env.DEV) {
          console.log('Service worker registered')
        }
      })
      .catch((error) => {
        console.error('Service worker registration failed:', error)
      })

    return () => {
      wb.removeEventListener('waiting', onWaiting)
      wb.removeEventListener('controlling', onControlling)
    }
  }, [notify])

  return null
}

export default ServiceWorkerRegistration
