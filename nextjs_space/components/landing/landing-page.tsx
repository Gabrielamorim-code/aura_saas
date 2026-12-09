'use client'

import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandLogo } from '@/components/brand-logo'
import { Calendar, Users, Scissors, Clock, Shield, Smartphone, Star, ArrowRight, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { startDemoSession } from '@/lib/demo-session'
import { formatCpf, isValidCpf } from '@/lib/cpf'

const features = [
  { icon: Calendar, title: 'Agendamento Inteligente', desc: 'Seus clientes agendam online 24/7, com recomendação automática de profissionais.' },
  { icon: Users, title: 'Gestão de Equipe', desc: 'Cada profissional gerencia sua agenda, serviços e cupons de forma independente.' },
  { icon: Scissors, title: 'Multi-Serviços', desc: 'Cadastre procedimentos com duração e preço. Funciona para beleza, barbearia e muito mais.' },
  { icon: Clock, title: 'Agenda Visual', desc: 'Calendário rico e intuitivo para visualizar e gerenciar horários disponíveis.' },
  { icon: Shield, title: 'Prontário Digital', desc: 'Histórico completo de atendimentos por cliente, com anotações e observações.' },
  { icon: Smartphone, title: 'Responsivo e PWA', desc: 'Funciona perfeitamente em qualquer dispositivo, sem necessidade de instalação.' },
]

export function LandingPage() {
  const [isStartingDemo, setIsStartingDemo] = useState(false)
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [cpf, setCpf] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const handleOpenDemoModal = () => {
    setFormError(null)
    setIsDemoModalOpen(true)
  }

  const handleStartDemo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isStartingDemo) return

    const normalizedName = fullName.trim().replace(/\s+/g, ' ')
    if (normalizedName.length < 3 || !normalizedName.includes(' ')) {
      setFormError('Informe seu nome completo.')
      return
    }

    if (!isValidCpf(cpf)) {
      setFormError('Informe um CPF válido.')
      return
    }

    if (!birthDate) {
      setFormError('Informe sua data de nascimento.')
      return
    }

    try {
      setFormError(null)
      setIsStartingDemo(true)
      await startDemoSession({
        fullName: normalizedName,
        cpf,
        birthDate,
      })
    } catch (error) {
      console.error('Erro ao iniciar demo:', error)
      const message =
        error instanceof Error ? error.message : 'Não foi possível abrir a demonstração.'
      setFormError(message)
      toast.error(message)
      setIsStartingDemo(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <BrandLogo size="md" className="h-14 w-14" />
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">Entrar</Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Começar Agora</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary/10" />
        <div className="relative z-10 mx-auto max-w-6xl px-4 py-20 md:py-32">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="text-center"
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm text-primary">
              <Star className="h-3.5 w-3.5" />
              <span>Plataforma de Agendamento Premium</span>
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
              A experiência de
              <span className="gold-text"> agendamento </span>
              que seu negócio merece
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              Gerencie sua equipe, serviços e clientes em uma plataforma elegante e intuitiva.
              Salões de beleza, barbearias e muito mais.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link href="/signup">
                <Button size="lg" className="gap-2 px-8">
                  Criar Meu Salão <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="px-8"
                onClick={handleOpenDemoModal}
                disabled={isStartingDemo}
              >
                Ver Demo
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-border/50 bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12 text-center"
          >
            <h2 className="font-display text-3xl font-bold tracking-tight">Tudo que você precisa</h2>
            <p className="mt-3 text-muted-foreground">Funcionalidades completas para gerenciar seu negócio</p>
          </motion.div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <Card className="h-full transition-shadow hover:shadow-lg">
                  <CardContent className="p-6">
                    <div className="mb-4 inline-flex rounded-lg bg-primary/10 p-2.5">
                      <f.icon className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="mb-2 font-display text-lg font-semibold">{f.title}</h3>
                    <p className="text-sm text-muted-foreground">{f.desc}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-border/50">
        <div className="mx-auto max-w-6xl px-4 py-20 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
          >
            <h2 className="font-display text-3xl font-bold tracking-tight">
              Pronto para <span className="gold-text">transformar</span> seu negócio?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
              Comece gratuitamente e veja como a Aura pode simplificar seu dia a dia.
            </p>
            <Link href="/signup" className="mt-8 inline-block">
              <Button size="lg" className="gap-2 px-10">
                Comece Agora <Sparkles className="h-4 w-4" />
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-muted/30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" className="h-10 w-10" />
          </div>
          <span>© 2026 Aura. Todos os direitos reservados.</span>
        </div>
      </footer>

      {/* Modal de Cadastro Rápido para Demo */}
      <Dialog
        open={isDemoModalOpen}
        onOpenChange={(open) => {
          if (!isStartingDemo) {
            setIsDemoModalOpen(open)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Acessar Demonstração Exclusiva</DialogTitle>
            <DialogDescription>
              Preencha seus dados abaixo para criar um ambiente de demonstração isolado válido por 24 horas.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleStartDemo} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="demo-full-name">Nome completo</Label>
              <Input
                id="demo-full-name"
                type="text"
                placeholder="Ex.: Maria Oliveira"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={isStartingDemo}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="demo-cpf">CPF</Label>
              <Input
                id="demo-cpf"
                type="text"
                inputMode="numeric"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={(e) => setCpf(formatCpf(e.target.value))}
                maxLength={14}
                disabled={isStartingDemo}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="demo-birth-date">Data de nascimento</Label>
              <Input
                id="demo-birth-date"
                type="date"
                min="1900-01-01"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                disabled={isStartingDemo}
                required
              />
            </div>

            {formError && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {formError}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsDemoModalOpen(false)}
                disabled={isStartingDemo}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isStartingDemo} loading={isStartingDemo}>
                {isStartingDemo ? 'Preparando ambiente demo...' : 'Iniciar Demo'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
