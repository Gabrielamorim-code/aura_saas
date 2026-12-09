'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { startDemoSession } from '@/lib/demo-session'

export function DemoRenewButton() {
  const [loading, setLoading] = useState(false)

  async function renewDemo() {
    if (loading) return
    setLoading(true)
    try {
      await startDemoSession()
    } catch (error) {
      console.error('Demo renewal failed:', error)
      toast.error(error instanceof Error ? error.message : 'Não foi possível abrir a demonstração.')
      setLoading(false)
    }
  }

  return (
    <Button type="button" onClick={renewDemo} loading={loading}>
      {loading ? 'Preparando ambiente demo...' : 'Iniciar nova demonstração'}
    </Button>
  )
}
