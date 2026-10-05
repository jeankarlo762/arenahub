import { defineRailway, github, postgres, preserve, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const Postgres = postgres("Postgres", { region: "sfo" });
  const postgresVolumeSeHn = volume("postgres-volume-SeHn", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 500 });
  const frontend = service("frontend", {
    source: github("jeankarlo762/arenahub", { branch: "developer", checkSuites: false, rootDirectory: "/frontend" }),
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
    source: github("jeankarlo762/arenahub", { branch: "developer", checkSuites: false, rootDirectory: "/backend" }),
    build: "npm install && npm run build",
    start: "npm start",
    replicas: { "us-east4-eqdc4a": 1 },
    domains: ["api.grupomksistemas.com.br"],
    env: { CORS_ORIGINS: preserve(), DATABASE_URL: preserve(), FRONTEND_URL: preserve(), JWT_REFRESH_SECRET: preserve(), JWT_SECRET: preserve() },
  });

  return project("arenahub", {
    resources: [Postgres, frontend, grupomk, backend, postgresVolumeSeHn],
  });
});
