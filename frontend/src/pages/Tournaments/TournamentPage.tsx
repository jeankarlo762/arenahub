import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import { TournamentDetail } from './TournamentDetail'
import type { Tournament } from '../../types/tournament'
import { useLiveRefresh } from '../../hooks/useLiveRefresh'
import * as tournamentsApi from '../../api/tournaments.api'

export default function TournamentPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (silent = false) => {
    if (!id) return
    try {
      const data = await tournamentsApi.getTournament(id)
      setTournament(data)
    } catch {
      // Em atualização silenciosa, uma falha de rede não deve tirar o usuário da tela.
      if (silent) return
      toast.error('Torneio não encontrado ou erro ao carregar')
      navigate('/tournaments')
    } finally {
      setLoading(false)
    }
  }, [id, navigate])

  useEffect(() => { load() }, [load])
  useLiveRefresh(() => load(true), { interval: 15_000 })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Spinner size="lg" className="text-primary-500" />
      </div>
    )
  }

  if (!tournament) return null

  return <TournamentDetail tournament={tournament} onRefresh={() => load()} />
}
