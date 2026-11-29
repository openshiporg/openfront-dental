import { PortalSignIn } from '@/features/storefront/components/PortalSignIn'

export const metadata = { title: 'Patient sign in', description: 'Sign in or create your patient account with a code sent to your email.' }

export default function SignInPage() {
  return (
    <main className="mx-auto max-w-md px-4 py-10 sm:px-10">
      <PortalSignIn />
    </main>
  )
}
