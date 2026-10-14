import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Layout } from '../../components/layout/Layout'
import { Skeleton } from '../../components/ui/Skeleton'
import { TournamentDetail } from './TournamentDetail'
import type { Tournament } from '../../types/tournament'
import * as tournamentsApi from '../../api/tournaments.api'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [loading, setLoading] = useState(true)
  const loadedRef = useRef(false)

  const load = useCallback(async () => {
    if (!id) return
    try {
      const data = await tournamentsApi.getTournament(id)
      setTournament(data)
      loadedRef.current = true
    } catch {
      // Só sai da tela se nunca carregou; numa atualização de fundo, mantém o que tem.
      if (!loadedRef.current) {
        toast.error('Torneio não encontrado ou erro ao carregar')
        navigate('/tournaments')
      }
    } finally {
      setLoading(false)
    }
  }, [id, navigate])

  useEffect(() => { load() }, [load])

  // Torneio rolando: outra pessoa (ou o telão) pode estar marcando resultados,
  // então a tela se atualiza sozinha a cada 15s. Fora disso, só ao voltar pra aba.
  useLiveRefresh(load, { interval: tournament?.status === 'IN_PROGRESS' ? 15_000 : null, enabled: !!tournament })

  if (loading || !tournament) {
    return (
      <Layout title="Torneio" breadcrumb="Torneios">
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Carregando torneio">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-10 w-72" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
        </div>
      </Layout>
    )
  }

  return <TournamentDetail tournament={tournament} onRefresh={load} onLocalUpdate={setTournament} />
}
