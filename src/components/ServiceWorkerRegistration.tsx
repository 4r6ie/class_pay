import { useEffect, useCallback } from 'react'
import { Workbox } from 'workbox-window'

export function ServiceWorkerRegistration() {
  const notify = useCallback(
    (message: string) => {
      if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('ClassPay', { body: message, icon: '/favicon.svg' })
      }
    },
    []
  )

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    const wb = new Workbox('/sw.js', {
      onNeedNewWorkbox: () => {
        notify('A new version of ClassPay is ready. Refresh to update.')
      },
    })

    const onWaiting = (event: any) => {
      if (event.wasWaitingBeforeRegister) {
        notify('A new version of ClassPay is ready. Refresh to update.')
      }
    }

    wb.addEventListener('waiting', onWaiting)

    const updateSW = async () => {
      try {
        await wb.register()
        if (import.meta.env.DEV) {
          console.log('Service worker registered')
        }
      } catch (error) {
        console.error('Service worker registration failed:', error)
      }
    }

    updateSW()

    return () => {
      wb.removeEventListener('waiting', onWaiting)
    }
  }, [notify])

  return null
}

export default ServiceWorkerRegistration
