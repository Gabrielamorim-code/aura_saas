'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { BrandLogo } from '@/components/brand-logo'
import { Mail, Lock, User, Phone, CalendarDays } from 'lucide-react'
import { toast } from 'sonner'
import { motion } from 'framer-motion'

export function InviteSignupForm({ tenantName, inviteToken, couponCode, couponDescription }: {
  tenantName: string
  inviteToken: string
  couponCode: string | null
  couponDescription: string | null
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [birthday, setBirthday] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name || !email || !password) { toast.error('Preencha nome, email e senha'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, phone: phone || undefined, birthday: birthday || undefined, inviteToken }),
      })
      const data = await res.json()
      if (!res.ok) { toast.error(data?.error ?? 'Erro ao cadastrar'); return }
      toast.success('Conta criada! Bem-vindo(a)!')
      await signIn('credentials', { email, password, redirect: true, callbackUrl: '/' })
    } catch {
      toast.error('Erro ao criar conta')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="mb-8 text-center">
          <BrandLogo size="lg" className="mx-auto mb-2" />
          <h1 className="font-display text-2xl font-bold">Convite de {tenantName}</h1>
          <p className="text-sm text-muted-foreground">Crie sua conta para agendar seus horários</p>
        </div>
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Cadastrar</CardTitle>
            <CardDescription>Preencha seus dados</CardDescription>
          </CardHeader>
          <CardContent>
            {couponCode && couponDescription && (
              <div className="mb-4 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
                Convite com cupom <strong>{couponCode}</strong>: {couponDescription}.
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Nome completo</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input placeholder="Seu nome" value={name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="email" placeholder="seu@email.com" value={email} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)} className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>WhatsApp</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input placeholder="5511999999999" value={phone} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPhone(e.target.value)} className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Data de Nascimento</Label>
                <div className="relative">
                  <CalendarDays className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="date" value={birthday} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setBirthday(e.target.value)} className="pl-10" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="password" placeholder="Mínimo 6 caracteres" value={password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)} className="pl-10" />
                </div>
              </div>
              <Button type="submit" className="w-full" loading={loading}>Criar Conta</Button>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
