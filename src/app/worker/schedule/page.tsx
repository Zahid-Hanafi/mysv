import { redirect } from 'next/navigation'

export default function WorkerScheduleRedirect() {
  redirect('/worker/shifts')
}
