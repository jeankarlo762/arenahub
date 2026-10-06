import { FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import * as weatherService from '../services/weather.service'

const weatherCitySchema = z.object({
  city: z.string().trim().min(2, 'Informe a cidade').max(80, 'Nome de cidade muito longo'),
})

const weatherLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  label: z.string().trim().max(80).optional(),
})

export async function getRainForecast(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await weatherService.getRainForecast())
}

export async function getWeatherCity(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await weatherService.getWeatherCity())
}

export async function setWeatherCity(request: FastifyRequest, reply: FastifyReply) {
  const { city } = weatherCitySchema.parse(request.body)
  return reply.send(await weatherService.setWeatherCity(city))
}

export async function clearWeatherCity(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send(await weatherService.clearWeatherCity())
}

export async function setWeatherLocation(request: FastifyRequest, reply: FastifyReply) {
  const { latitude, longitude, label } = weatherLocationSchema.parse(request.body)
  return reply.send(await weatherService.setWeatherLocation(latitude, longitude, label))
}
