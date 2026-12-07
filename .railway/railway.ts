import { defineRailway, github, postgres, preserve, project, service, volume } from "railway/iac";

// Retrato do ambiente de PRODUÇÃO (conferido no painel em 07/12/2026): front e back saem da `main`,
// tudo em sfo, backend com healthcheck em /health (configurado no painel). O ambiente development
// sai da `developer`. Atualize com `railway config pull` depois de mudar algo no painel.
export default defineRailway(() => {
  const Postgres = postgres("Postgres", { region: "sfo" });
  const postgresVolumeSeHn = volume("postgres-volume-SeHn", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 500 });
  const frontend = service("frontend", {
    source: github("jeankarlo762/arenahub", { branch: "main", checkSuites: false, rootDirectory: "/frontend" }),
    replicas: { "sfo": 1 },
    domains: ["arenahub.grupomksistemas.com.br"],
    env: { VITE_API_URL: preserve() },
  });
  const grupomk = service("grupomk", {
    source: github("jeankarlo762/arenahub", { branch: "main", checkSuites: false, rootDirectory: "/grupomk" }),
    replicas: { "sfo": 1 },
    domains: ["grupomksistemas.com.br"],
  });
  const backend = service("backend", {
    source: github("jeankarlo762/arenahub", { branch: "main", checkSuites: false, rootDirectory: "/backend" }),
    build: "npm install && npm run build",
    start: "npm start",
    replicas: { "sfo": 1 },
    domains: ["api.grupomksistemas.com.br"],
    env: { CORS_ORIGINS: preserve(), DATABASE_URL: preserve(), FRONTEND_URL: preserve(), JWT_REFRESH_SECRET: preserve(), JWT_SECRET: preserve() },
  });

  return project("arenahub", {
    resources: [Postgres, frontend, grupomk, backend, postgresVolumeSeHn],
  });
});
