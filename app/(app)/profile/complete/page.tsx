"use client"

import { FormEvent, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"
import { resolveAuthenticatedDestination } from "@/lib/auth/destination"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"

type Institution = {
  id: string
  name: string
  shortName?: string | null
}

type Department = Institution & {
  faculty_id: string
  university_id: string
}

type Profile = {
  full_name: string | null
  current_level: string | null
  department: string | null
  university_id: string | null
  faculty_id: string | null
  department_id: string | null
}

const levels = ["100L", "200L", "300L", "400L", "500L", "600L"]

function fallbackName(user: User) {
  return user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "Medical Scholar"
}

export default function ProfileCompletePage() {
  const supabase = createClient()
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [university, setUniversity] = useState<Institution | null>(null)
  const [faculty, setFaculty] = useState<Institution | null>(null)
  const [department, setDepartment] = useState<Department | null>(null)
  const [fullName, setFullName] = useState("")
  const [level, setLevel] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    async function loadProfile() {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (!active) return
      if (authError || !authData.user) {
        router.replace("/login")
        return
      }

      const currentUser = authData.user
      setUser(currentUser)
      const { data: existingProfile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, current_level, department, university_id, faculty_id, department_id")
        .eq("id", currentUser.id)
        .maybeSingle()

      if (!active) return
      if (profileError) {
        setError("We couldn’t load your profile. Please try again.")
        setIsLoading(false)
        return
      }

      const savedProfile = existingProfile as Profile | null
      setFullName(savedProfile?.full_name || fallbackName(currentUser))
      setLevel(savedProfile?.current_level && levels.includes(savedProfile.current_level) ? savedProfile.current_level : "")

      // Preserve a complete existing institutional assignment. For a new or
      // legacy MedHaven profile, resolve the canonical active department by name
      // rather than guessing or embedding a UUID in the client.
      const departmentId = savedProfile?.department_id || ""
      let departmentQuery = supabase
        .from("departments")
        .select("id, name, faculty_id, university_id")
        .eq("status", "active")

      if (departmentId) {
        departmentQuery = departmentQuery.eq("id", departmentId)
      } else if (!savedProfile?.department || savedProfile.department === "Medicine & Surgery") {
        departmentQuery = departmentQuery.eq("name", "Medicine & Surgery")
      } else {
        setError("Your existing department assignment needs administrator review before onboarding can continue.")
        setIsLoading(false)
        return
      }

      const { data: departmentRow, error: departmentError } = await departmentQuery.maybeSingle()
      if (!active) return
      if (departmentError || !departmentRow) {
        console.error("Unable to resolve onboarding department", departmentError)
        setError("We couldn’t resolve the active medical department. Please try again.")
        setIsLoading(false)
        return
      }

      const resolvedDepartment = departmentRow as Department
      const [facultyResponse, universityResponse] = await Promise.all([
        supabase.from("faculties").select("id, name").eq("id", resolvedDepartment.faculty_id).maybeSingle(),
        supabase.from("universities").select("id, name, short_name").eq("id", resolvedDepartment.university_id).maybeSingle(),
      ])
      if (!active) return
      if (facultyResponse.error || universityResponse.error || !facultyResponse.data || !universityResponse.data) {
        console.error("Unable to resolve onboarding institution", facultyResponse.error || universityResponse.error)
        setError("We couldn’t resolve the authoritative university and faculty records. Please try again.")
        setIsLoading(false)
        return
      }

      setDepartment(resolvedDepartment)
      setFaculty(facultyResponse.data as Institution)
      setUniversity(universityResponse.data as Institution)
      setIsLoading(false)
    }

    void loadProfile()
    return () => { active = false }
  }, [router, supabase])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user || !department || !faculty || !university) return
    if (!levels.includes(level)) {
      setError("Please select your current academic level before continuing.")
      return
    }
    setError("")
    setIsSubmitting(true)

    const { error: onboardingError } = await supabase.rpc("complete_profile_onboarding", {
      p_full_name: fullName.trim() || fallbackName(user),
      p_university_id: university.id,
      p_faculty_id: faculty.id,
      p_department_id: department.id,
      p_level: level,
    })

    if (onboardingError) {
      console.error("Profile onboarding failed", onboardingError)
      setError("Unable to save your profile. Please verify your details and try again.")
      setIsSubmitting(false)
      return
    }

    router.refresh()
    router.replace(await resolveAuthenticatedDestination(supabase, user.id))
  }

  if (isLoading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><p className="text-sm text-muted-foreground">Loading profile...</p></div>
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="w-full max-w-md border-border shadow-xl shadow-primary/5">
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Complete Your Profile</CardTitle>
          <CardDescription>Confirm your name and current medical-school level to access MedHaven.</CardDescription>
        </CardHeader>
        <CardContent>
          <form aria-label="Complete profile onboarding" className="flex flex-col gap-6" onSubmit={handleSubmit}>
            {error ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/15 p-4 text-sm font-medium text-destructive"><span className="block text-xs font-extrabold uppercase tracking-wider">Error:</span><p>{error}</p></div> : null}
            <FieldGroup>
              <Field><FieldLabel htmlFor="onboard-name">Full name</FieldLabel><input id="onboard-name" value={fullName} onChange={(event) => setFullName(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" autoComplete="name" /></Field>
              <Field><FieldLabel htmlFor="onboard-university">University</FieldLabel><input id="onboard-university" value={university ? `${university.name}${university.shortName ? ` (${university.shortName})` : ""}` : ""} readOnly className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm" /></Field>
              <Field><FieldLabel htmlFor="onboard-faculty">Faculty</FieldLabel><input id="onboard-faculty" value={faculty?.name || ""} readOnly className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm" /></Field>
              <Field><FieldLabel htmlFor="onboard-department">Department</FieldLabel><input id="onboard-department" value={department?.name || ""} readOnly className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm" /></Field>
              <Field><FieldLabel htmlFor="onboard-level">Level / Academic Year</FieldLabel><select id="onboard-level" value={level} onChange={(event) => setLevel(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" required><option value="" disabled>Select your level</option>{levels.map((item) => <option key={item} value={item}>{item}{item === "600L" ? " (Final Year)" : ""}</option>)}</select></Field>
            </FieldGroup>
            <Button type="submit" className="w-full" disabled={isSubmitting || !department}>{isSubmitting ? "Saving..." : "Save and Access MedHaven"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
