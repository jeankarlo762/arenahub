import { SuperAdminLayout } from './SuperAdminLayout'
import { AlertsList } from '../../components/alerts/AlertsList'

export default function AlertasPage() {
  return (
    <SuperAdminLayout title="Alertas" subtitle="Falhas de envio de WhatsApp e e-mail em todos os tenants">
      <AlertsList />
    </SuperAdminLayout>
  )
}
