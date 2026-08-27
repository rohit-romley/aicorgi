import React, { useState, useEffect, createContext, useContext } from 'react'
import { CheckCircle, XCircle, AlertCircle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Toast {
  id: string
  type: 'success' | 'error' | 'warning' | 'info'
  title: string
  description?: string
  duration?: number
}

interface ToastProps {
  toast: Toast
  onClose: (id: string) => void
}

// Toast Context for sharing state across components
interface ToastContextType {
  toasts: Toast[]
  queueLength: number
  addToast: (toast: Omit<Toast, 'id'>) => string
  removeToast: (id: string) => void
  success: (title: string, description?: string, duration?: number) => string
  error: (title: string, description?: string, duration?: number) => string
  warning: (title: string, description?: string, duration?: number) => string
  info: (title: string, description?: string, duration?: number) => string
}

const ToastContext = createContext<ToastContextType | null>(null)

const ToastComponent: React.FC<ToastProps> = ({ toast, onClose }) => {
  const [isVisible, setIsVisible] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)

  useEffect(() => {
    // Slide in animation
    setIsVisible(true)
    
    // Auto dismiss after duration
    const duration = toast.duration || 5000
    const timer = setTimeout(() => {
      handleClose()
    }, duration)

    return () => clearTimeout(timer)
  }, [toast.duration])

  const handleClose = () => {
    setIsLeaving(true)
    setTimeout(() => {
      onClose(toast.id)
    }, 300) // Match animation duration
  }

  const getIcon = () => {
    switch (toast.type) {
      case 'success':
        return <CheckCircle className="h-5 w-5" style={{ color: 'hsl(var(--ui-success))' }} />
      case 'error':
        return <XCircle className="h-5 w-5" style={{ color: 'hsl(var(--ui-error))' }} />
      case 'warning':
        return <AlertCircle className="h-5 w-5" style={{ color: 'hsl(var(--ui-warning))' }} />
      case 'info':
        return <Info className="h-5 w-5" style={{ color: 'hsl(var(--ui-info))' }} />
    }
  }

  const getStyles = () => {
    const baseStyles = "border-l-4"
    switch (toast.type) {
      case 'success':
        return {
          className: baseStyles,
          style: {
            borderLeftColor: 'hsl(var(--ui-success))',
            backgroundColor: 'hsl(142, 35%, 94%)',
            color: 'hsl(142, 60%, 18%)'
          }
        }
      case 'error':
        return {
          className: baseStyles,
          style: {
            borderLeftColor: 'hsl(var(--ui-error))',
            backgroundColor: 'hsl(0, 45%, 93%)', 
            color: 'hsl(0, 70%, 15%)'
          }
        }
      case 'warning':
        return {
          className: baseStyles,
          style: {
            borderLeftColor: 'hsl(var(--ui-warning))',
            backgroundColor: 'hsl(38, 40%, 94%)',
            color: 'hsl(38, 65%, 20%)'
          }
        }
      case 'info':
        return {
          className: baseStyles,
          style: {
            borderLeftColor: 'hsl(var(--ui-info))',
            backgroundColor: 'hsl(214, 30%, 95%)',
            color: 'hsl(214, 55%, 22%)'
          }
        }
    }
  }

  const styles = getStyles()
  
  return (
    <div
      className={cn(
        "relative max-w-sm w-full transform transition-all duration-300 ease-in-out",
        styles.className,
        "rounded-2xl shadow-[0_10px_28px_hsl(24_45%_22%/0.12),0_0_20px_hsl(var(--coffee-ember)/0.14)] p-4 mb-2",
        isVisible && !isLeaving ? "translate-x-0 opacity-100" : "translate-x-full opacity-0"
      )}
      style={styles.style}
      role="alert"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="flex items-start space-x-3">
        <div className="flex-shrink-0 mt-0.5">
          {getIcon()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium" aria-label={`${toast.type} notification`}>
            {toast.title}
          </p>
          {toast.description && (
            <p className="mt-1 text-sm opacity-90">
              {toast.description}
            </p>
          )}
        </div>
        <button
          onClick={handleClose}
          className="flex-shrink-0 ml-2 rounded-md p-1 hover:bg-black/5 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-current"
          aria-label="Close notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export { ToastComponent }

// Toast Provider Component with Intelligent Queue Management
export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [toastQueue, setToastQueue] = useState<Toast[]>([])
  
  // Configuration for intelligent toast management
  const MAX_SIMULTANEOUS_TOASTS = 3
  const QUEUE_PROCESSING_DELAY = 1000 // 1 second between queued toasts

  const processQueue = () => {
    setToastQueue(currentQueue => {
      if (currentQueue.length === 0) return currentQueue
      
      setToasts(currentToasts => {
        if (currentToasts.length >= MAX_SIMULTANEOUS_TOASTS) {
          return currentToasts // Wait for space
        }
        
        // Add the next queued toast
        const [nextToast, ...remainingQueue] = currentQueue
        console.log('🍞 Toast Queue: Processing queued toast:', nextToast.title)
        
        // Schedule next queue processing
        if (remainingQueue.length > 0) {
          setTimeout(processQueue, QUEUE_PROCESSING_DELAY)
        }
        
        setToastQueue(remainingQueue)
        return [...currentToasts, nextToast]
      })
      
      return currentQueue.slice(1)
    })
  }

  const addToast = (toast: Omit<Toast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    const newToast = { ...toast, id }
    
    console.log('🍞 Toast: Adding toast with ID:', id, 'Message:', toast.title)
    
    // Intelligent queuing: If we have room, show immediately. Otherwise, queue it.
    setToasts(currentToasts => {
      if (currentToasts.length < MAX_SIMULTANEOUS_TOASTS) {
        console.log('🍞 Toast: Showing immediately (space available)')
        return [...currentToasts, newToast]
      } else {
        console.log('🍞 Toast: Adding to queue (max toasts reached)')
        setToastQueue(currentQueue => {
          const updatedQueue = [...currentQueue, newToast]
          // Start processing queue if this is the first queued item
          if (currentQueue.length === 0) {
            setTimeout(processQueue, QUEUE_PROCESSING_DELAY)
          }
          return updatedQueue
        })
        return currentToasts
      }
    })
    return id
  }

  const removeToast = (id: string) => {
    console.log('🍞 Toast: Removing toast with ID:', id)
    setToasts(prev => {
      const newToasts = prev.filter(toast => toast.id !== id)
      // When a toast is removed, process the queue to fill the space
      if (newToasts.length < MAX_SIMULTANEOUS_TOASTS) {
        setTimeout(processQueue, 100) // Small delay to allow for smooth transitions
      }
      return newToasts
    })
  }

  const success = (title: string, description?: string, duration?: number) => {
    console.log('🍞 Toast: Creating success toast:', title) // Debug logging
    return addToast({ type: 'success', title, description, duration })
  }

  const error = (title: string, description?: string, duration?: number) => {
    console.log('🍞 Toast: Creating error toast:', title) // Debug logging
    return addToast({ type: 'error', title, description, duration })
  }

  const warning = (title: string, description?: string, duration?: number) => {
    console.log('🍞 Toast: Creating warning toast:', title) // Debug logging
    return addToast({ type: 'warning', title, description, duration })
  }

  const info = (title: string, description?: string, duration?: number) => {
    console.log('🍞 Toast: Creating info toast:', title) // Debug logging
    return addToast({ type: 'info', title, description, duration })
  }

  const contextValue: ToastContextType = {
    toasts,
    queueLength: toastQueue.length,
    addToast,
    removeToast,
    success,
    error,
    warning,
    info
  }

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
    </ToastContext.Provider>
  )
}

// Toast Hook - now uses context
export const useToast = () => {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}

// Toast Container Component - Centralized positioning and stacking
export const ToastContainer: React.FC = () => {
  const { toasts, queueLength, removeToast } = useToast()

  // Enhanced debug logging for queue status
  console.log(`🍞 Toast Status: ${toasts.length} active, ${queueLength} queued`)

  return (
    <div 
      className="fixed top-4 right-4 z-50 pointer-events-none"
      aria-live="polite"
      aria-label="Notifications"
    >
      <div className="flex flex-col space-y-0 max-w-sm">
        {toasts.map((toast, index) => (
          <div
            key={toast.id}
            className="pointer-events-auto"
            style={{ zIndex: 50 + index }} // Layer toasts properly
          >
            <ToastComponent 
              toast={toast} 
              onClose={removeToast}
            />
          </div>
        ))}
      </div>
      
      {/* Development helper - show queue status when there are queued toasts */}
      {process.env.NODE_ENV === 'development' && queueLength > 0 && (
        <div className="hidden">
          Queue: {queueLength} pending
        </div>
      )}
    </div>
  )
}