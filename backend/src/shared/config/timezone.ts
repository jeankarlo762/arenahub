// O sistema opera no horário de Brasília. Importado antes de tudo no server.ts
// pra que `new Date()`, `getHours()`, etc. e os agendamentos "de hoje" usem esse
// fuso mesmo com o servidor (Railway) rodando em UTC.
process.env.TZ = 'America/Sao_Paulo'
