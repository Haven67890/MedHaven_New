"use client"

import { FormEvent, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"
import { resolveAuthenticatedDestination } from "@/lib/auth/destination"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"

const levels = ["100L", "200L", "300L", "400L", "500L", "600L"]

export default function ProfileCompletePage() {
  const supabase = createClient()
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [fullName, setFullName] = useState("")
  const [level, setLevel] = useState("400L")
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    void supabase.auth.getUser().then(async ({ data }: { data: { user: User | null } }) => {
      if (!active) return
      if (!data.user) {
        router.replace("/login")
        return
      }
      setUser(data.user)
      const { data: profile } = await supabase.from("profiles").select("full_name, current_level, department").eq("id", data.user.id).maybeSingle()
      if (!active) return
      setFullName(profile?.full_name || data.user.user_metadata?.full_name || data.user.email?.split("@")[0] || "")
      setLevel(profile?.current_level || "400L")
      setIsLoading(false)
    })
    return () => { active = false }
  }, [router, supabase])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    setError("")
    setIsSubmitting(true)
    const { error: updateError } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: fullName.trim() || user.email?.split("@")[0] || "Medical Scholar",
      department: "Medicine & Surgery",
      current_level: level,
    }, { onConflict: "id" })
    if (updateError) {
      setError("Unable to save your profile. Please try again.")
      setIsSubmitting(false)
      return
    }
    router.refresh()
    router.replace(await resolveAuthenticatedDestination(supabase, user.id))
  }

  if (isLoading) return <div className="flex min-h-[60vh] items-center justify-center"><p className="text-sm text-muted-foreground">Loading profile...</p></div>

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="w-full max-w-md border-border shadow-xl shadow-primary/5">
        <CardHeader><CardTitle className="text-2xl font-bold">Complete Your Profile</CardTitle><CardDescription>Tell MedHaven your name and current medical-school level to personalize your study experience.</CardDescription></CardHeader>
        <CardContent>
          <form aria-label="Complete profile onboarding" className="flex flex-col gap-6" onSubmit={handleSubmit}>
            {error ? <div className="rounded-lg border border-destructive/30 bg-destructive/15 p-4 text-sm font-medium text-destructive"><span className="block text-xs font-extrabold uppercase tracking-wider">Error:</span><p>{error}</p></div> : null}
            <FieldGroup>
              <Field><FieldLabel htmlFor="onboard-name">Full name</FieldLabel><input id="onboard-name" value={fullName} onChange={(event) => setFullName(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" autoComplete="name" /></Field>
              <Field><FieldLabel htmlFor="onboard-level">Level / Academic Year</FieldLabel><select id="onboard-level" value={level} onChange={(event) => setLevel(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" required>{levels.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            </FieldGroup>
            <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Saving..." : "Save and Access MedHaven"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
