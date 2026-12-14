import { redirect } from 'next/navigation';

export default function TelemedicineRedirectPage() {
  redirect('/dashboard/patient/consultations');
}
